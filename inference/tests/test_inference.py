from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app


SAMPLE_IMAGE = Path(r"e:\Achivments\MultiModel\dermalens-web\web\public\brand\skin-scan.png")


def test_health_and_predict(monkeypatch):
    monkeypatch.setenv("INFERENCE_API_KEY", "test-secret-key")
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["modelLoaded"] is True
        assert body["numClasses"] == 31

        # Missing API key -> 401
        unauth = client.post(
            "/predict",
            files={"file": ("skin.png", SAMPLE_IMAGE.read_bytes(), "image/png")},
        )
        assert unauth.status_code == 401

        # Authorized prediction with threshold=1.01 to verify uncertain flag
        ok = client.post(
            "/predict",
            headers={"X-Inference-Key": "test-secret-key"},
            files={"file": ("skin.png", SAMPLE_IMAGE.read_bytes(), "image/png")},
            data={"confidence_threshold": "1.01"},
        )
        assert ok.status_code == 200
        data = ok.json()
        assert len(data["top3"]) == 3
        assert len(data["allPredictions"]) == 31
        assert data["isUncertain"] is True
        assert len(data["attentionGrid"]) == 256
        assert data["modelVersion"] == "dinov2-31c-v1.0.0"
