# Local setup (you control Git & deploy)

## Website vs desktop (important)

| | Website `http://95.217.40.106:8810` | Desktop app on shop PC |
|---|-------------------------------------|-------------------------|
| Purpose | Account, devices, pairing codes | **Counter UI**: QR, queue, print |
| After login | Dashboard (not the printer screen) | Home → Print requests |

Same email/password on both.

**Account:** Create your own account on `/register` or in the desktop app.  
**API:** `http://95.217.40.106:8800`

## Copy this tree to your Mac

If your folder is `~/Downloads/printhub`, replace it from the agent copy:

```bash
rsync -a --delete \
  --exclude node_modules --exclude .venv --exclude dist --exclude target --exclude '*.db' \
  /tmp/printhub/ ~/Downloads/printhub/
```

(If `/tmp/printhub` is missing, clone GitHub then re-apply local edits.)

## Git — your name only (not Cursor)

```bash
cd ~/Downloads/printhub
git config user.name "MANIKANTA"
git config user.email "YOUR_EMAIL@example.com"
git add -A
git status
git commit -m "PrintHub local updates from shop"
git push origin main
```

`cursoragent` on GitHub is from earlier agent commits; new commits under your name are fine. Removing old contributor entries needs a history rewrite (optional, not required).

## Run the shop application (desktop UI)

```bash
cd ~/Downloads/printhub/apps/desktop
echo 'VITE_API_URL=http://95.217.40.106:8800' > .env
npm install
VITE_API_URL=http://95.217.40.106:8800 npm run dev
```

Open the URL Vite prints (usually `http://localhost:1420`). Sign in → shop setup → **Home** (print requests interface).

Full app (QR + real print): `npm run tauri:dev` (needs Rust).

## Run website locally (optional)

```bash
cd ~/Downloads/printhub/apps/website
VITE_API_URL=http://95.217.40.106:8800 npm install && npm run dev
```

## Update test server (you run deploy)

```bash
cd ~/Downloads/printhub
./scripts/deploy-test-vps.sh
```

## Clear confused login state in browser

```bash
# In browser DevTools → Application → Local Storage → clear keys ph.* and pb.*
```

Or use a private window on `http://95.217.40.106:8810`.