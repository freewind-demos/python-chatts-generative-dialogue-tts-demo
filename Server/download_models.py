"""
Pre-download ChatTTS weights into ./models (idempotent; uses upstream local/rvcmd flow).

Needs network on first run. Re-run is cheap if files already pass checksums.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def _repo_root() -> Path:
    return Path(__file__).resolve().parent.parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Download ChatTTS assets into a fixed folder")
    parser.add_argument(
        "--asset-dir",
        type=Path,
        default=_repo_root() / "models",
        help="Directory that will contain asset/ (default: <repo>/models)",
    )
    args = parser.parse_args()
    asset_dir = args.asset_dir.expanduser().resolve()
    asset_dir.mkdir(parents=True, exist_ok=True)

    try:
        import ChatTTS
    except ImportError:
        print("Install deps: cd Server && pip install -r requirements.txt", file=sys.stderr)
        return 1

    chat = ChatTTS.Chat()
    path = chat.download_models(source="local", custom_path=str(asset_dir))
    if path is None:
        print("Model download failed.", file=sys.stderr)
        return 1
    print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
