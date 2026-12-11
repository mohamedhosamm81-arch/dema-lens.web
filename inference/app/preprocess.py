from __future__ import annotations

import io
from typing import Any

import numpy as np
from PIL import Image, ImageOps


def preprocess_image_bytes(image_bytes: bytes, cfg: dict[str, Any]) -> np.ndarray:
    """Exact BitImageProcessorPil preprocessing matching training & Flutter mobile app."""
    img = Image.open(io.BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img).convert("RGB")

    shortest_edge = int(cfg.get("resizeShortestEdge", 256))
    crop_w = int(cfg.get("cropWidth", 224))
    crop_h = int(cfg.get("cropHeight", 224))
    rescale = float(cfg.get("rescaleFactor", 1.0 / 255.0))
    mean = np.array(cfg.get("mean", [0.485, 0.456, 0.406]), dtype=np.float32)
    std = np.array(cfg.get("std", [0.229, 0.224, 0.225]), dtype=np.float32)

    w, h = img.size
    if w <= h:
        new_w = shortest_edge
        new_h = int(shortest_edge * h / w)
    else:
        new_h = shortest_edge
        new_w = int(shortest_edge * w / h)

    resized = img.resize((new_w, new_h), Image.Resampling.BICUBIC)
    left = (new_w - crop_w) // 2
    top = (new_h - crop_h) // 2
    cropped = resized.crop((left, top, left + crop_w, top + crop_h))

    arr = np.asarray(cropped, dtype=np.float32) * rescale
    arr = (arr - mean) / std
    return np.expand_dims(arr, axis=0).astype(np.float32)
