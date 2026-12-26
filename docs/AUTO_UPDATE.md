# PrintHub Zero-Data-Loss Auto-Updater Guide

PrintHub Desktop v2 includes versioned local state migrations (`schemaVersion: 1 -> 2`), automatic pre-update backup snapshots (retaining the last 5 snapshots locally and in app-data `backups/`), and Tauri signed auto-updater scaffolding.

## How Zero-Data-Loss Updates Work

1. **Before any schema migration** (`apps/desktop/src/lib/migrations.ts`), PrintHub writes a timestamped backup snapshot containing `pb.settings`, `pb.jobs`, `pb.docs`, and `pb.reqno` (retaining the latest 5 snapshots).
2. **Before restarting for an app update** (`apps/desktop/src/lib/updater.ts`), PrintHub saves a `pre-update` snapshot both in `localStorage` and in the OS app-data `backups/` folder via the Rust `save_data_backup` command.
3. **Non-disruptive UI:** When a newer release is found, PrintHub displays a quiet *"Update ready — Restart when free"* banner instead of interrupting an active print job.

## Publishing Signed Production Releases

### 1. Generate an Ed25519 Signing Keypair (once)
```bash
cd apps/desktop
npx tauri signer generate -w ~/.tauri/printhub.key
```
- Keep `~/.tauri/printhub.key` secret (store as GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY` and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).
- Copy the generated **public key** (`~/.tauri/printhub.key.pub`).

### 2. Enable `tauri-plugin-updater` in Production Config
Add `tauri-plugin-updater = "2"` to `apps/desktop/src-tauri/Cargo.toml` and `@tauri-apps/plugin-updater` to `apps/desktop/package.json`, then add the `plugins.updater` block to `apps/desktop/src-tauri/tauri.conf.json`:

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "<YOUR_ED25519_PUBLIC_KEY>",
      "endpoints": [
        "https://releases.yourdomain.com/printhub/latest.json"
      ]
    }
  }
}
```

Also set `VITE_UPDATE_MANIFEST_URL=https://releases.yourdomain.com/printhub/latest.json` in `apps/desktop/.env` so the Settings -> Updates card checks the live manifest.

### 3. Host `latest.json`
After running `npm run tauri:build`, upload the signed installer artifacts (`.msi.zip`, `.app.tar.gz`, etc.) and their `.sig` signatures, then publish `latest.json`:

```json
{
  "version": "0.2.1",
  "notes": "Faster PDF preview and improved Mobile Counter sync.",
  "pub_date": "2026-12-30T10:00:00Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "<contents of .sig>",
      "url": "https://releases.yourdomain.com/printhub/PrintHub_0.2.1_x64-setup.nsis.zip"
    },
    "darwin-aarch64": {
      "signature": "<contents of .sig>",
      "url": "https://releases.yourdomain.com/printhub/PrintHub_0.2.1_aarch64.app.tar.gz"
    }
  }
}
```

### 4. Verify Before Rolling Out
1. Install the previous release on a test machine with real jobs, bills, UPI ID, and shop services.
2. Point `VITE_UPDATE_MANIFEST_URL` to a staging `latest.json`.
3. Click **Settings -> Updates & Safe Backups -> Check for updates**, confirm the banner appears, click **Backup & restart**, and verify all jobs, bills, UPI ID, and shop services remain 100% intact after launch.
