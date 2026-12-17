#!/usr/bin/env bash
# Fetches the small local model + node-llama-cpp used by the workspace preview
# when no AI keys are configured. Everything lands in PREVIEW_LLM_HOME
# (default ~/.cache/freecode-deps/preview-llm), outside the saved project.
# Safe to run again: it skips whatever is already there. Pinned versions only.
set -euo pipefail

HOME_DIR="${PREVIEW_LLM_HOME:-$HOME/.cache/freecode-deps/preview-llm}"
NODE_LLAMA_CPP_VERSION="3.22.4"
MODEL_FILE="qwen2.5-0.5b-instruct-q4_k_m.gguf"
# Same pinned file, two hosts: HuggingFace rate-limits some shared IPs (HTTP 429),
# so ModelScope is the fallback. The download only counts once the size matches.
MODEL_BYTES="491400032"
MODEL_URLS=(
  "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/${MODEL_FILE}"
  "https://www.modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/master/${MODEL_FILE}"
)

mkdir -p "$HOME_DIR"
cd "$HOME_DIR"

if [ ! -f node_modules/node-llama-cpp/dist/index.js ]; then
  echo "[preview-llm] installing node-llama-cpp@${NODE_LLAMA_CPP_VERSION}" >&2
  if [ ! -f package.json ]; then
    npm init -y >/dev/null 2>&1
  fi
  npm install --ignore-scripts --no-audit --no-fund "node-llama-cpp@${NODE_LLAMA_CPP_VERSION}" >&2
fi

if [ ! -f "$MODEL_FILE" ] || [ "$(stat -c %s "$MODEL_FILE" 2>/dev/null || echo 0)" != "$MODEL_BYTES" ]; then
  fetched=""
  for url in "${MODEL_URLS[@]}"; do
    echo "[preview-llm] downloading ${MODEL_FILE} from ${url%%/*}//$(echo "$url" | cut -d/ -f3)" >&2
    rm -f "${MODEL_FILE}.part"
    if curl -fsSL --retry 2 --retry-delay 2 -o "${MODEL_FILE}.part" "$url" &&
      [ "$(stat -c %s "${MODEL_FILE}.part")" = "$MODEL_BYTES" ]; then
      mv "${MODEL_FILE}.part" "$MODEL_FILE"
      fetched=1
      break
    fi
    echo "[preview-llm] that host failed, trying the next mirror" >&2
  done
  if [ -z "$fetched" ]; then
    echo "[preview-llm] could not download ${MODEL_FILE} from any mirror" >&2
    exit 1
  fi
fi

echo "[preview-llm] ready in ${HOME_DIR}" >&2
