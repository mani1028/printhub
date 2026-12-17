#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../apps/api"
if [[ ! -d .venv ]]; then python3 -m venv .venv; fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q -r requirements.txt
exec .venv/bin/python -m uvicorn app.main:app --reload --port 8000