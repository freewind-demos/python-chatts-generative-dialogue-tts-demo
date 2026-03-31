from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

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


class SynthesizeBody(BaseModel):
    voice_id: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1, max_length=2000)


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
        return tts_engine.synthesize_for_voice(
            body.voice_id, int(entry["seed"]), body.text.strip()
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
