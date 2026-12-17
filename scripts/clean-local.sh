#!/usr/bin/env bash
# Remove generated/local junk (safe to run anytime). Does not touch source.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
rm -rf apps/website/node_modules apps/website/dist
rm -rf apps/desktop/node_modules apps/desktop/dist
rm -rf apps/api/.venv apps/api/.pytest_cache apps/api/*.db apps/api/__pycache__ apps/api/app/__pycache__
rm -rf apps/web 2>/dev/null || true
echo "Cleaned build artifacts under $root"