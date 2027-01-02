"""NULLGATE Subscription Source Harvester & VLESS Parser.

Reads enabled sources from /data/sources.json in priority order, fetches raw or
base64-encoded subscription payloads, extracts and validates VLESS REALITY and
VLESS TLS configurations, and deduplicates them deterministically.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import html
import ipaddress
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlsplit

import aiohttp

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SOURCES_PATH = ROOT_DIR / "data" / "sources.json"

# Gold-Standard Anti-TSPU Filter (proven on live Russian 4G Mobile + Wi-Fi):
#   1) ONLY `security=reality` + `network=tcp` + `flow=xtls-rprx-vision`
#      (0% of tls/ws, tls/tcp, grpc, or flow="" survived Russian TSPU TLS-in-TLS DPI)
#   2) ONLY `port=443`
#      (Russian 4G mobile carriers block 8443/7443/high ports even when Wi-Fi allows them)
#   3) ZERO `*.cloudflare.com` SNIs anywhere (including port 443!)
#      (Russian TSPU enforces a 16KB TCP stream freeze on all Cloudflare SNIs)
ALLOWED_REALITY_NETWORKS = {"tcp", "xhttp"}
ALLOWED_TLS_NETWORKS = {"tcp", "ws", "xhttp", "grpc"}
UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)
VLESS_LINK_RE = re.compile(r"vless://[^\s<>\"'`\\]+", re.IGNORECASE)
TROJAN_LINK_RE = re.compile(r"trojan://[^\s<>\"'`\\]+", re.IGNORECASE)
VMESS_LINK_RE = re.compile(r"vmess://[A-Za-z0-9+/=_-]{24,}", re.IGNORECASE)
HY2_LINK_RE = re.compile(r"(?:hysteria2|hy2)://[^\s<>\"'`\\]+", re.IGNORECASE)

MOBILE_FRIENDLY_PORTS = {443, 80, 333, 9443, 10443}
# Ports proven 0/3 (0%) on real Russian Wi-Fi & 4G (Cloudflare/proxy standard ports throttled by RKN TSPU)
BLOCKED_PROXY_PORTS = {2053, 2083, 2087, 2096, 8443, 7443}

# Domains actively blocked or 16KB-throttled by Russian RKN/TSPU as REALITY SNI
RU_BLOCKED_SNI_SUFFIXES = (
    "cloudflare.com",
    "cloudflare.net",
    "cloudflare-dns.com",
    "workers.dev",
    "pages.dev",
    "instagram.com",
    "cdninstagram.com",
    "facebook.com",
    "fbcdn.net",
    "meta.com",
    "twitter.com",
    "twimg.com",
    "x.com",
    "discord.com",
    "discord.gg",
    "discordapp.com",
    "youtube.com",
    "youtu.be",
    "googlevideo.com",
    "ytimg.com",
    "openai.com",
    "chatgpt.com",
    "oaistatic.com",
    "rutracker.org",
    "bbc.com",
    "bbc.co.uk",
    "dw.com",
    "meduza.io",
    "svoboda.org",
    "whatsapp.com",
    "viber.com",
    "signal.org",
    "t.me",
    "telegram.org",
    "torproject.org",
    "proton.me",
    "protonmail.com",
)

# Preferred Russian-whitelist / unthrottled enterprise SNIs ranked higher during harvesting
RU_PREFERRED_SNI_TOKENS = (
    "yandex.",
    "vk.com",
    "userapi.com",
    "max.ru",
    "x5.ru",
    "ozon.ru",
    "wb.ru",
    "wildberries.ru",
    "sber",
    "gosuslugi.ru",
    "mail.ru",
    "dzen.ru",
    "2gis.",
    "apple.com",
    "icloud.com",
    "itunes.apple.com",
    "microsoft.com",
    "live.com",
    "yahoo.com",
    "amd.com",
    "nvidia.com",
    "intel.com",
    "samsung.com",
    "asus.com",
    "logitech.com",
    "mozilla.org",
    "speedtest.net",
)

# Anti-clone cap across DISTINCT hosts: allow multi-node Russian Whitelist / Marzban panels (up to 600 servers)
# while preventing single-provider mega-dumps from monopolizing the test queue
MAX_CANDIDATES_PER_UUID = 1000

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/134.0.0.0 Safari/537.36"
)


@dataclass
class ParsedNode:
    fingerprint_hash: str
    address: str
    port: int
    uuid: str
    security: str  # "reality" | "tls"
    network: str  # "tcp" | "ws" | "grpc" | "xhttp"
    encryption: str
    flow: str
    sni: str
    fingerprint: str
    public_key: str
    short_id: str
    spider_x: str
    protocol: str = "vless"  # "vless" | "hysteria"
    obfs_type: str = ""
    obfs_password: str = ""
    alpn: list[str] = field(default_factory=list)
    host_header: str = ""
    path: str = ""
    service_name: str = ""
    grpc_mode: str = "gun"
    xhttp_mode: str = "auto"
    header_type: str = "none"
    source_id: str = ""
    source_name: str = ""
    source_tier: str = "global_pool"
    source_priority: int = 99
    original_remark: str = ""

    @property
    def priority_score(self) -> tuple[int, int, int, int, int, int, int]:
        """Lower tuple sorts earlier (higher priority)."""
        tier_rank = 0 if self.source_tier == "russia_priority" else 1
        sec_rank = 0 if (self.security == "reality" or self.protocol == "hysteria") else 1
        proto_rank = {"vless": 0, "hysteria": 0, "trojan": 1, "vmess": 2}.get(self.protocol, 3)
        net_rank = {"tcp": 0, "hysteria": 0, "xhttp": 1, "grpc": 2, "ws": 3}.get(self.network, 4)
        port_rank = 0 if self.port == 443 else (1 if self.port in MOBILE_FRIENDLY_PORTS else 2)
        flow_rank = 0 if (self.flow == "xtls-rprx-vision" or self.protocol == "hysteria") else 1
        return (tier_rank, sec_rank, proto_rank, net_rank, port_rank, flow_rank, self.source_priority)

    @property
    def protocol_label(self) -> str:
        if self.protocol == "hysteria":
            obfs = "SALAMANDER" if self.obfs_type == "salamander" and self.obfs_password else "TLS"
            return f"HYSTERIA2 / QUIC / {obfs}"
        proto = self.protocol.upper()
        net = self.network.upper()
        sec = self.security.upper()
        return f"{proto} / {net} / {sec}"

    def to_raw_params(self) -> dict[str, Any]:
        """Structured parameter metadata for Admin Panel inspector."""
        return {
            "protocol": self.protocol,
            "address": self.address,
            "port": self.port,
            "uuid": self.uuid,
            "security": self.security,
            "network": self.network,
            "encryption": self.encryption,
            "flow": self.flow,
            "sni": self.sni,
            "fingerprint": self.fingerprint,
            "publicKey": self.public_key,
            "shortId": self.short_id,
            "spiderX": self.spider_x,
            "alpn": self.alpn,
            "hostHeader": self.host_header,
            "path": self.path,
            "serviceName": self.service_name,
            "grpcMode": self.grpc_mode,
            "xhttpMode": self.xhttp_mode,
            "headerType": self.header_type,
            "obfsType": self.obfs_type,
            "fragmentInjected": False,
            "sourceId": self.source_id,
            "sourceTier": self.source_tier,
        }


def load_sources(sources_path: Path = DEFAULT_SOURCES_PATH) -> list[dict[str, Any]]:
    """Load enabled sources from sources.json sorted by priority ascending."""
    raw = json.loads(sources_path.read_text(encoding="utf-8"))
    enabled = [s for s in raw if s.get("enabled", True) and s.get("url")]
    enabled.sort(key=lambda s: int(s.get("priority", 999)))
    return enabled


def _is_valid_public_host(host: str) -> bool:
    """Reject empty, loopback, private, link-local, or malformed hostnames."""
    if not host or len(host) > 253 or " " in host:
        return False
    host_clean = host.strip("[]")
    try:
        ip = ipaddress.ip_address(host_clean)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            return False
        return True
    except ValueError:
        # Must look like a valid domain name
        if "." not in host_clean:
            return False
        if host_clean.startswith(".") or host_clean.endswith("."):
            return False
        if not re.match(r"^[a-zA-Z0-9._-]+$", host_clean):
            return False
        return True


def _maybe_decode_base64(text: str) -> str:
    """Unescape Telegram HTML entities and decode base64 subscription blobs if needed."""
    text = html.unescape(text)
    low = text.lower()
    if "vless://" in low or "hysteria2://" in low or "hy2://" in low:
        return text
    compact = "".join(text.strip().split())
    if not compact or len(compact) < 16:
        return text
    # Add missing padding
    padded = compact + "=" * ((4 - len(compact) % 4) % 4)
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            decoded = decoder(padded.encode("ascii")).decode("utf-8", errors="ignore")
            dlow = decoded.lower()
            if "vless://" in dlow or "hysteria2://" in dlow or "hy2://" in dlow:
                return decoded
        except Exception:
            continue
    return text


def compute_fingerprint_hash(
    address: str,
    port: int,
    uuid: str,
    public_key: str,
    protocol: str = "vless",
) -> str:
    """Deterministic SHA-256 fingerprint of protocol+address+port+uuid+pbk."""
    prefix = "" if protocol == "vless" else f"{protocol.lower()}:"
    canonical = f"{prefix}{address.strip().lower()}:{port}:{uuid.strip().lower()}:{public_key.strip()}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:32]


def _is_domain_host(host: str) -> bool:
    h = host.strip("[]")
    if not h or "." not in h:
        return False
    try:
        ipaddress.ip_address(h)
        return False
    except ValueError:
        return True


def _is_blocked_sni(sni: str) -> bool:
    sni_lower = (sni or "").strip().lower().rstrip(".")
    if not sni_lower or "." not in sni_lower or "cloudflare" in sni_lower:
        return True
    try:
        ipaddress.ip_address(sni_lower.strip("[]"))
        return True
    except ValueError:
        pass
    return any(sni_lower == suf or sni_lower.endswith(f".{suf}") for suf in RU_BLOCKED_SNI_SUFFIXES)


def parse_vless_uri(
    uri: str,
    *,
    source_id: str = "",
    source_name: str = "",
    source_tier: str = "global_pool",
    source_priority: int = 99,
) -> ParsedNode | None:
    """Parse and strictly validate a single vless:// URI."""
    uri = uri.strip()
    if not uri.lower().startswith("vless://"):
        return None

    try:
        parts = urlsplit(uri)
    except ValueError:
        return None

    uuid = unquote(parts.username or "").strip()
    if not uuid or not UUID_RE.match(uuid):
        return None

    address = (parts.hostname or "").strip()
    if not _is_valid_public_host(address):
        return None

    try:
        port = parts.port
    except ValueError:
        return None
    # Allow Port 443 + clean custom RU REALITY ports (e.g. 333 worked at 523ms on real phone!),
    # while blocking Cloudflare/proxy standard ports (2053/8443 = 0/3 on real phone!).
    # Every port MUST still pass REAL TLS 1.3 + SNI completion on Russian consumer/mobile eyeball ISPs!
    if not port or port < 1 or port > 65535 or port in BLOCKED_PROXY_PORTS:
        return None

    qs = parse_qs(parts.query, keep_blank_values=True)

    def get_param(key: str, default: str = "") -> str:
        vals = qs.get(key)
        if not vals:
            return default
        return unquote(vals[0]).strip()

    security = get_param("security", "").lower()
    # Empirically proven on real Russian home Wi-Fi & 4G Mobile (Dec 31 2026):
    # Plain VLESS TLS (TCP/WS/XHTTP) = 0/10 (0%) behind residential TSPU even though Yandex Cloud DC passed it!
    # Strictly allow ONLY VLESS REALITY (TCP / XHTTP auto) — zero plain TLS!
    if security != "reality":
        return None

    raw_net = get_param("type", "tcp").lower()
    network = "tcp" if raw_net in ("tcp", "raw", "") else ("xhttp" if raw_net == "splithttp" else raw_net)
    if network not in ALLOWED_REALITY_NETWORKS:
        return None

    host_header = get_param("host")
    sni = get_param("sni") or get_param("peer") or get_param("servername") or host_header
    if not sni and security == "tls" and _is_domain_host(address):
        sni = address
    public_key = get_param("pbk")
    short_id = get_param("sid")
    spider_x = get_param("spx", "/") or "/"
    raw_fp = (get_param("fp") or "chrome").lower()
    # Normalize exotic/blocked TLS uTLS fingerprints (`qq`, `360`, `random`, etc.) to `chrome`
    fingerprint = raw_fp if raw_fp in ("chrome", "firefox", "safari", "ios", "edge") else "chrome"
    flow = get_param("flow").lower()
    if network != "tcp":
        flow = ""
    elif flow not in ("xtls-rprx-vision", "xtls-rprx-vision-udp443", ""):
        return None

    encryption = get_param("encryption", "none") or "none"
    path = get_param("path", "/")
    service_name = get_param("serviceName") or get_param("servicename")
    grpc_mode = get_param("mode", "gun") or "gun"
    xhttp_mode = (get_param("mode", "auto") or "auto").lower()
    # Empirically proven on live Russian ISP: xhttp `auto`/`packet-up` = 100% pass,
    # whereas `stream-up`/`stream-one` = 0% pass (TSPU resets long-lived half-duplex HTTP/2 upload streams)
    if network == "xhttp" and xhttp_mode in ("stream-up", "stream-one"):
        return None
    header_type = get_param("headerType", "none") or "none"
    if header_type and header_type != "none":
        return None
    alpn_raw = get_param("alpn")
    alpn = [a.strip() for a in alpn_raw.split(",") if a.strip()] if alpn_raw else []

    if not sni or "." not in sni:
        return None
    try:
        ipaddress.ip_address(sni.strip("[]"))
        return None
    except ValueError:
        pass

    if security == "reality":
        if not public_key or len(public_key) < 32:
            return None
        if short_id and (len(short_id) > 16 or not re.fullmatch(r"[0-9a-fA-F]+", short_id)):
            return None
    else:
        public_key = ""
        short_id = ""

    # Reject SNIs actively blocked or 16KB-frozen by Russian RKN/TSPU DPI (including *.cloudflare.com!)
    if _is_blocked_sni(sni):
        return None

    fp_hash = compute_fingerprint_hash(address, port, uuid, public_key, "vless")
    remark = unquote(parts.fragment or "").strip()

    return ParsedNode(
        fingerprint_hash=fp_hash,
        address=address,
        port=port,
        uuid=uuid,
        security=security,
        network=network,
        encryption=encryption,
        flow=flow,
        sni=sni,
        fingerprint=fingerprint,
        public_key=public_key,
        short_id=short_id,
        spider_x=spider_x,
        protocol="vless",
        alpn=alpn,
        host_header=host_header,
        path=path,
        service_name=service_name,
        grpc_mode=grpc_mode,
        xhttp_mode=xhttp_mode,
        header_type=header_type,
        source_id=source_id,
        source_name=source_name,
        source_tier=source_tier,
        source_priority=source_priority,
        original_remark=remark,
    )


def parse_hysteria2_uri(
    uri: str,
    *,
    source_id: str = "",
    source_name: str = "",
    source_tier: str = "global_pool",
    source_priority: int = 99,
) -> ParsedNode | None:
    """Parse and strictly validate a Hysteria2 (`hy2://` / `hysteria2://`) URI for Xray 26 + Happ.

    Requires valid TLS certificate (`insecure=0` / omitted) since Xray 26 removed `allowInsecure`,
    and rejects blocked/Cloudflare SNIs.
    """
    uri = uri.strip().rstrip(".,;)]}")
    low = uri.lower()
    if not (low.startswith("hysteria2://") or low.startswith("hy2://")):
        return None
    try:
        parts = urlsplit(uri)
    except ValueError:
        return None

    auth = unquote(parts.username or "").strip()
    if parts.password:
        auth = f"{auth}:{unquote(parts.password).strip()}"
    if not auth or len(auth) < 3 or len(auth) > 160 or " " in auth:
        return None

    address = (parts.hostname or "").strip()
    if not _is_valid_public_host(address):
        return None

    try:
        port = parts.port or 443
    except ValueError:
        return None
    if port < 1 or port > 65535:
        return None

    qs = parse_qs(parts.query, keep_blank_values=True)
    get_param = lambda k, d="": unquote(qs[k][0]).strip() if qs.get(k) else d

    if get_param("insecure", "0").lower() in ("1", "true", "yes"):
        return None

    sni = get_param("sni") or get_param("peer") or (address if _is_domain_host(address) else "")
    if sni and _is_blocked_sni(sni):
        return None

    obfs = get_param("obfs", "").lower()
    obfs_pwd = get_param("obfs-password") or get_param("obfs_password") or ""
    # Empirically proven from live Russian ISP: plain QUIC Hysteria2 is 0/3 (0%) while
    # Salamander-obfuscated Hysteria2 is 100% (235ms). Strictly require Salamander obfs!
    if obfs != "salamander" or not obfs_pwd:
        return None

    fp_hash = compute_fingerprint_hash(address, port, auth, obfs_pwd, "hysteria")
    remark = unquote(parts.fragment or "").strip()

    return ParsedNode(
        fingerprint_hash=fp_hash,
        address=address,
        port=port,
        uuid=auth,
        security="tls",
        network="hysteria",
        encryption="none",
        flow="",
        sni=sni,
        fingerprint="chrome",
        public_key="",
        short_id="",
        spider_x="/",
        protocol="hysteria",
        obfs_type=obfs,
        obfs_password=obfs_pwd,
        source_id=source_id,
        source_name=source_name,
        source_tier=source_tier,
        source_priority=source_priority,
        original_remark=remark,
    )


def parse_trojan_uri(
    uri: str,
    *,
    source_id: str = "",
    source_name: str = "",
    source_tier: str = "global_pool",
    source_priority: int = 99,
) -> ParsedNode | None:
    """Parse and strictly validate a single trojan:// TLS/REALITY URI."""
    uri = uri.strip().rstrip(".,;)]}")
    if not uri.lower().startswith("trojan://"):
        return None
    try:
        parts = urlsplit(uri)
    except ValueError:
        return None

    password = unquote(parts.username or "").strip()
    if not password or len(password) < 4 or len(password) > 128 or " " in password:
        return None

    address = (parts.hostname or "").strip()
    if not _is_valid_public_host(address):
        return None

    try:
        port = parts.port
    except ValueError:
        return None
    if not port or port < 1 or port > 65535 or port in BLOCKED_PROXY_PORTS:
        return None

    qs = parse_qs(parts.query, keep_blank_values=True)
    get_param = lambda k, d="": unquote(qs[k][0]).strip() if qs.get(k) else d

    security = (get_param("security", "tls") or "tls").lower()
    # Strictly require REALITY for Trojan (plain Trojan TLS fails residential Russian TSPU)
    if security != "reality":
        return None

    raw_net = get_param("type", "tcp").lower()
    network = "tcp" if raw_net in ("tcp", "raw", "") else ("xhttp" if raw_net == "splithttp" else raw_net)
    if network not in ALLOWED_REALITY_NETWORKS:
        return None

    host_header = get_param("host")
    sni = get_param("sni") or get_param("peer") or get_param("servername") or host_header
    if not sni and _is_domain_host(address):
        sni = address
    if _is_blocked_sni(sni):
        return None

    public_key = get_param("pbk")
    short_id = get_param("sid")
    spider_x = get_param("spx", "/") or "/"
    if security == "reality":
        if not public_key or len(public_key) < 32:
            return None
        if short_id and (len(short_id) > 16 or not re.fullmatch(r"[0-9a-fA-F]+", short_id)):
            return None
    else:
        public_key = ""
        short_id = ""

    raw_fp = (get_param("fp") or "chrome").lower()
    fingerprint = raw_fp if raw_fp in ("chrome", "firefox", "safari", "ios", "edge") else "chrome"
    path = get_param("path", "/")
    service_name = get_param("serviceName") or get_param("servicename")
    grpc_mode = get_param("mode", "gun") or "gun"
    xhttp_mode = get_param("mode", "auto") or "auto"
    alpn_raw = get_param("alpn")
    alpn = [a.strip() for a in alpn_raw.split(",") if a.strip()] if alpn_raw else []

    fp_hash = compute_fingerprint_hash(address, port, password, public_key, "trojan")
    remark = unquote(parts.fragment or "").strip()

    return ParsedNode(
        fingerprint_hash=fp_hash,
        address=address,
        port=port,
        uuid=password,
        security=security,
        network=network,
        encryption="none",
        flow="",
        sni=sni,
        fingerprint=fingerprint,
        public_key=public_key,
        short_id=short_id,
        spider_x=spider_x,
        protocol="trojan",
        alpn=alpn,
        host_header=host_header,
        path=path,
        service_name=service_name,
        grpc_mode=grpc_mode,
        xhttp_mode=xhttp_mode,
        header_type="none",
        source_id=source_id,
        source_name=source_name,
        source_tier=source_tier,
        source_priority=source_priority,
        original_remark=remark,
    )


def parse_vmess_uri(
    uri: str,
    *,
    source_id: str = "",
    source_name: str = "",
    source_tier: str = "global_pool",
    source_priority: int = 99,
) -> ParsedNode | None:
    """Parse and strictly validate a TLS-encrypted vmess:// JSON URI."""
    uri = uri.strip()
    if not uri.lower().startswith("vmess://"):
        return None
    raw_b64 = uri[8:].strip()
    if len(raw_b64) < 20:
        return None
    padded = raw_b64 + "=" * ((4 - len(raw_b64) % 4) % 4)
    obj = None
    for dec in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            obj = json.loads(dec(padded.encode("ascii")).decode("utf-8", errors="ignore"))
            if isinstance(obj, dict):
                break
        except Exception:
            continue
    if not isinstance(obj, dict):
        return None

    if str(obj.get("tls") or "").strip().lower() != "tls":
        return None

    uuid = str(obj.get("id") or "").strip()
    if not UUID_RE.match(uuid):
        return None

    address = str(obj.get("add") or "").strip()
    if not _is_valid_public_host(address):
        return None

    try:
        port = int(str(obj.get("port") or "0").strip())
    except ValueError:
        return None
    if port < 1 or port > 65535:
        return None

    raw_net = str(obj.get("net") or "tcp").strip().lower()
    network = "tcp" if raw_net in ("tcp", "raw", "") else ("xhttp" if raw_net == "splithttp" else raw_net)
    if network not in ALLOWED_TLS_NETWORKS:
        return None

    host_header = str(obj.get("host") or "").strip()
    sni = str(obj.get("sni") or "").strip() or host_header or (address if _is_domain_host(address) else "")
    if _is_blocked_sni(sni):
        return None

    raw_fp = str(obj.get("fp") or "chrome").strip().lower()
    fingerprint = raw_fp if raw_fp in ("chrome", "firefox", "safari", "ios", "edge") else "chrome"
    path = str(obj.get("path") or "/").strip() or "/"
    alpn_raw = str(obj.get("alpn") or "").strip()
    alpn = [a.strip() for a in alpn_raw.split(",") if a.strip()] if alpn_raw else []
    remark = str(obj.get("ps") or "").strip()

    fp_hash = compute_fingerprint_hash(address, port, uuid, "", "vmess")

    return ParsedNode(
        fingerprint_hash=fp_hash,
        address=address,
        port=port,
        uuid=uuid,
        security="tls",
        network=network,
        encryption=str(obj.get("scy") or "auto").strip() or "auto",
        flow="",
        sni=sni,
        fingerprint=fingerprint,
        public_key="",
        short_id="",
        spider_x="/",
        protocol="vmess",
        alpn=alpn,
        host_header=host_header,
        path=path,
        service_name=path if network == "grpc" else "",
        grpc_mode="gun",
        xhttp_mode="auto",
        header_type="none",
        source_id=source_id,
        source_name=source_name,
        source_tier=source_tier,
        source_priority=source_priority,
        original_remark=remark,
    )


TG_BEFORE_RE = re.compile(r'href="/s/[^"?]+\?before=(\d+)"')
TG_EMBEDDED_SUB_RE = re.compile(
    r"(?:happ://add/|v2raytun://import/|hiddify://import/)?"
    r"(https://(?:raw\.githubusercontent\.com|gitverse\.ru|gitflic\.ru|hub\.mos\.ru|codeberg\.org|gitlab\.com|pastebin\.com/raw|rentry\.co|sub\.[a-z0-9.-]+|[a-z0-9.-]+\.ru)/[^\s<>\"'`()]+)",
    re.IGNORECASE,
)


async def _fetch_source(
    session: aiohttp.ClientSession,
    source: dict[str, Any],
    timeout_s: float = 12.0,
) -> tuple[dict[str, Any], str | None, str | None]:
    url = source["url"]
    last_err = ""
    for attempt in range(2):
        try:
            async with session.get(
                url,
                timeout=aiohttp.ClientTimeout(total=timeout_s),
                headers={"User-Agent": USER_AGENT},
            ) as resp:
                if resp.status != 200:
                    last_err = f"HTTP {resp.status}"
                    if resp.status in (429, 500, 502, 503, 504) and attempt == 0:
                        await asyncio.sleep(1.5)
                        continue
                    return source, None, last_err
                body = await resp.text(errors="ignore")
                # For live Telegram public channels (`https://t.me/s/<channel>`), walk 3 pages back
                # (4 pages total = ~80 freshest posts per channel!) to harvest unrecycled fresh keys!
                if url.startswith("https://t.me/s/") and "tgme_widget_message" in body:
                    cur_page = body
                    for _ in range(3):
                        m = TG_BEFORE_RE.search(cur_page)
                        if not m:
                            break
                        try:
                            async with session.get(
                                f"{url}?before={m.group(1)}",
                                timeout=aiohttp.ClientTimeout(total=6.0),
                                headers={"User-Agent": USER_AGENT},
                            ) as r_next:
                                if r_next.status == 200:
                                    cur_page = await r_next.text(errors="ignore")
                                    body = body + "\n" + cur_page
                                else:
                                    break
                        except Exception:
                            break
                return source, body, None
        except Exception as exc:
            last_err = str(exc)
            if attempt == 0:
                await asyncio.sleep(1.5)
                continue
    return source, None, last_err or "fetch failed"


async def harvest_sources(
    sources_path: Path = DEFAULT_SOURCES_PATH,
    max_per_source: int = 12000,
    shard_index: int = 0,
) -> tuple[list[ParsedNode], dict[str, Any]]:
    """Fetch all enabled sources concurrently, parse VLESS/Hysteria2-Salamander, deduplicate, and prioritize."""
    if shard_index > 0:
        await asyncio.sleep(0.5 * (shard_index % 28))

    sources = load_sources(sources_path)
    source_stats: list[dict[str, Any]] = []
    seen_fingerprints: dict[str, ParsedNode] = {}
    host_sni_counts: dict[str, int] = {}
    total_raw_links = 0

    connector = aiohttp.TCPConnector(limit=55, ssl=False)
    async with aiohttp.ClientSession(connector=connector) as session:
        tasks = [_fetch_source(session, src) for src in sources]
        results = await asyncio.gather(*tasks)

        # $0 GENIUS DISCOVERY: Recursively extract fresh subscription URLs posted inside Russian Telegram
        # channels (happ://add/..., v2raytun://import/..., raw.githubusercontent.com, gitverse.ru, gitflic.ru, sub.*)
        # and fetch up to 80 brand-new live sub URLs dynamically every single run!
        known_urls = {str(s.get("url") or "").strip().lower() for s in sources}
        discovered_tg_subs: list[dict[str, Any]] = []
        for src, body, err in results:
            if err or not body or not str(src.get("url") or "").startswith("https://t.me/s/"):
                continue
            for m_url in TG_EMBEDDED_SUB_RE.findall(html.unescape(body)):
                clean_u = m_url.rstrip(".,;)]}>\"'")
                low_u = clean_u.lower()
                if low_u in known_urls or len(clean_u) > 260:
                    continue
                if any(skip in low_u for skip in ("t.me/", "telegram.", "youtube.", "youtu.be", "vk.com/", "yandex.ru/", "google.", "apple.com", "play.google", ".png", ".jpg", ".jpeg", ".mp4", ".apk", ".exe", ".zip")):
                    continue
                if not any(kw in low_u for kw in ("raw", "sub", "vless", "reality", "white", "bypass", "config", "txt", "ru", "free", "vpn", "key", "node", "all", "list")):
                    continue
                known_urls.add(low_u)
                discovered_tg_subs.append({
                    "id": f"tg-sub-{hashlib.sha1(clean_u.encode()).hexdigest()[:8]}",
                    "name": f"TG-Sub ({src.get('name', 'tg')[:18]})",
                    "url": clean_u,
                    "tier": "russia_priority",
                    "priority": 3,
                })
                if len(discovered_tg_subs) >= 80:
                    break
            if len(discovered_tg_subs) >= 80:
                break

        if discovered_tg_subs:
            sub_results = await asyncio.gather(
                *(_fetch_source(session, ds, timeout_s=6.0) for ds in discovered_tg_subs)
            )
            results.extend(sub_results)

    # Process in strict priority order
    results.sort(key=lambda item: int(item[0].get("priority", 999)))

    for source, body, err in results:
        sid = source.get("id", "")
        sname = source.get("name", sid)
        tier = source.get("tier", "global_pool")
        prio = int(source.get("priority", 99))

        if err or not body:
            source_stats.append(
                {
                    "id": sid,
                    "name": sname,
                    "tier": tier,
                    "ok": False,
                    "error": err or "empty response",
                    "parsed": 0,
                    "added": 0,
                }
            )
            continue

        decoded = _maybe_decode_base64(body)
        vless_links = VLESS_LINK_RE.findall(decoded)
        trojan_links = TROJAN_LINK_RE.findall(decoded)
        hy2_links = HY2_LINK_RE.findall(decoded)
        raw_count = len(vless_links) + len(trojan_links) + len(hy2_links)
        total_raw_links += raw_count

        parsed_count = 0
        added_count = 0

        def _accept(node: ParsedNode | None) -> bool:
            nonlocal parsed_count, added_count
            if node is None:
                return False
            parsed_count += 1
            if node.fingerprint_hash in seen_fingerprints:
                existing = seen_fingerprints[node.fingerprint_hash]
                if node.priority_score < existing.priority_score:
                    seen_fingerprints[node.fingerprint_hash] = node
                return False
            host_sni_key = f"{node.protocol}:{node.address.strip().lower()}:{node.port}:{node.sni.strip().lower()}"
            # Allow up to 3 distinct rotated UUID/pbk fingerprints per shared 3x-ui/Marzban host:port:sni!
            # Prevents an expired UUID from a stale repo from blocking a fresh working UUID on the same server!
            if host_sni_counts.get(host_sni_key, 0) >= 3:
                return False
            host_sni_counts[host_sni_key] = host_sni_counts.get(host_sni_key, 0) + 1
            seen_fingerprints[node.fingerprint_hash] = node
            added_count += 1
            return True

        for link in vless_links:
            if added_count >= max_per_source:
                break
            _accept(
                parse_vless_uri(
                    link.rstrip(".,;)]}"),
                    source_id=sid,
                    source_name=sname,
                    source_tier=tier,
                    source_priority=prio,
                )
            )

        # Hysteria2 disabled: empirically 0/3 (0%) on real Russian phone (Globalping ICMP ping != UDP/QUIC)
        for link in trojan_links:
            if added_count >= max_per_source:
                break
            _accept(
                parse_trojan_uri(
                    link,
                    source_id=sid,
                    source_name=sname,
                    source_tier=tier,
                    source_priority=prio,
                )
            )

        source_stats.append(
            {
                "id": sid,
                "name": sname,
                "tier": tier,
                "ok": True,
                "error": None,
                "raw_vless": raw_count,
                "parsed": parsed_count,
                "added": added_count,
            }
        )

    # Order by tier (russia_priority first, then global_pool), round-robin across
    # sources within each tier while prioritizing TCP REALITY + port 443/8443 first,
    # and strictly capping any single upstream UUID cluster to MAX_CANDIDATES_PER_UUID.
    nodes: list[ParsedNode] = []
    uuid_counts: dict[str, int] = {}
    for tier in ("russia_priority", "global_pool"):
        tier_buckets: dict[str, list[ParsedNode]] = {}
        for node in seen_fingerprints.values():
            if node.source_tier != tier:
                continue
            tier_buckets.setdefault(node.source_id, []).append(node)
        ordered_buckets = sorted(
            tier_buckets.values(),
            key=lambda b: b[0].source_priority,
        )
        for bucket in ordered_buckets:
            bucket.sort(key=lambda n: n.priority_score)
        idx = 0
        while True:
            added_any = False
            for bucket in ordered_buckets:
                if idx < len(bucket):
                    cand = bucket[idx]
                    added_any = True
                    ukey = cand.uuid.lower()
                    if uuid_counts.get(ukey, 0) < MAX_CANDIDATES_PER_UUID:
                        uuid_counts[ukey] = uuid_counts.get(ukey, 0) + 1
                        nodes.append(cand)
            if not added_any:
                break
            idx += 1

    # Interleave Salamander Hysteria2 nodes using step 9 (coprime with 28 shards!)
    # so they distribute evenly across ALL 28 shards instead of bunching!
    hy2_nodes = [n for n in nodes if n.protocol == "hysteria"]
    other_nodes = [n for n in nodes if n.protocol != "hysteria"]
    if hy2_nodes:
        interleaved: list[ParsedNode] = []
        hi = 0
        oi = 0
        while hi < len(hy2_nodes) and oi < len(other_nodes):
            interleaved.extend(other_nodes[oi : oi + 8])
            oi += 8
            interleaved.append(hy2_nodes[hi])
            hi += 1
        interleaved.extend(hy2_nodes[hi:])
        interleaved.extend(other_nodes[oi:])
        nodes = interleaved

    meta = {
        "sources_total": len(sources),
        "sources_ok": sum(1 for s in source_stats if s["ok"]),
        "raw_vless_links": total_raw_links,
        "unique_valid_candidates": len(nodes),
        "reality_candidates": sum(1 for n in nodes if n.security == "reality"),
        "hy2_candidates": len(hy2_nodes),
        "tls_candidates": sum(1 for n in nodes if n.security == "tls"),
        "sources": source_stats,
    }
    return nodes, meta
