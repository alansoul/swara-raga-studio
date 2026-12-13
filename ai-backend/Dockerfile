FROM python:3.11-slim

ARG ENABLE_MERT=false
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SWARA_ENABLE_MERT=${ENABLE_MERT} \
    PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt requirements-hf.txt ./
RUN if [ "$ENABLE_MERT" = "true" ]; then \
      pip install --no-cache-dir -r requirements-hf.txt; \
    else \
      pip install --no-cache-dir -r requirements.txt; \
    fi

COPY app.py ./

EXPOSE 7860
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-7860}"]
