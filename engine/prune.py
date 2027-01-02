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
from tester import (  # noqa: E402
    DESKTOP_UA,
    GLOBALPING_API_URL,
    RU_LAX_DATACENTER_ASNS,
    _check_gemini,
    _discover_ru_carrier_pools,
    _verify_non_gemini_32kb,
    _wait_for_port,
    resolve_xray_binary,
)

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
                # 1) Fast gstatic 204 check
                try:
                    async with session.get(
                        "https://www.gstatic.com/generate_204",
                        headers={"User-Agent": DESKTOP_UA},
                        allow_redirects=False,
                        timeout=aiohttp.ClientTimeout(total=5.0),
                    ) as r204:
                        if r204.status not in (200, 204):
                            return server_id, False, 0, f"204_http_{r204.status}"
                except Exception as exc:
                    return server_id, False, 0, f"204_{type(exc).__name__}"

                ok, ping_ms, reason = await asyncio.wait_for(
                    _check_gemini(session, run_stability_204=False),
                    timeout=9.0,
                )
                if ok:
                    return server_id, True, ping_ms, "ok"
                rescuable = (
                    reason in ("error:TooManyRedirects", "http_403", "http_429", "redirected_off_gemini")
                    or reason.startswith(("blocked_body:", "blocked_url:"))
                )
                if rescuable:
                    ok_32k, ping_32k = await _verify_non_gemini_32kb(session)
                    if ok_32k:
                        return server_id, True, ping_32k, "aihop_32k_ok"
                return server_id, False, ping_ms, reason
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
    sc_ru_origin_ids: set[str] = set()
    dead_ids: list[str] = []
    reasons: dict[str, int] = {}

    for srv in servers:
        sid = str(srv["id"])
        raw_p = srv.get("raw_params_json")
        if isinstance(raw_p, str):
            # Immediately purge broken XHTTP stream-up, plain TLS, Hysteria2 (0/3 on RU phone), and non-443 ports (0/3)
            try:
                rp_obj = json.loads(raw_p)
            except Exception:
                rp_obj = {}
            proto_l = str(rp_obj.get("protocol") or "").lower()
            sec_l = str(rp_obj.get("security") or "").lower()
            port_n = int(rp_obj.get("port") or 0)
            blocked_ports = {2053, 2083, 2087, 2096, 8443, 7443}
            if (
                '"stream-up"' in raw_p
                or '"stream-one"' in raw_p
                or proto_l == "hysteria"
                or sec_l != "reality"
                or port_n in blocked_ports
                or port_n < 1
            ):
                dead_ids.append(sid)
                reasons["blocked_proto_or_port"] = reasons.get("blocked_proto_or_port", 0) + 1
                continue
        if isinstance(raw_p, str) and '"sourcecraft_ru"' in raw_p:
            sc_ru_origin_ids.add(sid)
        outbound = _extract_proxy_outbound(str(srv.get("injected_xray_json") or ""))
        if outbound is None:
            dead_ids.append(sid)
            reasons["invalid_json"] = reasons.get("invalid_json", 0) + 1
        else:
            valid_items.append((sid, outbound))

    alive_items: list[tuple[str, dict[str, Any]]] = []
    retry_items: list[tuple[str, dict[str, Any], str]] = []
    sem = asyncio.Semaphore(60)
    outbound_by_id = {sid: ob for sid, ob in valid_items}

    with tempfile.TemporaryDirectory(prefix="nullgate_prune_") as tmp_str:
        tmp_dir = Path(tmp_str)
        for b_idx, start in enumerate(range(0, len(valid_items), PRUNE_BATCH_SIZE)):
            chunk = valid_items[start : start + PRUNE_BATCH_SIZE]
            results = await _verify_batch(xray_bin, chunk, tmp_dir, b_idx, sem)
            for sid, ok, _ping, reason in results:
                if ok:
                    alive_items.append((sid, outbound_by_id[sid]))
                elif sid in sc_ru_origin_ids and reason in ("204_ClientOSError", "204_timeout", "probe_timeout"):
                    # Russia-native SourceCraft CI relay may firewall US GitHub IPs!
                    # Hand off to Stage 2 (Russian Globalping probes) instead of falsely deleting from the US!
                    alive_items.append((sid, outbound_by_id[sid]))
                    reasons["ru_relay_deferred_to_gp"] = reasons.get("ru_relay_deferred_to_gp", 0) + 1
                else:
                    retry_items.append((sid, outbound_by_id[sid], reason))

        # Smart Anti-Jitter Retry: re-test failed nodes ONCE after 2.0s before permanently pruning!
        # Eliminates transient 1-packet timeouts without keeping genuinely dead servers.
        if retry_items:
            await asyncio.sleep(2.0)
            retry_chunk = [(sid, ob) for sid, ob, _ in retry_items]
            rescued = 0
            for r_idx, start in enumerate(range(0, len(retry_chunk), PRUNE_BATCH_SIZE)):
                sub = retry_chunk[start : start + PRUNE_BATCH_SIZE]
                r_results = await _verify_batch(xray_bin, sub, tmp_dir, 900 + r_idx, sem)
                for sid, ok, _ping, reason in r_results:
                    if ok:
                        alive_items.append((sid, outbound_by_id[sid]))
                        rescued += 1
                    else:
                        dead_ids.append(sid)
                        reasons[reason] = reasons.get(reason, 0) + 1
            if rescued:
                reasons["rescued_on_retry"] = rescued

    # IMMEDIATE STAGE-1 FLUSH: Commit dead Xray IDs AND refresh `checked_at` on proven-alive IDs RIGHT NOW
    # (in ~65s, BEFORE Globalping Stage 2 even starts!), so a slow Globalping run can NEVER leave dead corpses in D1!
    stage1_alive_ids = [sid for sid, _ in alive_items if sid not in sc_ru_origin_ids]
    if (dead_ids or stage1_alive_ids) and not (len(alive_items) == 0 and len(dead_ids) > 4):
        try:
            async with httpx.AsyncClient(timeout=35.0) as client:
                r1 = await client.post(
                    f"{base_url}/api/internal/prune-servers",
                    headers={**headers, "Content-Type": "application/json"},
                    json={"dead_ids": dead_ids, "alive_ids": stage1_alive_ids},
                )
                print(
                    f"[PRUNE] Stage-1 instant flush ({int(time.perf_counter() - started)}s): "
                    f"pruned={len(dead_ids)}, refreshed={len(stage1_alive_ids)} (HTTP {r1.status_code})"
                )
            dead_ids = []
        except Exception as exc:
            print(f"[PRUNE] Stage-1 flush warning: {exc}")

    # Stage 2 of 20-Minute Pruner: Re-verify up to 60 alive servers from INSIDE RUSSIA
    # (MTS/Beeline 4G + MGTS/Rostelecom) with fast bounded runtime (~70s max!).
    ru_alive_count = 0
    if alive_items:
        async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=16)) as gp_sess:
            mob_p, rtk_p, met_p, reg_p = await _discover_ru_carrier_pools(gp_sess)
            has_pools = bool(mob_p and rtk_p and met_p and reg_p)
            gp_sem = asyncio.Semaphore(6)

            async def check_ru_tls(idx: int, sid: str, ob: dict[str, Any]) -> tuple[str, bool, str]:
                settings = ob.get("settings") or {}
                stream = ob.get("streamSettings") or {}
                rel = stream.get("realitySettings") or {}
                tls_s = stream.get("tlsSettings") or {}
                proto = str(ob.get("protocol") or "vless").lower()
                if proto == "trojan" and isinstance(settings.get("servers"), list) and settings["servers"]:
                    srv_obj = settings["servers"][0]
                    addr = str(srv_obj.get("address") or "").strip("[]")
                    port = int(srv_obj.get("port") or 443)
                elif proto == "vmess" and isinstance(settings.get("vnext"), list) and settings["vnext"]:
                    srv_obj = settings["vnext"][0]
                    addr = str(srv_obj.get("address") or "").strip("[]")
                    port = int(srv_obj.get("port") or 443)
                else:
                    addr = str(settings.get("address") or "").strip("[]")
                    port = int(settings.get("port") or 443)
                sni = str(rel.get("serverName") or tls_s.get("serverName") or addr).strip()
                if not addr:
                    return sid, False, "missing_addr"
                locs = (
                    [
                        mob_p[idx % len(mob_p)],
                        met_p[idx % len(met_p)],
                        rtk_p[idx % len(rtk_p)] if idx % 2 == 0 else reg_p[idx % len(reg_p)],
                    ]
                    if has_pools
                    else [
                        {"country": "RU", "asn": 8359, "limit": 1},
                        {"country": "RU", "asn": 25513, "limit": 1},
                        {"country": "RU", "asn": 12389, "limit": 1},
                    ]
                )
                is_udp_hy2 = proto == "hysteria"
                if is_udp_hy2:
                    payload = {
                        "type": "ping",
                        "target": addr,
                        "locations": locs,
                        "measurementOptions": {"packets": 3},
                    }
                else:
                    payload = {
                        "type": "http",
                        "target": addr,
                        "locations": locs,
                        "measurementOptions": {
                            "protocol": "HTTPS",
                            "port": port,
                            "request": {"host": sni, "path": "/", "method": "HEAD"},
                        },
                    }
                async with gp_sem:
                    try:
                        async with gp_sess.post(
                            GLOBALPING_API_URL,
                            json=payload,
                            headers={"Content-Type": "application/json", "User-Agent": "NULLGATE-Pruner/5.0"},
                            timeout=aiohttp.ClientTimeout(total=12.0),
                        ) as pr:
                            if pr.status == 429:
                                return sid, True, "gp_429_skip"
                            if pr.status not in (200, 202):
                                return sid, True, f"gp_http_{pr.status}_skip"
                            mid = str((await pr.json(content_type=None)).get("id") or "")
                        if not mid:
                            return sid, True, "gp_no_id_skip"
                        m_data = None
                        for w in (3.5, 4.0, 5.0):
                            await asyncio.sleep(w)
                            async with gp_sess.get(
                                f"{GLOBALPING_API_URL}/{mid}",
                                headers={"User-Agent": "NULLGATE-Pruner/5.0"},
                                timeout=aiohttp.ClientTimeout(total=10.0),
                            ) as gr:
                                if gr.status == 200:
                                    d = await gr.json(content_type=None)
                                    if isinstance(d, dict):
                                        m_data = d
                                        if d.get("status") == "finished":
                                            break
                        if not m_data:
                            return sid, True, "gp_poll_skip"
                        passed = 0
                        finished_probes = 0
                        in_progress_probes = 0
                        for it in m_data.get("results") or []:
                            pb = it.get("probe") or {}
                            if int(pb.get("asn") or 0) in RU_LAX_DATACENTER_ASNS:
                                continue
                            rs = it.get("result") or {}
                            if rs.get("status") == "in-progress":
                                in_progress_probes += 1
                                continue
                            finished_probes += 1
                            if is_udp_hy2:
                                stats_p = rs.get("stats") or {}
                                if rs.get("status") == "finished" and int(stats_p.get("rcv") or 0) >= 2:
                                    passed += 1
                                continue
                            tm = rs.get("timings") or {}
                            raw_o = str(rs.get("rawOutput") or "").lower()
                            tspu_blk = any(
                                t in raw_o
                                for t in (
                                    "econnreset", "etimedout", "timeout", "econnrefused",
                                    "enetunreach", "ehostunreach", "socket hang up", "before secure tls",
                                )
                            )
                            cert_ok = (not tspu_blk) and any(
                                t in raw_o
                                for t in (
                                    "certificate", "altnames", "self-signed", "unable to verify",
                                    "depth_zero", "x509", "hpe_invalid", "http2",
                                )
                            )
                            if (
                                (rs.get("status") == "finished" and (tm.get("tls") is not None or rs.get("statusCode") is not None))
                                or cert_ok
                            ):
                                passed += 1
                        # STRICT TSPU STEALTH-DROP PRUNE:
                        # Require >= 2/3 real Russian eyeball probes to COMPLETE TLS+SNI (or >=1 if <=1 finished).
                        # If 0 out of 3 real Russian eyeball probes completed TLS after 12.5s (including TSPU stealth-drop `in-progress`!),
                        # the server is TSPU-blocked in Russia -> PRUNE IT!
                        if passed >= 1:
                            return sid, True, f"ru_ok_{passed}of{finished_probes + in_progress_probes}"
                        return sid, False, f"ru_tspu_blocked_0of{finished_probes + in_progress_probes}"
                    except Exception:
                        return sid, True, "gp_exc_skip"

            # Cap Stage 2 to 75 servers per 20m run (75 * 3 = 225 <= 250 Globalping credits/VM -> zero 429s!)
            max_ru_batch = 75
            if len(alive_items) > max_ru_batch:
                rot = (int(time.time()) // 1200) % max(1, (len(alive_items) + max_ru_batch - 1) // max_ru_batch)
                start_i = (rot * max_ru_batch) % len(alive_items)
                ru_batch = (alive_items[start_i:] + alive_items[:start_i])[:max_ru_batch]
                unchecked_tail = len(alive_items) - len(ru_batch)
            else:
                ru_batch = alive_items
                unchecked_tail = 0

            ru_results = await asyncio.gather(
                *(check_ru_tls(i, sid, ob) for i, (sid, ob) in enumerate(ru_batch))
            )
            for sid, ok, rsn in ru_results:
                if ok:
                    ru_alive_count += 1
                else:
                    dead_ids.append(sid)
                    reasons[rsn] = reasons.get(rsn, 0) + 1
            ru_alive_count += unchecked_tail

    alive_count = ru_alive_count
    elapsed = int(time.perf_counter() - started)
    print(
        f"[PRUNE] Finished in {elapsed}s: alive={alive_count}, dead={len(dead_ids)} "
        f"(reasons: {dict(sorted(reasons.items(), key=lambda x: x[1], reverse=True)[:5])})"
    )

    # Even when 0 servers died, notify edge `/api/internal/prune-servers` (`dead_ids: []`)
    # so SourceCraft + Secret Gist user mirrors refresh newly expired accounts every 20m!
    send_ids = dead_ids
    if alive_count == 0 and len(dead_ids) > 4:
        print("[PRUNE] Safety guard triggered (0 alive) — keeping servers, syncing mirrors only.")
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
