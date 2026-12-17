#!/usr/bin/env bash
# Deploy PrintHub test stack on the VPS (default 95.217.40.106 :8800 API, :8810 website).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${VPS_HOST:-95.217.40.106}"
USER="${VPS_USER:-root}"
REMOTE_DIR="${VPS_DIR:-/opt/printhub}"

ENV_FILE="${ROOT}/deploy/vps-test.env"
if [[ ! -f "$ENV_FILE" ]]; then
  cp "${ROOT}/deploy/vps-test.env.example" "$ENV_FILE"
  if grep -q 'replace-with-32' "$ENV_FILE"; then
    SECRET="$(openssl rand -base64 36 | tr -d '/+=' | head -c 40)"
    sed -i.bak "s/replace-with-32-plus-random-characters/${SECRET}/" "$ENV_FILE"
    rm -f "${ENV_FILE}.bak"
  fi
fi

rsync -az --delete \
  --exclude node_modules --exclude .venv --exclude dist --exclude target \
  --exclude '*.db' --exclude .git \
  "${ROOT}/" "${USER}@${HOST}:${REMOTE_DIR}/"

rsync -az "${ENV_FILE}" "${USER}@${HOST}:${REMOTE_DIR}/deploy/vps-test.env"

ssh "${USER}@${HOST}" bash -s <<EOF
set -euo pipefail
cd ${REMOTE_DIR}
set -a && source deploy/vps-test.env && set +a
docker compose -f docker-compose.test.yml up -d --build
docker compose -f docker-compose.test.yml ps
curl -sf "http://127.0.0.1:\${HOST_API_PORT}/health"
EOF

source "$ENV_FILE"
echo ""
echo "=== PrintHub on ${PUBLIC_HOST} ==="
echo "API:     ${VITE_API_URL}   (/health, /docs)"
echo "Website: http://${PUBLIC_HOST}:${HOST_WEB_PORT}"
echo "Desktop: VITE_API_URL=${VITE_API_URL}"