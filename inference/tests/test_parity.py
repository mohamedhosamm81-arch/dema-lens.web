from __future__ import annotations

from pathlib import Path

import torch
from fastapi.testclient import TestClient
from PIL import Image
from transformers import AutoImageProcessor, Dinov2ForImageClassification

from app.main import app

MODEL_DIR = Path(r"e:\Achivments\MultiModel\srs mdoelllll sss")
TEST_IMAGES_DIR = Path(r"e:\Achivments\MultiModel\mobile app srs\ml\test_images")


def test_pytorch_vs_fastapi_parity():
    images = sorted(
        [p for p in TEST_IMAGES_DIR.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}]
    )
    assert len(images) >= 10, f"Expected >=10 reference images in {TEST_IMAGES_DIR}"

    processor = AutoImageProcessor.from_pretrained(MODEL_DIR)
    pt_model = Dinov2ForImageClassification.from_pretrained(MODEL_DIR).eval()

    matches = 0
    with TestClient(app) as client:
        for img_path in images:
            pil_img = Image.open(img_path).convert("RGB")
            inputs = processor(images=pil_img, return_tensors="pt")
            with torch.no_grad():
                pt_logits = pt_model(**inputs).logits[0]
            pt_top1 = int(torch.argmax(pt_logits).item())

            res = client.post(
                "/predict",
                files={"file": (img_path.name, img_path.read_bytes(), "image/jpeg")},
                data={"confidence_threshold": "0.50"},
            )
            assert res.status_code == 200
            api_top1 = int(res.json()["top3"][0]["index"])
            if pt_top1 == api_top1:
                matches += 1

    agreement = matches / len(images)
    print(f"PyTorch vs FastAPI top-1 agreement: {matches}/{len(images)} ({agreement * 100:.2f}%)")
    assert agreement >= 0.99
