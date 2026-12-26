# PrintHub Cloud Bridge

The PrintHub Cloud Bridge lets customers upload documents to your shop counter over mobile data (4G/5G) without requiring them to join the shop Wi-Fi, while keeping documents end-to-end encrypted and stored only on the shop computer.

## How it works

1. Sign in to your PrintHub account inside the desktop app.
2. Start customer receiving from the **Print requests** or **Receive** screen.
3. The desktop app opens an outbound WebSocket connection to your configured PrintHub API server and publishes an ephemeral encryption public key.
4. Customer uploads are encrypted in the phone browser, relayed through the bridge, decrypted locally on the shop PC, and saved straight into the local inbox.

## Fallback

If the cloud bridge is offline or you are running offline, PrintHub falls back to the local shop Wi-Fi server (or an optional Cloudflare Tunnel — see \`docs/TUNNEL.md\`).
