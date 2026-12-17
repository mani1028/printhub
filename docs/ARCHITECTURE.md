# Architecture (2026-12-17 — React + FastAPI + Tauri/Rust only)

Free, local-first desktop app. **No Supabase.** Only three languages/stacks:
React+TypeScript (website + desktop UI), FastAPI/Python (account server),
Rust/Tauri (desktop native: local QR server, printers, files).

```
Customer phone --(shop Wi-Fi QR)--> local HTTP service in desktop app
Tauri desktop (React UI, Rust core, local SQLite/filesystem)
  documents · editor · optional ink saver · queue · billing/reports
        |  Windows spooler / macOS CUPS        | HTTPS (accounts only)
Existing shop printers              FastAPI on VPS ── PostgreSQL (+pgAdmin admin-only)
```

## What runs where
- **Desktop (each computer):** all documents, editing, ink saving, printing,
  QR file transfer, billing, reports, print history — local SQLite/files.
  Works offline after first login.
- **VPS:** PostgreSQL, pgAdmin (localhost/SSH-tunnel only, admin use),
  lightweight FastAPI: registration/login (email + Google ID-token verify),
  device registration/pairing, remote-job metadata/signalling.
- **Never:** desktop apps connecting to PostgreSQL directly or holding DB
  credentials; documents in cloud storage; pgAdmin exposed to the internet.

## Multiple accounts + multiple devices
- `users` = one profile. `user_identities` = many login accounts linked to
  it (shop email + personal Google + second email…). Any linked account
  signs into the same profile. Link while signed in:
  `POST /auth/link-identity`.
- `devices` = many computers per user (Shop PC, MacBook, second shop…),
  WhatsApp-style QR pairing: signed-in computer creates a single-use
  10-minute pairing code (`printhub://pair?code=…`), new computer redeems
  it and receives tokens. My Devices lists online/offline + printers;
  revoke disconnects a device and its sessions.
- File transfer between computers: same Wi-Fi = direct LAN; different
  networks = WebRTC P2P with VPS signalling, TURN relay fallback
  (**not built yet** — `transfer_requests`/`remote_print_jobs` tables hold
  metadata only). A switched-off computer's files are unreachable by design.

## Local data
SQLite + filesystem per computer: documents, printers, print history,
billing, reports, ink-saver settings. Optional pricing toggle OFF by
default. Ink saver optional/hidden, Standard default (docs/INK_SAVER.md).
