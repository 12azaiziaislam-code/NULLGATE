"""NULLGATE Fast 20-Minute Live Health Pruner (Batch Xray-core v3).

Fetches currently active servers from Cloudflare D1, re-verifies EVERY server
in parallel using a single multi-port Xray-core process per batch (with exact
production `finalmask` config) against Google Gemini + stability check, and
immediately prunes dead/degraded nodes from D1 in ~12-18 seconds.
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

from injector import build_batch_prune_config  # noqa: E402
from tester import _check_gemini, _wait_for_port, resolve_xray_binary  # noqa: E402

PRUNE_BATCH_SIZE = 90
PRUNE_BASE_PORT = 25000


def _extract_proxy_outbound(injected_json: str) -> dict[str, Any] | None:
    try:
        full_cfg = json.loads(injected_json)
        outbounds = full_cfg.get("outbounds") or []
        proxy_outbound = next(
            (o for o in outbounds if isinstance(o, dict) and o.get("tag") == "proxy"),
            outbounds[0] if outbounds else None,
        )
        return proxy_outbound if isinstance(proxy_outbound, dict) else None
    except Exception:
        return None


async def _probe_single_port(
    server_id: str,
    socks_port: int,
    sem: asyncio.Semaphore,
) -> tuple[str, bool, int, str]:
    async with sem:
        try:
            connector = ProxyConnector.from_url(f"socks5://127.0.0.1:{socks_port}", rdns=True)
            async with aiohttp.ClientSession(
                connector=connector,
                cookie_jar=aiohttp.CookieJar(unsafe=True),
                max_line_size=65536,
                max_field_size=65536,
            ) as session:
                ok, ping_ms, reason = await asyncio.wait_for(
                    _check_gemini(session, run_stability_204=True),
                    timeout=9.0,
                )
                return server_id, ok, ping_ms, reason
        except asyncio.TimeoutError:
            return server_id, False, 0, "hard_timeout"
        except Exception as exc:
            return server_id, False, 0, f"exc:{type(exc).__name__}"


async def _verify_batch(
    xray_bin: str,
    items: list[tuple[str, dict[str, Any]]],
    tmp_dir: Path,
    batch_idx: int,
    sem: asyncio.Semaphore,
) -> list[tuple[str, bool, int, str]]:
    """Run one multi-port Xray instance for up to PRUNE_BATCH_SIZE servers with bisection fallback."""
    if not items:
        return []

    cfg = build_batch_prune_config([o for _, o in items], PRUNE_BASE_PORT)
    cfg_path = tmp_dir / f"prune_batch_{batch_idx}_{len(items)}.json"
    cfg_path.write_text(json.dumps(cfg), encoding="utf-8")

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
        # Wait for first & last SOCKS ports in this batch to bind
        first_ok = await _wait_for_port(PRUNE_BASE_PORT, proc, timeout_s=3.0)
        last_ok = (
            await _wait_for_port(PRUNE_BASE_PORT + len(items) - 1, proc, timeout_s=2.5)
            if first_ok and len(items) > 1
            else first_ok
        )

        if not first_ok or not last_ok:
            # One bad config inside this batch prevented Xray boot — bisect safely!
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            proc = None
            if len(items) == 1:
                return [(items[0][0], False, 0, "xray_boot_failed")]
            mid = len(items) // 2
            left = await _verify_batch(xray_bin, items[:mid], tmp_dir, batch_idx * 10 + 1, sem)
            right = await _verify_batch(xray_bin, items[mid:], tmp_dir, batch_idx * 10 + 2, sem)
            return left + right

        tasks = [
            _probe_single_port(sid, PRUNE_BASE_PORT + i, sem)
            for i, (sid, _) in enumerate(items)
        ]
        return list(await asyncio.gather(*tasks))
    finally:
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                await asyncio.wait_for(proc.wait(), timeout=1.2)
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
        "User-Agent": "NULLGATE-Pruner/3.0",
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

    print(
        f"[PRUNE] Re-verifying {len(servers)} active servers via Batch Xray-core "
        f"(batch={PRUNE_BATCH_SIZE}, production finalmask + strict Gemini)..."
    )
    xray_bin = resolve_xray_binary()

    valid_items: list[tuple[str, dict[str, Any]]] = []
    dead_ids: list[str] = []
    reasons: dict[str, int] = {}

    for srv in servers:
        sid = str(srv["id"])
        outbound = _extract_proxy_outbound(str(srv.get("injected_xray_json") or ""))
        if outbound is None:
            dead_ids.append(sid)
            reasons["invalid_json"] = reasons.get("invalid_json", 0) + 1
        else:
            valid_items.append((sid, outbound))

    alive_count = 0
    sem = asyncio.Semaphore(60)

    with tempfile.TemporaryDirectory(prefix="nullgate_prune_") as tmp_str:
        tmp_dir = Path(tmp_str)
        for b_idx, start in enumerate(range(0, len(valid_items), PRUNE_BATCH_SIZE)):
            chunk = valid_items[start : start + PRUNE_BATCH_SIZE]
            results = await _verify_batch(xray_bin, chunk, tmp_dir, b_idx, sem)
            for sid, ok, _ping, reason in results:
                if ok:
                    alive_count += 1
                else:
                    dead_ids.append(sid)
                    reasons[reason] = reasons.get(reason, 0) + 1

    elapsed = int(time.perf_counter() - started)
    print(
        f"[PRUNE] Finished in {elapsed}s: alive={alive_count}, dead={len(dead_ids)} "
        f"(reasons: {dict(sorted(reasons.items(), key=lambda x: x[1], reverse=True)[:5])})"
    )

    # Even when 0 servers died, notify edge `/api/internal/prune-servers` (`dead_ids: []`)
    # so the Russia-unblocked Secret Gist user mirrors refresh newly expired accounts every 20m!
    send_ids = dead_ids
    if alive_count < 8 and len(dead_ids) > alive_count * 4:
        print("[PRUNE] Safety guard triggered (possible runner network glitch) — keeping servers, syncing mirrors only.")
        send_ids = []

    async with httpx.AsyncClient(timeout=35.0) as client:
        res = await client.post(
            f"{base_url}/api/internal/prune-servers",
            headers={**headers, "Content-Type": "application/json"},
            json={"dead_ids": send_ids},
        )
        print(f"[PRUNE] Pruned {len(send_ids)} dead servers & synced Gist mirrors (HTTP {res.status_code}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run_pruner()))
