# PrintHub API (FastAPI)

Accounts + linked devices only. **Documents never come here** — they stay on
each shop computer. Stack: React (desktop/web) + FastAPI (this) + Tauri/Rust
(desktop). No Supabase. PostgreSQL runs on Mani's VPS; pgAdmin is for admin
only and must never be exposed publicly or used by desktop apps.

## Run locally (fastest, SQLite dev fallback)
```bash
cd apps/api
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
DATABASE_URL=sqlite:///./printhub-dev.db JWT_SECRET=dev-secret-at-least-32-chars-long \
  uvicorn app.main:app --reload --port 8000
# http://127.0.0.1:8000/health  ·  docs at /docs
python -m pytest tests -q
```

## Run with PostgreSQL + pgAdmin (local or VPS)
```bash
cd apps/api
cp .env.example .env   # set strong POSTGRES_PASSWORD, JWT_SECRET, pgAdmin password
docker compose up -d --build
curl http://127.0.0.1:8000/health
```
- API: port 8000. Put it behind HTTPS (Caddy/Nginx reverse proxy) on the VPS
  and set the desktop `VITE_API_URL=https://api.yourdomain` before building.
- pgAdmin: `127.0.0.1:5050` only. From your laptop:
  `ssh -L 5050:127.0.0.1:5050 user@your-vps` then open http://127.0.0.1:5050,
  add server host `postgres`, port 5432, db/user from `.env`.
- PostgreSQL itself publishes no host port by default.

## Google sign-in
Create an OAuth 2.0 **Web** client in Google Cloud Console, set
`GOOGLE_CLIENT_ID` in `.env`. Desktop obtains a Google ID token and posts it
to `POST /auth/google`; the API verifies it server-side. Without a client ID
the endpoint returns 503 and email/password still works.

## Accounts & devices model
- One **user profile** can link **multiple accounts** (`user_identities`):
  e.g. shop email + personal Google. `POST /auth/link-identity` while signed
  in; any linked account then signs into the same profile.
- One user links **many computers** (`devices`), WhatsApp-style: signed-in
  computer `POST /devices/pairing-code` → QR `printhub://pair?code=…`;
  new computer `POST /devices/pair` (single-use, 10 min) and gets tokens.
  `GET /devices` = My Devices (online/offline, printers), heartbeat,
  `DELETE /devices/{id}` revokes device + its sessions.
- `transfer_requests` / `remote_print_jobs` are metadata/signalling only;
  file bytes move LAN/WebRTC P2P (not built yet — TURN may be needed later).
