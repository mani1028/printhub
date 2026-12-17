#!/usr/bin/env bash
# Build PrintHub for macOS (Apple Silicon by default; pass intel for x86_64).
set -euo pipefail
cd "$(dirname "$0")/../apps/desktop"

command -v node >/dev/null || { echo "Node.js 20+ required: https://nodejs.org"; exit 1; }
command -v cargo >/dev/null || { echo "Rust required: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"; exit 1; }
xcode-select -p >/dev/null 2>&1 || { echo "Xcode Command Line Tools required: xcode-select --install"; exit 1; }

npm ci
if [ "${1:-}" = "intel" ]; then
  rustup target add x86_64-apple-darwin
  npm run tauri build -- --target x86_64-apple-darwin
  echo "Installer: src-tauri/target/x86_64-apple-darwin/release/bundle/dmg/"
elif [ "${1:-}" = "universal" ]; then
  rustup target add aarch64-apple-darwin x86_64-apple-darwin
  npm run tauri build -- --target universal-apple-darwin
  echo "Installer: src-tauri/target/universal-apple-darwin/release/bundle/dmg/"
else
  npm run tauri build
  echo "Installer: src-tauri/target/release/bundle/dmg/"
fi
echo "Unsigned build: first launch needs right-click > Open (Gatekeeper)."
echo "For distribution, sign + notarise with an Apple Developer ID (see BUILD.md)."
