# PrintHub Ads Setup

Ads are served from the API endpoint `GET /config/app`. Nothing shows until you configure it.

## When do ads turn on?

| `PRINTHUB_ADS_ENABLED` | Result |
| --- | --- |
| `1` / `true` | Ads forced ON now (still needs a slot `UNIT_ID` for each placement). |
| `0` / `false` | Ads forced OFF, whatever the shop count. |
| blank / unset (default) | **Auto**: ON once active shops >= `PRINTHUB_ADS_MIN_SHOPS` (default **5**) and at least one slot has a `UNIT_ID`. |

- `PRINTHUB_ADS_MIN_SHOPS` — default `5` (legacy alias `PRINTHUB_ADS_MIN_SHOPS_GATE`).
- `PRINTHUB_ADS_ACTIVE_DAYS` — default `30`. An **active shop** is a distinct account with at least one non-revoked desktop device that sent a heartbeat in the last N days.
- `/config/app` reports `active_shops`, `min_shops`, and `ads_mode` (`auto` | `forced_on` | `forced_off`) so you can see where you stand.

## Ad network / slot variables

| Variable | Default | Controls |
| --- | --- | --- |
| `PRINTHUB_AD_PROVIDER` | `adsense` | Ad network name sent to clients (e.g. `adsense`, `gam`). |
| `PRINTHUB_AD_TRANSPARENCY_NOTE` | "Print Hub is 100% free..." | Text of the "Why am I seeing this?" note. |
| `PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_UNIT_ID` / `_ENABLED` | empty / auto | Customer page, muted 15s video while waiting. |
| `PRINTHUB_AD_SLOT_CUSTOMER_WAITING_RECT_UNIT_ID` / `_ENABLED` | empty / auto | Customer page, 300x250 rectangle while waiting. |
| `PRINTHUB_AD_SLOT_CUSTOMER_QR_FOOTER_UNIT_ID` / `_ENABLED` | empty / auto | Customer QR upload page footer, 320x50. |
| `PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_UNIT_ID` / `_ENABLED` | empty / auto | Desktop app sidebar compact card. |
| `PRINTHUB_AD_SLOT_WEBSITE_PAGES_UNIT_ID` / `_ENABLED` | empty / auto | Marketing website, responsive. |
| `PRINTHUB_B2B_SPONSORS_JSON` | `[]` | JSON list of direct sponsors `[{"name","url","tagline"}]`. |

A slot is on when ads are on AND (`_ENABLED` is true, or `_ENABLED` is blank and `_UNIT_ID` is set). Set `_ENABLED=0` to switch one slot off.

## Quick start

1. Put your ad unit IDs in the API `.env` (see `apps/api/.env.example`).
2. Leave `PRINTHUB_ADS_ENABLED` blank to auto-enable at 5 active shops, or set it to `1` to start immediately.
3. Restart the API and open `/config/app` to confirm `ads_enabled`.
