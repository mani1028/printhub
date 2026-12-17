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
| `apps/website` | React + TypeScript + Vite | Complete website: Home, Login/Register, Dashboard (My Devices, pairing, linked accounts), Downloads |
| `apps/desktop` | Tauri 2 + Rust + React UI | Desktop app: documents, editor, optional ink saver, queue, services, pricing OFF, printers, local QR server, My Devices |
| `apps/api` | Python + FastAPI + PostgreSQL | Accounts + linked devices only (VPS; pgAdmin admin-only). No documents |
| `docs` | — | `ARCHITECTURE.md`, `INK_SAVER.md` |
| `scripts` | — | Local installer build scripts (Mac/Windows) |

All UI is React components. The only `.html` files are the minimal Vite
entry `index.html` in each React app, which React requires.

## Run locally

```bash
# 1) Backend API (SQLite quick start; PostgreSQL via docker compose — apps/api/README.md)
cd apps/api && python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
DATABASE_URL=sqlite:///./dev.db uvicorn app.main:app --reload --port 8000

# 2) Website (new terminal) → http://localhost:5174
cd apps/website && cp .env.example .env && npm install && npm run dev

# 3) Desktop app (new terminal; needs Rust — see BUILD.md)
cd apps/desktop && cp .env.example .env && npm install && npm run tauri:dev
# Frontend-only preview without Rust: npm run dev
```

Tests: `cd apps/api && python -m pytest tests -q`

## Deploy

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
