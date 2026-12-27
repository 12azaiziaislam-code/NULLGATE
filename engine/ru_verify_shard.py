"""NULLGATE Decongested Stage-2 Russian 4G + Broadband Verifier (`ru-verify` shard).

Reads all 20 Gate-2 JSON artifacts (`g2_shard_*.json`) produced by Stage 1 (`scan-shard`),
deduplicates deterministically by fingerprint_hash and address:port BEFORE spending any
Globalping credits, balances countries round-robin (EU/Nordic prioritized), slices the
disjoint 1/N partition for this polite `ru-verify` VM, runs uncongested Dual-4G Globalping
verification (`concurrency=2`), injects full Happ Xray JSON configs, and outputs a standard
`shard_{k}.json` artifact consumed directly by `engine/merge_sync.py`.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path
from typing import Any

ENGINE_DIR = Path(__file__).resolve().parent
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from main import _build_sync_payload, _print_summary_table  # noqa: E402
from parser import ParsedNode  # noqa: E402
from tester import (  # noqa: E402
    VerifiedServer,
    _select_diverse_shortlist,
    verify_russia_reachability,
)


def _reconstruct_verified_server(item: dict[str, Any]) -> VerifiedServer | None:
    raw_node = item.get("node")
    if not isinstance(raw_node, dict):
        return None
    try:
        node = ParsedNode(**raw_node)
        return VerifiedServer(
            node=node,
            exit_ip=str(item.get("exit_ip") or ""),
            country_code=str(item.get("country_code") or "XX").upper(),
            country_name=str(item.get("country_name") or "Unknown"),
            flag=str(item.get("flag") or "🌐"),
            ping_ms=int(item.get("ping_ms") or 500),
            gemini_ping_ms=int(item.get("gemini_ping_ms") or item.get("ping_ms") or 500),
            ru_ping_ms=int(item.get("ru_ping_ms") or 0),
            gemini_verified=int(item.get("gemini_verified") or 1),
            ru_verified=int(item.get("ru_verified") or 0),
            ru_nodes_passed=int(item.get("ru_nodes_passed") or 0),
            ru_nodes_total=int(item.get("ru_nodes_total") or 0),
            ru_mobile_passed=int(item.get("ru_mobile_passed") or 0),
            google_gl=str(item.get("google_gl") or ""),
            google_clean=bool(item.get("google_clean", False)),
            remark=str(item.get("remark") or ""),
            checked_at=int(item.get("checked_at") or 0),
        )
    except Exception:
        return None


async def run_ru_shard(args: argparse.Namespace) -> int:
    started_at = int(time.time())
    in_dir = Path(args.input_dir)
    g2_files = sorted(in_dir.rglob("g2_shard_*.json"))
    if not g2_files:
        print(f"[RU-SHARD {args.ru_shard + 1}/{args.ru_total}] ERROR: No g2_shard_*.json found in {in_dir}")
        return 1

    bundles = [json.loads(p.read_text(encoding="utf-8")) for p in g2_files]
    earliest_start = min(int(b.get("started_at", started_at)) for b in bundles)

    # Pick the richest harvest_meta (highest sources_ok) for accurate telemetry
    best_harvest = max(
        (b.get("harvest_meta") or {} for b in bundles),
        key=lambda m: int(m.get("sources_ok") or 0),
        default={},
    )
    total_tested = sum(int((b.get("gemini_stats") or {}).get("tested", 0)) for b in bundles)
    total_gemini_raw = sum(int((b.get("gemini_stats") or {}).get("gemini_verified", 0)) for b in bundles)
    failure_totals: dict[str, int] = {}
    all_candidates: list[VerifiedServer] = []

    for b in bundles:
        for k, v in ((b.get("gemini_stats") or {}).get("failure_breakdown") or {}).items():
            failure_totals[k] = failure_totals.get(k, 0) + int(v)
        for item in b.get("candidates") or []:
            srv = _reconstruct_verified_server(item)
            if srv is not None:
                all_candidates.append(srv)

    # Deterministic cross-shard deduplication BEFORE spending Globalping credits
    all_candidates.sort(
        key=lambda s: (
            0 if s.google_clean else 1,
            0 if s.node.network == "tcp" else 1,
            s.ping_ms,
            s.node.fingerprint_hash,
        )
    )
    seen_fps: set[str] = set()
    seen_eps: set[str] = set()
    unique_candidates: list[VerifiedServer] = []
    for srv in all_candidates:
        fp = srv.node.fingerprint_hash
        ep = f"{srv.node.address.strip().lower()}:{srv.node.port}"
        if fp in seen_fps or ep in seen_eps:
            continue
        seen_fps.add(fp)
        seen_eps.add(ep)
        unique_candidates.append(srv)

    # Globally balance across countries (EU/Nordic first) before sharding 1/N
    ordered = _select_diverse_shortlist(unique_candidates, len(unique_candidates))
    my_slice = ordered[args.ru_shard :: args.ru_total]

    print(
        f"[RU-SHARD {args.ru_shard + 1}/{args.ru_total}] Loaded {len(g2_files)} Gate-2 shards -> "
        f"{len(unique_candidates)} unique Gemini candidates (raw={total_gemini_raw}) | "
        f"Assigned {len(my_slice)} disjoint candidates (concurrency={args.concurrency})."
    )

    final_servers, ru_stats = await verify_russia_reachability(
        my_slice,
        top_n=min(len(my_slice), args.ru_candidates),
        max_final=args.max_servers,
        max_per_country=args.max_per_country,
        shard_index=args.ru_shard,
        concurrency=args.concurrency,
    )
    print(
        f"[RU-SHARD {args.ru_shard + 1}/{args.ru_total}] RU Checked: {ru_stats['ru_checked']} | "
        f"RU Verified: {ru_stats['ru_verified']} | Submitted: {ru_stats.get('ru_submitted', 0)} | "
        f"Errors: {ru_stats.get('ru_submit_errors', 0)}"
    )

    records = _build_sync_payload(final_servers)
    _print_summary_table(final_servers)

    # Only shard 0 carries the aggregated Stage-1 Gate-2 totals so merge_sync.py sums accurately once!
    agg_gemini_stats = (
        {
            "tested": total_tested,
            "gemini_verified": len(unique_candidates),
            "failure_breakdown": failure_totals,
        }
        if args.ru_shard == 0
        else {"tested": 0, "gemini_verified": 0, "failure_breakdown": {}}
    )

    finished_at = int(time.time())
    out_path = Path(args.output_json)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    shard_bundle = {
        "shard_index": args.ru_shard,
        "shard_total": args.ru_total,
        "started_at": earliest_start,
        "finished_at": finished_at,
        "harvest_meta": best_harvest if args.ru_shard == 0 else {},
        "gemini_stats": agg_gemini_stats,
        "ru_stats": ru_stats,
        "records": records,
    }
    out_path.write_text(json.dumps(shard_bundle, ensure_ascii=False), encoding="utf-8")
    print(
        f"[RU-SHARD {args.ru_shard + 1}/{args.ru_total}] Wrote {len(records)} verified records "
        f"to {out_path} ({finished_at - started_at}s)."
    )
    return 0


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="NULLGATE Decongested Stage-2 RU Verifier Shard")
    p.add_argument("--input-dir", required=True, help="Directory containing g2_shard_*.json files")
    p.add_argument("--ru-shard", type=int, default=0, help="0-indexed RU verifier shard")
    p.add_argument("--ru-total", type=int, default=6, help="Total RU verifier shards")
    p.add_argument("--concurrency", type=int, default=2, help="Polite Globalping concurrency per VM")
    p.add_argument("--ru-candidates", type=int, default=160, help="Max candidates to probe per VM")
    p.add_argument("--max-servers", type=int, default=200, help="Max verified servers per VM")
    p.add_argument("--max-per-country", type=int, default=40, help="Soft per-country cap")
    p.add_argument("--output-json", required=True, help="Output path for shard_{k}.json")
    return p.parse_args()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    raise SystemExit(asyncio.run(run_ru_shard(parse_args())))
