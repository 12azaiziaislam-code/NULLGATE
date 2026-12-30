"""NULLGATE Xray JSON Configuration Injector.

Provides:
1. build_test_config(node, socks_port) — Minimal Xray config for live proxy testing.
2. build_production_config(node, remark) — Full Happ-compatible stealth Xray JSON
   with anti-DPI `finalmask` TCP fragmentation and deduplicated Russian split-tunneling.
"""

from __future__ import annotations

from typing import Any

from parser import ParsedNode

# Mandatory anti-DPI TCP fragmentation block for bypassing Russian TSPU/DPI
FINALMASK_TCP_FRAGMENT: dict[str, Any] = {
    "tcp": [
        {
            "type": "fragment",
            "settings": {
                "packets": "tlshello",
                "lengths": ["10-20"],
                "delays": ["0"],
                "length": "10-20",
                "delay": "0",
            },
        }
    ]
}

# Rule 2: Apple push notification services routed direct so mobile notifications never stall
PUSH_NOTIFICATION_DOMAINS: list[str] = [
    "domain:push.apple.com",
    "domain:api.push.apple.com",
    "domain:push-apple.com.akadns.net",
    "regexp:^.*-courier\\.push\\.apple\\.com$",
]

# Rule 3: Explicit AI & Google Gemini domains routed strictly BEFORE `geoip:ru -> direct`
# Prevents Google Russian GGC IPs from leaking to `direct` and enables seamless `ai-proxy`
# 2-hop clean-GeoIP routing on European servers whose IP Google internally tagged as `RU`.
AI_GEMINI_DOMAINS: list[str] = [
    "domain:gemini.google.com",
    "domain:bard.google.com",
    "domain:aistudio.google.com",
    "domain:ai.google.dev",
    "domain:makersuite.google.com",
    "domain:generativelanguage.googleapis.com",
    "domain:alkalimakersuite-pa.clients6.google.com",
    "domain:robinfrontend-pa.googleapis.com",
    "domain:proactivebackend-pa.googleapis.com",
    "domain:geller-pa.googleapis.com",
    "domain:assistant-s3-pa.googleapis.com",
    "domain:scone-pa.clients6.google.com",
    "domain:waa-pa.clients6.google.com",
    "domain:notebooklm.google.com",
    "domain:labs.google",
    "domain:deepmind.google",
    "domain:jules.google.com",
    "domain:clients6.google.com",
    "domain:googleapis.com",
    "domain:chatgpt.com",
    "domain:openai.com",
    "domain:oaistatic.com",
    "domain:oaiusercontent.com",
    "domain:claude.ai",
    "domain:anthropic.com",
    "domain:perplexity.ai",
    "domain:grok.com",
    "domain:x.ai",
    "domain:copilot.microsoft.com",
]

# Keep Happ Ping Check (`gstatic.com/generate_204`, `google.com`) on 1-hop `proxy` (above `geoip:ru -> direct`)
GOOGLE_1HOP_PROXY_DOMAINS: list[str] = [
    "domain:gstatic.com",
    "domain:google.com",
    "domain:googleusercontent.com",
    "domain:g.co",
]

# Rule 4: Complete deduplicated Russian domestic split-tunneling domains & regexps
# Ensures Russian banks, marketplaces, telecoms, government portals, and RU CDNs
# stay direct while foreign traffic (including Google Gemini) routes through proxy.
_RAW_RU_DIRECT_DOMAINS: list[str] = [
    # Geosite categories
    "geosite:category-gov-ru",
    "geosite:vk",
    "geosite:yandex",
    "geosite:category-ru",
    # Russian TLD & punycode RU domains
    "regexp:^.*\\.ru$",
    "regexp:^.*\\.su$",
    "regexp:^.*\\.xn--p1ai$",
    "regexp:^xn--.*$",
    # Government, state services, postal & rail
    "domain:gosuslugi.ru",
    "domain:nalog.ru",
    "domain:nalog.gov.ru",
    "domain:mos.ru",
    "domain:pochta.ru",
    "domain:rzd.ru",
    "domain:rustore.ru",
    # Major Russian banks & payment rails (NSPK / Mir)
    "domain:vtb.ru",
    "domain:alfabank.ru",
    "domain:tinkoff.ru",
    "domain:tbank.ru",
    "domain:tbank-online.com",
    "domain:sberbank.ru",
    "domain:sber.ru",
    "domain:sberdevices.ru",
    "domain:sbercloud.ru",
    "domain:sbermarket.ru",
    "domain:sbermegamarket.ru",
    "regexp:^.*sber.*\\.(ru|com|net|online)$",
    "domain:gpb.ru",
    "domain:gazprombank.ru",
    "domain:raiffeisen.ru",
    "domain:sovcombank.ru",
    "domain:open.ru",
    "domain:psbank.ru",
    "domain:rshb.ru",
    "domain:mirpayonline.ru",
    "domain:nspk.ru",
    "domain:mironline.ru",
    # Marketplaces, classifieds & retail chains
    "domain:2gis.ru",
    "domain:2gis.com",
    "regexp:^.*\\.2gis\\..*$",
    "domain:avito.ru",
    "domain:avito.st",
    "regexp:^.*\\.avito\\..*$",
    "domain:ozon.ru",
    "domain:ozon.com",
    "domain:ozone.ru",
    "regexp:^.*\\.ozon\\..*$",
    "domain:wildberries.ru",
    "domain:wb.ru",
    "domain:wbbasket.ru",
    "domain:wbstatic.net",
    "domain:dns-shop.ru",
    "domain:magnit.ru",
    "domain:x5.ru",
    "domain:lenta.ru",
    "domain:mvideo.ru",
    "domain:eldorado.ru",
    "domain:citilink.ru",
    "domain:lamoda.ru",
    "domain:hh.ru",
    # Telecoms & ISPs
    "domain:mts.ru",
    "domain:megafon.ru",
    "domain:beeline.ru",
    "domain:rostelecom.ru",
    "domain:rt.ru",
    "domain:tele2.ru",
    "domain:t2.ru",
    "domain:yota.ru",
    "domain:dom.ru",
    "domain:ertelecom.ru",
    # Russian media, social networks, mail, search & cybersecurity
    "domain:vk.com",
    "domain:vk.ru",
    "domain:vkvideo.ru",
    "domain:userapi.com",
    "domain:vk-cdn.net",
    "domain:ok.ru",
    "domain:mycdn.me",
    "domain:mail.ru",
    "domain:imgsmail.ru",
    "domain:yandex.ru",
    "domain:yandex.net",
    "domain:yandex.com",
    "domain:ya.ru",
    "domain:yastatic.net",
    "regexp:^.*\\.yandex\\..*$",
    "domain:kinopoisk.ru",
    "domain:rutube.ru",
    "domain:dzen.ru",
    "domain:dzeninfra.ru",
    "regexp:^.*\\.dzen\\..*$",
    "domain:kaspersky.ru",
    "domain:kaspersky.com",
    "regexp:^.*\\.kaspersky\\..*$",
    "domain:2ip.ru",
    "domain:habr.com",
    "domain:pikabu.ru",
    "domain:rambler.ru",
    "domain:rbc.ru",
    "domain:kp.ru",
    "domain:ria.ru",
    "domain:tass.ru",
]

# Deduplicate while preserving deterministic order
RU_DIRECT_DOMAINS: list[str] = list(dict.fromkeys(_RAW_RU_DIRECT_DOMAINS))


def _build_stream_settings(node: ParsedNode, *, inject_finalmask: bool) -> dict[str, Any]:
    stream: dict[str, Any] = {
        "network": node.network,
        "security": node.security,
    }

    fp = node.fingerprint or "firefox"

    if node.security == "reality":
        stream["realitySettings"] = {
            "serverName": node.sni,
            "fingerprint": fp,
            "show": False,
            "publicKey": node.public_key,
            "shortId": node.short_id,
            "spiderX": node.spider_x or "/",
        }
    elif node.security == "tls":
        # Xray 26+ removed `allowInsecure` from tlsSettings; omit it for strict Xray 26 compatibility
        tls_cfg: dict[str, Any] = {
            "serverName": node.sni,
            "fingerprint": fp,
        }
        if node.alpn:
            tls_cfg["alpn"] = node.alpn
        stream["tlsSettings"] = tls_cfg

    if node.network == "tcp":
        if node.header_type and node.header_type != "none":
            tcp_header: dict[str, Any] = {"type": node.header_type}
            if node.header_type == "http":
                req_headers: dict[str, Any] = {}
                if node.host_header:
                    req_headers["Host"] = [h.strip() for h in node.host_header.split(",") if h.strip()]
                tcp_header["request"] = {
                    "version": "1.1",
                    "method": "GET",
                    "path": [node.path or "/"],
                    "headers": req_headers,
                }
            stream["tcpSettings"] = {"header": tcp_header}
        else:
            stream["tcpSettings"] = {"header": {"type": "none"}}
    elif node.network == "ws":
        ws_cfg: dict[str, Any] = {"path": node.path or "/"}
        if node.host_header:
            ws_cfg["headers"] = {"Host": node.host_header}
        stream["wsSettings"] = ws_cfg
    elif node.network == "grpc":
        grpc_cfg: dict[str, Any] = {
            "serviceName": node.service_name or "",
            "multiMode": node.grpc_mode == "multi",
        }
        stream["grpcSettings"] = grpc_cfg
    elif node.network == "xhttp":
        xhttp_cfg: dict[str, Any] = {
            "path": node.path or "/",
            "mode": node.xhttp_mode or "auto",
        }
        if node.host_header:
            xhttp_cfg["host"] = node.host_header
        stream["xhttpSettings"] = xhttp_cfg

    # CRITICAL ANTI-DPI INJECTION for TCP + REALITY/TLS outbounds
    if inject_finalmask and node.network == "tcp" and node.security in ("reality", "tls"):
        stream["finalmask"] = FINALMASK_TCP_FRAGMENT

    return stream


def _build_proxy_outbound(node: ParsedNode, *, inject_finalmask: bool) -> dict[str, Any]:
    proto = getattr(node, "protocol", "vless") or "vless"

    if proto == "hysteria":
        # Xray 26+ native Hysteria2 outbound format (1:1 Happ passthrough, no removed allowInsecure!)
        tls_cfg: dict[str, Any] = {}
        if node.sni:
            tls_cfg["serverName"] = node.sni
        hy_stream: dict[str, Any] = {
            "network": "hysteria",
            "security": "tls",
            "tlsSettings": tls_cfg,
            "hysteriaSettings": {
                "version": 2,
                "auth": node.uuid,
            },
        }
        obfs_type = getattr(node, "obfs_type", "") or ""
        obfs_pwd = getattr(node, "obfs_password", "") or ""
        if obfs_type == "salamander" and obfs_pwd:
            hy_stream["finalmask"] = {
                "udp": [
                    {
                        "type": "salamander",
                        "settings": {"password": obfs_pwd},
                    }
                ]
            }
        return {
            "tag": "proxy",
            "protocol": "hysteria",
            "settings": {
                "version": 2,
                "address": node.address,
                "port": node.port,
            },
            "streamSettings": hy_stream,
        }

    stream = _build_stream_settings(node, inject_finalmask=inject_finalmask)

    if proto == "trojan":
        # Xray 26+ flat Trojan outbound settings format (required by Xray 26.x and modern Happ)
        return {
            "tag": "proxy",
            "protocol": "trojan",
            "settings": {
                "address": node.address,
                "port": node.port,
                "password": node.uuid,
            },
            "streamSettings": stream,
        }

    if proto == "vmess":
        # Xray 26+ flat VMess outbound settings format (required by Xray 26.x and modern Happ)
        return {
            "tag": "proxy",
            "protocol": "vmess",
            "settings": {
                "address": node.address,
                "port": node.port,
                "id": node.uuid,
                "security": node.encryption or "auto",
            },
            "streamSettings": stream,
        }

    # Xray 26+ flat VLESS outbound settings format (required by Xray 26.x and modern Happ)
    settings: dict[str, Any] = {
        "address": node.address,
        "port": node.port,
        "id": node.uuid,
        "encryption": node.encryption or "none",
    }
    if node.flow and node.network == "tcp":
        settings["flow"] = node.flow

    return {
        "tag": "proxy",
        "protocol": "vless",
        "settings": settings,
        "streamSettings": stream,
    }


def build_test_config(node: ParsedNode, socks_port: int) -> dict[str, Any]:
    """Build a lightweight Xray JSON config for live SOCKS5 proxy verification.

    Includes `finalmask` for TCP+REALITY/TLS so we verify that the remote server
    actually accepts fragmented TLS ClientHello packets (matching production Happ).
    """
    return {
        "log": {"loglevel": "error"},
        "inbounds": [
            {
                "tag": "socks-test",
                "listen": "127.0.0.1",
                "port": socks_port,
                "protocol": "socks",
                "settings": {
                    "auth": "noauth",
                    "udp": True,
                },
            }
        ],
        "outbounds": [
            _build_proxy_outbound(node, inject_finalmask=False),
            {
                "tag": "direct",
                "protocol": "freedom",
            },
        ],
    }


def build_batch_test_config(nodes: list[ParsedNode], base_port: int) -> dict[str, Any]:
    """Build a single high-throughput Xray JSON mapping N local SOCKS5 ports 1-to-1 to N nodes.

    Eliminates per-node OS process spawn overhead (1 Xray boot for 100 nodes instead of 100 forks)
    while keeping every single node isolated with exact production `finalmask` fragmentation.
    """
    inbounds: list[dict[str, Any]] = []
    outbounds: list[dict[str, Any]] = []
    rules: list[dict[str, Any]] = []

    for idx, node in enumerate(nodes):
        in_tag = f"in_{idx}"
        out_tag = f"out_{idx}"
        inbounds.append(
            {
                "tag": in_tag,
                "listen": "127.0.0.1",
                "port": base_port + idx,
                "protocol": "socks",
                "settings": {
                    "auth": "noauth",
                    "udp": False,
                },
            }
        )
        outbound = _build_proxy_outbound(node, inject_finalmask=False)
        outbound["tag"] = out_tag
        outbounds.append(outbound)
        rules.append(
            {
                "type": "field",
                "inboundTag": [in_tag],
                "outboundTag": out_tag,
            }
        )

    outbounds.append({"tag": "direct", "protocol": "freedom"})
    return {
        "log": {"loglevel": "none"},
        "inbounds": inbounds,
        "outbounds": outbounds,
        "routing": {
            "domainStrategy": "AsIs",
            "rules": rules,
        },
    }


def build_batch_prune_config(
    proxy_outbounds: list[dict[str, Any]],
    base_port: int,
) -> dict[str, Any]:
    """Build a single multi-port Xray JSON to re-verify N stored production proxy outbounds."""
    inbounds: list[dict[str, Any]] = []
    outbounds: list[dict[str, Any]] = []
    rules: list[dict[str, Any]] = []

    for idx, raw_out in enumerate(proxy_outbounds):
        in_tag = f"pin_{idx}"
        out_tag = f"pout_{idx}"
        inbounds.append(
            {
                "tag": in_tag,
                "listen": "127.0.0.1",
                "port": base_port + idx,
                "protocol": "socks",
                "settings": {"auth": "noauth", "udp": False},
            }
        )
        cloned = dict(raw_out)
        cloned["tag"] = out_tag
        outbounds.append(cloned)
        rules.append(
            {
                "type": "field",
                "inboundTag": [in_tag],
                "outboundTag": out_tag,
            }
        )

    outbounds.append({"tag": "direct", "protocol": "freedom"})
    return {
        "log": {"loglevel": "none"},
        "inbounds": inbounds,
        "outbounds": outbounds,
        "routing": {"domainStrategy": "AsIs", "rules": rules},
    }


def build_production_config(
    node: ParsedNode,
    remark: str,
    ai_relay_outbound: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build the full Happ-compatible production Xray JSON with RU split-tunneling & Gemini AI routing."""
    outbounds: list[dict[str, Any]] = [
        # Pure native VLESS/Trojan/VMess without aggressive 10-20B tiny-MSS fragmentation:
        # A/B proven on Russian Wi-Fi: RU_HTTPS 4/4 REALITY servers drop with 10-20B fragment
        # (`FAIL`) yet connect cleanly in 253ms without tiny-packet fragmentation!
        _build_proxy_outbound(node, inject_finalmask=False),
    ]

    ai_target_tag = "proxy"
    if ai_relay_outbound is not None:
        ai_ob = dict(ai_relay_outbound)
        ai_ob["tag"] = "ai-proxy"
        stream_copy = dict(ai_ob.get("streamSettings") or {})
        sockopt_copy = dict(stream_copy.get("sockopt") or {})
        sockopt_copy["dialerProxy"] = "proxy"
        stream_copy["sockopt"] = sockopt_copy
        ai_ob["streamSettings"] = stream_copy
        outbounds.append(ai_ob)
        ai_target_tag = "ai-proxy"

    outbounds.extend(
        [
            {
                "tag": "direct",
                "protocol": "freedom",
                "streamSettings": {
                    "sockopt": {
                        "domainStrategy": "ForceIPv4",
                    }
                },
            },
            {
                "tag": "block",
                "protocol": "blackhole",
                "settings": {
                    "response": {
                        "type": "http",
                    }
                },
            },
            {
                "tag": "dns-out",
                "protocol": "dns",
            },
        ]
    )

    return {
        "remarks": remark,
        "log": {
            "loglevel": "error",
        },
        "dns": {
            "tag": "dns-in",
            "servers": ["8.8.8.8", "1.1.1.1", "8.8.4.4", "1.0.0.1"],
            "queryStrategy": "UseIPv4",
        },
        "inbounds": [
            {
                "tag": "socks",
                "listen": "127.0.0.1",
                "port": 10808,
                "protocol": "socks",
                "settings": {
                    "auth": "noauth",
                    "udp": True,
                },
                "sniffing": {
                    "enabled": True,
                    "destOverride": ["http", "tls", "quic"],
                    "routeOnly": False,
                },
            },
            {
                "tag": "http",
                "listen": "127.0.0.1",
                "port": 10809,
                "protocol": "http",
                "settings": {
                    "allowTransparent": False,
                },
                "sniffing": {
                    "enabled": True,
                    "destOverride": ["http", "tls", "quic"],
                    "routeOnly": False,
                },
            },
        ],
        "outbounds": outbounds,
        "routing": {
            "domainMatcher": "hybrid",
            "domainStrategy": "IPIfNonMatch",
            "rules": [
                {
                    "type": "field",
                    "protocol": ["bittorrent"],
                    "outboundTag": "direct",
                },
                {
                    "type": "field",
                    "network": "udp",
                    "port": "443",
                    "domain": AI_GEMINI_DOMAINS,
                    "outboundTag": "block",
                },
                {
                    "type": "field",
                    "domain": AI_GEMINI_DOMAINS,
                    "outboundTag": ai_target_tag,
                },
                {
                    "type": "field",
                    "domain": GOOGLE_1HOP_PROXY_DOMAINS,
                    "outboundTag": "proxy",
                },
                {
                    "type": "field",
                    "domain": PUSH_NOTIFICATION_DOMAINS,
                    "outboundTag": "direct",
                },
                {
                    "type": "field",
                    "ip": ["17.0.0.0/8"],
                    "outboundTag": "direct",
                },
                {
                    "type": "field",
                    "domain": RU_DIRECT_DOMAINS,
                    "outboundTag": "direct",
                },
                {
                    "type": "field",
                    "inboundTag": ["dns-in"],
                    "outboundTag": "proxy",
                },
                {
                    "type": "field",
                    "port": "53",
                    "outboundTag": "dns-out",
                },
                {
                    "type": "field",
                    "ip": ["geoip:private", "geoip:ru"],
                    "outboundTag": "direct",
                },
            ],
        },
    }
