from __future__ import annotations

import json
import os
import shutil
import threading
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from .preprocess import preprocess_image_bytes


def _load_tflite_interpreter(model_path: str):
    try:
        from ai_edge_litert.interpreter import Interpreter

        return Interpreter(model_path=model_path, num_threads=4)
    except ImportError:
        import tensorflow as tf

        return tf.lite.Interpreter(model_path=model_path, num_threads=4)


@dataclass
class LoadedModel:
    interpreter: Any
    input_index: int
    logits_index: int
    attention_index: int | None
    labels: list[dict[str, Any]]
    preprocessing: dict[str, Any]
    model_version: str
    num_classes: int
    lock: threading.Lock

    def predict(self, image_bytes: bytes, confidence_threshold: float = 0.50) -> dict[str, Any]:
        t0 = time.perf_counter()
        tensor = preprocess_image_bytes(image_bytes, self.preprocessing)

        with self.lock:
            self.interpreter.set_tensor(self.input_index, tensor)
            self.interpreter.invoke()
            logits = np.array(self.interpreter.get_tensor(self.logits_index))[0].astype(np.float64)
            attention = None
            if self.attention_index is not None:
                att_raw = np.array(self.interpreter.get_tensor(self.attention_index))[0].astype(np.float32)
                att_min = float(att_raw.min())
                att_max = float(att_raw.max())
                if att_max > att_min:
                    att_norm = (att_raw - att_min) / (att_max - att_min)
                else:
                    att_norm = np.zeros_like(att_raw)
                attention = [round(float(v), 4) for v in att_norm.flatten().tolist()]

        logits_shifted = logits - np.max(logits)
        exps = np.exp(logits_shifted)
        probs = exps / np.sum(exps)

        predictions = []
        for idx, info in enumerate(self.labels):
            predictions.append(
                {
                    "index": int(info["index"]),
                    "id": info["id"],
                    "displayName": info["displayName"],
                    "probability": float(probs[idx]),
                    "riskLevel": info["riskLevel"],
                    "riskBadge": info["riskBadge"],
                    "summary": info["summary"],
                }
            )
        predictions.sort(key=lambda item: item["probability"], reverse=True)

        top1 = predictions[0]["probability"]
        top2 = predictions[1]["probability"] if len(predictions) > 1 else 0.0
        is_uncertain = bool(top1 < confidence_threshold or (top1 - top2) < 0.10)
        inference_ms = int(round((time.perf_counter() - t0) * 1000))

        return {
            "top3": predictions[:3],
            "allPredictions": predictions,
            "isUncertain": is_uncertain,
            "confidenceThreshold": confidence_threshold,
            "attentionGrid": attention,
            "inferenceMs": inference_ms,
            "modelVersion": self.model_version,
            "numClasses": self.num_classes,
        }


def _ensure_model_file(model_path: str) -> str:
    """Return local TFLite path, downloading from MODEL_URL on cold start if missing."""
    target = Path(model_path)
    if target.exists():
        return str(target)

    model_url = os.getenv("MODEL_URL", "").strip()
    if not model_url:
        return str(target)

    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        dest = target
    except OSError:
        dest = Path("/tmp/skin_classifier.tflite")
        dest.parent.mkdir(parents=True, exist_ok=True)

    if dest.exists():
        return str(dest)

    tmp_dest = dest.with_suffix(".tflite.tmp")
    with urllib.request.urlopen(model_url, timeout=120) as resp, open(tmp_dest, "wb") as out:
        shutil.copyfileobj(resp, out, length=1024 * 1024)
    os.replace(tmp_dest, dest)
    return str(dest)


def load_model_from_env() -> LoadedModel:
    model_path = os.getenv("MODEL_PATH", str(Path(__file__).resolve().parent.parent / "model" / "skin_classifier.tflite"))
    labels_path = os.getenv("LABELS_PATH", str(Path(__file__).resolve().parent.parent / "model" / "labels.json"))
    model_version = os.getenv("MODEL_VERSION", "dinov2-31c-v1.0.0")

    with open(labels_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    labels = meta["labels"]
    num_classes = len(labels)
    preprocessing = meta.get("preprocessing", {})

    resolved_model_path = _ensure_model_file(model_path)
    interpreter = _load_tflite_interpreter(resolved_model_path)
    interpreter.allocate_tensors()

    input_details = interpreter.get_input_details()
    output_details = interpreter.get_output_details()

    input_index = input_details[0]["index"]
    logits_index = output_details[0]["index"]
    attention_index = None

    for out in output_details:
        shape = list(out["shape"])
        if len(shape) == 2 and shape[1] == num_classes:
            logits_index = out["index"]
        elif len(shape) == 3 and shape[1] == 16 and shape[2] == 16:
            attention_index = out["index"]

    return LoadedModel(
        interpreter=interpreter,
        input_index=input_index,
        logits_index=logits_index,
        attention_index=attention_index,
        labels=labels,
        preprocessing=preprocessing,
        model_version=model_version,
        num_classes=num_classes,
        lock=threading.Lock(),
    )
