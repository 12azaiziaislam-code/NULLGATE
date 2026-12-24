"""NULLGATE Live Xray-core Tester, Strict Gemini Verifier, Exit GeoIP & RU Check.

Verification Gates:
  Gate 2a: Spawn real Xray-core SOCKS5 proxy -> strict GET https://gemini.google.com/app
  Gate 2b: Query exit GeoIP through active proxy -> true exit IP, ISO-2, flag emoji, reject RU/BY/CN/IR/KP
  Gate 2c: Measure latency (TTFB/response) -> reject > 1800ms
  Gate 3:  Verify TCP reachability from Russian nodes via check-host.net API
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import aiohttp
from aiohttp_socks import ProxyConnector

from injector import build_test_config
from parser import ParsedNode

ENGINE_DIR = Path(__file__).resolve().parent

BLOCKED_EXIT_COUNTRIES = {"RU", "BY", "CN", "IR", "KP"}
MAX_LATENCY_MS = 1800
GEMINI_URL = "https://gemini.google.com/app"
GEMINI_TIMEOUT_S = 8.0
GEOIP_TIMEOUT_S = 6.0

DESKTOP_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/134.0.0.0 Safari/537.36"
)

GEMINI_BLOCK_URL_TOKENS = (
    "unavailable",
    "unsupported",
    "sorry/index",
)

GEMINI_BLOCK_BODY_TOKENS = (
    "isn't supported in your country",
    "isn't currently supported in your country",
    "not supported in your country",
    "g-recaptcha",
    "unusual traffic",
    "detected unusual traffic",
    "sorry/index",
)

# Comprehensive ISO 3166-1 alpha-2 country names
COUNTRY_NAMES: dict[str, str] = {
    "AD": "Andorra", "AE": "United Arab Emirates", "AF": "Afghanistan", "AG": "Antigua and Barbuda",
    "AL": "Albania", "AM": "Armenia", "AO": "Angola", "AR": "Argentina", "AT": "Austria",
    "AU": "Australia", "AZ": "Azerbaijan", "BA": "Bosnia and Herzegovina", "BB": "Barbados",
    "BD": "Bangladesh", "BE": "Belgium", "BF": "Burkina Faso", "BG": "Bulgaria", "BH": "Bahrain",
    "BN": "Brunei", "BO": "Bolivia", "BR": "Brazil", "BS": "Bahamas", "BT": "Bhutan",
    "BW": "Botswana", "BY": "Belarus", "BZ": "Belize", "CA": "Canada", "CH": "Switzerland",
    "CL": "Chile", "CM": "Cameroon", "CN": "China", "CO": "Colombia", "CR": "Costa Rica",
    "CU": "Cuba", "CY": "Cyprus", "CZ": "Czechia", "DE": "Germany", "DK": "Denmark",
    "DO": "Dominican Republic", "DZ": "Algeria", "EC": "Ecuador", "EE": "Estonia",
    "EG": "Egypt", "ES": "Spain", "ET": "Ethiopia", "FI": "Finland", "FJ": "Fiji",
    "FR": "France", "GB": "United Kingdom", "GE": "Georgia", "GH": "Ghana", "GI": "Gibraltar",
    "GR": "Greece", "GT": "Guatemala", "HK": "Hong Kong", "HN": "Honduras", "HR": "Croatia",
    "HU": "Hungary", "ID": "Indonesia", "IE": "Ireland", "IL": "Israel", "IM": "Isle of Man",
    "IN": "India", "IQ": "Iraq", "IR": "Iran", "IS": "Iceland", "IT": "Italy", "JE": "Jersey",
    "JM": "Jamaica", "JO": "Jordan", "JP": "Japan", "KE": "Kenya", "KG": "Kyrgyzstan",
    "KH": "Cambodia", "KP": "North Korea", "KR": "South Korea", "KW": "Kuwait",
    "KZ": "Kazakhstan", "LA": "Laos", "LB": "Lebanon", "LI": "Liechtenstein", "LK": "Sri Lanka",
    "LT": "Lithuania", "LU": "Luxembourg", "LV": "Latvia", "LY": "Libya", "MA": "Morocco",
    "MC": "Monaco", "MD": "Moldova", "ME": "Montenegro", "MK": "North Macedonia",
    "MM": "Myanmar", "MN": "Mongolia", "MO": "Macao", "MT": "Malta", "MU": "Mauritius",
    "MV": "Maldives", "MX": "Mexico", "MY": "Malaysia", "MZ": "Mozambique", "NA": "Namibia",
    "NG": "Nigeria", "NI": "Nicaragua", "NL": "Netherlands", "NO": "Norway", "NP": "Nepal",
    "NZ": "New Zealand", "OM": "Oman", "PA": "Panama", "PE": "Peru", "PH": "Philippines",
    "PK": "Pakistan", "PL": "Poland", "PR": "Puerto Rico", "PS": "Palestine", "PT": "Portugal",
    "PY": "Paraguay", "QA": "Qatar", "RO": "Romania", "RS": "Serbia", "RU": "Russia",
    "SA": "Saudi Arabia", "SC": "Seychelles", "SE": "Sweden", "SG": "Singapore",
    "SI": "Slovenia", "SK": "Slovakia", "SM": "San Marino", "SN": "Senegal", "SV": "El Salvador",
    "SY": "Syria", "TH": "Thailand", "TJ": "Tajikistan", "TM": "Turkmenistan", "TN": "Tunisia",
    "TR": "Turkey", "TT": "Trinidad and Tobago", "TW": "Taiwan", "TZ": "Tanzania",
    "UA": "Ukraine", "UG": "Uganda", "US": "United States", "UY": "Uruguay",
    "UZ": "Uzbekistan", "VE": "Venezuela", "VN": "Vietnam", "ZA": "South Africa",
}


@dataclass
class VerifiedServer:
    node: ParsedNode
    exit_ip: str
    country_code: str
    country_name: str
    flag: str
    ping_ms: int
    gemini_ping_ms: int = 0
    ru_ping_ms: int = 0
    gemini_verified: int = 1
    ru_verified: int = 0
    ru_nodes_passed: int = 0
    ru_nodes_total: int = 0
    remark: str = ""
    checked_at: int = 0


# Low-latency European, Nordic & Eurasia egress regions preferred for Russian users
EU_PRIORITY_COUNTRIES = {
    "FI", "EE", "LV", "LT", "SE", "NO", "DK", "PL", "DE", "NL",
    "CZ", "AT", "CH", "BE", "LU", "FR", "GB", "IE", "SK", "HU",
    "RO", "BG", "MD", "TR", "GE", "AM", "KZ", "ES", "IT", "PT",
    "HR", "SI", "RS", "GR", "IS", "JP", "SG", "KR", "HK", "TW",
}


def iso_to_flag(country_code: str) -> str:
    """Convert ISO 3166-1 alpha-2 code (e.g., 'SE') to regional indicator flag emoji."""
    cc = country_code.strip().upper()
    if len(cc) != 2 or not cc.isalpha():
        return "🌐"
    return chr(0x1F1E6 + ord(cc[0]) - ord("A")) + chr(0x1F1E6 + ord(cc[1]) - ord("A"))


def resolve_xray_binary() -> str:
    """Locate the local xray binary."""
    env_bin = os.environ.get("XRAY_BIN")
    if env_bin and Path(env_bin).is_file():
        return env_bin

    candidates = [
        ENGINE_DIR / "xray.exe",
        ENGINE_DIR / "xray",
    ]
    for path in candidates:
        if path.is_file():
            return str(path)

    which_bin = shutil.which("xray")
    if which_bin:
        return which_bin

    raise FileNotFoundError(
        "Xray-core binary not found. Place 'xray' (Linux) or 'xray.exe' (Windows) "
        f"in {ENGINE_DIR} or set XRAY_BIN."
    )


async def _wait_for_port(port: int, proc: asyncio.subprocess.Process, timeout_s: float = 2.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        if proc.returncode is not None:
            return False
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection("127.0.0.1", port),
                timeout=0.15,
            )
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass
            return True
        except Exception:
            await asyncio.sleep(0.05)
    return False


async def _check_gemini(session: aiohttp.ClientSession) -> tuple[bool, int, str]:
    """Strict Google Gemini reachability + latency check through active proxy."""
    headers = {
        "User-Agent": DESKTOP_UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
    }
    started = time.perf_counter()
    try:
        async with session.get(
            GEMINI_URL,
            headers=headers,
            allow_redirects=True,
            timeout=aiohttp.ClientTimeout(total=GEMINI_TIMEOUT_S),
        ) as resp:
            ping_ms = int((time.perf_counter() - started) * 1000)
            if ping_ms > MAX_LATENCY_MS:
                return False, ping_ms, f"latency_too_high:{ping_ms}ms"
            if resp.status != 200:
                return False, ping_ms, f"http_{resp.status}"

            final_url = str(resp.url).lower()
            for tok in GEMINI_BLOCK_URL_TOKENS:
                if tok in final_url:
                    return False, ping_ms, f"blocked_url:{tok}"

            # Read up to 160 KB of HTML body for geo-block / captcha detection
            raw_bytes = await resp.content.read(163840)
            body_lower = raw_bytes.decode("utf-8", errors="ignore").lower()
            for tok in GEMINI_BLOCK_BODY_TOKENS:
                if tok in body_lower:
                    return False, ping_ms, f"blocked_body:{tok}"

            return True, ping_ms, "ok"
    except asyncio.TimeoutError:
        return False, MAX_LATENCY_MS + 1, "timeout"
    except Exception as exc:
        return False, MAX_LATENCY_MS + 1, f"error:{type(exc).__name__}"


async def _lookup_exit_geoip(
    session: aiohttp.ClientSession,
) -> tuple[str, str, str] | None:
    """Resolve real exit IP, ISO-2 country code, and English country name via proxy."""
    timeout = aiohttp.ClientTimeout(total=GEOIP_TIMEOUT_S)
    headers = {"User-Agent": DESKTOP_UA, "Accept": "application/json"}

    # 1. Primary: api.country.is
    try:
        async with session.get("https://api.country.is/", headers=headers, timeout=timeout) as resp:
            if resp.status == 200:
                data = await resp.json(content_type=None)
                ip = str(data.get("ip") or "").strip()
                cc = str(data.get("country") or "").strip().upper()
                if ip and len(cc) == 2 and cc.isalpha():
                    return ip, cc, COUNTRY_NAMES.get(cc, cc)
    except Exception:
        pass

    # 2. Fallback 1: ipwho.is
    try:
        async with session.get("https://ipwho.is/", headers=headers, timeout=timeout) as resp:
            if resp.status == 200:
                data = await resp.json(content_type=None)
                if data.get("success", True):
                    ip = str(data.get("ip") or "").strip()
                    cc = str(data.get("country_code") or "").strip().upper()
                    cname = str(data.get("country") or "").strip()
                    if ip and len(cc) == 2 and cc.isalpha():
                        return ip, cc, COUNTRY_NAMES.get(cc, cname or cc)
    except Exception:
        pass

    # 3. Fallback 2: ipinfo.io/json
    try:
        async with session.get("https://ipinfo.io/json", headers=headers, timeout=timeout) as resp:
            if resp.status == 200:
                data = await resp.json(content_type=None)
                ip = str(data.get("ip") or "").strip()
                cc = str(data.get("country") or "").strip().upper()
                if ip and len(cc) == 2 and cc.isalpha():
                    return ip, cc, COUNTRY_NAMES.get(cc, cc)
    except Exception:
        pass

    return None


async def _test_single_node(
    xray_bin: str,
    node: ParsedNode,
    socks_port: int,
    tmp_dir: Path,
) -> tuple[VerifiedServer | None, str]:
    """Run Gate 2 (Xray spawn + Gemini + Exit GeoIP + Latency) on a single candidate."""
    cfg_path = tmp_dir / f"test_{socks_port}.json"
    cfg_path.write_text(json.dumps(build_test_config(node, socks_port)), encoding="utf-8")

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

        ready = await _wait_for_port(socks_port, proc, timeout_s=2.0)
        if not ready:
            return None, "xray_boot_failed"

        connector = ProxyConnector.from_url(
            f"socks5://127.0.0.1:{socks_port}",
            rdns=True,
        )
        # Google Gemini sends large (>8KB) Content-Security-Policy headers;
        # raise aiohttp's header limits to 64KB so valid 200 responses are never rejected.
        async with aiohttp.ClientSession(
            connector=connector,
            max_line_size=65536,
            max_field_size=65536,
        ) as session:
            ok_gemini, ping_ms, reason = await _check_gemini(session)
            if not ok_gemini:
                return None, f"gemini_{reason}"

            geo = await _lookup_exit_geoip(session)
            if geo is None:
                return None, "geoip_failed"

            exit_ip, cc, country_name = geo
            if cc in BLOCKED_EXIT_COUNTRIES:
                return None, f"blocked_exit_country:{cc}"

            return (
                VerifiedServer(
                    node=node,
                    exit_ip=exit_ip,
                    country_code=cc,
                    country_name=country_name,
                    flag=iso_to_flag(cc),
                    ping_ms=ping_ms,
                    gemini_verified=1,
                    ru_verified=0,
                    checked_at=int(time.time()),
                ),
                "ok",
            )
    except Exception as exc:
        return None, f"worker_err:{type(exc).__name__}"
    finally:
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                await asyncio.wait_for(proc.wait(), timeout=0.6)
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


async def tcp_prefilter(
    candidates: list[ParsedNode],
    *,
    concurrency: int = 140,
    timeout_s: float = 1.8,
    max_alive: int = 1400,
) -> tuple[list[ParsedNode], dict[str, Any]]:
    """Fast async TCP reachability pre-filter to drop dead IPs before spawning Xray-core.

    Preserves round-robin source diversity instead of sorting strictly by Azure-US TCP RTT,
    preventing US servers from crowding out low-latency European/Nordic nodes for Russia.
    """
    sem = asyncio.Semaphore(concurrency)
    alive: list[tuple[int, float, ParsedNode]] = []
    stop_event = asyncio.Event()
    lock = asyncio.Lock()
    probed = 0

    async def probe(idx: int, node: ParsedNode) -> None:
        nonlocal probed
        if stop_event.is_set():
            return
        async with sem:
            if stop_event.is_set():
                return
            started = time.perf_counter()
            ok = False
            try:
                _, writer = await asyncio.wait_for(
                    asyncio.open_connection(node.address.strip("[]"), node.port),
                    timeout=timeout_s,
                )
                ok = True
                writer.close()
                try:
                    await writer.wait_closed()
                except Exception:
                    pass
            except Exception:
                ok = False
            elapsed_ms = (time.perf_counter() - started) * 1000.0

            async with lock:
                probed += 1
                if ok:
                    alive.append((idx, elapsed_ms, node))
                    if len(alive) >= max_alive:
                        stop_event.set()

    await asyncio.gather(*(probe(i, n) for i, n in enumerate(candidates)))
    # Preserve tier & REALITY priority + source-interleaved order (bucketed RTT avoids US-runner bias)
    alive.sort(key=lambda item: (item[2].priority_score[:2], 0 if item[1] < 320 else 1, item[0]))
    ordered = [node for _, _, node in alive]
    return ordered, {"tcp_probed": probed, "tcp_alive": len(ordered)}


async def run_gemini_pool(
    candidates: list[ParsedNode],
    *,
    concurrency: int = 28,
    base_port: int = 20000,
    target_verified: int = 170,
    max_per_country: int = 32,
) -> tuple[list[VerifiedServer], dict[str, Any]]:
    """Run async Xray-core worker pool with per-country diversity balancing."""
    xray_bin = resolve_xray_binary()
    worker_count = max(1, min(concurrency, len(candidates) or 1))

    queue: asyncio.Queue[ParsedNode | None] = asyncio.Queue()
    for node in candidates:
        queue.put_nowait(node)

    seen_exit_ips: dict[str, VerifiedServer] = {}
    country_counts: dict[str, int] = {}
    tested_count = 0
    failure_reasons: dict[str, int] = {}
    stop_event = asyncio.Event()
    lock = asyncio.Lock()

    with tempfile.TemporaryDirectory(prefix="nullgate_xray_") as tmp_str:
        tmp_dir = Path(tmp_str)

        async def worker(worker_idx: int) -> None:
            nonlocal tested_count
            socks_port = base_port + worker_idx
            while not stop_event.is_set():
                try:
                    node = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                if node is None:
                    return

                res, reason = await _test_single_node(xray_bin, node, socks_port, tmp_dir)

                async with lock:
                    tested_count += 1
                    if res is not None:
                        res.gemini_ping_ms = res.ping_ms
                        existing = seen_exit_ips.get(res.exit_ip)
                        if existing is not None:
                            if res.ping_ms < existing.ping_ms:
                                seen_exit_ips[res.exit_ip] = res
                        else:
                            cc = res.country_code
                            if country_counts.get(cc, 0) < max_per_country:
                                seen_exit_ips[res.exit_ip] = res
                                country_counts[cc] = country_counts.get(cc, 0) + 1
                            else:
                                # Replace slowest node in this country if the new one is faster
                                slowest = max(
                                    (s for s in seen_exit_ips.values() if s.country_code == cc),
                                    key=lambda s: s.ping_ms,
                                )
                                if res.ping_ms < slowest.ping_ms:
                                    del seen_exit_ips[slowest.exit_ip]
                                    seen_exit_ips[res.exit_ip] = res

                        if len(seen_exit_ips) >= target_verified:
                            stop_event.set()
                    else:
                        failure_reasons[reason] = failure_reasons.get(reason, 0) + 1

        workers = [asyncio.create_task(worker(i)) for i in range(worker_count)]
        await asyncio.gather(*workers)

    verified = sorted(seen_exit_ips.values(), key=lambda s: s.ping_ms)
    stats = {
        "tested": tested_count,
        "gemini_verified": len(verified),
        "countries_found": len(country_counts),
        "failure_breakdown": dict(
            sorted(failure_reasons.items(), key=lambda kv: kv[1], reverse=True)[:10]
        ),
    }
    return verified, stats


async def _fetch_ru_check_nodes(session: aiohttp.ClientSession) -> list[str]:
    """Dynamically fetch active ru* nodes from check-host.net."""
    fallback = [
        "ru1.node.check-host.net",
        "ru2.node.check-host.net",
        "ru3.node.check-host.net",
    ]
    try:
        async with session.get(
            "https://check-host.net/nodes/hosts",
            headers={"Accept": "application/json", "User-Agent": DESKTOP_UA},
            timeout=aiohttp.ClientTimeout(total=10.0),
        ) as resp:
            if resp.status != 200:
                return fallback
            data = await resp.json(content_type=None)
            nodes_map = data.get("nodes") or {}
            ru_nodes = sorted(
                node_name
                for node_name in nodes_map.keys()
                if isinstance(node_name, str) and node_name.lower().startswith("ru")
            )
            return ru_nodes[:4] if ru_nodes else fallback
    except Exception:
        return fallback


def _format_check_host_target(address: str, port: int) -> str:
    addr = address.strip("[]")
    if ":" in addr:
        return f"[{addr}]:{port}"
    return f"{addr}:{port}"


def _evaluate_check_tcp_result(
    result_payload: dict[str, Any],
    ru_nodes: list[str],
) -> tuple[int, int, bool, int]:
    """Return (passed_count, total_nodes, has_pending, best_ru_ping_ms)."""
    passed = 0
    pending = False
    times_ms: list[int] = []
    for node_name in ru_nodes:
        val = result_payload.get(node_name)
        if val is None:
            pending = True
            continue
        if isinstance(val, list):
            for entry in val:
                if isinstance(entry, dict) and "time" in entry and not entry.get("error"):
                    passed += 1
                    try:
                        t_ms = max(1, int(round(float(entry["time"]) * 1000.0)))
                        times_ms.append(t_ms)
                    except (TypeError, ValueError):
                        pass
                    break
    best_ru_ms = min(times_ms) if times_ms else 0
    return passed, len(ru_nodes), pending, best_ru_ms


def _select_diverse_shortlist(
    candidates: list[VerifiedServer],
    top_n: int,
) -> list[VerifiedServer]:
    """Select up to top_n candidates balanced round-robin across countries (EU/Nordic first)."""
    by_country: dict[str, list[VerifiedServer]] = {}
    for srv in candidates:
        by_country.setdefault(srv.country_code, []).append(srv)

    for grp in by_country.values():
        grp.sort(key=lambda s: s.ping_ms)

    # Order countries: EU/Nordic/Eurasia low-ping-to-Russia regions first, then fastest rest
    ordered_ccs = sorted(
        by_country.keys(),
        key=lambda cc: (0 if cc in EU_PRIORITY_COUNTRIES else 1, by_country[cc][0].ping_ms),
    )

    shortlist: list[VerifiedServer] = []
    idx = 0
    while len(shortlist) < top_n:
        added_any = False
        for cc in ordered_ccs:
            grp = by_country[cc]
            if idx < len(grp):
                shortlist.append(grp[idx])
                added_any = True
                if len(shortlist) >= top_n:
                    break
        if not added_any:
            break
        idx += 1
    return shortlist


async def verify_russia_reachability(
    candidates: list[VerifiedServer],
    *,
    top_n: int = 130,
    max_final: int = 85,
    max_per_country: int = 18,
    submit_delay_s: float = 1.35,
) -> tuple[list[VerifiedServer], dict[str, Any]]:
    """Gate 3: Verify TCP reachability & real Russia RTT via check-host.net API."""
    shortlist = _select_diverse_shortlist(candidates, top_n)
    if not shortlist:
        return [], {"ru_checked": 0, "ru_verified": 0, "ru_nodes_used": []}

    headers = {"Accept": "application/json", "User-Agent": DESKTOP_UA}
    submitted: list[tuple[VerifiedServer, str, float]] = []
    submit_errors = 0

    async with aiohttp.ClientSession() as session:
        ru_nodes = await _fetch_ru_check_nodes(session)

        for idx, srv in enumerate(shortlist):
            if idx > 0:
                await asyncio.sleep(submit_delay_s)

            target = _format_check_host_target(srv.node.address, srv.node.port)
            params: list[tuple[str, str]] = [("host", target)]
            for rn in ru_nodes:
                params.append(("node", rn))
            url = f"https://check-host.net/check-tcp?{urlencode(params)}"

            req_id = ""
            for attempt in range(4):
                try:
                    async with session.get(
                        url,
                        headers=headers,
                        timeout=aiohttp.ClientTimeout(total=12.0),
                    ) as resp:
                        if resp.status in (429, 500, 502, 503, 504):
                            await asyncio.sleep(3.5 * (attempt + 1))
                            continue
                        if resp.status != 200:
                            break
                        data = await resp.json(content_type=None)
                        if data.get("ok") == 1 and data.get("request_id"):
                            req_id = str(data["request_id"])
                            break
                except Exception:
                    await asyncio.sleep(1.0)

            if req_id:
                submitted.append((srv, req_id, time.monotonic()))
            else:
                submit_errors += 1

        poll_sem = asyncio.Semaphore(8)

        async def poll_one(
            srv: VerifiedServer,
            req_id: str,
            submitted_at: float,
        ) -> VerifiedServer | None:
            elapsed = time.monotonic() - submitted_at
            if elapsed < 3.5:
                await asyncio.sleep(3.5 - elapsed)

            passed = 0
            total = len(ru_nodes)
            best_ru_ms = 0
            async with poll_sem:
                for poll_attempt in range(2):
                    try:
                        async with session.get(
                            f"https://check-host.net/check-result/{req_id}",
                            headers=headers,
                            timeout=aiohttp.ClientTimeout(total=10.0),
                        ) as resp:
                            if resp.status != 200:
                                break
                            data = await resp.json(content_type=None)
                            if isinstance(data, dict):
                                passed, total, pending, best_ru_ms = _evaluate_check_tcp_result(
                                    data, ru_nodes
                                )
                                if passed > 0 or not pending:
                                    break
                    except Exception:
                        pass
                    if poll_attempt == 0:
                        await asyncio.sleep(2.0)

            srv.ru_nodes_passed = passed
            srv.ru_nodes_total = total
            if passed >= 1:
                srv.ru_verified = 1
                srv.ru_ping_ms = best_ru_ms
                # Use real Russia TCP RTT measured from RU ISP nodes when valid
                if best_ru_ms > 0:
                    srv.ping_ms = best_ru_ms
                srv.checked_at = int(time.time())
                return srv
            return None

        polled = await asyncio.gather(
            *(poll_one(srv, req_id, ts) for srv, req_id, ts in submitted)
        )
        ru_verified_list = [s for s in polled if s is not None]

    # Sort by real Russia ping ascending, deduplicate, and balance per country
    ru_verified_list.sort(key=lambda s: (s.ping_ms, -s.ru_nodes_passed))
    deduped: list[VerifiedServer] = []
    seen_keys: set[str] = set()
    per_country_kept: dict[str, int] = {}
    overflow: list[VerifiedServer] = []

    for srv in ru_verified_list:
        key = srv.exit_ip or f"{srv.node.address}:{srv.node.port}"
        if key in seen_keys:
            continue
        seen_keys.add(key)
        cc = srv.country_code
        if per_country_kept.get(cc, 0) < max_per_country:
            deduped.append(srv)
            per_country_kept[cc] = per_country_kept.get(cc, 0) + 1
            if len(deduped) >= max_final:
                break
        else:
            overflow.append(srv)

    # If we still have room below max_final, fill remaining slots with fastest overflow nodes
    for srv in overflow:
        if len(deduped) >= max_final:
            break
        deduped.append(srv)

    deduped.sort(key=lambda s: (s.ping_ms, -s.ru_nodes_passed))

    # Number cleanly per country: e.g. "🇫🇮 Finland", "🇫🇮 Finland #2", "🇩🇪 Germany"
    country_counts: dict[str, int] = {}
    for srv in deduped:
        cnt = country_counts.get(srv.country_code, 0) + 1
        country_counts[srv.country_code] = cnt
        if cnt == 1:
            srv.remark = f"{srv.flag} {srv.country_name}"
        else:
            srv.remark = f"{srv.flag} {srv.country_name} #{cnt}"

    stats = {
        "ru_nodes_used": ru_nodes,
        "ru_checked": len(shortlist),
        "ru_submitted": len(submitted),
        "ru_submit_errors": submit_errors,
        "ru_verified": len(deduped),
    }
    return deduped, stats
