FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api/ api/
COPY agent/ agent/
COPY src/ src/
COPY --chmod=644 data/engine/annual.csv data/engine/bedrooms.csv data/engine/solar.csv data/engine/
USER 65532:65532
CMD ["sh", "-c", "exec python -m uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
