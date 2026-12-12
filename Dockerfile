# =============================================================================
# PashuSahaya All-in-One Single-Container Image
# Runs: Frontend (React/Vite static) + Node.js/SQLite Backend + Local LLM
#       (llama-server) + Python Voice Service (5055) + Python File AI (8090)
# =============================================================================

# --- Stage 1: Build React/Vite Frontend ---
FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /build/Frontent
COPY Frontent/package*.json ./
RUN npm ci
COPY Frontent/ ./
RUN npm run build

# --- Stage 2: Build Linux llama-server binary from llama.cpp ---
FROM debian:bookworm-slim AS llama-builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src/llama.cpp
RUN git clone --depth 1 https://github.com/ggml-org/llama.cpp . \
    && cmake -B build \
    -DCMAKE_BUILD_TYPE=Release \
    -DBUILD_SHARED_LIBS=OFF \
    -DLLAMA_CURL=OFF \
    -DLLAMA_BUILD_TESTS=OFF \
    -DLLAMA_BUILD_EXAMPLES=OFF \
    && cmake --build build --target llama-server -j"$(nproc)" \
    && mkdir -p /out \
    && cp build/bin/llama-server /out/llama-server

# --- Stage 3: Unified Runtime Container ---
FROM node:22-bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv \
    supervisor espeak-ng ffmpeg curl ca-certificates libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Create Python virtual environment for Voice AI & File AI
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}"

WORKDIR /app

# Install Python Voice Service dependencies
COPY AI/tone_ai_voice/requirements.txt /tmp/voice-req.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /tmp/voice-req.txt

# Install Python File AI dependencies (core web + document/medical parsers;
# llama-cpp-python CPU wheel installed best-effort since llama-server is primary)
COPY AI/python_ai/requirements.txt /tmp/file-ai-req.txt
RUN grep -v '^llama-cpp-python' /tmp/file-ai-req.txt > /tmp/file-ai-core.txt \
    && pip install --no-cache-dir -r /tmp/file-ai-core.txt || true \
    && pip install --no-cache-dir llama-cpp-python==0.3.36 --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu || true

# Install Node.js backend dependencies
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev

# Copy application code & assets
WORKDIR /app
COPY backend/ ./backend/
COPY database/ ./database/
COPY AI/models/ ./AI/models/
COPY AI/python_ai/ ./AI/python_ai/
COPY AI/tone_ai_voice/ ./AI/tone_ai_voice/
COPY --from=frontend-builder /build/Frontent/dist ./Frontent/dist
COPY --from=llama-builder /out/llama-server /usr/local/bin/llama-server
RUN chmod +x /usr/local/bin/llama-server

# Supervisor & Entrypoint
COPY docker/supervisord.conf /etc/supervisor/conf.d/pashusahay.conf
COPY docker/entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh /etc/supervisor/conf.d/pashusahay.conf \
    && chmod +x /entrypoint.sh

ENV NODE_ENV=production \
    PORT=8080 \
    DB_PATH=/app/backend/data/pashusahay.db \
    STORAGE_LOCAL_ROOT=/app/backend/storage \
    LLAMA_PORT=8081 \
    LLAMA_SERVER_URL=http://127.0.0.1:8081/v1 \
    LLAMA_SERVER_BIN=/usr/local/bin/llama-server \
    VOICE_PORT=5055 \
    PASHUSAHAY_PYTHON=/opt/venv/bin/python

EXPOSE 8080

VOLUME ["/app/backend/data", "/app/backend/storage", "/app/AI/models"]

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/api/health || exit 1

ENTRYPOINT ["/entrypoint.sh"]
