# PrintHub — Xerox shop UI (simple counter-first)

## Who uses it
Shop owner or assistant at the counter, often busy, may use a phone-sized window on a small PC.

## One mental model
**Customer sends file → You print → Customer collects token.**

Everything else is optional.

## Navigation (5 items only)
| Screen | Purpose |
|--------|---------|
| **Counter** | Today’s status, customer QR, jobs needing action |
| **Print list** | Approve → Print → Ready → Collected |
| **Files** | All PDFs/photos, add from USB, send to print |
| **More** | Editor, cyber café services, printers, billing (optional) |
| **Settings** | Shop name, QR server, pricing on/off, account |

## Default launch experience
- Pricing **off** — no ₹ on screen until the shop turns it on.
- **No** editor, services, or billing in the main sidebar.
- Counter shows **3 steps** when empty: Start QR → Customer uploads → Print from list.

## Customer phone (separate page, not this app)
Upload → options → token. No login. Same Wi‑Fi as shop PC.

## What we deliberately hide
- Ink saver (inside Editor, collapsed).
- Multi-device pairing (Settings, bottom).
- Revenue cards (only when pricing is on).