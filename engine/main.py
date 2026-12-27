"""NULLGATE Automated Node Harvester, Verifier, JSON Injector & Edge Sync Runner.

Supports both standalone single-runner mode (`--shard-total 1`) and
distributed multi-shard GitHub Actions matrix mode (`--shard-total 3 --shard-index k --output-json ...`).

Orchestrates:
  1. Harvest & filter VLESS REALITY/TLS nodes from /data/sources.json
  2. Live Xray-core SOCKS5 verification (Strict Gemini + Real Exit GeoIP + Latency)
  3. Russia TCP reachability verification via Globalping (180+ RU probes) + check-host.net
  4. Full Happ-compatible Xray JSON injection (finalmask + RU split-tunneling)
  5. Save shard JSON artifact OR sanitized scan summary to /data/last_scan.json & sync to D1
"""

from __future__ import annotations

import argparse
import asyncio
from dataclasses import asdict
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import httpx

ENGINE_DIR = Path(__file__).resolve().parent
ROOT_DIR = ENGINE_DIR.parent
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from injector import build_production_config  # noqa: E402
from parser import DEFAULT_SOURCES_PATH, harvest_sources  # noqa: E402
from tester import (  # noqa: E402
    VerifiedServer,
    run_gemini_pool,
    tcp_prefilter,
    verify_russia_reachability,
)

LAST_SCAN_PATH = ROOT_DIR / "data" / "last_scan.json"


def _build_sync_payload(verified_servers: list[VerifiedServer]) -> list[dict[str, Any]]:
    """Build server records matching Cloudflare D1 `servers` table columns."""
    now = int(time.time())
    records: list[dict[str, Any]] = []
    for srv in verified_servers:
        node = srv.node
        xray_cfg = build_production_config(node, srv.remark)
        raw_params = node.to_raw_params()
        raw_params["exitIp"] = srv.exit_ip
        raw_params["ruPingMs"] = srv.ru_ping_ms
        raw_params["geminiPingMs"] = srv.gemini_ping_ms
        raw_params["ruNodesPassed"] = srv.ru_nodes_passed
        raw_params["ruNodesTotal"] = srv.ru_nodes_total
        raw_params["ruMobilePassed"] = srv.ru_mobile_passed
        raw_params["googleGl"] = srv.google_gl
        raw_params["googleClean"] = srv.google_clean

        records.append(
            {
                "id": f"srv_{node.fingerprint_hash[:12]}",
                "fingerprint_hash": node.fingerprint_hash,
                "exit_ip": srv.exit_ip,
                "country_code": srv.country_code,
                "country_name": srv.country_name,
                "flag": srv.flag,
                "remark": srv.remark,
                "protocol": node.protocol_label,
                "address": node.address,
                "port": node.port,
                "ping_ms": srv.ping_ms,
                "ru_verified": srv.ru_verified,
                "gemini_verified": srv.gemini_verified,
                "ru_nodes_passed": srv.ru_nodes_passed,
                "ru_nodes_total": srv.ru_nodes_total,
                "source_name": node.source_name,
                "raw_params_json": json.dumps(raw_params, ensure_ascii=False, separators=(",", ":")),
                "injected_xray_json": json.dumps(xray_cfg, ensure_ascii=False, separators=(",", ":")),
                "is_active": 1,
                "checked_at": srv.checked_at or now,
            }
        )
    return records


def _write_last_scan_summary(
    *,
    started_at: int,
    finished_at: int,
    harvest_meta: dict[str, Any],
    gemini_stats: dict[str, Any],
    ru_stats: dict[str, Any],
    verified_servers: list[VerifiedServer],
    sync_status: str,
) -> dict[str, Any]:
    """Write sanitized summary stats (NO secrets or raw private configs) to /data/last_scan.json."""
    summary: dict[str, Any] = {
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_seconds": max(0, finished_at - started_at),
        "trigger": os.environ.get("TRIGGER_REASON", "local"),
        "status": "ok" if verified_servers else "no_servers_verified",
        "sync_status": sync_status,
        "stats": {
            "sources_total": harvest_meta.get("sources_total", 0),
            "sources_ok": harvest_meta.get("sources_ok", 0),
            "raw_vless_links": harvest_meta.get("raw_vless_links", 0),
            "unique_candidates": harvest_meta.get("unique_valid_candidates", 0),
            "tested": gemini_stats.get("tested", 0),
            "gemini_verified": gemini_stats.get("gemini_verified", 0),
            "ru_checked": ru_stats.get("ru_checked", 0),
            "ru_verified": ru_stats.get("ru_verified", 0),
            "active": len(verified_servers),
        },
        "ru_nodes_used": ru_stats.get("ru_nodes_used", []),
        "failure_breakdown": gemini_stats.get("failure_breakdown", {}),
        "sources": harvest_meta.get("sources", []),
        "servers": [
            {
                "remark": s.remark,
                "country_code": s.country_code,
                "country_name": s.country_name,
                "flag": s.flag,
                "protocol": s.node.protocol_label,
                "ping_ms": s.ping_ms,
                "gemini_verified": s.gemini_verified,
                "ru_verified": s.ru_verified,
                "ru_nodes_passed": s.ru_nodes_passed,
                "ru_nodes_total": s.ru_nodes_total,
                "source_name": s.node.source_name,
            }
            for s in verified_servers
        ],
    }

    LAST_SCAN_PATH.parent.mkdir(parents=True, exist_ok=True)
    LAST_SCAN_PATH.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return summary


async def _push_to_edge_api(
    records: list[dict[str, Any]],
    scan_stats: dict[str, Any],
) -> str:
    """POST verified servers array to Cloudflare Pages internal sync endpoint."""
    base_url = (
        os.environ.get("SYNC_API_URL") or os.environ.get("NULLGATE_API_URL") or ""
    ).strip().rstrip("/")
    secret = (os.environ.get("INTERNAL_SYNC_SECRET") or "").strip()

    if not base_url:
        print("[SYNC] SYNC_API_URL not set — skipping remote push (local dry-run mode).")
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
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                endpoint,
                json=payload,
                headers={
                    "Authorization": f"Bearer {secret}",
                    "Content-Type": "application/json",
                    "User-Agent": "NULLGATE-Engine/2.5",
                },
            )
            if 200 <= resp.status_code < 300:
                print(
                    f"[SYNC] Pushed {len(records)} verified servers to {endpoint} "
                    f"(HTTP {resp.status_code})."
                )
                return f"synced_http_{resp.status_code}"
            print(f"[SYNC] ERROR: {endpoint} returned HTTP {resp.status_code}: {resp.text[:300]}")
            return f"failed_http_{resp.status_code}"
    except Exception as exc:
        print(f"[SYNC] ERROR pushing to {endpoint}: {exc}")
        return f"failed_{type(exc).__name__}"


def _print_summary_table(verified_servers: list[VerifiedServer]) -> None:
    print("\n" + "=" * 96)
    print(f"NULLGATE VERIFIED SERVERS ({len(verified_servers)} total)")
    print("=" * 96)
    if not verified_servers:
        print("No servers passed all 3 verification gates in this run.")
        print("=" * 96)
        return

    header = f"{'#':<3} {'Country / Remark':<26} {'Ping':>7} {'RU Check':>10} {'Protocol':<30} {'Source'}"
    print(header)
    print("-" * 96)
    for idx, srv in enumerate(verified_servers[:50], start=1):
        ru_str = f"{srv.ru_nodes_passed}/{srv.ru_nodes_total}"
        label = f"{srv.country_code} {srv.country_name}"
        if "#" in srv.remark:
            label += " " + srv.remark[srv.remark.index("#"):]
        print(
            f"{idx:<3} {label:<26} {srv.ping_ms:>5}ms {ru_str:>10} "
            f"{srv.node.protocol_label:<30} {srv.node.source_name}"
        )
    if len(verified_servers) > 50:
        print(f"... and {len(verified_servers) - 50} more verified servers.")
    print("=" * 96 + "\n")


async def run_pipeline(args: argparse.Namespace) -> int:
    started_at = int(time.time())
    shard_tag = (
        f"[SHARD {args.shard_index + 1}/{args.shard_total}] "
        if args.shard_total > 1
        else ""
    )
    print(f"{shard_tag}[1/4] Harvesting VLESS REALITY + Hysteria2 Salamander sources from data/sources.json...")
    candidates, harvest_meta = await harvest_sources(
        DEFAULT_SOURCES_PATH,
        shard_index=args.shard_index,
    )
    print(
        f"      Sources OK: {harvest_meta['sources_ok']}/{harvest_meta['sources_total']} | "
        f"Raw VLESS: {harvest_meta['raw_vless_links']} | "
        f"Unique valid: {harvest_meta['unique_valid_candidates']} "
        f"(REALITY: {harvest_meta['reality_candidates']}, TLS: {harvest_meta['tls_candidates']})"
    )

    if args.shard_total > 1:
        candidates = candidates[args.shard_index :: args.shard_total]
        print(
            f"      Shard partition {args.shard_index}/{args.shard_total}: "
            f"assigned {len(candidates)} disjoint candidates."
        )

    alive_cap = max(args.limit * 2, 120) if args.limit and args.limit > 0 else 4500
    candidates, tcp_stats = await tcp_prefilter(candidates, max_alive=alive_cap)
    print(
        f"      TCP Pre-Filter: {tcp_stats['tcp_alive']} alive / {tcp_stats['tcp_probed']} probed"
    )

    if args.limit and args.limit > 0:
        candidates = candidates[: args.limit]
        print(f"      Applying --limit {args.limit}: testing top {len(candidates)} live candidates.")

    print(
        f"{shard_tag}[2/4] Running Multi-Port Batch Xray-core pool (concurrency={args.concurrency}, "
        f"target_gemini={args.target_gemini}, budget={args.max_gate2_seconds}s)..."
    )
    gemini_verified, gemini_stats = await run_gemini_pool(
        candidates,
        concurrency=args.concurrency,
        target_verified=args.target_gemini,
        max_per_country=args.max_per_country_pool,
        max_duration_s=float(args.max_gate2_seconds),
    )
    print(
        f"      Tested: {gemini_stats['tested']} | "
        f"Gemini + GeoIP Verified: {gemini_stats['gemini_verified']} "
        f"({gemini_stats.get('countries_found', 0)} countries)"
    )
    if gemini_stats.get("failure_breakdown"):
        top_errs = ", ".join(
            f"{k}={v}" for k, v in list(gemini_stats["failure_breakdown"].items())[:5]
        )
        print(f"      Top rejections: {top_errs}")

    if args.gate2_only:
        finished_at = int(time.time())
        out_path = Path(args.output_json or f"/tmp/g2_shard_{args.shard_index}.json")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        bundle = {
            "shard_index": args.shard_index,
            "shard_total": args.shard_total,
            "started_at": started_at,
            "finished_at": finished_at,
            "harvest_meta": harvest_meta,
            "gemini_stats": gemini_stats,
            "candidates": [asdict(srv) for srv in gemini_verified],
        }
        out_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
        print(
            f"[SHARD-G2] Wrote {len(gemini_verified)} Gate-2 Gemini-verified candidates "
            f"to {out_path} ({finished_at - started_at}s)."
        )
        return 0

    print(
        f"{shard_tag}[3/4] Running Russia TCP reachability check via Globalping + check-host.net "
        f"(top {args.ru_candidates} geo-balanced candidates)..."
    )
    final_servers, ru_stats = await verify_russia_reachability(
        gemini_verified,
        top_n=args.ru_candidates,
        max_final=args.max_servers,
        max_per_country=args.max_per_country,
        shard_index=args.shard_index,
    )
    print(
        f"      RU nodes: {', '.join(ru_stats.get('ru_nodes_used', []))} | "
        f"Checked: {ru_stats['ru_checked']} | RU Verified: {ru_stats['ru_verified']}"
    )

    print(f"{shard_tag}[4/4] Injecting Happ-compatible Xray JSON (finalmask + RU split-tunneling)...")
    records = _build_sync_payload(final_servers)
    _print_summary_table(final_servers)

    finished_at = int(time.time())

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        shard_bundle = {
            "shard_index": args.shard_index,
            "shard_total": args.shard_total,
            "started_at": started_at,
            "finished_at": finished_at,
            "harvest_meta": harvest_meta,
            "gemini_stats": gemini_stats,
            "ru_stats": ru_stats,
            "records": records,
        }
        out_path.write_text(
            json.dumps(shard_bundle, ensure_ascii=False),
            encoding="utf-8",
        )
        print(f"[SHARD] Wrote {len(records)} verified records to {out_path} ({finished_at - started_at}s).")
        return 0

    if args.skip_sync:
        sync_status = "skipped_flag"
        print("[SYNC] Skipped remote push (--skip-sync).")
    else:
        sync_status = await _push_to_edge_api(
            records,
            {
                "scanned": gemini_stats["tested"],
                "verified": len(records),
                "active": len(records),
                "ru_verified": ru_stats["ru_verified"],
                "gemini_verified": gemini_stats["gemini_verified"],
                "status": "ok" if records else "empty",
            },
        )

    _write_last_scan_summary(
        started_at=started_at,
        finished_at=finished_at,
        harvest_meta=harvest_meta,
        gemini_stats=gemini_stats,
        ru_stats=ru_stats,
        verified_servers=final_servers,
        sync_status=sync_status,
    )
    print(f"[DONE] Summary saved to {LAST_SCAN_PATH} ({finished_at - started_at}s total).")
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="NULLGATE Stealth Node Harvester & Verifier")
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Cap number of candidates to test (0 = full scan until target-gemini reached).",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=64,
        help="Concurrent async proxy checks inside each Batch Xray-core instance.",
    )
    parser.add_argument(
        "--max-gate2-seconds",
        type=int,
        default=75,
        help="Hard wall-clock time budget (seconds) for Gate 2 so no shard ever stalls.",
    )
    parser.add_argument(
        "--target-gemini",
        type=int,
        default=115,
        help="Stop Gate 2 pool early once this many diverse exit-IP Gemini-verified nodes are found.",
    )
    parser.add_argument(
        "--max-per-country-pool",
        type=int,
        default=20,
        help="Per-country cap during Gate 2 Gemini testing to guarantee multi-country diversity.",
    )
    parser.add_argument(
        "--ru-candidates",
        type=int,
        default=115,
        help="Geo-balanced Gemini-verified nodes to verify from Russia via dual-ISP Globalping.",
    )
    parser.add_argument(
        "--max-servers",
        type=int,
        default=200,
        help="Maximum verified servers to retain per runner.",
    )
    parser.add_argument(
        "--max-per-country",
        type=int,
        default=24,
        help="Soft per-country cap during Gate 3 selection.",
    )
    parser.add_argument(
        "--shard-index",
        type=int,
        default=0,
        help="0-indexed shard slice for distributed GitHub Actions matrix scans.",
    )
    parser.add_argument(
        "--shard-total",
        type=int,
        default=1,
        help="Total number of parallel shards (1 = standalone mode).",
    )
    parser.add_argument(
        "--output-json",
        type=str,
        default="",
        help="Optional output path to export shard JSON artifact for merge_sync.py.",
    )
    parser.add_argument(
        "--skip-sync",
        action="store_true",
        help="Skip remote API sync even if SYNC_API_URL is set.",
    )
    parser.add_argument(
        "--gate2-only",
        action="store_true",
        help="Stop after Gate 2 (Xray + Gemini + GeoIP) and export raw VerifiedServer candidates for decongested Gate 3.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    raise SystemExit(asyncio.run(run_pipeline(parse_args())))
