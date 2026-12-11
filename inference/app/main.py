from __future__ import annotations

import hmac
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile

from .model_loader import LoadedModel, load_model_from_env

_state: dict[str, LoadedModel | None] = {"model": None}


@asynccontextmanager
async def lifespan(_: FastAPI):
    _state["model"] = load_model_from_env()
    yield
    _state["model"] = None


app = FastAPI(title="DermaLens Inference Service", version="1.0.0", lifespan=lifespan)


def _verify_api_key(x_inference_key: str | None) -> None:
    expected = os.getenv("INFERENCE_API_KEY", "").strip()
    if not expected:
        return
    if not x_inference_key or not hmac.compare_digest(x_inference_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized inference client")


@app.get("/health")
def health():
    model = _state["model"]
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return {
        "status": "ok",
        "modelLoaded": True,
        "numClasses": model.num_classes,
        "modelVersion": model.model_version,
    }


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    confidence_threshold: float = Form(0.50),
    x_inference_key: str | None = Header(default=None),
):
    _verify_api_key(x_inference_key)
    model = _state["model"]
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty image upload")
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 15 MB limit")

    try:
        return model.predict(raw, confidence_threshold=confidence_threshold)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image or inference error: {exc}") from exc
