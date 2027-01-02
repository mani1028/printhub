import type { LucideIcon } from "lucide-react";
import {
  BellRing,
  BookOpen,
  ChartColumn,
  Droplets,
  FileText,
  IdCard,
  IndianRupee,
  Languages,
  LayoutGrid,
  MonitorSmartphone,
  NotebookTabs,
  PackageCheck,
  Printer,
  QrCode,
  Receipt,
  ScrollText,
  ShieldCheck,
  Stamp,
  Store,
  Tv,
  Users,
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
      "Print and laminate one QR code. It never changes across app restarts, PC reboots, or network switches, so customers can always find your shop.",
    points: [
      "Customers scan from mobile data or any internet connection, with no app or account",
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
      "ID Card 2-in-1: front and back of an Aadhaar, PAN, or Voter ID at real card size on A4",
      "Passport Photo Sheet Maker: 35 × 45 mm, Stamp, or US / Visa copies on a 4×6\" sheet or A4",
      "Clean scan enhancer: turns shadowed phone photos into crisp white-page A4 prints",
      "Merge & N-up student mode: combine PDFs or images, 2 or 4 pages per A4 sheet",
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
      "Token Queue Display: live Ready, Now printing, and Up next board for a TV or tablet at /queue",
      "Counter Standee Generator: print-ready A4 posters and A5 standees with your QR and logo",
      "Auto-Delete Privacy Timer: clears completed files after 1 hour, 6 hours, or end of day",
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
      "Regulars / Khata Ledger: charge jobs to Khata, record Cash or UPI settlements, print statements",
      "End-of-Day Shift Closing: Cash, UPI, Khata, unpaid, and B&W vs Colour totals, CSV or PDF export",
      "1-Click Local Backup & Restore: move settings, Khata, and billing history to a new PC",
      "Release updates: in-app notice for new versions, with a backup saved before updating",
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
      "Auto-reconnects after sleep or network drops",
      "Stays alive in the system tray if the window is closed by accident",
      "Optional launch on startup",
      "Automatic UI freeze watchdog, plus backups that keep the last 5 snapshots",
      "In-app release update alerts with Update now, Remind me later, and Skip this version",
    ],
    nav: "Reliability",
  },
  {
    id: "templates",
    icon: FileText,
    title: "52 Free Document Templates",
    summary:
      "Ready-made formats your customers and staff can fill in, preview, and download as a PDF. Typed details stay in the browser unless the document is sent to a shop.",
    points: [
      "Popular right now, category lists, and search that understands everyday Hindi words",
      "A sample thumbnail on every card and “See a sample” on each template",
      "Forms start empty; samples are used only when chosen",
    ],
    nav: "Templates",
    isNew: true,
  },
  {
    id: "official",
    icon: ScrollText,
    title: "Police Complaints, Passport Annexures & Affidavits",
    summary:
      "Police complaints for common situations, passport annexures, and affidavits, with official sources cited where a prescribed format exists.",
    points: [
      "10 types of police complaint, plus a guide to choosing the right one",
      "Passport annexures with links to the official Passport Seva formats",
      "Affidavits, rent agreement, receipts, letters, resumes, and biodata",
    ],
    nav: "Official formats",
    isNew: true,
  },
  {
    id: "paper",
    icon: Stamp,
    title: "Paper & Notary Badges and Stamp Paper Layout",
    summary:
      "Each template shows whether to use plain paper, stamp paper, or a notary, and what to do after printing.",
    points: [
      "Coloured badges on cards and template pages, with a “Plain paper only” filter",
      "Optional stamp paper layout on A4 or Legal size, with an adjustable gap for the stamp",
      "The same layout in the preview, downloaded PDF, and printouts",
    ],
    nav: "Stamp paper",
    isNew: true,
  },
  {
    id: "local-templates",
    icon: Languages,
    title: "Hindi & Telugu Templates, Optional Photo & Signature",
    summary:
      "Selected templates can be filled in English, Hindi, or Telugu.",
    points: [
      "Switch between English, हिन्दी, and తెలుగు where a translation is available",
      "Add a photo or signature only if the document needs one",
      "Photos and signatures stay on the device unless included in a PDF sent to a shop",
      "Shop counter mode with larger fields, Print now, and Clear for next customer",
    ],
    nav: "Hindi & Telugu",
    isNew: true,
  },
  {
    id: "customer",
    icon: BellRing,
    title: "Ready to Collect Alerts & Print Again",
    summary:
      "Let customers know the moment their print is ready, and make repeat jobs quick.",
    points: [
      "Send a finished template straight to the shop from its page",
      "Ready to collect alert shows the token, plays a chime, and can show a browser notification",
      "Print again from history sends the same job back to the shop",
    ],
    nav: "Ready alerts & reprints",
    isNew: true,
  },
  {
    id: "public-shop",
    icon: Store,
    title: "Public Shop Page (Opt-in)",
    summary:
      "Publish a page for your shop when you want to. It is off by default, and only the details you choose are shown.",
    points: [
      "Show services, prices, and shop timings",
      "Download a QR poster that opens your page",
      "Share the page on WhatsApp",
    ],
    nav: "Public shop page",
    isNew: true,
  },
  {
    id: "gst",
    icon: Receipt,
    title: "GST Tax Invoices",
    summary:
      "Create B2B and B2C tax invoices with automatic tax calculation.",
    points: [
      "GSTIN format and checksum check",
      "Automatic CGST + SGST or IGST split",
      "Sequential invoice numbering for each financial year",
      "Print on 80mm thermal paper or A4",
    ],
    nav: "GST invoices",
    isNew: true,
  },
  {
    id: "typing-pickup",
    icon: PackageCheck,
    title: "Typing / DTP Charges & Pending Pickups",
    summary:
      "Bill for typing work and keep track of jobs that are ready but not collected.",
    points: [
      "Typing / DTP charges per page or as a flat rate per job",
      "Pending pickups list, oldest first",
      "WhatsApp pickup reminders that you review before sending",
    ],
    nav: "Typing & pickups",
    isNew: true,
  },
  {
    id: "referral",
    icon: Users,
    title: "Refer a Shop & Founding Partner Badge",
    summary:
      "Share your invite link with other print shops.",
    points: [
      "Your own referral code and invite link",
      "See how many shops you have referred",
      "Refer 3 shops to unlock the Founding Partner badge",
    ],
    nav: "Refer a shop",
    isNew: true,
  },
  {
    id: "owner-reports",
    icon: ChartColumn,
    title: "Owner Reports",
    summary:
      "See where your earnings come from and when your shop is busiest.",
    points: [
      "Earnings by service",
      "Cash, UPI, and Khata payment breakdown",
      "Busiest hours",
      "Export to CSV or print an A4 summary",
    ],
    nav: "Owner reports",
    isNew: true,
  },
  {
    id: "help",
    icon: BookOpen,
    title: "Help Center & What’s New",
    summary:
      "Step-by-step guides for shop owners and a list of what changed in each release.",
    points: [
      "Help Center at /help",
      "Release notes at /whats-new",
    ],
    nav: "Help & updates",
    isNew: true,
  },
];


/** Curated 6-card showcase for the Home page features section (below the hero). */
export type HomeFeature = {
  icon: LucideIcon;
  title: string;
  text: string;
  points: readonly string[];
  chip: string;
};

export const HOME_FEATURES: readonly HomeFeature[] = [
  {
    icon: QrCode,
    title: "Permanent Counter QR & Cloud Bridge",
    text: "Print and laminate one QR code. Customers upload from their phone, end-to-end encrypted straight to your PC.",
    points: ["Same QR across restarts and reboots", "Works on mobile data, no app needed"],
    chip: "Zero cloud file storage",
  },
  {
    icon: IdCard,
    title: "Shop-Ready PDF & Photo Tools",
    text: "Finish common walk-in jobs at exact real-world sizes, right inside PrintHub's PDF tools.",
    points: ["Clean scan enhancer, ID Card 2-in-1 & passport photo sheets", "52 free document templates, including Hindi & Telugu", "Smart Ink Saver modes"],
    chip: "2-Up / 4-Up · Saves 67% paper",
  },
  {
    icon: Tv,
    title: "Counter Queue, Standees & Privacy",
    text: "Help customers find your counter, follow their token, and trust you with their files.",
    points: ["Live Token Queue Display for TVs & tablets", "Ready to collect alerts & Print again", "Opt-in public shop page with QR poster"],
    chip: "Auto-delete 1h / 6h / EOD",
  },
  {
    icon: IndianRupee,
    title: "UPI Billing, Khata & Shift Closing",
    text: "Track every payment at the counter and close the day with one clear summary.",
    points: ["One-click UPI / Cash tracking", "Regulars / Khata ledger & statements", "GST tax invoices & Typing / DTP charges"],
    chip: "Z-report · CSV / PDF export",
  },
  {
    icon: Printer,
    title: "Multi-Printer Routing & Shared Shop Hub",
    text: "Share rush-hour work across printers and run one shop across several counter PCs.",
    points: ["Auto-route B&W, colour, and photo jobs", "Link multiple counter PCs", "Owner reports & Refer a shop"],
    chip: "Mobile Counter at /staff",
  },
  {
    icon: ShieldCheck,
    title: "Zero-Data-Loss Updates & Local Backup",
    text: "Stay current and keep shop data safe through long days at the counter.",
    points: ["In-app alerts for every new release", "Built for 10-hour shop days"],
    chip: "1-click JSON backup & restore",
  },
];

/** Chapters that group the feature areas on the /features page. */
export type FeatureChapter = {
  id: string;
  nav: string;
  title: string;
  lead: string;
  groups: readonly string[];
};

export const FEATURE_CHAPTERS: readonly FeatureChapter[] = [
  {
    id: "chapter-receiving",
    nav: "Receiving & Printing",
    title: "Receiving & Printing",
    lead: "Get customer files to your counter and onto the right printer, fast.",
    groups: ["qr", "printers", "services"],
  },
  {
    id: "chapter-tools",
    nav: "Document & Photo Tools",
    title: "Document & Photo Tools",
    lead: "Prepare, clean up, and lay out documents and photos before they print.",
    groups: ["ink", "docs"],
  },
  {
    id: "chapter-counter",
    nav: "Counter & Billing",
    title: "Counter & Billing",
    lead: "Serve customers at the counter, collect payments, and close the day.",
    groups: ["counter", "upi", "accounts"],
  },
  {
    id: "chapter-reliability",
    nav: "Multi-PC & Reliability",
    title: "Multi-PC & Reliability",
    lead: "Run several shop computers together and keep PrintHub running all day.",
    groups: ["hub", "reliability"],
  },
  {
    id: "chapter-templates",
    nav: "Templates & Documents",
    title: "Templates & Documents",
    lead: "Offer ready-made documents that customers and staff can fill in and print.",
    groups: ["templates", "official", "paper", "local-templates"],
  },
  {
    id: "chapter-customer",
    nav: "Customer Experience",
    title: "Customer Experience",
    lead: "Keep customers informed and give your shop a page they can share.",
    groups: ["customer", "public-shop"],
  },
  {
    id: "chapter-billing",
    nav: "Billing & GST",
    title: "Billing & GST",
    lead: "Issue tax invoices, charge for typing, and remind customers about collections.",
    groups: ["gst", "typing-pickup"],
  },
  {
    id: "chapter-growth",
    nav: "Growth & Reports",
    title: "Growth & Reports",
    lead: "Grow your shop, understand your earnings, and find help when you need it.",
    groups: ["referral", "owner-reports", "help"],
  },
];

/** Single source of truth for the Download page (keep in sync with apps/api/releases.json). */
export const LATEST_RELEASE = {
  version: "0.2.0",
  releasedAt: "2027-01-02",
  highlights: [
    "52 free document templates with Popular right now, everyday Hindi search, sample thumbnails, and “See a sample”",
    "10 types of police complaint, plus passport annexures and affidavits citing official sources",
    "Paper and notary badges, and an optional stamp paper layout on A4 or Legal with an adjustable stamp gap",
    "Templates in Hindi and Telugu, with optional photo and signature kept on the device",
    "Send a template to a shop, and shop counter mode with Print now and Clear for next customer",
    "Ready to collect alert with token, chime, and browser notification; Print again from history",
    "Opt-in public shop page with services, prices, timings, a QR poster, and WhatsApp share",
    "Refer a shop with a Founding Partner badge, and Owner Reports with CSV and A4 export",
    "GST tax invoices, Typing / DTP charges, and pending pickups with WhatsApp reminders",
    "Help Center and What’s new pages on the website",
  ],
  macos: {
    url: "/downloads/PrintHub-0.2.0-macos.dmg",
    filename: "PrintHub-0.2.0-macos.dmg",
    sizeBytes: 7081930,
    sha256: "4827828ad6214a45a034c7a91f23a9a81e7d6d4c04ee31e5c47a86657a25a2d8",
  },
  windows: {
    url: "/downloads/PrintHub-0.2.0-windows-x64.exe",
    filename: "PrintHub-0.2.0-windows-x64.exe",
    sizeBytes: 5627073,
    sha256: "8c86b2f3ce4bee4ebfba5dff6341b1667318e74019f2df467c1642bd560e367b",
  },
  windowsX86: {
    url: "/downloads/PrintHub-0.2.0-windows-x86.exe",
    filename: "PrintHub-0.2.0-windows-x86.exe",
    sizeBytes: 5206670,
    sha256: "288e37afe710f82e2d39d778bde5fbaa15418d0421574fed36340cc45003006e",
  },
} as const;

/** Earlier releases, shown below the latest one on the What’s new page. */
export const PREVIOUS_RELEASES = [
  {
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
  },
] as const;

export const STEPS = [
  ["Place your QR", "Place your permanent PrintHub QR on the counter. Print it once and laminate it."],
  ["Customers upload", "Customers upload PDFs or photos from their phone. No WhatsApp and no app install."],
  ["Print & collect", "Review, apply Ink Saver, print, and collect UPI in seconds."],
] as const;

export const FAQ = [
  ["Is PrintHub really free?", "Yes. PrintHub is ₹0 per month and ₹0 per print, free forever for print and Xerox shops. There is no subscription and no per-print fee."],
  ["How does PrintHub stay free?", "PrintHub is supported transparently by a small, non-intrusive ad on the customer waiting screen once the shop network grows. Your counter screens stay clean."],
  ["Do customers need WhatsApp or an app?", "No. Customers scan your counter QR and upload from their phone browser, on mobile data or any internet connection. No app install and no customer account."],
  ["Does my QR change if the app restarts?", "No. Your shop QR and link stay the same across restarts, reboots, and network changes, so you can print and laminate it once."],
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
  "/help": "Help Center — PrintHub",
  "/whats-new": "What's new — PrintHub",
};

/** Meta descriptions for the main marketing pages. */
export const META_DESCRIPTIONS: Record<string, string> = {
  "/": "PrintHub is the free Smart Print Desk for Xerox, print, and internet shops. Customers upload files through one permanent counter QR. Free document templates, GST invoices, and UPI billing.",
  "/features": "Explore PrintHub features: QR printing, 52 free document templates, Ready to collect alerts, GST tax invoices, a public shop page, owner reports, Khata, and more. Free for every shop.",
  "/how-it-works": "See how PrintHub works: customers scan your shop QR or fill in a free template, send files to your shop, and get a Ready to collect alert when their print is ready.",
  "/help": "PrintHub Help Center: step-by-step guides for connecting printers, setting up your shop QR, receiving customer files, and managing billing.",
  "/whats-new": "What’s new in PrintHub v0.2.0: free document templates, Ready to collect alerts, public shop pages, GST tax invoices, owner reports, and more.",
};
