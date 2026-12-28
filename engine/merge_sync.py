"""NULLGATE Multi-Shard Aggregator & Production Edge Sync.

Merges verified server JSON artifacts from parallel GitHub Actions scan shards,
deduplicates strictly by exit IP & fingerprint, enforces global country balance,
updates sequential country remarks inside each injected Xray JSON config,
pushes the unified fleet to Cloudflare D1, and writes /data/last_scan.json.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import httpx

ENGINE_DIR = Path(__file__).resolve().parent
ROOT_DIR = ENGINE_DIR.parent
LAST_SCAN_PATH = ROOT_DIR / "data" / "last_scan.json"


MOBILE_FRIENDLY_PORTS = {443, 8443, 2053, 2083, 2087, 2096}
MAX_PER_UUID_FLEET = 360
MAX_PER_EXIT_IP_FLEET = 16


def _extract_uuid(rec: dict[str, Any]) -> str:
    raw = rec.get("raw_params_json")
    if isinstance(raw, str):
        try:
            return str(json.loads(raw).get("uuid") or "").strip().lower()
        except Exception:
            return ""
    if isinstance(raw, dict):
        return str(raw.get("uuid") or "").strip().lower()
    return ""


def _record_rank(rec: dict[str, Any]) -> tuple[float, int, int, int, int]:
    """Rank 100%-pass RU TLS ratio -> native Google-clean GeoIP -> mobile port -> TCP REALITY -> lowest ping."""
    ru_passed = int(rec.get("ru_nodes_passed") or 0)
    ru_total = max(1, int(rec.get("ru_nodes_total") or 2))
    pass_ratio = ru_passed / ru_total
    port = int(rec.get("port") or 0)
    proto = str(rec.get("protocol") or "").upper()
    is_tcp_reality = 0 if ("TCP" in proto and "REALITY" in proto) else 1
    ping = int(rec.get("ping_ms") or 9999)
    google_clean = 1
    raw = rec.get("raw_params_json")
    if isinstance(raw, str):
        try:
            if json.loads(raw).get("googleClean") is True:
                google_clean = 0
        except Exception:
            pass
    elif isinstance(raw, dict) and raw.get("googleClean") is True:
        google_clean = 0
    return (
        -pass_ratio,
        google_clean,
        0 if port in MOBILE_FRIENDLY_PORTS else 1,
        is_tcp_reality,
        ping,
    )


async def push_merged_to_edge(
    records: list[dict[str, Any]],
    scan_stats: dict[str, Any],
) -> str:
    base_url = (
        os.environ.get("SYNC_API_URL") or os.environ.get("NULLGATE_API_URL") or ""
    ).strip().rstrip("/")
    secret = (os.environ.get("INTERNAL_SYNC_SECRET") or "").strip()

    if not base_url:
        print("[SYNC] SYNC_API_URL not set — skipping remote push.")
        return "skipped_no_url"
    if not secret:
        print("[SYNC] INTERNAL_SYNC_SECRET not set — skipping remote push.")
        return "skipped_no_secret"

    endpoint = f"{base_url}/api/internal/sync-servers"
    payload = {
        "scanned_at": int(time.time()),
        "scan_stats": scan_stats,
        "servers": records,
    }

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(
                endpoint,
                json=payload,
                headers={
                    "Authorization": f"Bearer {secret}",
                    "Content-Type": "application/json",
                    "User-Agent": "NULLGATE-MergeSync/2.5",
                },
            )
            if 200 <= resp.status_code < 300:
                print(
                    f"[SYNC] Pushed {len(records)} merged verified servers to {endpoint} "
                    f"(HTTP {resp.status_code})."
                )
                return f"synced_http_{resp.status_code}"
            print(f"[SYNC] ERROR: {endpoint} returned HTTP {resp.status_code}: {resp.text[:400]}")
            return f"failed_http_{resp.status_code}"
    except Exception as exc:
        print(f"[SYNC] ERROR pushing to {endpoint}: {exc}")
        return f"failed_{type(exc).__name__}"


def _renumber_remarks(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Assign clean sequential per-country remarks and sync them inside injected_xray_json."""
    country_counts: dict[str, int] = {}
    for rec in records:
        cc = str(rec.get("country_code") or "XX").upper()
        flag = str(rec.get("flag") or "🌐")
        cname = str(rec.get("country_name") or cc)
        cnt = country_counts.get(cc, 0) + 1
        country_counts[cc] = cnt
        remark = f"{flag} {cname}" if cnt == 1 else f"{flag} {cname} #{cnt}"
        rec["remark"] = remark

        raw_xray = rec.get("injected_xray_json")
        if isinstance(raw_xray, str):
            try:
                cfg = json.loads(raw_xray)
                cfg["remarks"] = remark
                rec["injected_xray_json"] = json.dumps(
                    cfg, ensure_ascii=False, separators=(",", ":")
                )
            except Exception:
                pass
        elif isinstance(raw_xray, dict):
            raw_xray["remarks"] = remark
            rec["injected_xray_json"] = json.dumps(
                raw_xray, ensure_ascii=False, separators=(",", ":")
            )
    return records


async def run_merge(args: argparse.Namespace) -> int:
    input_dir = Path(args.input_dir)
    shard_files = sorted(input_dir.rglob("shard_*.json"))
    if not shard_files:
        print(f"[MERGE] ERROR: No shard_*.json files found under {input_dir}")
        return 1

    print(f"[MERGE] Loading {len(shard_files)} shard artifacts...")
    shards = [json.loads(p.read_text(encoding="utf-8")) for p in shard_files]

    started_at = min(int(s.get("started_at", int(time.time()))) for s in shards)
    finished_at = int(time.time())
    harvest_meta = max(
        (s.get("harvest_meta") or {} for s in shards),
        key=lambda m: int(m.get("sources_ok") or 0),
        default={},
    )

    total_tested = sum(int((s.get("gemini_stats") or {}).get("tested", 0)) for s in shards)
    total_gemini = sum(int((s.get("gemini_stats") or {}).get("gemini_verified", 0)) for s in shards)
    total_ru_checked = sum(int((s.get("ru_stats") or {}).get("ru_checked", 0)) for s in shards)

    ru_nodes_set: set[str] = set()
    failure_totals: dict[str, int] = {}
    all_records: list[dict[str, Any]] = []

    for s in shards:
        for n in (s.get("ru_stats") or {}).get("ru_nodes_used") or []:
            ru_nodes_set.add(str(n))
        for k, v in ((s.get("gemini_stats") or {}).get("failure_breakdown") or {}).items():
            failure_totals[k] = failure_totals.get(k, 0) + int(v)
        all_records.extend(s.get("records") or [])

    # Sort all verified records: 2/2 Russian consumer ISPs -> mobile-friendly port -> lowest RU ping
    all_records.sort(key=_record_rank)

    # Deduplicate strictly by address:port & fingerprint_hash, allowing up to 4 distinct Russian
    # White-CIDR ingress relays sharing an EU exit IP while capping per-UUID clusters.
    per_exit_ip: dict[str, int] = {}
    seen_endpoints: set[str] = set()
    seen_fps: set[str] = set()
    per_uuid: dict[str, int] = {}
    per_country: dict[str, int] = {}
    merged: list[dict[str, Any]] = []
    overflow: list[dict[str, Any]] = []

    for rec in all_records:
        fp = str(rec.get("fingerprint_hash") or "")
        endpoint = f"{str(rec.get('address') or '').strip().lower()}:{rec.get('port')}"
        exit_ip = str(rec.get("exit_ip") or endpoint)
        if not fp or fp in seen_fps or endpoint in seen_endpoints:
            continue
        if per_exit_ip.get(exit_ip, 0) >= MAX_PER_EXIT_IP_FLEET:
            continue
        ukey = _extract_uuid(rec)
        if ukey and per_uuid.get(ukey, 0) >= MAX_PER_UUID_FLEET:
            continue
        seen_fps.add(fp)
        seen_endpoints.add(endpoint)
        per_exit_ip[exit_ip] = per_exit_ip.get(exit_ip, 0) + 1
        if ukey:
            per_uuid[ukey] = per_uuid.get(ukey, 0) + 1

        cc = str(rec.get("country_code") or "XX").upper()
        if per_country.get(cc, 0) < args.max_per_country:
            merged.append(rec)
            per_country[cc] = per_country.get(cc, 0) + 1
            if len(merged) >= args.max_servers:
                break
        else:
            overflow.append(rec)

    for rec in overflow:
        if len(merged) >= args.max_servers:
            break
        merged.append(rec)

    merged.sort(key=_record_rank)
    merged = _renumber_remarks(merged)

    countries_count = len({str(r.get("country_code", "")).upper() for r in merged})
    avg_ping = (
        round(sum(int(r.get("ping_ms") or 0) for r in merged) / len(merged))
        if merged
        else 0
    )
    print(
        f"[MERGE] Unified fleet: {len(merged)} verified servers across {countries_count} countries "
        f"(avg RU ping: {avg_ping}ms | total tested: {total_tested} | gemini ok: {total_gemini} | "
        f"ru checked: {total_ru_checked})."
    )

    scan_stats = {
        "scanned": total_tested,
        "verified": len(merged),
        "active": len(merged),
        "ru_verified": len(merged),
        "gemini_verified": total_gemini,
        "countries": countries_count,
        "shards": len(shards),
        "status": "ok" if merged else "empty",
    }

    # Strip internal helper-only fields before posting to edge API
    api_records = [
        {k: v for k, v in rec.items() if k not in ("exit_ip", "ru_nodes_passed", "ru_nodes_total")}
        for rec in merged
    ]

    if args.skip_sync:
        sync_status = "skipped_flag"
    else:
        sync_status = await push_merged_to_edge(api_records, scan_stats)

    summary = {
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_seconds": max(0, finished_at - started_at),
        "trigger": os.environ.get("TRIGGER_REASON", "matrix"),
        "shards_merged": len(shards),
        "status": "ok" if merged else "no_servers_verified",
        "sync_status": sync_status,
        "stats": {
            "sources_total": harvest_meta.get("sources_total", 0),
            "sources_ok": harvest_meta.get("sources_ok", 0),
            "raw_vless_links": harvest_meta.get("raw_vless_links", 0),
            "unique_candidates": harvest_meta.get("unique_valid_candidates", 0),
            "tested": total_tested,
            "gemini_verified": total_gemini,
            "ru_checked": total_ru_checked,
            "ru_verified": len(merged),
            "active": len(merged),
            "countries": countries_count,
        },
        "ru_nodes_used": sorted(ru_nodes_set),
        "failure_breakdown": dict(
            sorted(failure_totals.items(), key=lambda kv: kv[1], reverse=True)[:10]
        ),
        "sources": harvest_meta.get("sources", []),
        "servers": [
            {
                "remark": r["remark"],
                "country_code": r["country_code"],
                "country_name": r["country_name"],
                "flag": r["flag"],
                "protocol": r["protocol"],
                "ping_ms": r["ping_ms"],
                "gemini_verified": r.get("gemini_verified", 1),
                "ru_verified": r.get("ru_verified", 1),
                "ru_nodes_passed": r.get("ru_nodes_passed", 1),
                "ru_nodes_total": r.get("ru_nodes_total", 1),
                "source_name": r.get("source_name", ""),
            }
            for r in merged
        ],
    }

    LAST_SCAN_PATH.parent.mkdir(parents=True, exist_ok=True)
    LAST_SCAN_PATH.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"[DONE] Saved merged telemetry to {LAST_SCAN_PATH}.")
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="NULLGATE Multi-Shard Merge & Edge Sync")
    parser.add_argument("--input-dir", type=str, required=True, help="Directory containing shard_*.json files.")
    parser.add_argument("--max-servers", type=int, default=350, help="Maximum unified active servers to sync.")
    parser.add_argument("--max-per-country", type=int, default=35, help="Soft per-country cap.")
    parser.add_argument("--skip-sync", action="store_true", help="Skip edge API push.")
    return parser.parse_args()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    raise SystemExit(asyncio.run(run_merge(parse_args())))
