import type { LucideIcon } from "lucide-react";
import {
  Droplets,
  IdCard,
  IndianRupee,
  LayoutGrid,
  MonitorSmartphone,
  NotebookTabs,
  Printer,
  QrCode,
  ShieldCheck,
  Tv,
} from "lucide-react";

export type FeatureGroup = {
  id: string;
  icon: LucideIcon;
  title: string;
  summary: string;
  points: readonly string[];
  /** Short label for the jump links on the Features page. */
  nav: string;
  /** Marks tools added in the latest release. */
  isNew?: boolean;
};

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: "qr",
    icon: QrCode,
    title: "Permanent Counter QR & Cloud Bridge",
    summary:
      "Print and laminate one QR code. It never changes across app restarts, PC reboots, or Wi-Fi switches, so customers can always find your shop.",
    points: [
      "Customers scan from mobile data or Wi-Fi, with no app or account",
      "No WhatsApp needed to receive files",
      "End-to-end encrypted straight to your PC",
      "Customer files are never stored on any cloud server",
    ],
    nav: "Counter QR",
  },
  {
    id: "ink",
    icon: Droplets,
    title: "Smart Ink Saver & Built-in PDF Tools",
    summary:
      "Cut toner and ink costs with plain-English modes, and fix documents right at the counter.",
    points: [
      "Modes: Normal, Smart Saver, Economy, Protected",
      "Side-by-side Original vs Ink-Saver preview before printing",
      "Merge, extract or split pages, and compress PDFs",
      "Image-to-PDF for photos customers send",
    ],
    nav: "Ink Saver & PDF",
  },
  {
    id: "docs",
    icon: IdCard,
    title: "Shop-Ready Document & Photo Tools",
    summary:
      "Handle the most common walk-in jobs right inside PDF tools, at exact real-world sizes, with a live sheet preview.",
    points: [
      "ID Card 2-in-1 Sheet: front and back of an Aadhaar, PAN, or Voter ID at real card size (85.6 × 53.98 mm) on A4, with 1, 2, or 4 pairs, side-by-side or stacked, and light crop marks",
      "Passport Photo Sheet Maker: drop in one photo, zoom and align it, then tile Indian Passport (35 × 45 mm), Stamp (20 × 25 mm), or US / Visa (2 × 2 in) copies onto a 4×6\" photo sheet or A4 with cut lines",
      "Clean scan enhancer: strips dark shadows and grey backgrounds from phone photos of documents, turning them into crisp white-page A4 Xerox prints that also save toner",
      "Merge & N-up student mode: combine several uploaded PDFs or images into one print job and tile 2 or 4 pages per A4 sheet — a big time-saver for college notes and exam sheets",
    ],
    nav: "Document & photo tools",
    isNew: true,
  },
  {
    id: "printers",
    icon: Printer,
    title: "Multi-Printer Auto-Routing",
    summary:
      "Connect several B&W and colour printers and let PrintHub share the work during rush hour.",
    points: [
      "Auto-picks an idle printer, with first-in, first-out queueing",
      "Per-printer rules: Both, B&W only, or Colour only",
      "Turn any printer on or off in one click",
    ],
    nav: "Multi-printer",
  },
  {
    id: "upi",
    icon: IndianRupee,
    title: "Instant UPI & Fast Counter Billing",
    summary:
      "Customers pay straight from their receipt, and the counter stays quick when the queue is long.",
    points: [
      "Pay from the receipt with your UPI ID or Merchant QR",
      "Inline Cash / UPI buttons on each print request",
      "Auto-paid on print, or bulk Mark all printed paid",
      "Turn payment tracking off completely if you don't need it",
    ],
    nav: "UPI billing",
  },
  {
    id: "counter",
    icon: Tv,
    title: "Counter Experience & Customer Trust",
    summary:
      "Help customers find your counter, follow their token, and feel safe leaving their files with you.",
    points: [
      "Token Queue Display: a live pickup board showing Ready for pickup, Now printing, and Up next, inside PrintHub or on any TV or spare tablet at /queue, customizable in Settings and showing privacy-safe tokens only",
      "Printable Counter Standee Generator: print-ready A4 posters and A5 counter standees with your shop logo, permanent QR, top services, and the UPI Accepted badge",
      "Auto-Delete Privacy Timer: clears completed customer files after 1 hour, 6 hours, or at end of day while keeping billing records, and shows a privacy badge on your customer QR page",
    ],
    nav: "Counter & trust",
    isNew: true,
  },
  {
    id: "services",
    icon: LayoutGrid,
    title: "Shop Services & Custom Price List",
    summary:
      "Show what else your shop offers, right where customers upload their files.",
    points: [
      "Lamination, spiral binding, passport photos, and your own services",
      "Types and sizes for each service, each with its own price",
      "Pin your top services on the customer upload screen",
    ],
    nav: "Shop services",
  },
  {
    id: "accounts",
    icon: NotebookTabs,
    title: "Khata, Shift Closing & Backup",
    summary:
      "Keep track of regular customers' dues, close the day with one clear summary, and keep your shop data safe.",
    points: [
      "Regulars / Khata Ledger: track running balances, charge jobs to Khata in 1 click, record partial or full Cash and UPI settlements, and print statements",
      "End-of-Day Shift Closing: one-screen daily summary with total collected, Cash, UPI, Khata, unpaid bills, B&W vs Colour pages, and printer and staff breakdowns, with CSV and printable PDF export",
      "1-Click Local Backup & Restore: save shop settings, services, Khata balances, and billing history in one file, so changing PCs never loses shop data",
      "Release updates: PrintHub checks for new versions and shows an in-app update notice, and saves a backup before updating so your data stays safe",
    ],
    nav: "Khata & reports",
    isNew: true,
  },
  {
    id: "hub",
    icon: MonitorSmartphone,
    title: "Multi-PC Shop Hub & Mobile Counter (/staff)",
    summary:
      "Run one shop across several computers and manage incoming requests from your phone.",
    points: [
      "Link multiple shop computers; the first PC becomes the Main PC",
      "Automatic mode: a PC connects to the Main PC, or becomes it if there is none",
      "Worker 4-digit PINs with Owner, Cashier, and Operator roles",
      "Mobile Counter at /staff to handle print requests from your phone",
    ],
    nav: "Shop Hub",
  },
  {
    id: "reliability",
    icon: ShieldCheck,
    title: "Built for All-Day Shop Reliability",
    summary:
      "Made to stay running through a full day at the counter without losing work.",
    points: [
      "Auto-reconnects after sleep or Wi-Fi drops",
      "Stays alive in the system tray if the window is closed by accident",
      "Optional launch on startup",
      "Automatic UI freeze watchdog, plus backups that keep the last 5 snapshots",
      "In-app release update alerts: a popup notification whenever a new PrintHub release is available, with Update now, Remind me later, and Skip this version — upgrades keep all your shop data safe (zero data loss)",
    ],
    nav: "Reliability",
  },
];

/** Single source of truth for the Download page (keep in sync with apps/api/releases.json). */
export const LATEST_RELEASE = {
  version: "0.1.0",
  releasedAt: "2026-12-26",
  highlights: [
    "Clean scan enhancer for dark, shadowed phone photos of documents",
    "Merge & N-up student mode: combine PDFs or images, 2 or 4 pages per A4 sheet",
    "ID Card 2-in-1 and Passport Photo Sheet Maker",
    "Token Queue Display, counter standees, and Auto-Delete Privacy Timer",
    "Regulars / Khata, Shift closing summary, and 1-Click Local Backup & Restore",
    "In-app release update alerts for every new version",
  ],
  macos: {
    url: "/downloads/PrintHub-0.1.0-macos.dmg",
    filename: "PrintHub-0.1.0-macos.dmg",
  },
  /** Windows installer is not published yet — keep null until a real .exe/.msi is built. */
  windows: null as null | { url: string; filename: string },
} as const;

export const STEPS = [
  ["Place your QR", "Place your permanent PrintHub QR on the counter. Print it once and laminate it."],
  ["Customers upload", "Customers upload PDFs or photos from their phone. No WhatsApp and no app install."],
  ["Print & collect", "Review, apply Ink Saver, print, and collect UPI in seconds."],
] as const;

export const FAQ = [
  ["Is PrintHub really free?", "Yes. PrintHub is ₹0 per month and ₹0 per print, free forever for print and Xerox shops. There is no subscription and no per-print fee."],
  ["How does PrintHub stay free?", "PrintHub is supported transparently by a small, non-intrusive ad on the customer waiting screen once the shop network grows. Your counter screens stay clean."],
  ["Do customers need WhatsApp or an app?", "No. Customers scan your counter QR and upload from their phone browser, on mobile data or Wi-Fi. No app install and no customer account."],
  ["Does my QR change if the app restarts?", "No. Your shop QR and link stay the same across restarts, reboots, and Wi-Fi changes, so you can print and laminate it once."],
  ["Where are customer files stored?", "Files are encrypted on the customer's phone and sent to your shop computer, where they are decrypted. They are never stored on any cloud server."],
  ["Can I use more than one printer or computer?", "Yes. Connect multiple B&W and colour printers with per-printer rules, and link several shop computers through the Shop Hub."],
  ["Can I print ID cards and passport photos?", "Yes. PDF tools includes ID Card 2-in-1, which places the front and back of an Aadhaar, PAN, or Voter ID at real card size on A4, and Passport photos, which tiles Indian Passport, Stamp, or US / Visa size copies onto a 4×6\" photo sheet or A4."],
  ["Can customers see when their print is ready?", "Yes. The Token Queue Display shows Ready for pickup, Now printing, and Up next with token numbers only, never file names or prices. Open it inside PrintHub, or on a TV or spare tablet at /queue."],
  ["Can I keep a Khata for regular customers?", "Yes. Regulars / Khata lets you charge jobs to a customer's account, record partial or full Cash and UPI payments, and print a statement. The Shift closing summary in Reports shows the day's Cash, UPI, Khata, and unpaid totals."],
  ["How do I move PrintHub to a new PC?", "Use 1-Click Local Backup & Restore in Settings to save your shop settings, services, Khata balances, and billing history in one file, then restore it on the new PC."],
] as const;

export const TITLES: Record<string, string> = {
  "/": "PrintHub — Smart Print Desk for Xerox, Print & Internet Shops",
  "/features": "Features — PrintHub",
  "/how-it-works": "How it works — PrintHub",
  "/download": "Download — PrintHub",
  "/contact": "Contact — PrintHub",
  "/login": "Sign in — PrintHub",
  "/register": "Create account — PrintHub",
  "/dashboard": "Account — PrintHub",
  "/privacy": "Privacy — PrintHub",
  "/terms": "Terms — PrintHub",
};
