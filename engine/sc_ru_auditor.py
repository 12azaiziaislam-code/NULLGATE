"""NULLGATE Russia-Native Live Xray 26 D1 Auditor.

Runs physically inside Russia (SourceCraft CI / Yandex Cloud Russia) in ~12-45s:
  1. Fetches ALL currently active servers in Cloudflare D1 (`/api/internal/active-servers`),
     automatically bootstrapping a 1-second local Xray tunnel from either caller-provided
     verified configs or the local SourceCraft mirror (`public/v1/s_*.json`) if Yandex Cloud
     Russia throttles direct Cloudflare `*.pages.dev`.
  2. Runs a real Batch `Xray 26` live test directly FROM INSIDE RUSSIA on EVERY active D1
     server:
       a) `GET https://www.gstatic.com/generate_204` (measures genuine Russian TTFB `ping_ms`)
       b) 24KB+ multi-chunk TLS data-stream transfer (`_verify_non_gemini_32kb`) to catch
          Russian TSPU 16KB mid-stream freezes and broken XHTTP/REALITY handshakes!
     Retries any Round-1 failure ONCE after 2.0s to eliminate transient jitter.
  3. Immediately deletes Russia-broken nodes (`dead_ids`) and stamps every Russia-passing
     node (`ru_xray_ok`) with `ruXrayVerified: true` + real Russian `ping_ms` + fresh
     `checked_at` via `POST /api/internal/prune-servers`, triggering instant SourceCraft
     Sites mirror refresh!
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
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
from tester import (  # noqa: E402
    DESKTOP_UA,
    _verify_non_gemini_32kb,
    _wait_for_port,
    resolve_xray_binary,
)

AUDIT_BATCH_SIZE = 120
AUDIT_BASE_PORT = 26200
BOOTSTRAP_PORT = 29960
PROBE_HARD_TIMEOUT_S = 11.5


def _extract_proxy_outbound(injected_json: str | dict[str, Any]) -> dict[str, Any] | None:
    try:
        full_cfg = json.loads(injected_json) if isinstance(injected_json, str) else injected_json
        if not isinstance(full_cfg, dict):
            return None
        outbounds = full_cfg.get("outbounds") or []
        proxy_ob = next(
            (o for o in outbounds if isinstance(o, dict) and o.get("tag") == "proxy"),
            outbounds[0] if outbounds else None,
        )
        return proxy_ob if isinstance(proxy_ob, dict) else None
    except Exception:
        return None


def _load_bootstrap_outbounds_from_mirror(mirror_dir: Path, limit: int = 12) -> list[dict[str, Any]]:
    """Extract live Xray proxy outbounds directly from local `public/v1/s_*.json` mirror files."""
    if not mirror_dir.is_dir():
        return []
    outbounds: list[dict[str, Any]] = []
    seen_addrs: set[str] = set()
    for p in sorted(mirror_dir.glob("s_*.json")):
        try:
            arr = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(arr, list):
            continue
        for item in arr:
            ob = _extract_proxy_outbound(item)
            if not ob:
                continue
            # Prefer VLESS TCP REALITY / Hysteria2 as fast bootstrap tunnels
            proto = str(ob.get("protocol") or "").lower()
            if proto not in ("vless", "hysteria"):
                continue
            key = json.dumps(ob.get("settings") or {}, sort_keys=True)[:120]
            if key in seen_addrs:
                continue
            seen_addrs.add(key)
            outbounds.append(ob)
            if len(outbounds) >= limit:
                return outbounds
    return outbounds


async def _probe_single_ru_port_inner(
    server_id: str,
    socks_port: int,
) -> tuple[str, bool, int, str]:
    connector = ProxyConnector.from_url(f"socks5://127.0.0.1:{socks_port}", rdns=True)
    async with aiohttp.ClientSession(
        connector=connector,
        cookie_jar=aiohttp.CookieJar(unsafe=True),
        max_line_size=65536,
        max_field_size=65536,
    ) as session:
        t0 = time.perf_counter()
        try:
            async with session.get(
                "https://www.gstatic.com/generate_204",
                headers={"User-Agent": DESKTOP_UA},
                allow_redirects=False,
                timeout=aiohttp.ClientTimeout(total=4.5, sock_connect=3.5, sock_read=3.5),
            ) as r204:
                ping_ms = int((time.perf_counter() - t0) * 1000)
                if r204.status not in (200, 204):
                    return server_id, False, 0, f"204_http_{r204.status}"
        except Exception as exc:
            return server_id, False, 0, f"204_{type(exc).__name__}"

        if ping_ms > 2400:
            return server_id, False, ping_ms, f"ru_slow_{ping_ms}ms"

        # Multi-chunk 24KB+ stream proof defeats Russian TSPU 16KB freeze traps!
        ok_32k, _ = await asyncio.wait_for(_verify_non_gemini_32kb(session), timeout=6.5)
        if not ok_32k:
            return server_id, False, ping_ms, "ru_stream_freeze"

        return server_id, True, max(10, ping_ms), "ok"


async def _probe_single_ru_port(
    server_id: str,
    socks_port: int,
    sem: asyncio.Semaphore,
) -> tuple[str, bool, int, str]:
    """Live Russia-native Xray tunnel verification with strict outer hard timeout."""
    async with sem:
        try:
            return await asyncio.wait_for(
                _probe_single_ru_port_inner(server_id, socks_port),
                timeout=PROBE_HARD_TIMEOUT_S,
            )
        except asyncio.TimeoutError:
            return server_id, False, 0, "hard_timeout"
        except Exception as exc:
            return server_id, False, 0, f"exc:{type(exc).__name__}"


async def _verify_ru_batch(
    xray_bin: str,
    items: list[tuple[str, dict[str, Any]]],
    tmp_dir: Path,
    batch_idx: int,
    sem: asyncio.Semaphore,
) -> list[tuple[str, bool, int, str]]:
    if not items:
        return []

    cfg = build_batch_prune_config([o for _, o in items], AUDIT_BASE_PORT)
    cfg_path = tmp_dir / f"ru_audit_batch_{batch_idx}_{len(items)}.json"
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
        first_ok = await _wait_for_port(AUDIT_BASE_PORT, proc, timeout_s=3.0)
        last_ok = (
            await _wait_for_port(AUDIT_BASE_PORT + len(items) - 1, proc, timeout_s=2.5)
            if first_ok and len(items) > 1
            else first_ok
        )
        if not first_ok or not last_ok:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            proc = None
            if len(items) == 1:
                return [(items[0][0], False, 0, "xray_boot_failed")]
            mid = len(items) // 2
            left = await _verify_ru_batch(xray_bin, items[:mid], tmp_dir, batch_idx * 10 + 1, sem)
            right = await _verify_ru_batch(xray_bin, items[mid:], tmp_dir, batch_idx * 10 + 2, sem)
            return left + right

        tasks = [
            _probe_single_ru_port(sid, AUDIT_BASE_PORT + i, sem)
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


async def _api_request_with_tunnel(
    method: str,
    url: str,
    headers: dict[str, str],
    bootstrap_outbounds: list[dict[str, Any]],
    json_body: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any] | None, str]:
    """Call Cloudflare D1 internal API directly first (via httpx system DNS), falling back to a 1s local Xray tunnel."""
    # 1) Try direct connection first (fast 10s timeout using OS resolver)
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.request(method, url, headers=headers, json=json_body)
            if 200 <= resp.status_code < 300:
                return resp.status_code, resp.json(), "direct"
            return resp.status_code, None, f"direct_http_{resp.status_code}:{resp.text[:160]}"
    except Exception as exc:
        print(f"[RU-AUDIT] Direct {method} blocked/failed ({type(exc).__name__}) -> switching to Xray self-tunnel...")

    # 2) Fallback: self-tunnel through a live Xray outbound from mirror / scanner
    xray_bin = resolve_xray_binary()
    for idx, ob in enumerate(bootstrap_outbounds[:8]):
        port = BOOTSTRAP_PORT + idx
        cfg = {
            "log": {"loglevel": "none"},
            "inbounds": [
                {
                    "tag": "socks-in",
                    "listen": "127.0.0.1",
                    "port": port,
                    "protocol": "socks",
                    "settings": {"udp": False, "auth": "noauth"},
                }
            ],
            "outbounds": [ob],
        }
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
            json.dump(cfg, tf)
            cfg_path = tf.name
        proc = subprocess.Popen(
            [xray_bin, "run", "-c", cfg_path],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            await asyncio.sleep(0.9)
            conn = ProxyConnector.from_url(f"socks5://127.0.0.1:{port}", rdns=True)
            async with aiohttp.ClientSession(connector=conn) as sess:
                async with sess.request(
                    method,
                    url,
                    headers=headers,
                    json=json_body,
                    timeout=aiohttp.ClientTimeout(total=30.0),
                ) as resp:
                    txt = await resp.text(errors="ignore")
                    if 200 <= resp.status < 300:
                        return resp.status, json.loads(txt), f"tunnel#{idx + 1}"
                    print(f"[RU-AUDIT] Tunnel #{idx + 1} HTTP {resp.status}: {txt[:160]}")
        except Exception as exc:
            print(f"[RU-AUDIT] Tunnel #{idx + 1} failed: {type(exc).__name__}")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except Exception:
                proc.kill()
            try:
                os.unlink(cfg_path)
            except Exception:
                pass

    return 0, None, "all_tunnels_failed"


async def audit_d1_from_russia(
    *,
    bootstrap_outbounds: list[dict[str, Any]] | None = None,
    mirror_dir: Path | None = None,
    dry_run: bool = False,
) -> int:
    t0 = time.perf_counter()
    base_url = (os.environ.get("SYNC_API_URL") or "https://nullgate.pages.dev").strip().rstrip("/")
    secret = (os.environ.get("INTERNAL_SYNC_SECRET") or "").strip()
    if not secret:
        print("[RU-AUDIT] Missing INTERNAL_SYNC_SECRET -> skipping D1 audit.")
        return 0

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
        "User-Agent": "NULLGATE-RU-Auditor/1.0",
    }

    tunnels: list[dict[str, Any]] = list(bootstrap_outbounds or [])
    if mirror_dir is not None and len(tunnels) < 8:
        tunnels.extend(_load_bootstrap_outbounds_from_mirror(mirror_dir, limit=10))

    status, data, via = await _api_request_with_tunnel(
        "GET",
        f"{base_url}/api/internal/active-servers",
        headers,
        tunnels,
    )
    if status != 200 or not isinstance(data, dict):
        print(f"[RU-AUDIT] Failed to fetch active D1 servers ({via}, status={status}).")
        return 1

    servers: list[dict[str, Any]] = data.get("servers") or []
    if not servers:
        print("[RU-AUDIT] No active servers in D1.")
        return 0

    print(
        f"[RU-AUDIT] Fetched {len(servers)} active D1 servers via {via} [{time.perf_counter() - t0:.1f}s]. "
        f"Running live Russia-native Batch Xray 26 + 24KB stream test..."
    )

    valid_items: list[tuple[str, dict[str, Any]]] = []
    dead_ids: list[str] = []
    reasons: dict[str, int] = {}

    for srv in servers:
        sid = str(srv["id"])
        # Immediately prune XHTTP stream-up / gRPC legacy entries
        rp_raw = str(srv.get("raw_params_json") or "")
        if '"stream-up"' in rp_raw or '"stream-one"' in rp_raw:
            dead_ids.append(sid)
            reasons["xhttp_stream_up"] = reasons.get("xhttp_stream_up", 0) + 1
            continue
        ob = _extract_proxy_outbound(str(srv.get("injected_xray_json") or ""))
        if ob is None:
            dead_ids.append(sid)
            reasons["invalid_json"] = reasons.get("invalid_json", 0) + 1
            continue
        valid_items.append((sid, ob))

    outbound_by_id = {sid: ob for sid, ob in valid_items}
    xray_bin = resolve_xray_binary()
    sem = asyncio.Semaphore(80)

    passed_map: dict[str, int] = {}
    retry_items: list[tuple[str, dict[str, Any], str]] = []

    with tempfile.TemporaryDirectory(prefix="nullgate_ru_audit_") as tmp_str:
        tmp_dir = Path(tmp_str)
        for b_idx, start in enumerate(range(0, len(valid_items), AUDIT_BATCH_SIZE)):
            chunk = valid_items[start : start + AUDIT_BATCH_SIZE]
            res = await _verify_ru_batch(xray_bin, chunk, tmp_dir, b_idx, sem)
            for sid, ok, ping_ms, reason in res:
                if ok:
                    passed_map[sid] = ping_ms
                else:
                    retry_items.append((sid, outbound_by_id[sid], reason))

        # Anti-jitter retry: test Round-1 failures ONCE more after 2.0s before pruning
        rescued = 0
        if retry_items:
            await asyncio.sleep(2.0)
            retry_chunk = [(sid, ob) for sid, ob, _ in retry_items]
            for r_idx, start in enumerate(range(0, len(retry_chunk), AUDIT_BATCH_SIZE)):
                sub = retry_chunk[start : start + AUDIT_BATCH_SIZE]
                r_res = await _verify_ru_batch(xray_bin, sub, tmp_dir, 900 + r_idx, sem)
                for sid, ok, ping_ms, reason in r_res:
                    if ok:
                        passed_map[sid] = ping_ms
                        rescued += 1
                    else:
                        dead_ids.append(sid)
                        reasons[reason] = reasons.get(reason, 0) + 1

    print(
        f"[RU-AUDIT] Live RU Xray Result: {len(passed_map)}/{len(servers)} PASSED "
        f"(rescued={rescued}), {len(dead_ids)} FAILED ({reasons}) [{time.perf_counter() - t0:.1f}s]"
    )

    # Safety fuse: if EVERY single server failed in Russia, assume transient runner outage & abort!
    if len(passed_map) == 0 and len(servers) >= 5:
        print("[RU-AUDIT] Safety fuse triggered (0 passed out of >=5) -> skipping D1 prune.")
        return 0

    if dry_run:
        print("[RU-AUDIT] Dry-run complete.")
        return 0

    # Use our freshly RU-verified passing servers as guaranteed-working tunnels for the POST back to D1!
    fresh_tunnels = [
        outbound_by_id[sid]
        for sid, _ in sorted(passed_map.items(), key=lambda kv: kv[1])[:6]
        if sid in outbound_by_id
    ] + tunnels

    ru_xray_ok = [{"id": sid, "ping_ms": pms} for sid, pms in passed_map.items()]
    p_status, p_data, p_via = await _api_request_with_tunnel(
        "POST",
        f"{base_url}/api/internal/prune-servers",
        headers,
        fresh_tunnels,
        json_body={
            "dead_ids": dead_ids,
            "ru_xray_ok": ru_xray_ok,
        },
    )
    print(
        f"[RU-AUDIT] D1 Sync ({p_via}, HTTP {p_status}): "
        f"{json.dumps(p_data) if p_data else 'failed'} [{time.perf_counter() - t0:.1f}s]"
    )
    return 0 if p_status == 200 else 1


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="NULLGATE Russia-Native Live Xray 26 D1 Auditor")
    p.add_argument(
        "--mirror-dir",
        type=str,
        default="",
        help="Path to local SourceCraft mirror `public/v1` directory for zero-dependency tunnel bootstrap",
    )
    p.add_argument("--dry-run", action="store_true", help="Test without modifying D1")
    return p.parse_args()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    args = parse_args()
    mdir = Path(args.mirror_dir) if args.mirror_dir else None
    raise SystemExit(asyncio.run(audit_d1_from_russia(mirror_dir=mdir, dry_run=args.dry_run)))
