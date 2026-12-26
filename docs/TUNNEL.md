# PrintHub Customer QR Tunnel

When using local-server mode, customers on the same Wi-Fi network can scan your counter QR directly. To let customers upload over mobile data without a PrintHub Cloud Bridge, you can expose the local receiver via Cloudflare Tunnel (\`cloudflared\`).

## Quick tunnel (no domain required)

1. Install \`cloudflared\` on the shop PC.
2. Leave **Public hostname** and **Tunnel token** blank in **Settings → Customer QR**.
3. Start the receiver — PrintHub starts a temporary \`trycloudflare.com\` URL automatically.

## Stable laminated QR (named tunnel)

1. Create a named Cloudflare Tunnel pointing to \`http://127.0.0.1:<port>\` (default port \`8791\`).
2. Enter your **Public hostname** (e.g. \`print.yourshop.com\`) and **Tunnel token** in **Settings → Customer QR**.
3. Restart the receiver. Your QR URL stays fixed so you can print and laminate it for the counter.
