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

- **Ready to Collect Alerts:** Customers see their token, hear a chime, and can receive a browser notification when their print is ready.
- **Print Again:** Customers can resend a previous job from their history.
- **Public Shop Page (Opt-in):** Off by default. Publish services, prices, and shop timings, download a QR poster, and share the page on WhatsApp.

### Built-in Document & Print Tools
- **Free Document Templates (`/templates`):** 52 templates with **Popular right now**, search in everyday Hindi words, a sample thumbnail on every card, and **See a sample** for each template. See [Templates](#templates).
- **PDF & Image Tools:** Built-in document editor, **ID Card 2-in-1 Sheet**, **Passport Photo Sheet Maker**, **Photo-to-Clean-Scan Enhancer**, and **Multi-File Merge & 2-Up / 4-Up Student Mode**.
- **Smart Ink Saver:** Optional toner/ink-saving modes (`Normal`, `Smart Saver`, `Economy`, `Protected`) with live side-by-side preview.
- **Multi-Printer Routing:** Assign installed printers to B&W, Colour, or Both.

### Shop Operations, Staff & Billing
- **Shared Shop Hub & Staff PINs:** Link multiple counter computers to one shared queue with role-based worker PINs.
- **Mobile Counter (`/staff`):** Manage print requests and mark jobs Paid or Done from a counter phone or tablet.
- **Live Token Queue Display (`/queue`):** TV/monitor-ready customer token board with in-app preview and customization.
- **Counter Billing, Khata & Shift Closing:** Optional Cash/UPI payment tracking, **Regulars / Khata** credit ledger, and **End-of-Day Shift Closing** summary.
- **GST Tax Invoices:** B2B and B2C invoices with GSTIN format and checksum validation, automatic CGST/SGST or IGST calculation, sequential numbering per financial year, and 80mm or A4 printing.
- **Typing / DTP Charges:** Charge per page or a flat rate per job.
- **Pending Pickups:** List of ready jobs that have not been collected, oldest first, with WhatsApp reminders that open for review before sending.
- **1-Click Local Backup & Restore:** Export and restore shop settings, services, billing, and Khata data locally.
- **Offline Demo Mode & Auto-Update Alerts:** Try local PDF tools and printing without an account, and receive in-app release update notifications with zero data loss.

### Growth, Reports & Support
- **Refer a Shop:** Share an invite link with other print shops. Referring 3 shops unlocks the **Founding Partner** badge.
- **Owner Reports:** Earnings by service, Cash/UPI/Khata breakdown, and busiest hours, with CSV export and printable A4 summary.
- **Help Center & What's New:** Step-by-step guides at `/help` and release notes at `/whats-new`.

### SaaS Administration
- **Admin Panel (`/admin`):** Web and desktop admin console for managing shops, online status, release metadata, and platform monetization settings.

---

## Templates

The website offers 52 free document templates at `/templates`, including resumes, biodata, rent agreement, receipts, letters, affidavits, 10 types of police complaint, and passport annexures. Passport annexures and other official formats cite their sources. Every card shows a sample thumbnail and each template has **See a sample**; forms themselves start empty.

- **Languages:** 24 templates are also available in Hindi and Telugu.
- **Privacy:** Typed details, and any optional photo or signature, stay in the browser. A document leaves the device only when the user chooses **Send to shop**, which sends an encrypted PDF to that shop. From there, the customer follows the same receipt and **Ready to collect** alert as other print jobs.
- **Paper & stamp paper:** Badges show whether a template uses plain paper, stamp paper, or a notary. Where relevant, an optional stamp paper layout (off by default) supports A4 and Legal sizes and an adjustable gap at the top of the first page.
- **Shop Counter Mode (`/templates?shop=1`):** A larger form for staff, with **Print now** and **Clear for next customer**.

---

## Ads

Ads are configured through the API and remain off until configured. See [docs/ADS.md](docs/ADS.md) for the full setup.

| Slot | Placement |
| --- | --- |
| `website_pages` | Marketing website pages |
| `website_midpage` | Home page below features, and Features page between chapters 2 and 3 |
| `website_download` | Download page, after a download starts |
| `website_help` | Help Center and What's new pages |
| `website_templates` | Free document templates page |
| `website_shop_page` | Public shop pages |
| `customer_waiting_video`, `customer_waiting_rect`, `customer_qr_footer`, `customer_offline`, `customer_history` | Customer upload, waiting, and history screens |
| `desktop_sidebar_card`, `desktop_about_card`, `desktop_update_download`, `queue_display_idle` | Desktop app and TV queue display (Google Ad Manager only) |

The desktop app does not use AdSense. Google Ad Manager is optional for the desktop app and TV queue display, and is off by default.

---

## Repository Structure

| Path | Stack | Purpose |
| --- | --- | --- |
| `apps/website` | React + TypeScript + Vite | Marketing site, feature showcase, free document templates, public shop pages, Help Center, OS-aware Download page, shop dashboard, and legal pages |
| `apps/desktop` | Tauri 2 + Rust + React | Native Windows & macOS desktop app (`PrintHub — Smart Print Desk`) |
| `apps/api` | Python + FastAPI + PostgreSQL | Cloud Bridge relay, shop accounts, device pairing, `/admin` panel, and release update API |
| `releases` | Binaries | Built desktop installers (`.exe` for Windows, `.dmg` for macOS) |
| `docs` | Markdown | `ARCHITECTURE.md`, `INK_SAVER.md`, and deployment notes |
| `scripts` | Bash | Local dev runners (`dev-api.sh`, `dev-website.sh`, `dev-desktop.sh`, `clean-local.sh`) |

---

## Desktop Installers & OS Support

- **Windows 10 & 11 (64-bit / x64):** `PrintHub-0.2.0-windows-x64.exe` (NSIS installer with WebView2 runtime check; also runs on Windows 11 ARM64)
- **Windows 10 (32-bit / x86):** `PrintHub-0.2.0-windows-x86.exe` (for older 32-bit shop PCs)
- **macOS Apple Silicon (M1–M4, macOS 10.15+):** `PrintHub-0.2.0-macos.dmg`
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
