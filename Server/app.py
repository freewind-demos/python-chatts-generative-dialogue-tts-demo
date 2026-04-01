from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

import tts_engine

SERVER_ROOT = Path(__file__).resolve().parent
STATIC_DIR = SERVER_ROOT / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _maybe_warm_models)
    yield


def _maybe_warm_models() -> None:
    """Ensure weights exist on disk (does not load full model until first synthesis)."""
    marker = tts_engine.MODELS_DIR / "asset" / "gpt" / "model.safetensors"
    if marker.is_file():
        return
    try:
        import ChatTTS

        chat = ChatTTS.Chat()
        path = chat.download_models(
            source="local",
            custom_path=str(tts_engine.MODELS_DIR.resolve()),
        )
        if path is None:
            print("[web] model download failed — run: cd Server && python download_models.py")
    except Exception as e:
        print(f"[web] model setup: {e}")


app = FastAPI(title="ChatTTS Web Demo", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class SynthesizeOptionsPayload(BaseModel):
    speed_level: int = Field(5, ge=0, le=9)
    temperature: float = Field(0.3, ge=0.05, le=1.5)
    top_p: float = Field(0.7, ge=0.01, le=1.0)
    top_k: int = Field(20, ge=1, le=256)
    repetition_penalty: float = Field(1.05, ge=0.5, le=2.0)
    max_new_token: int = Field(8192, ge=256, le=8192)
    min_new_token: int = Field(0, ge=0, le=4096)
    skip_refine_text: bool = True
    split_text: bool = False
    max_split_batch: int = Field(4, ge=1, le=32)
    do_text_normalization: bool = True
    do_homophone_replacement: bool = True
    lang: str | None = Field(None, max_length=32)
    refine_temperature: float = Field(0.7, ge=0.05, le=1.5)
    refine_top_p: float = Field(0.7, ge=0.01, le=1.0)
    refine_top_k: int = Field(20, ge=1, le=256)
    refine_repetition_penalty: float = Field(1.0, ge=0.5, le=2.0)
    refine_max_new_token: int = Field(384, ge=32, le=2048)
    refine_prompt: str = Field("", max_length=500)

    @field_validator("lang", mode="before")
    @classmethod
    def _norm_lang(cls, v: object) -> str | None:
        if v is None:
            return None
        if isinstance(v, str):
            s = v.strip()
            return s if s else None
        return None


class SynthesizeBody(BaseModel):
    voice_id: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)
    options: SynthesizeOptionsPayload = Field(default_factory=SynthesizeOptionsPayload)


@app.get("/api/voices")
def api_voices():
    out = []
    for v in tts_engine.load_voices_catalog():
        item = {
            "id": v["id"],
            "label": v["label"],
            "seed": v["seed"],
            "cached": tts_engine.is_voice_cached(v["id"]),
        }
        note = (v.get("note") or "").strip()
        if note:
            item["note"] = note
        out.append(item)
    return {"voices": out}


@app.post("/api/voices/{voice_id}/prepare")
async def api_prepare_voice(voice_id: str):
    entry = tts_engine.get_voice_entry(voice_id)
    if not entry:
        raise HTTPException(status_code=404, detail="unknown voice_id")
    loop = asyncio.get_event_loop()
    existed = tts_engine.is_voice_cached(voice_id)

    def _run():
        tts_engine.ensure_voice_embedding(voice_id, int(entry["seed"]))

    await loop.run_in_executor(None, _run)
    return {"ok": True, "voice_id": voice_id, "was_cached": existed}


@app.post("/api/synthesize")
async def api_synthesize(body: SynthesizeBody):
    entry = tts_engine.get_voice_entry(body.voice_id)
    if not entry:
        raise HTTPException(status_code=404, detail="unknown voice_id")
    loop = asyncio.get_event_loop()

    def _run():
        o = body.options
        so = tts_engine.SynthesisOptions(
            speed_level=o.speed_level,
            temperature=o.temperature,
            top_p=o.top_p,
            top_k=o.top_k,
            repetition_penalty=o.repetition_penalty,
            max_new_token=o.max_new_token,
            min_new_token=o.min_new_token,
            skip_refine_text=o.skip_refine_text,
            split_text=o.split_text,
            max_split_batch=o.max_split_batch,
            do_text_normalization=o.do_text_normalization,
            do_homophone_replacement=o.do_homophone_replacement,
            lang=o.lang,
            refine_temperature=o.refine_temperature,
            refine_top_p=o.refine_top_p,
            refine_top_k=o.refine_top_k,
            refine_repetition_penalty=o.refine_repetition_penalty,
            refine_max_new_token=o.refine_max_new_token,
            refine_prompt=o.refine_prompt,
        )
        return tts_engine.synthesize_for_voice(
            body.voice_id, int(entry["seed"]), body.text.strip(), options=so
        )

    try:
        data = await loop.run_in_executor(None, _run)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    return Response(content=data, media_type="audio/wav")


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


_assets = STATIC_DIR / "assets"
if _assets.is_dir():
    app.mount("/assets", StaticFiles(directory=str(_assets)), name="vite_assets")
