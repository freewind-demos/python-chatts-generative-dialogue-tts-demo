"""
Lazy-loaded ChatTTS + deterministic speaker seeds + on-disk spk_emb cache.
"""

from __future__ import annotations

import json
import re
import threading
import tempfile
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# 与 ChatTTS norm.Normalizer.character_simplifier 对齐，避免「：」等全角标点在 refine 阶段触发 500
_PUNCT_FIX = str.maketrans(
    {
        "：": "，",
        "；": "，",
        "！": "。",
        "（": "，",
        "）": "，",
        "【": "，",
        "】": "，",
        "『": "，",
        "』": "，",
        "「": "，",
        "」": "，",
        "《": "，",
        "》": "，",
        "－": "，",
        ":": "，",
        ";": "，",
        "!": "。",
        "(": "，",
        ")": "，",
        ">": "，",
        "<": "，",
        "-": "，",
    }
)

import numpy as np
import torch
import torchaudio

SERVER_ROOT = Path(__file__).resolve().parent
REPO_ROOT = SERVER_ROOT.parent
MODELS_DIR = REPO_ROOT / "models"
VOICE_CACHE_DIR = MODELS_DIR / "voice_cache"
VOICES_PATH = SERVER_ROOT / "data" / "voices.json"

_chat: Any = None
_init_lock = threading.Lock()
_infer_lock = threading.Lock()


@contextmanager
def _torch_seed(seed: int):
    """与官方 WebUI `tools/seeder TorchSeedContext` 一致：固定种子采样后恢复全局 RNG，避免影响后续 infer。"""
    state = torch.random.get_rng_state()
    try:
        torch.manual_seed(int(seed))
        yield
    finally:
        torch.random.set_rng_state(state)


def sanitize_for_chattts(text: str) -> str:
    """换行与易触雷标点先处理，减轻 Normalizer 警告与 refine 失败。"""
    t = text.replace("\r\n", "\n").replace("\r", "\n")
    t = t.replace("\n", "，")
    t = t.translate(_PUNCT_FIX)
    t = re.sub(r"[ \t\u3000]+", " ", t).strip()
    return t if t else "。"


def load_voices_catalog() -> list[dict]:
    with open(VOICES_PATH, encoding="utf-8") as f:
        return json.load(f)


def get_voice_entry(voice_id: str) -> dict | None:
    for v in load_voices_catalog():
        if v["id"] == voice_id:
            return v
    return None


def _cache_path(voice_id: str, seed: int) -> Path:
    """嵌入文件必须同时绑定 voice_id 与 seed，避免目录里旧缓存与当前 catalog 种子不一致（标签与听感错位）。"""
    safe = "".join(c if c.isalnum() or c in "-_" else "_" for c in voice_id)
    return VOICE_CACHE_DIR / f"{safe}-s{int(seed)}.emb"


def is_voice_cached(voice_id: str) -> bool:
    entry = get_voice_entry(voice_id)
    if not entry:
        return False
    return _cache_path(voice_id, int(entry["seed"])).is_file()


def get_chat():
    global _chat
    with _init_lock:
        if _chat is None:
            import ChatTTS

            chat = ChatTTS.Chat()
            ok = chat.load(compile=False, custom_path=str(MODELS_DIR.resolve()))
            if not ok:
                raise RuntimeError(
                    "chat.load() failed. Run: cd Server && python download_models.py"
                )
            _chat = chat
        return _chat


def ensure_voice_embedding(voice_id: str, seed: int) -> str:
    path = _cache_path(voice_id, seed)
    if path.is_file():
        return path.read_text(encoding="utf-8").strip()
    chat = get_chat()
    with _infer_lock:
        with _torch_seed(seed):
            emb = chat.sample_random_speaker()
        VOICE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path.write_text(emb, encoding="utf-8")
    return emb


def _wav_tensor(wav) -> torch.Tensor:
    arr = torch.from_numpy(np.asarray(wav))
    if arr.ndim == 1:
        arr = arr.unsqueeze(0)
    return arr


@dataclass(frozen=True)
class SynthesisOptions:
    """与 ChatTTS infer / InferCodeParams / RefineTextParams 对齐的 Web 可调项。"""

    speed_level: int = 5
    temperature: float = 0.3
    top_p: float = 0.7
    top_k: int = 20
    repetition_penalty: float = 1.05
    max_new_token: int = 8192
    min_new_token: int = 0
    skip_refine_text: bool = True
    split_text: bool = False
    max_split_batch: int = 4
    do_text_normalization: bool = True
    do_homophone_replacement: bool = True
    lang: str | None = None
    refine_temperature: float = 0.7
    refine_top_p: float = 0.7
    refine_top_k: int = 20
    refine_repetition_penalty: float = 1.0
    refine_max_new_token: int = 384
    refine_prompt: str = ""


def synthesize_wav_bytes(
    text: str,
    spk_emb: str,
    infer_seed: int | None = None,
    options: SynthesisOptions | None = None,
) -> bytes:
    opts = options or SynthesisOptions()
    text = sanitize_for_chattts(text)
    chat = get_chat()
    # WebUI 将「Audio Seed」同时用于 sample_random_speaker 与 InferCodeParams.manual_seed
    prompt = f"[speed_{int(opts.speed_level)}]"
    params_infer = chat.InferCodeParams(
        spk_emb=spk_emb,
        prompt=prompt,
        show_tqdm=False,
        max_new_token=int(opts.max_new_token),
        min_new_token=int(opts.min_new_token),
        temperature=float(opts.temperature),
        top_P=float(opts.top_p),
        top_K=int(opts.top_k),
        repetition_penalty=float(opts.repetition_penalty),
        **({"manual_seed": int(infer_seed)} if infer_seed is not None else {}),
    )
    params_refine = chat.RefineTextParams(
        show_tqdm=False,
        prompt=opts.refine_prompt or "",
        temperature=float(opts.refine_temperature),
        top_P=float(opts.refine_top_p),
        top_K=int(opts.refine_top_k),
        repetition_penalty=float(opts.refine_repetition_penalty),
        max_new_token=int(opts.refine_max_new_token),
    )
    with _infer_lock:
        wavs = chat.infer(
            [text],
            params_infer_code=params_infer,
            params_refine_text=params_refine,
            skip_refine_text=bool(opts.skip_refine_text),
            split_text=bool(opts.split_text),
            max_split_batch=int(opts.max_split_batch),
            do_text_normalization=bool(opts.do_text_normalization),
            do_homophone_replacement=bool(opts.do_homophone_replacement),
            lang=opts.lang,
        )
    if not wavs:
        raise RuntimeError("infer() returned no audio")
    w = wavs[0]
    tensor = _wav_tensor(w)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        try:
            torchaudio.save(tmp_path, tensor, 24000)
        except RuntimeError:
            torchaudio.save(tmp_path, tensor.squeeze(0), 24000)
        return Path(tmp_path).read_bytes()
    finally:
        Path(tmp_path).unlink(missing_ok=True)


def synthesize_for_voice(
    voice_id: str,
    seed: int,
    text: str,
    options: SynthesisOptions | None = None,
) -> bytes:
    emb = ensure_voice_embedding(voice_id, seed)
    return synthesize_wav_bytes(text, emb, infer_seed=int(seed), options=options)
