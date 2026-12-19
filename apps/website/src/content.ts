export const FEATURES = [
  ["QR file transfer", "Customer scans the shop QR and uploads from the phone browser on shop Wi-Fi. No customer app and no account."],
  ["Documents stay local", "Files, editing, billing, and reports live on the shop computer. The server holds accounts and linked devices only."],
  ["Smart Ink Saver", "Optional. Lightens heavy backgrounds and fills while protecting text, QR codes, and signatures. Off by default. Savings depend on the printer, so verify with a test print."],
  ["Document editor", "Rotate, merge, extract, and delete pages. Image-to-PDF, passport, and ID layouts. Originals stay unchanged."],
  ["Multiple computers", "Link the shop PC, office PC, and laptop to one profile with a pairing code. Revoke any device from the account page."],
  ["Internet-shop tools", "Photocopy, scan-to-PDF, lamination, binding, DTP, and a browsing timer. Pricing and billing stay optional and off by default."],
] as const;

export const FEATURE_POINTS: Record<(typeof FEATURES)[number][0], readonly string[]> = {
  "QR file transfer": ["Phone browser on shop Wi-Fi", "No customer app or account", "PDF and common image files"],
  "Documents stay local": ["Editing and the print queue stay on the PC", "Server stores the account and linked devices only", "Customer files are not uploaded to the account server"],
  "Smart Ink Saver": ["Optional and off by default", "Protects text, QR codes, and signatures", "Check a test print; savings depend on the printer"],
  "Document editor": ["Rotate, merge, extract, and delete pages", "Image-to-PDF, passport, and ID layouts", "Original files stay unchanged"],
  "Multiple computers": ["Same account on each shop computer", "Pairing code from the account page", "Revoke a lost computer from that page"],
  "Internet-shop tools": ["Photocopy, scan-to-PDF, lamination, binding, DTP", "Browsing timer for the counter", "Pricing and billing optional, off by default"],
};

export const STEPS = [
  ["Scan", "Customer scans the QR code at the counter."],
  ["Upload", "They send the file from their phone over shop Wi-Fi."],
  ["Print", "You approve and print on the printer already installed."],
  ["Collect", "Customer collects with the token. Files auto-delete."],
] as const;

export const TITLES: Record<string, string> = {
  "/": "PrintHub — Free QR Printing for Xerox & Internet Shops",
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
