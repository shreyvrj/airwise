FROM node:22-bookworm-slim AS frontend
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.14-slim
ENV PYTHONPATH=/app/backend PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --system --no-create-home airwise
COPY backend/airwise/ backend/airwise/
COPY data/manifest.json data/mco-2025.csv.gz data/
COPY --from=frontend /web/dist web/dist
USER airwise
EXPOSE 8134
CMD ["sh", "-c", "python -m airwise.db && exec uvicorn airwise.main:app --host 0.0.0.0 --port 8134"]
