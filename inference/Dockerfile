FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY model ./model

ENV MODEL_PATH=/app/model/skin_classifier.tflite
ENV LABELS_PATH=/app/model/labels.json
ENV MODEL_VERSION=dinov2-31c-v1.0.0

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
