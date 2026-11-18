#!/usr/bin/env bash
set -euo pipefail
export PATH="/home/ruslan_safaev/.local/bin:/home/ruslan_safaev/.nvm/versions/node/v22.23.2/bin:$PATH"
cd -- "$(dirname -- "$0")"
uv sync
if [ -f package.json ]; then
  if [ ! -d node_modules ]; then
    npm install
  fi
  npm run build
fi
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "${ASHNA_PORT:-8097}"
