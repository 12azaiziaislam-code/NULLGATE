"""NULLGATE Fast 20-Minute Live Health Pruner.

Fetches currently active servers from Cloudflare D1, re-verifies EVERY server
through real Xray-core (with production `finalmask` config) against Google Gemini
+ stability 204 check, and immediately prunes any dead or degraded servers from D1.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import aiohttp
import httpx
from aiohttp_socks import ProxyConnector

ENGINE_DIR = Path(__file__).resolve().parent
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from tester import _check_gemini, _wait_for_port, resolve_xray_binary  # noqa: E402


async def _recheck_injected_config(
    xray_bin: str,
    server_id: str,
    injected_json: str,
    socks_port: int,
    tmp_dir: Path,
) -> tuple[str, bool, int, str]:
    """Spawn Xray using the server's exact production proxy outbound + finalmask."""
    try:
        full_cfg = json.loads(injected_json)
        outbounds = full_cfg.get("outbounds") or []
        proxy_outbound = next(
            (o for o in outbounds if isinstance(o, dict) and o.get("tag") == "proxy"),
            outbounds[0] if outbounds else None,
        )
        if not proxy_outbound:
            return server_id, False, 0, "no_proxy_outbound"
    except Exception:
        return server_id, False, 0, "invalid_json"

    test_cfg = {
        "log": {"loglevel": "none"},
        "inbounds": [
            {
                "tag": "socks-prune",
                "port": socks_port,
                "listen": "127.0.0.1",
                "protocol": "socks",
                "settings": {"auth": "noauth", "udp": False},
            }
        ],
        "outbounds": [proxy_outbound],
    }

    cfg_path = tmp_dir / f"prune_{socks_port}.json"
    cfg_path.write_text(json.dumps(test_cfg), encoding="utf-8")

    proc: asyncio.subprocess.Process | None = None
    try:
        proc = await asyncio.create_subprocess_exec(
            xray_bin,
            "run",
            "-c",
            str(cfg_path),
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        if not await _wait_for_port(socks_port, proc, timeout_s=2.0):
            return server_id, False, 0, "xray_boot_failed"

        connector = ProxyConnector.from_url(f"socks5://127.0.0.1:{socks_port}", rdns=True)
        async with aiohttp.ClientSession(
            connector=connector,
            max_line_size=65536,
            max_field_size=65536,
        ) as session:
            ok, ping_ms, reason = await _check_gemini(session)
            return server_id, ok, ping_ms, reason
    except Exception as exc:
        return server_id, False, 0, f"exc:{type(exc).__name__}"
    finally:
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                await asyncio.wait_for(proc.wait(), timeout=1.5)
            except Exception:
                try:
                    proc.kill()
                    await proc.wait()
                except Exception:
                    pass
        try:
            cfg_path.unlink(missing_ok=True)
        except Exception:
            pass


async def run_pruner() -> int:
    base_url = (os.environ.get("SYNC_API_URL") or "").strip().rstrip("/")
    secret = (os.environ.get("INTERNAL_SYNC_SECRET") or "").strip()
    if not base_url or not secret:
        print("[PRUNE] Missing SYNC_API_URL or INTERNAL_SYNC_SECRET.")
        return 1

    headers = {
        "Authorization": f"Bearer {secret}",
        "User-Agent": "NULLGATE-Pruner/1.0",
    }

    started = time.perf_counter()
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.get(f"{base_url}/api/internal/active-servers", headers=headers)
        if resp.status_code != 200:
            print(f"[PRUNE] Failed to fetch active servers: HTTP {resp.status_code}")
            return 1
        data = resp.json()
        servers: list[dict[str, Any]] = data.get("servers") or []

    if not servers:
        print("[PRUNE] No active servers in D1 to check.")
        return 0

    print(f"[PRUNE] Re-verifying {len(servers)} active servers (production finalmask + strict Gemini)...")
    xray_bin = resolve_xray_binary()
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    for srv in servers:
        queue.put_nowait(srv)

    dead_ids: list[str] = []
    alive_count = 0
    reasons: dict[str, int] = {}
    lock = asyncio.Lock()

    with tempfile.TemporaryDirectory(prefix="nullgate_prune_") as tmp_str:
        tmp_dir = Path(tmp_str)

        async def worker(idx: int) -> None:
            nonlocal alive_count
            port = 25000 + idx
            while True:
                try:
                    srv = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                sid, ok, _ping, reason = await _recheck_injected_config(
                    xray_bin,
                    str(srv["id"]),
                    str(srv["injected_xray_json"]),
                    port,
                    tmp_dir,
                )
                async with lock:
                    if ok:
                        alive_count += 1
                    else:
                        dead_ids.append(sid)
                        reasons[reason] = reasons.get(reason, 0) + 1

        workers = [asyncio.create_task(worker(i)) for i in range(min(30, len(servers)))]
        await asyncio.gather(*workers)

    elapsed = int(time.perf_counter() - started)
    print(
        f"[PRUNE] Finished in {elapsed}s: alive={alive_count}, dead={len(dead_ids)} "
        f"(reasons: {dict(sorted(reasons.items(), key=lambda x: x[1], reverse=True)[:5])})"
    )

    # Safety guard: never wipe the entire pool if a transient network glitch kills >85% at once
    if not dead_ids:
        print("[PRUNE] All active servers healthy — nothing to prune.")
        return 0
    if alive_count < 15 and len(dead_ids) > alive_count * 4:
        print("[PRUNE] Safety guard triggered (possible runner network glitch) — skipping prune.")
        return 0

    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.post(
            f"{base_url}/api/internal/prune-servers",
            headers={**headers, "Content-Type": "application/json"},
            json={"dead_ids": dead_ids},
        )
        print(f"[PRUNE] Pruned {len(dead_ids)} dead servers from D1 (HTTP {res.status_code}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run_pruner()))
