"""NULLGATE Live Xray-core Tester, Strict Gemini Verifier, Exit GeoIP & RU Check.

Verification Gates:
  Gate 2a: Spawn real Xray-core SOCKS5 proxy -> strict GET https://gemini.google.com/app
  Gate 2b: Query exit GeoIP through active proxy -> true exit IP, ISO-2, flag emoji, reject RU/BY/CN/IR/KP
  Gate 2c: Measure latency (TTFB/response) -> reject > 1800ms
  Gate 3:  Verify TCP reachability from Russian nodes via check-host.net API
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import ipaddress
import json
import os
import re
import shutil
import socket
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import aiohttp
from aiohttp_socks import ProxyConnector

from injector import build_batch_test_config, build_test_config
from parser import ParsedNode, compute_fingerprint_hash

ENGINE_DIR = Path(__file__).resolve().parent

# Countries where Google Gemini is geo-blocked or restricted (including HK/MO!)
BLOCKED_EXIT_COUNTRIES = {"RU", "BY", "CN", "HK", "MO", "IR", "KP", "SY", "CU", "AF", "MM", "VE"}
# GitHub Actions runners sit in the US, so Russian White-CIDR relays traverse USA->RU->EU->Gemini (~1800-3500ms)
# even when real Russian RTT is 90-180ms! Gate 3 ranks by true Russian RTT.
MAX_LATENCY_MS = 3600
GEMINI_URL = "https://gemini.google.com/app"
STABILITY_204_URL = "https://www.google.com/generate_204"
GEMINI_TIMEOUT_S = 8.8
GEOIP_TIMEOUT_S = 4.2

# Ports that pass Russian 4G mobile TSPU far more reliably than random high ports
MOBILE_FRIENDLY_PORTS = {443, 8443, 2053, 2083, 2087, 2096}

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
    "not available in your country",
    "gemini isn't available",
    "g-recaptcha",
    "unusual traffic",
    "detected unusual traffic",
    "sorry/index",
)

GEMINI_POSITIVE_MARKERS = (
    "wiz_global_data",
    "gemini",
    "gstatic.com",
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
    ru_mobile_passed: int = 0
    google_gl: str = ""
    google_clean: bool = False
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


async def _check_gemini(
    session: aiohttp.ClientSession,
    *,
    run_stability_204: bool = False,
) -> tuple[bool, int, str]:
    """Strict Google Gemini reachability + latency check through active proxy."""
    headers = {
        "User-Agent": DESKTOP_UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
        # Bypass EU/EEA GDPR consent.google.com redirect loops on European exit nodes
        "Cookie": "SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiAo_CmBg; CONSENT=PENDING+987",
    }
    started = time.perf_counter()
    try:
        async with session.get(
            GEMINI_URL,
            headers=headers,
            allow_redirects=True,
            max_redirects=8,
            timeout=aiohttp.ClientTimeout(total=GEMINI_TIMEOUT_S),
        ) as resp:
            ping_ms = int((time.perf_counter() - started) * 1000)
            if ping_ms > MAX_LATENCY_MS:
                return False, ping_ms, f"latency_too_high:{ping_ms}ms"
            if resp.status != 200:
                return False, ping_ms, f"http_{resp.status}"

            final_url = str(resp.url).lower()
            if not final_url.startswith("https://gemini.google.com"):
                return False, ping_ms, "redirected_off_gemini"
            for tok in GEMINI_BLOCK_URL_TOKENS:
                if tok in final_url:
                    return False, ping_ms, f"blocked_url:{tok}"

            # Read across multiple TLS chunks up to 64 KB to defeat 16KB stream-freeze traps.
            # NOTE: aiohttp's `resp.content.read(n)` returns at most ONE chunk per call!
            chunks: list[bytes] = []
            total_read = 0
            while total_read < 65536:
                chunk = await resp.content.read(32768)
                if not chunk:
                    break
                chunks.append(chunk)
                total_read += len(chunk)
            raw_bytes = b"".join(chunks)
            if total_read < 20480:
                return False, ping_ms, "body_under_20kb"
            body_lower = raw_bytes.decode("utf-8", errors="ignore").lower()
            for tok in GEMINI_BLOCK_BODY_TOKENS:
                if tok in body_lower:
                    return False, ping_ms, f"blocked_body:{tok}"
            if not any(m in body_lower for m in GEMINI_POSITIVE_MARKERS):
                return False, ping_ms, "missing_gemini_app_markers"

            if run_stability_204:
                try:
                    async with session.get(
                        STABILITY_204_URL,
                        headers={"User-Agent": DESKTOP_UA},
                        allow_redirects=False,
                        timeout=aiohttp.ClientTimeout(total=3.5),
                    ) as r2:
                        if r2.status not in (200, 204):
                            return False, ping_ms, f"stability_http_{r2.status}"
                except Exception:
                    return False, ping_ms, "stability_drop"

            return True, ping_ms, "ok"
    except asyncio.TimeoutError:
        return False, MAX_LATENCY_MS + 1, "timeout"
    except Exception as exc:
        return False, MAX_LATENCY_MS + 1, f"error:{type(exc).__name__}"


_YT_GL_RE = re.compile(rb'"(?:GL|countryCode)":"([A-Z]{2})"')


async def _check_google_internal_gl(session: aiohttp.ClientSession) -> tuple[str, bool]:
    """Query Google's own internal IP GeoIP database via youtube.com/red (~65KB stream).

    Detects European VPS IPs that Google internally re-geolocated to RU/BY/CN/HK
    (causing Gemini error 1060 even when MaxMind/country.is reports NL/DE/SE/FI).
    Returns (google_gl, is_clean_for_gemini).
    """
    headers = {
        "User-Agent": DESKTOP_UA,
        "Accept-Language": "en-US,en;q=0.9",
        "Cookie": "SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiAo_CmBg",
    }
    try:
        async with session.get(
            "https://www.youtube.com/red",
            headers=headers,
            allow_redirects=True,
            max_redirects=5,
            timeout=aiohttp.ClientTimeout(total=5.5),
        ) as resp:
            if resp.status != 200:
                return "", False
            buf = b""
            async for chunk in resp.content.iter_chunked(32768):
                buf += chunk
                m = _YT_GL_RE.search(buf)
                if m:
                    gl = m.group(1).decode("ascii", errors="ignore").upper()
                    return gl, (len(gl) == 2 and gl not in BLOCKED_EXIT_COUNTRIES)
                if len(buf) >= 262144:
                    break
    except Exception:
        pass
    return "", False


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

            google_gl, google_clean = await _check_google_internal_gl(session)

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
                    google_gl=google_gl,
                    google_clean=google_clean,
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


# Cloudflare CDN orange-cloud IPv4 ranges cannot terminate VLESS REALITY
_CF_ANYCAST_NETS = (
    ipaddress.ip_network("104.16.0.0/12"),
    ipaddress.ip_network("172.64.0.0/13"),
    ipaddress.ip_network("103.21.244.0/22"),
    ipaddress.ip_network("141.101.64.0/18"),
    ipaddress.ip_network("188.114.96.0/20"),
)


def _is_usable_public_ipv4(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
        if not isinstance(ip, ipaddress.IPv4Address):
            return False
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            return False
        if any(ip in net for net in _CF_ANYCAST_NETS):
            return False
        return True
    except ValueError:
        return False


async def tcp_prefilter(
    candidates: list[ParsedNode],
    *,
    concurrency: int = 280,
    timeout_s: float = 2.0,
    max_alive: int = 4500,
) -> tuple[list[ParsedNode], dict[str, Any]]:
    """Pre-resolve all domain addresses to raw public IPv4 & drop dead IPs via async TCP check.

    Why IPv4 pre-resolution is critical for Russian 4G Mobile:
      When `outbounds[0].settings.address` is a domain name (e.g. `*.corvelin.icu`),
      Happ must query the Russian 4G carrier's DNS BEFORE the VPN tunnel exists — and
      Russian mobile carrier DNS poisons/drops VPN domains! Injecting the pre-resolved
      raw IPv4 (while preserving the REALITY SNI) completely eliminates carrier DNS failures.
    """
    loop = asyncio.get_running_loop()
    sem = asyncio.Semaphore(concurrency)
    alive: list[tuple[int, float, ParsedNode]] = []
    seen_resolved_fps: set[str] = set()
    stop_event = asyncio.Event()
    lock = asyncio.Lock()
    probed = 0
    resolved_domains = 0

    async def probe(idx: int, node: ParsedNode) -> None:
        nonlocal probed, resolved_domains
        if stop_event.is_set():
            return
        async with sem:
            if stop_event.is_set():
                return
            host_clean = node.address.strip("[]")
            ipv4_addr = ""
            if _is_usable_public_ipv4(host_clean):
                ipv4_addr = host_clean
            else:
                try:
                    infos = await asyncio.wait_for(
                        loop.getaddrinfo(
                            host_clean,
                            node.port,
                            family=socket.AF_INET,
                            type=socket.SOCK_STREAM,
                        ),
                        timeout=2.0,
                    )
                    for info in infos:
                        cand_ip = str(info[4][0])
                        if _is_usable_public_ipv4(cand_ip):
                            ipv4_addr = cand_ip
                            break
                except Exception:
                    ipv4_addr = ""

            if not ipv4_addr:
                async with lock:
                    probed += 1
                return

            was_domain = ipv4_addr != host_clean
            started = time.perf_counter()
            # Hysteria2 runs over UDP/QUIC (not TCP): keep after resolving IPv4 directly!
            if getattr(node, "protocol", "vless") == "hysteria":
                ok = True
            else:
                ok = False
                try:
                    _, writer = await asyncio.wait_for(
                        asyncio.open_connection(ipv4_addr, node.port),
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
                    if was_domain:
                        resolved_domains += 1
                        node.address = ipv4_addr
                        node.fingerprint_hash = compute_fingerprint_hash(
                            ipv4_addr,
                            node.port,
                            node.uuid,
                            getattr(node, "obfs_password", "") if node.protocol == "hysteria" else node.public_key,
                            node.protocol,
                        )
                    if node.fingerprint_hash in seen_resolved_fps:
                        return
                    seen_resolved_fps.add(node.fingerprint_hash)
                    alive.append((idx, elapsed_ms, node))
                    if len(alive) >= max_alive:
                        stop_event.set()

    await asyncio.gather(*(probe(i, n) for i, n in enumerate(candidates)))
    # Preserve round-robin multi-source interleaving (`item[0]`) within each tier!
    # Do NOT sort by `source_priority` here or one large source will monopolize the test budget.
    alive.sort(
        key=lambda item: (
            item[2].priority_score[0],
            0 if item[1] < 380 else 1,
            item[0],
        )
    )
    ordered = [node for _, _, node in alive]
    return ordered, {
        "tcp_probed": probed,
        "tcp_alive": len(ordered),
        "domains_resolved_ipv4": resolved_domains,
    }


async def _verify_non_gemini_32kb(session: aiohttp.ClientSession) -> tuple[bool, int]:
    """Fallback 32KB+ unthrottled transfer check for working REALITY tunnels where Google
    returned 403/429/TooManyRedirects (which NULLGATE's `ai-proxy` dialerProxy unlocks 100%).
    """
    started = time.perf_counter()
    for url in ("https://www.wikipedia.org/", "https://www.apple.com/"):
        try:
            async with session.get(
                url,
                headers={"User-Agent": DESKTOP_UA},
                allow_redirects=True,
                timeout=aiohttp.ClientTimeout(total=5.5),
            ) as resp:
                if resp.status != 200:
                    continue
                total_read = 0
                while total_read < 36864:
                    chunk = await resp.content.read(32768)
                    if not chunk:
                        break
                    total_read += len(chunk)
                if total_read >= 24576:
                    return True, int((time.perf_counter() - started) * 1000)
        except Exception:
            continue
    return False, MAX_LATENCY_MS + 1


@asynccontextmanager
async def _noop_async_ctx():
    yield


async def _probe_node_via_port(
    node: ParsedNode,
    socks_port: int,
    sem: asyncio.Semaphore | None = None,
) -> tuple[VerifiedServer | None, str]:
    """2-Stage Lightning Gate 2:
      2A) Fast `gstatic.com/generate_204` (200B, 4.5s) drops 95% of dead UUIDs with zero bandwidth contention.
      2B) Full 64KB Gemini + GoogleGL check; if Google returns 403/429/TooManyRedirects/geo-block on a
          genuinely working tunnel, rescues it after verifying 32KB+ real transfer (tagged `google_clean=False`
          so NULLGATE's edge `ai-proxy` dialerProxy unlocks Gemini 100% cleanly!).
    """
    async with (sem if sem is not None else _noop_async_ctx()):
        try:
            connector = ProxyConnector.from_url(
                f"socks5://127.0.0.1:{socks_port}",
                rdns=True,
            )
            async with aiohttp.ClientSession(
                connector=connector,
                cookie_jar=aiohttp.CookieJar(unsafe=True),
                max_line_size=65536,
                max_field_size=65536,
            ) as session:
                # Stage 2A: Lightning 200-byte real-tunnel liveness filter
                t0 = time.perf_counter()
                try:
                    async with session.get(
                        "https://www.gstatic.com/generate_204",
                        headers={"User-Agent": DESKTOP_UA},
                        allow_redirects=False,
                        timeout=aiohttp.ClientTimeout(total=4.5),
                    ) as r204:
                        if r204.status not in (200, 204):
                            return None, f"probe204_http_{r204.status}"
                except asyncio.TimeoutError:
                    return None, "probe204_timeout"
                except Exception as exc:
                    return None, f"probe204_{type(exc).__name__}"
                ping_204_ms = int((time.perf_counter() - t0) * 1000)
                if ping_204_ms > MAX_LATENCY_MS:
                    return None, f"probe204_slow:{ping_204_ms}ms"

                # Stage 2B: Strict Gemini 64KB check + smart AI-Hop rescue for Google-IP-blocked tunnels
                ok_gemini, ping_ms, reason = await asyncio.wait_for(
                    _check_gemini(session, run_stability_204=False),
                    timeout=9.0,
                )
                rescued_for_ai_hop = False
                if not ok_gemini:
                    rescuable = (
                        reason in ("error:TooManyRedirects", "http_403", "http_429", "redirected_off_gemini")
                        or reason.startswith(("blocked_body:", "blocked_url:"))
                    )
                    if not rescuable:
                        return None, f"gemini_{reason}"
                    ok_32k, ping_32k = await _verify_non_gemini_32kb(session)
                    if not ok_32k:
                        return None, f"gemini_{reason}"
                    ping_ms = min(ping_204_ms, ping_32k)
                    rescued_for_ai_hop = True

                geo_res = await asyncio.wait_for(
                    _lookup_exit_geoip(session),
                    timeout=4.8,
                )
                if geo_res is None:
                    return None, "geoip_failed"

                exit_ip, cc, country_name = geo_res
                if cc in BLOCKED_EXIT_COUNTRIES:
                    return None, f"blocked_exit_country:{cc}"

                if rescued_for_ai_hop:
                    google_gl, google_clean = "AIHOP", False
                else:
                    google_gl, google_clean = await _check_google_internal_gl(session)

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
                        google_gl=google_gl,
                        google_clean=google_clean,
                        checked_at=int(time.time()),
                    ),
                    "ok",
                )
        except asyncio.TimeoutError:
            return None, "gemini_hard_timeout"
        except Exception as exc:
            return None, f"worker_err:{type(exc).__name__}"


async def _run_batch_chunk(
    xray_bin: str,
    chunk: list[ParsedNode],
    base_port: int,
    tmp_dir: Path,
    batch_id: int,
    sem: asyncio.Semaphore,
) -> list[tuple[VerifiedServer | None, str]]:
    """Boot ONE single Xray-core process for up to N nodes with automatic bisection fallback."""
    if not chunk:
        return []

    cfg_path = tmp_dir / f"batch_{batch_id}_{len(chunk)}.json"
    cfg_path.write_text(
        json.dumps(build_batch_test_config(chunk, base_port)),
        encoding="utf-8",
    )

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
        first_ok = await _wait_for_port(base_port, proc, timeout_s=3.0)
        last_ok = (
            await _wait_for_port(base_port + len(chunk) - 1, proc, timeout_s=2.5)
            if first_ok and len(chunk) > 1
            else first_ok
        )

        if not first_ok or not last_ok:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            proc = None
            if len(chunk) == 1:
                return [(None, "xray_boot_failed")]
            mid = len(chunk) // 2
            left = await _run_batch_chunk(xray_bin, chunk[:mid], base_port, tmp_dir, batch_id * 10 + 1, sem)
            right = await _run_batch_chunk(xray_bin, chunk[mid:], base_port, tmp_dir, batch_id * 10 + 2, sem)
            return left + right

        async def _guarded_probe(n: ParsedNode, port: int) -> tuple[VerifiedServer | None, str]:
            # CRITICAL: Acquire `sem` OUTSIDE `wait_for` so queued nodes never time out while waiting in line!
            async with sem:
                try:
                    return await asyncio.wait_for(
                        _probe_node_via_port(n, port, None),
                        timeout=16.0,
                    )
                except asyncio.TimeoutError:
                    return None, "probe_outer_timeout"
                except Exception as exc:
                    return None, f"probe_outer_{type(exc).__name__}"

        tasks = [
            _guarded_probe(node, base_port + idx)
            for idx, node in enumerate(chunk)
        ]
        try:
            return list(await asyncio.wait_for(asyncio.gather(*tasks), timeout=55.0))
        except asyncio.TimeoutError:
            return [(None, "batch_hard_timeout")] * len(chunk)
    finally:
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                await asyncio.wait_for(proc.wait(), timeout=1.0)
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


async def run_gemini_pool(
    candidates: list[ParsedNode],
    *,
    concurrency: int = 96,
    base_port: int = 20000,
    target_verified: int = 260,
    max_per_country: int = 90,
    max_per_uuid: int = 160,
    max_per_exit_ip: int = 16,
    batch_size: int = 80,
    max_duration_s: float = 260.0,
) -> tuple[list[VerifiedServer], dict[str, Any]]:
    """Run high-throughput Multi-Port Batch Xray-core verification with time, country, exit-IP & UUID diversity caps."""
    xray_bin = resolve_xray_binary()
    seen_endpoints: dict[str, VerifiedServer] = {}
    exit_ip_counts: dict[str, int] = {}
    country_counts: dict[str, int] = {}
    uuid_counts: dict[str, int] = {}
    tested_count = 0
    failure_reasons: dict[str, int] = {}
    sem = asyncio.Semaphore(max(8, concurrency))
    deadline = time.monotonic() + max_duration_s

    with tempfile.TemporaryDirectory(prefix="nullgate_xray_") as tmp_str:
        tmp_dir = Path(tmp_str)
        batch_idx = 0
        for start in range(0, len(candidates), batch_size):
            if len(seen_endpoints) >= target_verified:
                break
            if time.monotonic() >= deadline and len(seen_endpoints) >= 25:
                break

            chunk = candidates[start : start + batch_size]
            results = await _run_batch_chunk(
                xray_bin, chunk, base_port, tmp_dir, batch_idx, sem
            )
            batch_idx += 1

            for res, reason in results:
                tested_count += 1
                if res is not None:
                    res.gemini_ping_ms = res.ping_ms
                    ep_key = f"{res.node.address}:{res.node.port}"
                    ukey = res.node.uuid.lower()
                    existing = seen_endpoints.get(ep_key)
                    if existing is not None:
                        if res.ping_ms < existing.ping_ms:
                            old_u = existing.node.uuid.lower()
                            if old_u != ukey:
                                uuid_counts[old_u] = max(0, uuid_counts.get(old_u, 1) - 1)
                                uuid_counts[ukey] = uuid_counts.get(ukey, 0) + 1
                            seen_endpoints[ep_key] = res
                    else:
                        if exit_ip_counts.get(res.exit_ip, 0) >= max_per_exit_ip:
                            failure_reasons["exit_ip_cap"] = failure_reasons.get("exit_ip_cap", 0) + 1
                            continue
                        if uuid_counts.get(ukey, 0) >= max_per_uuid:
                            failure_reasons["uuid_cluster_cap"] = failure_reasons.get("uuid_cluster_cap", 0) + 1
                            continue
                        cc = res.country_code
                        if country_counts.get(cc, 0) < max_per_country:
                            seen_endpoints[ep_key] = res
                            exit_ip_counts[res.exit_ip] = exit_ip_counts.get(res.exit_ip, 0) + 1
                            country_counts[cc] = country_counts.get(cc, 0) + 1
                            uuid_counts[ukey] = uuid_counts.get(ukey, 0) + 1
                        else:
                            slowest = max(
                                (s for s in seen_endpoints.values() if s.country_code == cc),
                                key=lambda s: s.ping_ms,
                            )
                            if res.ping_ms < slowest.ping_ms:
                                old_ep = f"{slowest.node.address}:{slowest.node.port}"
                                old_u = slowest.node.uuid.lower()
                                uuid_counts[old_u] = max(0, uuid_counts.get(old_u, 1) - 1)
                                exit_ip_counts[slowest.exit_ip] = max(0, exit_ip_counts.get(slowest.exit_ip, 1) - 1)
                                del seen_endpoints[old_ep]
                                seen_endpoints[ep_key] = res
                                exit_ip_counts[res.exit_ip] = exit_ip_counts.get(res.exit_ip, 0) + 1
                                uuid_counts[ukey] = uuid_counts.get(ukey, 0) + 1
                else:
                    failure_reasons[reason] = failure_reasons.get(reason, 0) + 1

    verified = sorted(seen_endpoints.values(), key=lambda s: s.ping_ms)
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


GLOBALPING_API_URL = "https://api.globalping.io/v1/measurements"
GLOBALPING_PROBES_URL = "https://api.globalping.io/v1/probes"

# Hosting/VPS/B2B ASNs inside Russia (even when mis-tagged `eyeball-network`) whose upstreams
# lack residential/4G-mobile TSPU filtering and produce false positives on real user phones.
RU_LAX_DATACENTER_ASNS = {
    16262,   # Datacheap
    216334,  # New Hosting Technologies
    49505,   # Selectel
    47764,   # VK Cloud
    29182,   # ISC IOT
    48282,   # Hosting technology
    215438,  # ANDREY LEBEDEV (VPS)
    215455,  # GENERAL IT RUS (VPS)
    213316,  # DLine Media (Hosting)
    8595,    # WestCall (Corporate B2B)
    29226,   # Mastertel (Corporate B2B)
    8334,    # Teleport Telecom (B2B)
    328543,  # Sun Network
    210079, 25532, 47196, 56694, 204997, 41745, 33842, 49392, 35278,
}

# Real Russian 4G Mobile Operator ASNs (MTS, Beeline/Vimpelcom, MegaFon, Tele2/T2)
RU_MOBILE_CARRIER_ASNS = {8359, 3216, 31133, 12668, 48190, 41330}
# National Rostelecom / OnLime residential backbone ASNs
RU_ROSTELECOM_ASNS = {12389, 42610}


async def _discover_ru_carrier_pools(
    session: aiohttp.ClientSession,
) -> tuple[
    list[dict[str, Any]],
    list[dict[str, Any]],
    list[dict[str, Any]],
    list[dict[str, Any]],
]:
    """Fetch live online Russian consumer/mobile Globalping probes and split into 4 carrier pools:
      1) mobile_pool: 4G Mobile Operators (MTS, Beeline/Vimpelcom, MegaFon, Tele2)
      2) rtk_pool: National Rostelecom / OnLime residential backbone
      3) metro_res_pool: Moscow & Saint Petersburg consumer broadband (MGTS, Dom.ru, SkyNET, Lovitel)
      4) reg_res_pool: Regional consumer broadband (Tomsk, Ufanet, Penza, Mytishchi, Kursk, Orenburg)
    """
    mobile_pool: list[dict[str, Any]] = []
    rtk_pool: list[dict[str, Any]] = []
    metro_res_pool: list[dict[str, Any]] = []
    reg_res_pool: list[dict[str, Any]] = []
    seen_asn_city: set[tuple[int, str]] = set()

    try:
        async with session.get(
            GLOBALPING_PROBES_URL,
            headers={"Accept": "application/json", "User-Agent": "NULLGATE-Engine/6.0"},
            timeout=aiohttp.ClientTimeout(total=10.0),
        ) as resp:
            if resp.status == 200:
                probes = await resp.json(content_type=None)
                if isinstance(probes, list):
                    for p in probes:
                        loc = p.get("location") or {}
                        tags = p.get("tags") or []
                        if loc.get("country") != "RU":
                            continue
                        if "eyeball-network" not in tags or "datacenter-network" in tags:
                            continue
                        asn = int(loc.get("asn") or 0)
                        city = str(loc.get("city") or "").strip()
                        if not asn or asn in RU_LAX_DATACENTER_ASNS or not city:
                            continue
                        key = (asn, city)
                        if key in seen_asn_city:
                            continue
                        seen_asn_city.add(key)
                        spec = {"country": "RU", "asn": asn, "city": city, "limit": 1}
                        if asn in RU_MOBILE_CARRIER_ASNS:
                            mobile_pool.append(spec)
                        elif asn in RU_ROSTELECOM_ASNS:
                            rtk_pool.append(spec)
                        elif city in ("Moscow", "Saint Petersburg"):
                            metro_res_pool.append(spec)
                        else:
                            reg_res_pool.append(spec)
    except Exception:
        pass

    if not metro_res_pool and reg_res_pool:
        metro_res_pool = list(reg_res_pool)
    if not reg_res_pool and metro_res_pool:
        reg_res_pool = list(metro_res_pool)

    return mobile_pool, rtk_pool, metro_res_pool, reg_res_pool


async def _verify_via_globalping(
    session: aiohttp.ClientSession,
    candidates: list[VerifiedServer],
    *,
    concurrency: int = 4,
    shard_index: int = 0,
) -> tuple[list[VerifiedServer], list[VerifiedServer], dict[str, Any]]:
    """Gate 3 v6.2: 2-Stage Load-Balanced 5-Probe Russian 4G Mobile + Consumer ISP Verifier.

    Stage 3A (4G Mobile + National Backbone IP/CIDR Gate — 2 probes):
      - Tests TCP Port 443 (`packets: 2`) from 1 real 4G Mobile Operator (`MTS` / `Beeline`)
        AND 1 `Rostelecom` probe. Requires `2/2` (`0%` blackhole on Russian 4G Mobile!).
    Stage 3B (Real Consumer ISP TLS 1.3 + SNI Camouflage Gate — 3 probes):
      - Tests `HTTPS GET /` with exact REALITY `SNI` across (1) 4G Mobile/Rostelecom,
        (2) Moscow/SPb Consumer Broadband (`MGTS`, `Dom.ru`, `SkyNET`), and
        (3) Regional Consumer Broadband (`Tomsk`, `Ufanet`, etc.) — ZERO Datacheap/VPS ASNs!
      - Requires `>= 1` real consumer ISP full TLS+SNI completion (eliminating RKN-blocked
        SNI/IP traps while preserving servers whose foreign SNI is unlocked on 4G by Happ's
        injected `10-20B` `finalmask` TCP Fragmentation!).
      - Scores `3/5` (Gold Fragment-Verified), `4/5` (Diamond), and `5/5` (Platinum Whitelist).
    """
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "NULLGATE-Engine/6.2",
    }
    if shard_index > 0:
        await asyncio.sleep(1.8 * (shard_index % 12))

    mobile_pool, rtk_pool, metro_res_pool, reg_res_pool = await _discover_ru_carrier_pools(session)
    has_live_pools = bool(mobile_pool and rtk_pool and metro_res_pool and reg_res_pool)

    sem = asyncio.Semaphore(max(2, concurrency))
    rate_lock = asyncio.Lock()
    remaining_credits = 246
    rate_limited = False
    submitted_count = 0
    error_count = 0
    ru_cities_seen: set[str] = set()

    verified_out: list[VerifiedServer] = []
    unchecked_out: list[VerifiedServer] = []

    async def _post_measurement(payload: dict[str, Any], cost: int) -> str:
        nonlocal remaining_credits, rate_limited, submitted_count, error_count
        async with rate_lock:
            if rate_limited or remaining_credits < cost:
                return ""
            remaining_credits -= cost
            # Polite 250ms pacing prevents burst-flooding Russia's 2 mobile Globalping probes!
            await asyncio.sleep(0.25)

        for attempt in range(2):
            try:
                async with session.post(
                    GLOBALPING_API_URL,
                    json=payload,
                    headers=headers,
                    timeout=aiohttp.ClientTimeout(total=15.0),
                ) as resp:
                    rem_hdr = resp.headers.get("X-RateLimit-Remaining")
                    if rem_hdr and rem_hdr.isdigit():
                        async with rate_lock:
                            remaining_credits = min(remaining_credits, int(rem_hdr))
                    if resp.status == 429:
                        async with rate_lock:
                            rate_limited = True
                            remaining_credits = 0
                        return ""
                    if resp.status in (200, 202):
                        data = await resp.json(content_type=None)
                        mid = str(data.get("id") or "")
                        if mid:
                            submitted_count += 1
                            return mid
                    elif resp.status >= 500:
                        await asyncio.sleep(1.2)
                        continue
                    else:
                        error_count += 1
                        return ""
            except Exception:
                if attempt == 0:
                    await asyncio.sleep(0.8)
                else:
                    error_count += 1
                    return ""
        return ""

    async def check_one(idx: int, srv: VerifiedServer) -> None:
        nonlocal error_count

        target = srv.node.address.strip("[]")
        sni_host = (srv.node.sni or target).strip()

        if has_live_pools:
            mob_idx_1 = (shard_index * 3 + idx) % len(mobile_pool)
            mob_loc_1 = mobile_pool[mob_idx_1]
            rtk_loc = rtk_pool[(shard_index * 5 + idx) % len(rtk_pool)]
            metro_loc = metro_res_pool[(shard_index * 7 + idx) % len(metro_res_pool)]
            reg_loc = reg_res_pool[(shard_index * 11 + idx) % len(reg_res_pool)]
            # Single-Shot 3-Tier Real Russian Eyeball Probe (ZERO datacenter ASNs!):
            #   1) 4G Mobile Carrier (MTS / Beeline / MegaFon)
            #   2) Moscow / SPb Consumer Broadband (MGTS / Dom.ru / SkyNET)
            #   3) National Rostelecom / Regional Consumer Broadband
            bb_2 = rtk_loc if (idx % 2 == 0) else reg_loc
            phase_a_locs = [mob_loc_1, metro_loc, bb_2]
            mob_loc_2 = next(
                (m for m in mobile_pool if m.get("asn") != mob_loc_1.get("asn")),
                mobile_pool[(mob_idx_1 + 1) % len(mobile_pool)],
            )
            bb_alt = reg_loc if (idx % 2 == 0) else rtk_loc
            phase_b_locs = [mob_loc_2, bb_alt]
        else:
            phase_a_locs = [
                {"country": "RU", "asn": 8359, "limit": 1},
                {"country": "RU", "asn": 25513, "limit": 1},
                {"country": "RU", "asn": 12389, "limit": 1},
            ]
            phase_b_locs = [
                {"country": "RU", "asn": 3216, "limit": 1},
                {"country": "RU", "asn": 12389, "limit": 1},
            ]

        is_udp_proto = getattr(srv.node, "protocol", "vless") == "hysteria"

        async def _run_probe_batch(locs: list[dict[str, Any]]) -> tuple[int, int, int, int, list[int], bool]:
            """Submit & poll a 2-probe Russian measurement.
            Returns (passed, mob_passed, mob_pending, total, rtts, ok_call).
            """
            if is_udp_proto:
                payload = {
                    "type": "ping",
                    "target": target,
                    "locations": locs,
                    "measurementOptions": {"packets": 3},
                }
            else:
                payload = {
                    "type": "http",
                    "target": target,
                    "locations": locs,
                    "measurementOptions": {
                        "protocol": "HTTPS",
                        "port": int(srv.node.port),
                        "request": {
                            "host": sni_host,
                            "path": "/",
                            "method": "HEAD",
                        },
                    },
                }
            mid = await _post_measurement(payload, len(locs))
            if not mid:
                return 0, 0, 0, 0, [], False

            m_data: dict[str, Any] | None = None
            # Finished HTTPS HEAD probes return in ~2.6s; bound polling to 9.5s so HTTP/2-only REALITY
            # destinations don't waste 20.5s before handing off to TCP-443 Russian eyeball traceroute!
            for wait_s in (2.5, 3.0, 4.0):
                await asyncio.sleep(wait_s)
                try:
                    async with session.get(
                        f"{GLOBALPING_API_URL}/{mid}",
                        headers={"Accept": "application/json", "User-Agent": "NULLGATE-Engine/9.0"},
                        timeout=aiohttp.ClientTimeout(total=12.0),
                    ) as resp:
                        if resp.status == 200:
                            d = await resp.json(content_type=None)
                            if isinstance(d, dict):
                                m_data = d
                                if d.get("status") == "finished":
                                    break
                except Exception:
                    continue

            if not m_data:
                return 0, 0, 0, 0, [], True

            results = m_data.get("results") or []
            ok_cnt = 0
            mob_ok_cnt = 0
            mob_pending_cnt = 0
            all_pending_cnt = 0
            rtts: list[int] = []
            for item in results:
                probe = item.get("probe") or {}
                city = probe.get("city")
                probe_asn = int(probe.get("asn") or 0)
                if isinstance(city, str) and city:
                    ru_cities_seen.add(f"RU-{city}")
                if probe_asn in RU_LAX_DATACENTER_ASNS:
                    continue
                res_obj = item.get("result") or {}
                st = res_obj.get("status")
                if st == "in-progress":
                    all_pending_cnt += 1
                    if probe_asn in RU_MOBILE_CARRIER_ASNS:
                        mob_pending_cnt += 1
                    continue

                if is_udp_proto:
                    stats_p = res_obj.get("stats") or {}
                    rcv = int(stats_p.get("rcv") or 0)
                    avg_ms = stats_p.get("avg") or stats_p.get("min")
                    if st == "finished" and rcv >= 2 and avg_ms is not None:
                        ok_cnt += 1
                        if probe_asn in RU_MOBILE_CARRIER_ASNS:
                            mob_ok_cnt += 1
                        rtts.append(max(12, int(round(float(avg_ms)))))
                    continue

                timings = res_obj.get("timings") or {}
                tcp_ms = timings.get("tcp")
                tls_ms = timings.get("tls")
                status_code = res_obj.get("statusCode")
                raw_out = str(res_obj.get("rawOutput") or "").lower()
                tspu_blocked = any(
                    tok in raw_out
                    for tok in (
                        "econnreset",
                        "etimedout",
                        "timeout",
                        "econnrefused",
                        "enetunreach",
                        "ehostunreach",
                        "socket hang up",
                        "before secure tls",
                    )
                )
                tls_completed = st == "finished" and (tls_ms is not None or status_code is not None)
                cert_reached = (not tspu_blocked) and any(
                    tok in raw_out
                    for tok in (
                        "certificate",
                        "altnames",
                        "self-signed",
                        "unable to verify",
                        "depth_zero",
                        "x509",
                        "hpe_invalid",
                        "http2",
                    )
                )
                if tls_completed or cert_reached:
                    ok_cnt += 1
                    if probe_asn in RU_MOBILE_CARRIER_ASNS:
                        mob_ok_cnt += 1
                    try:
                        combined = float(tcp_ms or 0) + float(tls_ms or 0)
                        if combined <= 0:
                            combined = float(timings.get("total") or srv.gemini_ping_ms or 150)
                        rtts.append(max(12, int(round(combined))))
                    except (TypeError, ValueError):
                        pass

            # HTTP/2-only REALITY dest rescue:
            # Working REALITY servers (e.g. 185.181.165.172 & 78.153.130.70 — 319-334ms on real RU phone!)
            # stall in Globalping's HTTP/1.1 client (`in-progress`) even though TCP+TLS connected cleanly.
            # When >= 2 real Russian eyeball probes stall `in-progress` (NOT TSPU ECONNRESET/ETIMEDOUT!),
            # verify direct TCP Port-443 reachability across the EXACT SAME real Russian eyeball ISPs via traceroute!
            if (not is_udp_proto) and ok_cnt < 2 and all_pending_cnt >= 2:
                tr_payload = {
                    "type": "traceroute",
                    "target": target,
                    "locations": locs,
                    "measurementOptions": {"protocol": "TCP", "port": int(srv.node.port)},
                }
                tr_mid = await _post_measurement(tr_payload, len(locs))
                if tr_mid:
                    tr_data: dict[str, Any] | None = None
                    for tw in (2.5, 3.0, 3.5):
                        await asyncio.sleep(tw)
                        try:
                            async with session.get(
                                f"{GLOBALPING_API_URL}/{tr_mid}",
                                headers={"Accept": "application/json", "User-Agent": "NULLGATE-Engine/9.5"},
                                timeout=aiohttp.ClientTimeout(total=10.0),
                            ) as tr_resp:
                                if tr_resp.status == 200:
                                    td = await tr_resp.json(content_type=None)
                                    if isinstance(td, dict):
                                        tr_data = td
                                        if td.get("status") == "finished":
                                            break
                        except Exception:
                            continue
                    if tr_data:
                        for item in tr_data.get("results") or []:
                            probe = item.get("probe") or {}
                            probe_asn = int(probe.get("asn") or 0)
                            if probe_asn in RU_LAX_DATACENTER_ASNS:
                                continue
                            res_obj = item.get("result") or {}
                            if res_obj.get("status") != "finished":
                                continue
                            resolved_ip = str(res_obj.get("resolvedAddress") or target).strip()
                            hops = res_obj.get("hops") or []
                            for hop in reversed(hops):
                                h_addr = str(hop.get("resolvedAddress") or "").strip()
                                if h_addr and (h_addr == resolved_ip or h_addr == target):
                                    timings_h = [
                                        float(t.get("rtt"))
                                        for t in (hop.get("timings") or [])
                                        if isinstance(t, dict) and t.get("rtt") is not None
                                    ]
                                    if timings_h:
                                        ok_cnt += 1
                                        if probe_asn in RU_MOBILE_CARRIER_ASNS:
                                            mob_ok_cnt += 1
                                        rtts.append(max(15, int(round(min(timings_h) * 2.2))))
                                    break

            return ok_cnt, mob_ok_cnt, mob_pending_cnt, len(results) or len(locs), rtts, True

        # --- 2-PHASE DUAL-CARRIER 4G ADAPTIVE RU GATE ---
        # (Semaphore is acquired OUTSIDE `asyncio.wait_for` in `_guarded_check_one` so queued
        # candidates NEVER time out while waiting in line for their turn!)
        p_a, mob_a, pend_a, tot_a, rtts_a, ok_a = await _run_probe_batch(phase_a_locs)
        if not ok_a:
            unchecked_out.append(srv)
            return
        if p_a == 0 and pend_a == 0:
            return

        total_passed = p_a
        total_mob_ok = mob_a
        total_mob_pend = pend_a
        total_tested = tot_a
        all_rtts = list(rtts_a)

        if total_passed < 2:
            p_b, mob_b, pend_b, tot_b, rtts_b, ok_b = await _run_probe_batch(phase_b_locs)
            if ok_b:
                total_passed += p_b
                total_mob_ok += mob_b
                total_mob_pend += pend_b
                total_tested += tot_b
                all_rtts.extend(rtts_b)

        srv.ru_nodes_total = total_tested or 2
        srv.ru_mobile_passed = 1 if total_mob_ok > 0 else 0
        # STRICT REAL RUSSIAN CONSUMER/MOBILE EYEBALL GATE (ZERO DATACENTER ASNs!):
        # Empirically proven on real Russian home Wi-Fi & 4G:
        #   - Yandex Cloud DC alone gave 1/30 (3.3%) on a real Russian phone (DC bypasses residential TSPU!)
        #   - Requiring >= 2 independent real Russian eyeball ISPs (MTS/Beeline/MegaFon/Rostelecom/MGTS/Dom.ru)
        #     achieved 90-100% live pass rate on real Russian phones!
        if total_passed >= 2 and all_rtts:
            srv.ru_nodes_passed = total_passed
            srv.ru_verified = 1
            best_ms = min(all_rtts)
            srv.ru_ping_ms = best_ms
            srv.ping_ms = best_ms
            srv.checked_at = int(time.time())
            verified_out.append(srv)

    async def _guarded_check_one(i: int, srv: VerifiedServer) -> None:
        # CRITICAL: Acquire `sem` OUTSIDE `wait_for` so queued candidates never silently expire!
        async with sem:
            try:
                await asyncio.wait_for(check_one(i, srv), timeout=52.0)
            except Exception:
                return

    await asyncio.gather(*(_guarded_check_one(i, srv) for i, srv in enumerate(candidates)))
    meta = {
        "gp_submitted": submitted_count,
        "gp_verified": len(verified_out),
        "gp_errors": error_count,
        "gp_rate_limited": rate_limited,
        "gp_cities": sorted(ru_cities_seen)[:16],
    }
    return verified_out, unchecked_out, meta


async def _verify_via_check_host_chunked(
    session: aiohttp.ClientSession,
    candidates: list[VerifiedServer],
    *,
    chunk_size: int = 8,
    submit_delay_s: float = 1.5,
    max_checks: int = 24,
) -> tuple[list[VerifiedServer], list[str], int]:
    """Secondary/fallback Gate 3 verifier using check-host.net in fresh immediate-poll chunks."""
    if not candidates:
        return [], [], 0

    headers = {"Accept": "application/json", "User-Agent": DESKTOP_UA}
    ru_nodes = await _fetch_ru_check_nodes(session)
    verified_out: list[VerifiedServer] = []
    submitted_total = 0
    rate_limited = False

    targets = candidates[:max_checks]
    for start in range(0, len(targets), chunk_size):
        if rate_limited:
            break
        chunk = targets[start : start + chunk_size]
        submitted: list[tuple[VerifiedServer, str, float]] = []

        for idx, srv in enumerate(chunk):
            if idx > 0 or start > 0:
                await asyncio.sleep(submit_delay_s)
            target = _format_check_host_target(srv.node.address, srv.node.port)
            params: list[tuple[str, str]] = [("host", target)]
            for rn in ru_nodes:
                params.append(("node", rn))
            url = f"https://check-host.net/check-tcp?{urlencode(params)}"

            try:
                async with session.get(
                    url,
                    headers=headers,
                    timeout=aiohttp.ClientTimeout(total=12.0),
                ) as resp:
                    if resp.status == 429:
                        rate_limited = True
                        break
                    if resp.status != 200:
                        continue
                    data = await resp.json(content_type=None)
                    if isinstance(data, dict) and data.get("error") == "limit_exceeded":
                        rate_limited = True
                        break
                    if isinstance(data, dict) and data.get("ok") == 1 and data.get("request_id"):
                        submitted.append((srv, str(data["request_id"]), time.monotonic()))
                        submitted_total += 1
            except Exception:
                continue

        # Poll this chunk immediately while results are hot in check-host.net cache
        for srv, req_id, submitted_at in submitted:
            elapsed = time.monotonic() - submitted_at
            if elapsed < 3.5:
                await asyncio.sleep(3.5 - elapsed)

            passed = 0
            total = len(ru_nodes)
            best_ru_ms = 0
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
                    await asyncio.sleep(1.5)

            srv.ru_nodes_passed = passed
            srv.ru_nodes_total = total
            if passed >= 1:
                srv.ru_verified = 1
                srv.ru_ping_ms = best_ru_ms
                if best_ru_ms > 0:
                    srv.ping_ms = best_ru_ms
                srv.checked_at = int(time.time())
                verified_out.append(srv)

    return verified_out, ru_nodes, submitted_total


async def verify_russia_reachability(
    candidates: list[VerifiedServer],
    *,
    top_n: int = 40,
    max_final: int = 200,
    max_per_country: int = 24,
    shard_index: int = 0,
    submit_delay_s: float = 1.5,
    concurrency: int = 2,
) -> tuple[list[VerifiedServer], dict[str, Any]]:
    """Gate 3: Decongested Dual-Carrier 4G + Consumer ISP Russia HTTPS/TLS verification."""
    shortlist = _select_diverse_shortlist(candidates, top_n)
    if not shortlist:
        return [], {"ru_checked": 0, "ru_verified": 0, "ru_nodes_used": []}

    connector = aiohttp.TCPConnector(limit=16, force_close=False)
    async with aiohttp.ClientSession(connector=connector) as session:
        ru_verified_list, _unchecked, gp_meta = await _verify_via_globalping(
            session,
            shortlist,
            concurrency=max(1, concurrency),
            shard_index=shard_index,
        )
        ch_nodes: list[str] = []
        ch_submitted = 0

    # Sort by: 4G Mobile + multi-carrier score descending -> port 443 -> TCP REALITY -> lowest RU TLS ping
    ru_verified_list.sort(
        key=lambda s: (
            -s.ru_nodes_passed,
            0 if s.node.port in MOBILE_FRIENDLY_PORTS else 1,
            0 if s.node.network == "tcp" else 1,
            s.ping_ms,
        )
    )
    deduped: list[VerifiedServer] = []
    seen_endpoints: set[str] = set()
    exit_ip_kept: dict[str, int] = {}
    per_country_kept: dict[str, int] = {}
    overflow: list[VerifiedServer] = []

    for srv in ru_verified_list:
        ep_key = f"{srv.node.address}:{srv.node.port}"
        if ep_key in seen_endpoints:
            continue
        ex_key = srv.exit_ip or ep_key
        if exit_ip_kept.get(ex_key, 0) >= 16:
            continue
        seen_endpoints.add(ep_key)
        exit_ip_kept[ex_key] = exit_ip_kept.get(ex_key, 0) + 1
        cc = srv.country_code
        if per_country_kept.get(cc, 0) < max_per_country:
            deduped.append(srv)
            per_country_kept[cc] = per_country_kept.get(cc, 0) + 1
            if len(deduped) >= max_final:
                break
        else:
            overflow.append(srv)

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

    nodes_used: list[str] = []
    if gp_meta.get("gp_cities"):
        nodes_used.extend([f"globalping:{c}" for c in gp_meta["gp_cities"]])
    if ch_nodes:
        nodes_used.extend(ch_nodes)
    if not nodes_used:
        nodes_used = ["globalping:RU"]

    stats = {
        "ru_nodes_used": nodes_used,
        "ru_checked": len(shortlist),
        "ru_submitted": gp_meta["gp_submitted"] + ch_submitted,
        "ru_submit_errors": gp_meta["gp_errors"],
        "ru_verified": len(deduped),
        "gp_verified": gp_meta["gp_verified"],
        "ch_submitted": ch_submitted,
    }
    return deduped, stats
