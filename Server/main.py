"""
ChatTTS: autoregressive dialogue-style TTS (Chinese + English).

First run downloads weights (needs network). For licensing see upstream README.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def save_wav(path: str, wav, sample_rate: int = 24000) -> None:
    import numpy as np
    import torch
    import torchaudio

    arr = torch.from_numpy(np.asarray(wav))
    if arr.ndim == 1:
        arr = arr.unsqueeze(0)
    try:
        torchaudio.save(path, arr, sample_rate)
    except RuntimeError:
        torchaudio.save(path, arr.squeeze(0), sample_rate)


def _default_asset_dir() -> Path:
    return Path(__file__).resolve().parent.parent / "models"


def main() -> int:
    parser = argparse.ArgumentParser(description="ChatTTS local demo")
    parser.add_argument(
        "--asset-dir",
        type=Path,
        default=_default_asset_dir(),
        help="Folder with ChatTTS asset/ weights (default: <repo>/models)",
    )
    parser.add_argument(
        "--text",
        action="append",
        dest="texts",
        help="Sentence to synthesize (repeat flag for multiple clips)",
    )
    parser.add_argument(
        "-o",
        "--output-dir",
        default=".",
        help="Where to write output_audio_0.wav ...",
    )
    parser.add_argument(
        "--compile",
        action="store_true",
        help="Try compile=True in chat.load (faster on some GPU stacks; may fail on CPU/MPS)",
    )
    args = parser.parse_args()

    texts = args.texts or [
        "今天天气不错，我们试试中英文 mixed sentence，Hello world。",
        "ChatTTS targets dialogue-style prosody; longer texts may take a while on CPU.",
    ]

    try:
        import ChatTTS
        import torch
    except ImportError:
        print("Install deps: cd Server && pip install -r requirements.txt", file=sys.stderr)
        return 1

    _ = torch  # silence linters if torch only used in ChatTTS internals

    asset_dir = Path(args.asset_dir).expanduser().resolve()
    asset_dir.mkdir(parents=True, exist_ok=True)

    chat = ChatTTS.Chat()
    ok = chat.load(compile=args.compile, custom_path=str(asset_dir))
    if not ok:
        print("chat.load() failed (missing assets or download error).", file=sys.stderr)
        return 1

    wavs = chat.infer(texts, skip_refine_text=True, split_text=False)
    if not wavs:
        print("infer() returned empty", file=sys.stderr)
        return 1

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    for i, w in enumerate(wavs):
        path = out_dir / f"output_audio_{i}.wav"
        save_wav(str(path), w)
        print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
