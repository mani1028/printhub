# PrintHub — Build Guide

Free, local-first desktop app for Xerox / printing / internet shops.
Windows + macOS via Tauri 2. Documents never leave the shop computer;
FastAPI server (VPS PostgreSQL) holds only accounts + linked devices.

> Status: production-candidate source. Frontend build verified; Rust/Tauri
> compile, installers, signing, live FastAPI auth and physical printing must
> be verified on Windows/macOS (steps below). Do not distribute until the
> physical print checklist passes.

## Option A — GitHub Actions (no Windows/Mac setup, recommended first)
1. Push this repo to GitHub.
2. Repo → Settings → Secrets and variables → Actions, add:
   `VITE_API_URL` (your FastAPI server URL, e.g. https://api.yourdomain).
3. Actions tab → **Build Desktop (Windows + macOS)** → Run workflow.
4. Download artifacts: `printhub-windows-x64` (.msi + .exe),
   `printhub-macos-apple-silicon` (.dmg), `printhub-macos-intel` (.dmg).
5. Push a `v0.1.0` tag later for release builds.

## Option B — Build on your Mac
```bash
# once: Node 20+ (nodejs.org), Rust (rustup.rs), Xcode CLT
xcode-select --install
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
cd printhub
cp apps/desktop/.env.example apps/desktop/.env   # set VITE_API_URL
./scripts/build-mac.sh            # Apple Silicon .dmg
./scripts/build-mac.sh universal  # Intel + Apple Silicon
# dev mode: cd apps/desktop && npm ci && npm run tauri:dev
```
Unsigned: first launch → right-click app → Open. Distribution needs an
Apple Developer ID certificate + notarisation (secrets listed in the
workflow file; `APPLE_ID` uses an app-specific password).

## Option C — Build on Windows
Install Node 20+, Rust via rustup (MSVC toolchain), Visual Studio Build
Tools ("Desktop development with C++"). WebView2 is preinstalled on
Windows 10/11.
```powershell
cd printhub
copy apps\desktop\.env.example apps\desktop\.env   # set VITE_API_URL
.\scripts\build-windows.ps1
```
Unsigned: SmartScreen → More info → Run anyway. Distribution needs an
Authenticode code-signing certificate.

## FastAPI server setup (VPS PostgreSQL + pgAdmin)
1. On the VPS: `cd apps/api && cp .env.example .env`, set strong
   `POSTGRES_PASSWORD`, `JWT_SECRET` (32+ chars), pgAdmin password.
2. `docker compose up -d --build`, check `curl http://127.0.0.1:8000/health`.
3. Put the API behind HTTPS (Caddy/Nginx), set desktop `VITE_API_URL` to it.
4. pgAdmin stays on localhost: `ssh -L 5050:127.0.0.1:5050 user@vps`,
   open http://127.0.0.1:5050. Never publish pgAdmin/PostgreSQL publicly;
   desktop apps must never hold database credentials.
5. Google sign-in: create a Google Cloud OAuth 2.0 Web client, set
   `GOOGLE_CLIENT_ID` in `apps/api/.env`, restart. Email/password works
   without it. Multiple Google/email accounts can link to one profile;
   multiple computers link by QR pairing (Settings → My Devices).
6. Local dev without Docker: SQLite fallback — see `apps/api/README.md`.

## First physical print test checklist (release gate)
- [ ] Install on Windows shop PC; create account; shop setup; printers detected
- [ ] Start QR server; allow Windows Firewall; phone on same Wi-Fi scans QR
- [ ] Upload PDF + photo from phone; token shown; file lands in Documents
- [ ] Preview, rotate, extract pages, passport sheet — output correct
- [ ] Print B&W single, B&W duplex, colour, A3 if supported, 3 copies
- [ ] Second printer model (different brand) repeats the above
- [ ] Printer offline / paper jam: job fails clearly, no silent duplicate
- [ ] Pricing OFF: no ₹ anywhere. Pricing ON: totals correct, restart QR server
- [ ] Router AP isolation ON: confirm failure mode + hotspot fallback works
- [ ] Restart PC: app + queue + documents intact; works with internet unplugged
- [ ] macOS: same smoke test on Apple Silicon (and Intel if targeting it)

## Known limits in v0.1.0
- Windows printing uses the file handler (`PrintTo`); copies loop in-app,
  duplex/colour follow driver defaults — verify per printer model.
- Editor: rotate/delete/extract/merge/image-to-PDF/passport/ID/basic
  compress work in-app. Crop, rearrange, annotations, pages-per-sheet pending.
- Customer page is plain HTTP on the LAN, token-scoped; same-network only.
- State persists in localStorage + app-data inbox; SQLite persistence
  wiring is next.
