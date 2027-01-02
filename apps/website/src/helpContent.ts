export type HelpGuide = {
  slug: string;
  title: string;
  summary: string;
  group: string;
  steps: { title: string; body: string }[];
  tips?: string[];
};

export const HELP_GUIDES: HelpGuide[] = [
  {
    slug: "printers",
    title: "Connect printers and route jobs to the right one",
    summary: "See the printers installed on the shop computer, choose which jobs each printer handles, and let PrintHub share work across them.",
    group: "Setup",
    steps: [
      { title: "Install the printer on the computer", body: "Add the printer in Windows or macOS first, using the printer maker's driver. PrintHub uses the printers the operating system already knows about." },
      { title: "Open Devices", body: "In the PrintHub sidebar, open Devices. Under Connected printers, PrintHub lists the printers installed on this computer. If you just added one, select Detect again or Refresh printers." },
      { title: "Choose what each printer is for", body: "For each printer, set Use this printer for to Both, B&W only, or Colour only. A B&W job then goes to a printer that accepts B&W, and a colour job goes to a printer that accepts colour." },
      { title: "Pick a default printer", body: "Mark the printer you use most as the default. It is shown with a star." },
      { title: "Turn a printer off when needed", body: "Use the Power switch to stop sending jobs to a printer, for example while it is out of paper or being serviced. Turn it back on when it is ready." },
    ],
    tips: [
      "With one printer, jobs simply queue in order. With two or more printers, PrintHub picks an idle printer that matches the job.",
      "Printer detection runs in the installed desktop app.",
    ],
  },
  {
    slug: "shop-qr",
    title: "Set up your shop QR and receive customer uploads",
    summary: "Print your permanent shop QR once, and customers can send files from their phone browser.",
    group: "Customers",
    steps: [
      { title: "Show your QR", body: "Use Show QR in the sidebar to see your shop QR and upload link. You can also copy the upload link from Transfer." },
      { title: "Print a standee", body: "Open the Counter Standee Generator to make a print-ready A4 poster or A5 standee with your QR and shop logo. Print it and place it on the counter." },
      { title: "Customer scans and uploads", body: "The customer scans the QR with their phone camera. The upload page opens in the phone browser, with no app and no account. They add PDF or photo files, choose print settings, and send them." },
      { title: "Print the request", body: "The request appears in Print requests with a token number. Open it, check the pages, choose an Ink saver mode if you want, and print." },
      { title: "Customer collects", body: "The customer collects the print using the token number. Completed files can be cleared automatically by the Auto-Delete Privacy Timer." },
    ],
    tips: ["Your shop QR and link stay the same after app restarts and computer reboots, so you only need to print it once."],
  },
  {
    slug: "upi-payments",
    title: "Accept UPI payments with your UPI ID or merchant QR",
    summary: "Let customers pay by UPI from their receipt, and record Cash or UPI at the counter.",
    group: "Payments",
    steps: [
      { title: "Open Billing & Payments", body: "Go to Settings and open the Billing & Payments tab. Find Pricing & UPI." },
      { title: "Enter your UPI ID", body: "Type your Shop UPI ID, for example yourshop@upi. If your merchant ID is long, upload your merchant QR instead." },
      { title: "Or upload your merchant QR", body: "Under Merchant QR, select Upload Merchant QR and choose a photo of your PhonePe, Paytm, GPay, or BharatPe standee QR. PrintHub reads the merchant UPI ID from it." },
      { title: "Test it", body: "Select Test ₹1 QR and scan the code with a UPI app to check that it opens with your shop details." },
      { title: "Let customers pay from their phone", body: "Turn on UPI pay on customer phone if you want the customer's receipt to show a UPI payment option after they send a file." },
      { title: "Record payment at the counter", body: "On a print request, use the Cash or UPI buttons, or Collect UPI and Show UPI QR, to record how the customer paid." },
    ],
    tips: ["Pricing and payment tracking are optional. If you do not need them, you can leave them off."],
  },
  {
    slug: "walk-in-bills",
    title: "Make a walk-in bill",
    summary: "Bill counter services such as printing, lamination, or binding for a customer who walks in.",
    group: "Payments",
    steps: [
      { title: "Start a bill", body: "Select Walk-in bill in Print requests, or New walk-in bill in Billing." },
      { title: "Add items", body: "Tap a service tile, such as B&W Print or Colour Print, or type a Custom item and its price and select Add. Use Filter services to find a service quickly." },
      { title: "Set quantities", body: "Change the quantity of each line in Bill items. The Total updates as you go." },
      { title: "Choose payment", body: "Under Payment, choose how the customer pays, such as Cash, UPI, or Khata. For Khata, choose the regular customer account." },
      { title: "Add customer details if needed", body: "Optionally enter the customer name and a mobile number for WhatsApp." },
      { title: "Save", body: "Select Save bill, or Save & print receipt to save and print the receipt." },
    ],
    tips: ["Press 1–9 to set a quantity, and Ctrl+Enter to save."],
  },
  {
    slug: "khata-reminders",
    title: "Keep a Khata and send WhatsApp reminders",
    summary: "Track credit for regular customers, record payments, and remind them on WhatsApp.",
    group: "Payments",
    steps: [
      { title: "Open Khata", body: "Open Billing and select the Khata (Regulars) tab." },
      { title: "Add a regular", body: "Select Add regular, enter the customer or office name, mobile number, and optional notes, then select Save regular." },
      { title: "Charge a job", body: "When a regular takes a print or service, charge it to their Khata from the job or from the Khata account with Add charge." },
      { title: "Record a payment", body: "When the customer pays, select Record payment and enter the amount and whether it was Cash or UPI. The balance updates." },
      { title: "Send a reminder", body: "Select WhatsApp reminder on a regular with a balance due. WhatsApp opens with a reminder message that you can review before sending." },
      { title: "Review the day", body: "The End-of-Day Shift Closing summary in Reports shows Khata charges and Khata payments along with Cash and UPI totals." },
    ],
  },
  {
    slug: "token-queue",
    title: "Show the token queue on a TV or tablet",
    summary: "Let customers see which tokens are ready, printing, or waiting.",
    group: "Customers",
    steps: [
      { title: "Turn on the queue display", body: "Go to Settings, open Shop & General, and find Token queue display. Turn on Enable queue display." },
      { title: "Open it at the counter", body: "In Print requests, select Queue display to open the board on the shop computer." },
      { title: "Show it on a TV or tablet", body: "Select Configure queue display to see the board link. Open that link, which ends in /queue, in the browser of the TV or tablet." },
      { title: "Customize it", body: "In the queue display settings, choose what the board shows, such as customer names or the waiting list." },
    ],
    tips: ["The board shows token numbers and status, never file contents."],
  },
  {
    slug: "staff-pins",
    title: "Set worker PINs and use the Mobile Counter",
    summary: "Give each worker a PIN so every print and payment shows who handled it, and manage requests from a phone.",
    group: "Setup",
    steps: [
      { title: "Open Staff & PINs", body: "Go to Settings and open Staff & PINs." },
      { title: "Add a worker", body: "Add a worker, give them a name, and set a 4-digit PIN. Choose their role, such as Owner, Cashier, or Operator." },
      { title: "Switch staff", body: "At the counter, use Switch staff in the sidebar and enter the worker's PIN before handling jobs." },
      { title: "Use the Mobile Counter", body: "Open Devices and find Mobile Counter. Open the staff link on a phone to see and handle print requests from the phone." },
    ],
    tips: ["Staff PINs are never saved in the backup file."],
  },
  {
    slug: "printing-modes",
    title: "Choose a printing mode: Normal, Smart Saver, Economy, or Protected",
    summary: "Save ink on suitable documents while keeping official documents unchanged.",
    group: "Printing",
    steps: [
      { title: "Set the default", body: "Go to Settings, open Printing & Files, and find Ink Saver (default for all documents)." },
      { title: "Normal", body: "Prints the exact original PDF with no changes. The safest choice when you want no automatic ink reduction." },
      { title: "Smart Saver", body: "Keeps dark text, QR codes, barcodes, signatures, and stamps crisp, while lightening heavy coloured backgrounds." },
      { title: "Economy", body: "Stronger ink reduction on backgrounds, colours, and photos. Best for rough drafts, study notes, and bulk handouts." },
      { title: "Protected", body: "Keeps the original vector PDF completely untouched, for official documents such as Aadhaar, PAN, tickets, and QR codes." },
      { title: "Change it for one document", body: "Before printing, you can switch the mode for a single document. Your original file is never changed." },
    ],
  },
  {
    slug: "document-tools",
    title: "Use the ID card, passport photo, and merge tools",
    summary: "Prepare common counter jobs at exact sizes in PDF tools.",
    group: "Printing",
    steps: [
      { title: "Open PDF tools", body: "Select PDF tools in the sidebar and choose the tool you need." },
      { title: "ID Card 2-in-1", body: "Add the front and back of an Aadhaar, PAN, or Voter ID. The tool places both sides at real card size on A4, with a live sheet preview." },
      { title: "Passport photos", body: "Add a photo and choose the size, such as Indian Passport (35 × 45 mm), Stamp, or US / Visa. Choose a 4×6 inch photo sheet or A4, then print the tiled copies." },
      { title: "Merge and N-up", body: "Combine several PDFs or photos into one job, and print 2 or 4 pages per A4 sheet for notes and handouts." },
      { title: "Clean scans", body: "Use the clean scan enhancer to turn dark, shadowed phone photos of documents into crisp white-page A4 prints." },
    ],
  },
  {
    slug: "backup-restore",
    title: "Back up and restore your shop data",
    summary: "Save settings, services, Khata balances, and billing history to one file, and restore it on the same or a new computer.",
    group: "Setup",
    steps: [
      { title: "Open Backup & Updates", body: "Go to Settings and open Backup & Updates. Find Data & backup." },
      { title: "Save a backup", body: "Select Download backup, or Export backup, and keep the file somewhere safe, such as a USB drive." },
      { title: "Restore", body: "Select Restore from file, or Import backup, and choose the backup file. Check the details before confirming." },
      { title: "Automatic snapshots", body: "Before an update, PrintHub saves a local backup snapshot and keeps the last 5." },
    ],
    tips: ["Login details, staff PINs, and connection keys are never saved in the backup file."],
  },
  {
    slug: "language",
    title: "Change the language",
    summary: "Use PrintHub in English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, or Bengali.",
    group: "Setup",
    steps: [
      { title: "Open language settings", body: "Go to Settings and find Appearance & Language." },
      { title: "Choose the app language", body: "Under App language, choose your language. The app changes right away." },
      { title: "Customer pages", body: "Customer QR pages also default to this language unless the customer picks another language on their phone." },
    ],
  },
  {
    slug: "updating",
    title: "Update PrintHub",
    summary: "Install a new version without losing your shop data.",
    group: "Setup",
    steps: [
      { title: "Watch for the update notice", body: "When a new version is ready, PrintHub shows an update notice with the release notes." },
      { title: "Check manually", body: "You can also go to Settings, open Backup & Updates, and select Check for updates under App updates." },
      { title: "Download", body: "Select Update now. The installer downloads in your browser. Your shop settings, printers, Khata, and billing records stay safe, and a backup snapshot is saved first." },
      { title: "Install", body: "Open the downloaded installer and install it over your current PrintHub. Your data stays in place." },
      { title: "Read the notes", body: "Select What's new in the update notice to read the release notes on the PrintHub website." },
    ],
  },
];

export function guideBySlug(slug: string): HelpGuide | undefined {
  return HELP_GUIDES.find((g) => g.slug === slug);
}
