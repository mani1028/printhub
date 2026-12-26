# PrintHub — Smart Print Desk

**Scan. Upload. Print. Collect.**

PrintHub is a free, local-first SaaS printing platform built for Xerox, printing, stationery, and internet shops. Customers scan a shop's permanent QR code from any phone (no app, no login) and send files straight to the counter PC. Customer documents stay on the shop's own computer — never stored permanently in the cloud.

---

## Key Features

### Customer QR & Cloud Bridge
- **Permanent Shop QR & Upload Link:** Customers scan and upload from their phone on any internet connection — no app install or customer login required.
- **Printable Counter Standees:** Generate ready-to-print A4/A5 QR standees with your shop logo and branding.
- **Customer Receipt & UPI Payment:** Compact single-screen receipt with reference ID, one-tap UPI ID copy, and framed Shop QR modal.
- **Auto-Delete Privacy Timer:** Automatically clears printed customer files on a schedule, with a customer-facing privacy trust badge.

### Built-in Document & Print Tools
- **PDF & Image Tools:** Built-in document editor, **ID Card 2-in-1 Sheet**, **Passport Photo Sheet Maker**, **Photo-to-Clean-Scan Enhancer**, and **Multi-File Merge & 2-Up / 4-Up Student Mode**.
- **Smart Ink Saver:** Optional toner/ink-saving modes (`Normal`, `Smart Saver`, `Economy`, `Protected`) with live side-by-side preview.
- **Multi-Printer Routing:** Assign installed printers to B&W, Colour, or Both.

### Shop Operations, Staff & Billing
- **Shared Shop Hub & Staff PINs:** Link multiple counter computers to one shared queue with role-based worker PINs.
- **Mobile Counter (`/staff`):** Manage print requests and mark jobs Paid or Done from a counter phone or tablet.
- **Live Token Queue Display (`/queue`):** TV/monitor-ready customer token board with in-app preview and customization.
- **Counter Billing, Khata & Shift Closing:** Optional Cash/UPI payment tracking, **Regulars / Khata** credit ledger, and **End-of-Day Shift Closing** summary.
- **1-Click Local Backup & Restore:** Export and restore shop settings, services, billing, and Khata data locally.
- **Offline Demo Mode & Auto-Update Alerts:** Try local PDF tools and printing without an account, and receive in-app release update notifications with zero data loss.

### SaaS Administration
- **Admin Panel (`/admin`):** Web and desktop admin console for managing shops, online status, release metadata, and platform monetization settings.

---

## Repository Structure

| Path | Stack | Purpose |
| --- | --- | --- |
| `apps/website` | React + TypeScript + Vite | Marketing site, feature showcase, OS-aware Download page, shop dashboard, and legal pages |
| `apps/desktop` | Tauri 2 + Rust + React | Native Windows & macOS desktop app (`PrintHub — Smart Print Desk`) |
| `apps/api` | Python + FastAPI + PostgreSQL | Cloud Bridge relay, shop accounts, device pairing, `/admin` panel, and release update API |
| `releases` | Binaries | Built desktop installers (`.exe` for Windows, `.dmg` for macOS) |
| `docs` | Markdown | `ARCHITECTURE.md`, `INK_SAVER.md`, and deployment notes |
| `scripts` | Bash | Local dev runners (`dev-api.sh`, `dev-website.sh`, `dev-desktop.sh`, `clean-local.sh`) |

---

## Desktop Installers & OS Support

- **Windows 10 & 11 (64-bit / x64):** `PrintHub-0.1.0-windows-x64.exe` (NSIS installer with WebView2 runtime check; also runs on Windows 11 ARM64)
- **Windows 10 (32-bit / x86):** `PrintHub-0.1.0-windows-x86.exe` (for older 32-bit shop PCs)
- **macOS Apple Silicon (M1–M4, macOS 10.15+):** `PrintHub-0.1.0-macos.dmg`
- *Windows 7 and 8.1 are not supported because Microsoft ended WebView2 runtime support for them.*

---

## Run Locally

Start the three services in separate terminals:

```bash
# Terminal 1 — API (http://127.0.0.1:8000)
./scripts/dev-api.sh

# Terminal 2 — Website (http://localhost:5173)
VITE_API_URL=http://localhost:8000 ./scripts/dev-website.sh

# Terminal 3 — Desktop UI preview (or `npm run tauri dev` inside apps/desktop)
VITE_API_URL=http://localhost:8000 ./scripts/dev-desktop.sh
```

### Run Tests

```bash
# Backend API tests
cd apps/api && .venv/bin/pytest -q

# Desktop Rust tests
cd apps/desktop/src-tauri && cargo test --locked

# Frontend builds
cd apps/desktop && npm run build
cd apps/website && npm run build
```

---

## Deployment

- **API + PostgreSQL (VPS):** See `apps/api/README.md` (`docker compose up -d --build` behind HTTPS). Set `PRINTHUB_ENV=production`, `PRINTHUB_ADMIN_EMAIL`, and `PRINTHUB_ADMIN_PASSWORD` in production.
- **Website (Static Host / Cloudflare Pages):** Build `apps/website` (`npm run build`) with `VITE_API_URL=https://api.yourdomain.com` and deploy `apps/website/dist/`.
- **Release Updates:** Update `apps/api/releases.json` and place new installers in `apps/website/public/downloads/` and `releases/`.

---

## Current Verification Status

- **Verified:** Desktop frontend & Rust compilation (`32/32` Rust tests), FastAPI backend (`53/53` pytest), Marketing website build, macOS Apple Silicon `.dmg` (`hdiutil verify` + live `PrintHub.app` launch), Windows x64 PE32+ NSIS `.exe` installer build, and Light/Dark desktop UI QA sweep.
- **Pending production rollout:** Code-signing & Apple notarisation certificates, live Windows 10/11 physical printer-spooler testing, and production VPS/domain deployment.
