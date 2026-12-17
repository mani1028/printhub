#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../apps/website"
npm install
export VITE_API_URL="${VITE_API_URL:-http://localhost:8000}"
exec npm run dev