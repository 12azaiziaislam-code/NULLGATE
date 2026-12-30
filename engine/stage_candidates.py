"""NULLGATE Stage-1 Candidate Aggregator -> Russia-Native Xray 26 Verifier Bridge.

Reads all 28 Gate-2 JSON artifacts (`g2_shard_*.json`) produced by GitHub Actions'
unlimited-free Stage-1 shards, deduplicates strictly by fingerprint_hash and address:port,
builds ready-to-verify production Xray 26 records, writes them compressed to
`data/pending_candidates.json.gz`, and prints exact telemetry so `auto-rotate.yml`
can immediately wake SourceCraft CI's Russia-native `ru-xray-verifier` (eliminating
Globalping's 81% unfragmented-HTTPS false-rejection bottleneck completely!).
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

ENGINE_DIR = Path(__file__).resolve().parent
ROOT_DIR = ENGINE_DIR.parent
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from main import _build_sync_payload  # noqa: E402
from parser import ParsedNode  # noqa: E402
from tester import VerifiedServer  # noqa: E402

PENDING_PATH = ROOT_DIR / "data" / "pending_candidates.json.gz"
LAST_SCAN_PATH = ROOT_DIR / "data" / "last_scan.json"
MOBILE_FRIENDLY_PORTS = {443, 8443, 2053, 2083, 2087, 2096}


def _reconstruct(item: dict[str, Any]) -> VerifiedServer | None:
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
            ru_ping_ms=0,
            gemini_verified=int(item.get("gemini_verified") or 1),
            ru_verified=0,
            ru_nodes_passed=0,
            ru_nodes_total=0,
            ru_mobile_passed=0,
            google_gl=str(item.get("google_gl") or ""),
            google_clean=bool(item.get("google_clean", False)),
            remark=str(item.get("remark") or ""),
            checked_at=int(item.get("checked_at") or int(time.time())),
        )
    except Exception:
        return None


def main() -> int:
    p = argparse.ArgumentParser(description="Stage Gate-2 candidates for SourceCraft Russia-Native Xray 26 Verifier")
    p.add_argument("--input-dir", required=True, help="Directory containing g2_shard_*.json artifacts")
    p.add_argument("--max-candidates", type=int, default=1800, help="Max deduplicated candidates to stage")
    p.add_argument("--max-per-country", type=int, default=260, help="Soft per-country cap")
    args = p.parse_args()

    in_dir = Path(args.input_dir)
    g2_files = sorted(in_dir.rglob("g2_shard_*.json"))
    if not g2_files:
        print(f"[STAGE] ERROR: No g2_shard_*.json found in {in_dir}")
        return 1

    bundles = [json.loads(f.read_text(encoding="utf-8")) for f in g2_files]
    started_at = min(int(b.get("started_at", int(time.time()))) for b in bundles)
    finished_at = int(time.time())

    best_harvest = max(
        (b.get("harvest_meta") or {} for b in bundles),
        key=lambda m: int(m.get("sources_ok") or 0),
        default={},
    )
    total_tested = sum(int((b.get("gemini_stats") or {}).get("tested", 0)) for b in bundles)
    failure_totals: dict[str, int] = {}
    all_cands: list[VerifiedServer] = []

    for b in bundles:
        for k, v in ((b.get("gemini_stats") or {}).get("failure_breakdown") or {}).items():
            failure_totals[k] = failure_totals.get(k, 0) + int(v)
        for item in b.get("candidates") or []:
            srv = _reconstruct(item)
            if srv is not None:
                all_cands.append(srv)

    # Rank: REALITY/HY2 first -> TCP first -> Google-clean -> mobile port -> lowest ping
    def _rank(s: VerifiedServer):
        sec_r = 0 if (s.node.security == "reality" or s.node.protocol == "hysteria") else 1
        net_r = 0 if s.node.network in ("tcp", "hysteria") else (1 if s.node.network == "xhttp" else 2)
        return (
            sec_r,
            net_r,
            0 if s.google_clean else 1,
            0 if s.node.port in MOBILE_FRIENDLY_PORTS else 1,
            s.ping_ms,
            s.node.fingerprint_hash,
        )

    all_cands.sort(key=_rank)

    seen_fp: set[str] = set()
    seen_ep: set[str] = set()
    per_country: dict[str, int] = {}
    selected: list[VerifiedServer] = []
    overflow: list[VerifiedServer] = []

    for srv in all_cands:
        fp = srv.node.fingerprint_hash
        ep = f"{srv.node.address.strip().lower()}:{srv.node.port}"
        if not fp or fp in seen_fp or ep in seen_ep:
            continue
        if srv.node.network == "xhttp" and str(srv.node.xhttp_mode or "").lower() in ("stream-up", "stream-one"):
            continue
        seen_fp.add(fp)
        seen_ep.add(ep)
        cc = (srv.country_code or "XX").upper()
        if per_country.get(cc, 0) < args.max_per_country:
            per_country[cc] = per_country.get(cc, 0) + 1
            selected.append(srv)
            if len(selected) >= args.max_candidates:
                break
        else:
            overflow.append(srv)

    for srv in overflow:
        if len(selected) >= args.max_candidates:
            break
        selected.append(srv)

    # Assign provisional clean remarks (re-numbered cleanly after RU Xray verification)
    cc_cnt: dict[str, int] = {}
    for srv in selected:
        cc = (srv.country_code or "XX").upper()
        n = cc_cnt.get(cc, 0) + 1
        cc_cnt[cc] = n
        srv.remark = f"{srv.flag} {srv.country_name}" if n == 1 else f"{srv.flag} {srv.country_name} #{n}"

    records = _build_sync_payload(selected)
    # Strip helper-only keys not needed on disk
    compact_records = [
        {k: v for k, v in rec.items() if k not in ("exit_ip", "ru_nodes_passed", "ru_nodes_total")}
        for rec in records
    ]

    by_proto: dict[str, int] = {}
    for r in compact_records:
        p_lbl = str(r.get("protocol") or "?")
        by_proto[p_lbl] = by_proto.get(p_lbl, 0) + 1

    staged_bundle = {
        "staged_at": finished_at,
        "started_at": started_at,
        "shards": len(g2_files),
        "tested": total_tested,
        "gemini_verified": len(compact_records),
        "countries": len(cc_cnt),
        "by_protocol": by_proto,
        "records": compact_records,
    }

    PENDING_PATH.parent.mkdir(parents=True, exist_ok=True)
    raw_bytes = json.dumps(staged_bundle, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(PENDING_PATH, "wb", compresslevel=9) as gz:
        gz.write(raw_bytes)

    gz_kb = PENDING_PATH.stat().st_size / 1024.0
    print(
        f"[STAGE] Merged {len(g2_files)} Gate-2 shards -> staged {len(compact_records)} unique Gemini-verified "
        f"candidates across {len(cc_cnt)} countries ({gz_kb:.1f} KB gz) | tested={total_tested} | protocols={by_proto}"
    )

    # Update lightweight last_scan.json telemetry
    summary = {
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_seconds": max(0, finished_at - started_at),
        "trigger": os.environ.get("TRIGGER_REASON", "matrix"),
        "shards_merged": len(g2_files),
        "status": "staged_for_ru_xray_verifier" if compact_records else "no_candidates",
        "stats": {
            "sources_total": best_harvest.get("sources_total", 0),
            "sources_ok": best_harvest.get("sources_ok", 0),
            "raw_vless_links": best_harvest.get("raw_vless_links", 0),
            "unique_candidates": best_harvest.get("unique_valid_candidates", 0),
            "tested": total_tested,
            "gemini_verified": len(compact_records),
            "countries": len(cc_cnt),
        },
        "by_protocol": by_proto,
        "failure_breakdown": dict(
            sorted(failure_totals.items(), key=lambda kv: kv[1], reverse=True)[:10]
        ),
    }
    LAST_SCAN_PATH.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    raise SystemExit(main())
