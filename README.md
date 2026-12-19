# PrintHub

Free, lightweight, local-first printing system for Indian Xerox / printing /
stationery / internet shops. **Scan. Upload. Print. Collect.**

Customer scans the shop QR on shop Wi-Fi and uploads from their phone (no
app, no login). The shop edits and prints on existing printers. Customer
documents stay on the shop computer — never in the cloud. Pricing/billing is
an optional toggle, OFF by default. Smart Ink Saver is optional in the
Editor (default Standard = original unchanged; see `docs/INK_SAVER.md`).

> Name note: "PrintHub"/"printhub" is the working name and is **not yet
> cleared** for branding/pilot (domain/trademark check pending).

## Structure — three parts only

| Path | Stack | What |
|---|---|---|
| `apps/website` | React + TypeScript + Vite | Website pages: Home, Features, How it works, Download, Contact, Login/Register, Dashboard, Privacy, Terms |
| `apps/desktop` | Tauri 2 + Rust + React UI | Desktop app: documents, editor, optional ink saver, queue, services, pricing OFF, printers, local QR server, My Devices |
| `apps/api` | Python + FastAPI + PostgreSQL | Accounts + linked devices only (VPS; pgAdmin admin-only). No documents |
| `docs` | — | `ARCHITECTURE.md`, `INK_SAVER.md` |
| `scripts` | — | `dev-api.sh`, `dev-website.sh`, `dev-desktop.sh`, `clean-local.sh`, installer builds |

All UI is React components. The only `.html` files are the minimal Vite
entry `index.html` in each React app, which React requires.

## Run locally (three terminals)

Use the helper scripts so **uvicorn always runs from `.venv`** (avoids Homebrew Python missing `email-validator`):

```bash
# Terminal 1 — API → http://127.0.0.1:8000
./scripts/dev-api.sh

# Terminal 2 — Website → URL printed by Vite (often :5173)
VITE_API_URL=http://localhost:8000 ./scripts/dev-website.sh

# Terminal 3 — Desktop UI preview (full app needs Rust: npm run tauri:dev)
VITE_API_URL=http://localhost:8000 ./scripts/dev-desktop.sh
```

Manual equivalent for API:

```bash
cd apps/api && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

PostgreSQL on VPS: `apps/api/README.md` (`docker compose up -d --build`).

Tests: `cd apps/api && python -m pytest tests -q`

Clean generated files (node_modules, dist, venv, old `apps/web` folder if left from an old zip):

```bash
./scripts/clean-local.sh
```

## Deploy

- **LAN / test server (IP + port):** `./scripts/test-server.sh` — API on `:8000`,
  website preview on `:4173`. Details: `docs/TEST_SERVER.md`. Docker-only API:
  `docker compose -f docker-compose.test.yml up -d --build`.
- **API + PostgreSQL + pgAdmin on VPS:** `apps/api/README.md`
  (`docker compose up -d --build`, API behind HTTPS, pgAdmin localhost-only).
- **Website:** `cd apps/website && npm run build` → deploy `dist/` to any
  static host (Cloudflare Pages etc.) with `VITE_API_URL=https://api.yourdomain`.
- **Desktop installers:** `BUILD.md` (GitHub Actions or local scripts).

## Push to GitHub (full updated code, replaces old partial upload)

```bash
cd printhub
git init && git add . && git commit -m "PrintHub: React website + desktop + FastAPI"
git branch -M main
git remote add origin https://github.com/mani1028/printhub.git
git push -f -u origin main
```

## Honest status

- Verified in VM: website + desktop frontend builds, API pytest.
- Not verified: Rust compilation, Windows/macOS installers, signing/
  notarisation, VPS deploy, live Google sign-in (needs OAuth client ID),
  real-phone QR upload, physical printing, ink-saver savings (illustrative
  estimate only until printer tests).
