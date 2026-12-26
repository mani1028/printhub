# Test server (IP + port)

Use this before Windows/macOS installer builds. Goal: real devices on the same
network (or a small VPS) talk to **FastAPI** while the shop UI uses that API URL.

## What runs where

| Piece | Test hosting | Port (default) |
|-------|----------------|----------------|
| API (accounts, devices, pairing) | Test server or shop PC | **8000** |
| Marketing + dashboard website | Same host | **4173** (preview) or static CDN |
| Desktop (Tauri) | Each shop PC | — (points at API URL) |
| Customer QR upload | **Shop PC only** (local HTTP) | 8791 |

Documents and print jobs stay on the desktop app. The test server only backs
login and device linking.

## Option A — One command on your Mac (LAN)

Phones/laptops on the same Wi‑Fi use the **API** and **website** ports printed when
the script starts (defaults `8000` / `4173`; if busy, the next free ports are chosen).

```bash
cd printhub
chmod +x scripts/test-server.sh
./scripts/test-server.sh
```

Optional:

```bash
PUBLIC_HOST=203.0.113.10 API_PORT=8000 WEB_PORT=4173 ./scripts/test-server.sh
```

Desktop against that API:

```bash
cd apps/desktop
echo 'VITE_API_URL=http://YOUR_LAN_IP:8000' > .env
VITE_API_URL=http://YOUR_LAN_IP:8000 npm run tauri:dev
```

Website + desktop against the **PrintHub test VPS** (committed `env.test-server`):

```bash
# Desktop (API + marketing site links)
cd apps/desktop && npm run tauri:dev:test

# Website dev UI → same API
cd apps/website && npm run dev:test
```

## PrintHub test VPS (95.217.40.106)

Port **8000** on this host is already used (HTTPPhone). PrintHub uses:

| Service | URL |
|---------|-----|
| **API** | http://95.217.40.106:8800 |
| **Website** | http://95.217.40.106:8810 |
| **Desktop** | `VITE_API_URL=http://95.217.40.106:8800` |

**Test login (website or desktop API auth):**

| Email | Password | Shop name |
|-------|----------|-----------|
| *(register your own account)* | *(8+ chars, letter + number)* | *(your shop name)* |

Test-only credentials on the public test VPS — change or delete before production.

Deploy / update from your Mac (SSH as root):

```bash
chmod +x scripts/deploy-test-vps.sh
./scripts/deploy-test-vps.sh
```

## Option B — VPS (Docker, API + website)

On a small Linux VPS (open **TCP 8000** in the firewall):

```bash
cd printhub
export JWT_SECRET='replace-with-32-plus-random-chars'
export CORS_ORIGINS='*'   # tighten to your site origins before production
docker compose -f docker-compose.test.yml up -d --build
curl http://YOUR_VPS_IP:8000/health
```

Build the website on the VPS or CI with the API baked in:

```bash
cd apps/website
VITE_API_URL=http://YOUR_VPS_IP:8000 npm run build
# serve dist/ with nginx/caddy on :80 or :4173
```

Set GitHub Actions secret `VITE_API_URL` to the same URL before desktop builds.

## Owner flow (desktop Home)

1. **Receive** — Start QR on the shop PC (desktop app); customer upload → new request.
2. **Review** — Check document + settings; approve.
3. **Print** — Send to printer; status **Printing**.
4. **Ready** — Job waits for pickup token.
5. **Collect** — Mark completed when customer collects.

## After test passes → installers

See `BUILD.md`: set `VITE_API_URL` to your stable API (HTTPS in production),
then GitHub Actions **Build Desktop** or `scripts/build-mac.sh` /
`scripts/build-windows.ps1`.

## Checklist

- [ ] `curl http://IP:8000/health` returns OK from another device on the network
- [ ] Register/login on website at `http://IP:4173`
- [ ] Desktop login with same API URL
- [ ] Device pairing / list devices works
- [ ] Customer QR + print tested on physical PC (desktop build, not browser only)