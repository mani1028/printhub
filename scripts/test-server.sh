#!/usr/bin/env bash
# LAN / test VPS: API + website on 0.0.0.0 so phones and other PCs can hit IP:port.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

port_in_use() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$1" -sTCP:LISTEN -P -n >/dev/null 2>&1
  else
    nc -z 127.0.0.1 "$1" >/dev/null 2>&1
  fi
}

next_free_port() {
  local p="$1"
  while port_in_use "$p"; do p=$((p + 1)); done
  echo "$p"
}

API_PORT="$(next_free_port "${API_PORT:-8000}")"
WEB_PORT="$(next_free_port "${WEB_PORT:-4173}")"
while [[ "$WEB_PORT" -eq "$API_PORT" ]]; do WEB_PORT=$((WEB_PORT + 1)); done

lan_ip() {
  if [[ -n "${PUBLIC_HOST:-}" ]]; then echo "$PUBLIC_HOST"; return; fi
  if [[ "$(uname -s)" == "Darwin" ]]; then
    ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true
  else
    hostname -I 2>/dev/null | awk '{print $1}'
  fi
}

IP="$(lan_ip)"
if [[ -z "${IP:-}" ]]; then
  echo "Could not detect LAN IP. Set PUBLIC_HOST=your.server.ip and re-run." >&2
  exit 1
fi

API_URL="http://${IP}:${API_PORT}"
export CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:${WEB_PORT},http://localhost:5173,http://127.0.0.1:${WEB_PORT},http://${IP}:${WEB_PORT},http://${IP}:${API_PORT},http://localhost:1420}"
export JWT_SECRET="${JWT_SECRET:-test-only-jwt-secret-min-32-characters}"

echo "=== PrintHub test server ==="
echo "Ports:   API ${API_PORT}, website ${WEB_PORT} (next free if defaults were busy)"
echo "API:     ${API_URL}   (health: ${API_URL}/health)"
echo "Website: http://${IP}:${WEB_PORT}"
echo "Desktop: cd apps/desktop && echo VITE_API_URL=${API_URL} > .env && VITE_API_URL=${API_URL} npm run tauri:dev"
echo "CORS:    ${CORS_ORIGINS}"
echo "Stop:    Ctrl+C"
echo ""

cd "${ROOT}/apps/api"
if [[ ! -d .venv ]]; then python3 -m venv .venv; fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q -r requirements.txt

cleanup() { [[ -n "${API_PID:-}" ]] && kill "$API_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT" &
API_PID=$!
sleep 1
curl -sf "${API_URL}/health" >/dev/null || curl -sf "http://127.0.0.1:${API_PORT}/health" >/dev/null

cd "${ROOT}/apps/website"
npm install -s
export VITE_API_URL="$API_URL"
npm run build -s
exec npx vite preview --host 0.0.0.0 --port "$WEB_PORT"