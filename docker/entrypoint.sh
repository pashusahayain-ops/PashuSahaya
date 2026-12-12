#!/usr/bin/env bash
set -euo pipefail

mkdir -p /app/backend/data /app/backend/data/backups /app/backend/storage /app/backend/secrets /app/AI/models /var/log/supervisor

# Ensure non-empty defaults for required runtime env vars
export PORT="${PORT:-8080}"
export DB_PATH="${DB_PATH:-/app/backend/data/pashusahay.db}"
export STORAGE_LOCAL_ROOT="${STORAGE_LOCAL_ROOT:-/app/backend/storage}"
export LLAMA_PORT="${LLAMA_PORT:-8081}"
export LLAMA_SERVER_URL="${LLAMA_SERVER_URL:-http://127.0.0.1:8081/v1}"
export LLAMA_SERVER_BIN="${LLAMA_SERVER_BIN:-/usr/local/bin/llama-server}"
export VOICE_PORT="${VOICE_PORT:-5055}"
export PASHUSAHAY_PYTHON="${PASHUSAHAY_PYTHON:-/opt/venv/bin/python}"

echo "[pashusahay] Starting unified single-container stack (Node Backend + Frontend + Voice AI + File AI + Local LLM)..."
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/pashusahay.conf
