"""NULLGATE Automated VLESS REALITY Harvester, Verifier & Xray JSON Injector.

Full harvester/verifier pipeline is implemented in Stage 2.
This bootstrap entrypoint validates the source registry and runtime environment.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCES_PATH = ROOT_DIR / "data" / "sources.json"


def main() -> int:
    if not SOURCES_PATH.exists():
        print(f"ERROR: Missing source registry at {SOURCES_PATH}", file=sys.stderr)
        return 1

    sources = json.loads(SOURCES_PATH.read_text(encoding="utf-8"))
    enabled = [s for s in sources if s.get("enabled", True)]
    print(f"NULLGATE engine bootstrap OK: {len(enabled)}/{len(sources)} sources enabled.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
