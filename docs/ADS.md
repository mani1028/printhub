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

## Download-time and extra slots (added later)

| Variable | Default | Controls |
| --- | --- | --- |
| `PRINTHUB_AD_SLOT_WEBSITE_DOWNLOAD_UNIT_ID` / `_ENABLED` | empty / auto | Website Download page, inside the "Your download has started" panel that appears after a visitor clicks an installer. The download itself starts immediately and is never delayed. |
| `PRINTHUB_AD_SLOT_DESKTOP_UPDATE_DOWNLOAD_UNIT_ID` / `_ENABLED` | empty / auto | Desktop app update popup, compact card shown only after "Update now" has started the download. |
| `PRINTHUB_AD_SLOT_DESKTOP_ABOUT_CARD_UNIT_ID` / `_ENABLED` | empty / auto | Desktop app, Settings → Account & About, bottom of the tab. |
| `PRINTHUB_AD_SLOT_QUEUE_DISPLAY_IDLE_UNIT_ID` / `_ENABLED` | empty / auto | TV token queue display, small sponsor strip in the footer, only while no tokens are ready, printing or waiting. |
| `PRINTHUB_AD_SLOT_CUSTOMER_OFFLINE_UNIT_ID` / `_ENABLED` | empty / auto | Customer page, below the message when the shop is offline. |
| `PRINTHUB_AD_SLOT_CUSTOMER_HISTORY_UNIT_ID` / `_ENABLED` | empty / auto | Customer History list, after the 3rd item or at the end. |
| `PRINTHUB_AD_SLOT_WEBSITE_MIDPAGE_UNIT_ID` / `_ENABLED` | empty / auto | Website Home below the features section, and Features page between chapters 2 and 3. |
| `PRINTHUB_AD_SLOT_WEBSITE_SHOP_PAGE_UNIT_ID` / `_ENABLED` | empty / auto | Website Public Shop Page (`/s/<slug>`), below services and away from action buttons. |
| `PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_UNIT_ID` / `_ENABLED` | empty / auto | Website free document templates (`/templates`), slot `website_templates`, below the templates content. Off by default until configured. The web and desktop Admin Panels show the status of all website ad slots. |

## Help Center and What's new (website)

/help, /help/<guide> and /whats-new on the website are static pages. They read the version from the bundled release info and make no API calls. They have their own in-content AdSense slot, website_help (PRINTHUB_AD_SLOT_WEBSITE_HELP_ENABLED / _UNIT_ID), which is off by default. The ad sits below the content, under a divider with generous spacing, away from buttons and links.

## Desktop app and TV queue: Google Ad Manager

AdSense program policies do not allow AdSense ads in installed software, so the desktop app never uses AdSense. Google's official policies do not explicitly cover Google Ad Manager ads inside desktop apps. Confirm with Google before turning these slots on. A Google Ad Manager account needs an invite or an approved AdSense account.

The slots desktop_sidebar_card, desktop_about_card, desktop_update_download and queue_display_idle use Google Ad Manager (GPT) only. Set PRINTHUB_AD_SLOT_<SLOT>_GAM_PATH (for example /1234567/printhub_sidebar) and optionally PRINTHUB_AD_SLOT_<SLOT>_GAM_SIZE. All are off by default. An AdSense unit ID never turns a desktop slot on. The Admin Panel has a network, unit path and size field for each of these slots.

GPT loads straight from https://securepubads.g.doubleclick.net/tag/js/gpt.js inside a sandboxed srcdoc iframe (allow-scripts allow-popups allow-popups-to-escape-sandbox). allow-same-origin is deliberately not set, because a srcdoc frame with both allow-scripts and allow-same-origin can reach the app page and remove its own sandbox. Ad clicks open as popups. On macOS, Windows and Linux, the main window is created with Tauri's WebviewWindowBuilder: on_new_window sends http(s) popups to the system browser and denies every in-app window, and on_navigation keeps the main window on the app's own origin. The slot collapses to zero space when it is off, has no unit path, fails to load, or gets no fill. When the sidebar or About ad is off or empty, the non-ad "Tips & guides" card shows there instead. The update popup and the TV strip show nothing when empty.

Google's GPT CSP guide says the domains GPT uses change over time and recommends a nonce-based strict CSP. The Tauri CSP therefore allows the official GPT host plus the Google ad host families (*.googlesyndication.com, *.doubleclick.net, *.google.com, *.gstatic.com).

## Server load

GET /config/app sends Cache-Control: public, max-age=3600 and an ETag (304 when unchanged). The desktop app and website cache the config in localStorage for 1 hour. Customer pages and the TV queue get the ads config from the shop computer's local server, not from the API. No new polling was added.
