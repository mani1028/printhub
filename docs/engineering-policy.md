# PrintHub interface checks

The frontend maintainers own the React interface checks under the SaaS Engineering Rulebook v2. This moderate-impact change covers the desktop renderer, public site and token-scoped customer form. Keep all assets local. Treat the shop name and document names as untrusted text. Preserve existing escaping, access checks, upload limits, concurrent job handling and print actions. No data migration is needed. Roll back by restoring the previous application bundles.

The Ocean Blue printer mark is shared by both public/printhub.svg files. The native icon uses a white rounded tile in apps/desktop/src-tauri/icons/icon.svg. Regenerate the native PNG, ICO and ICNS files with the Tauri CLI when it changes. The launch animation respects reduced motion. Target WCAG 2.2 AA.

Install locked dependencies with npm ci in apps/desktop, apps/website and .engineering when you run checks yourself.

**Automatic agent gates are disabled** (`.engineering/saas-gate.disabled`). Do not run `project_guard` on every change. Run it manually before release or when you explicitly want the full manifest (Chrome, uvx, gitleaks). The browser tests use synthetic local mode. Axe checks cover the initial routes. Release also requires native installer checks, manual accessibility review, shop Wi-Fi tests and independent review. The UI manifest does not certify the API or native distribution.
