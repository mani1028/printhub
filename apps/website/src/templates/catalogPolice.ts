import type { Block, DocSpec } from "./pdf";
import { parseRows, type Category, type Field, type Template, type Values } from "./catalog";

// Police complaint letters by type. Each is addressed to the Station House Officer and ends with
// a receiving / acknowledgement space for the police station.

const g = (v: Values, k: string, fallback = "") => (v[k] ?? "").trim() || fallback;
const blank = (n = 14) => "_".repeat(n);
const or = (v: Values, k: string, n = 14) => g(v, k) || blank(n);
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const p = (text: string, extra: Partial<Extract<Block, { t: "p" }>> = {}): Block => ({ t: "p", runs: [{ text }], ...extra });
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const fmt = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return d;
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return Number(m[3]) + " " + months[Number(m[2]) - 1] + " " + m[1];
};
const date = (v: Values, k: string) => (g(v, k) ? fmt(g(v, k)) : blank(14));

export const POLICE_CATEGORY = "Police complaints" as Category;

export const BNSS_173 = { label: "Bharatiya Nagarik Suraksha Sanhita, 2023, section 173 (FIR, e-FIR / Zero FIR, free copy of the FIR)", url: "https://indiacode.ecourtsindia.com/bnss/section/173/" };
export const CEIR = { label: "Sanchar Saathi CEIR - block lost / stolen mobile handset", url: "https://ceir.gov.in/" };
export const CYBER = { label: "National Cyber Crime Reporting Portal (cybercrime.gov.in) and helpline 1930", url: "https://www.cybercrime.gov.in/" };

const commonFields = (): Field[] => [
  { key: "station", label: "Police station", sample: "Kothrud Police Station", placeholder: "e.g. Kothrud Police Station", half: true },
  { key: "city", label: "City / district", sample: "Pune, Maharashtra", half: true },
  { key: "date", label: "Date", type: "date", sample: "2027-01-06", half: true },
  { key: "name", label: "Your name", sample: "Nikhil Joshi", half: true },
  { key: "phone", label: "Your phone", sample: "+91 98220 33333", half: true },
  { key: "address", label: "Your address", type: "textarea", sample: "Flat 6, Omkar Society, Kothrud, Pune - 411038" },
];

type Body = { subject: string; blocks: Block[] };

const kv = (rows: [string, string][]): Block => ({ t: "kv", rows, labelWidth: 170 });

function complaint(v: Values, body: Body, important: string[], opts: { photo?: boolean } = {}): DocSpec {
  const blocks: Block[] = [
    p("From,", { align: "left", gap: 1 }),
    p(or(v, "name", 18), { align: "left", gap: 1 }),
    ...lines(g(v, "address")).map((l) => p(l, { align: "left", gap: 1 })),
    ...(g(v, "phone") ? [p("Phone: " + g(v, "phone"), { align: "left", gap: 1 })] : []),
    { t: "space", h: 8 },
    p("To,", { align: "left", gap: 1 }),
    p("The Station House Officer,", { align: "left", gap: 1 }),
    p(or(v, "station", 24) + ",", { align: "left", gap: 1 }),
    p(or(v, "city", 14) + ".", { align: "left", gap: 8 }),
    { t: "p", runs: [{ text: "Date: ", b: true }, { text: date(v, "date") }], align: "left", gap: 10 },
    { t: "p", runs: [{ text: "Subject: ", b: true }, { text: body.subject }], align: "left", gap: 10 },
    p("Respected Sir/Madam,", { align: "left", gap: 8 }),
    ...body.blocks,
    { t: "sign", right: ["Yours faithfully,", "", "(" + or(v, "name", 14) + ")", ...(g(v, "phone") ? ["Phone: " + g(v, "phone")] : [])], gap: 30 },
  ];
  // Advice ("Important" notes) is shown on the page, not printed. The photo is added only when uploaded.
  if (opts.photo && /^y/i.test(g(v, "photoNote"))) {
    blocks.push({ t: "space", h: 6 }, p("Photograph: will be provided to the police on request.", { align: "left", gap: 4 }));
  }
  blocks.push(
    { t: "space", h: 10 },
    { t: "table", head: ["For police station use: receiving / acknowledgement"], rows: [
      ["Received on (date and time): " + blank(24)],
      ["Diary / GD / complaint / FIR number: " + blank(24)],
      ["Signature and stamp of the receiving officer: " + blank(24)],
    ], widths: [1], size: 10 },
  );
  return { blocks, font: "serif", margin: 56 };
}

const REQUEST_RECORD = "I request you to kindly register my complaint and give me a copy of the acknowledgement / complaint record for my records.";
const REQUEST_FIR = "I request you to kindly register an FIR and give me a free copy of the FIR.";

const CEIR_NOTE = "Sanchar Saathi (CEIR): to block the phone, keep a copy of this police complaint / FIR showing the IMEI number(s), a re-issued SIM of the lost number, and an ID proof.";

const lostMobile: Template = {
  slug: "police-complaint-lost-mobile-document",
  name: "Police complaint: lost mobile phone",
  h1: "Police Complaint Letter Format for a Lost Mobile Phone",
  title: "Lost Mobile Phone Complaint Letter to Police — Free Format PDF | PrintHub",
  description: "Write a complaint to the police station for a lost mobile phone with IMEI numbers, model and SIM details, plus the Sanchar Saathi blocking step. Free PDF.",
  category: POLICE_CATEGORY,
  summary: "Use this when your mobile phone is lost (not stolen). Includes IMEI numbers and the Sanchar Saathi blocking step.",
  keywords: ["lost mobile", "mobile lost", "phone lost", "police complaint", "gumshuda", "mobile kho gaya", "fir", "lost report", "IMEI"],
  reference: CEIR,
  fields: [
    ...commonFields(),
    { key: "brand", label: "Phone brand and model", sample: "Samsung Galaxy M14", half: true },
    { key: "colour", label: "Colour (optional)", sample: "Blue", half: true },
    { key: "imei1", label: "IMEI 1", sample: "356789101234567", placeholder: "15 digits, dial *#06#", half: true },
    { key: "imei2", label: "IMEI 2 (optional)", sample: "356789101234575", half: true },
    { key: "sim", label: "SIM mobile number(s)", sample: "98220 33333", half: true },
    { key: "operator", label: "SIM operator (optional)", sample: "Jio", half: true },
    { key: "when", label: "When it was lost", sample: "on 4 January 2027 at about 6 PM", half: true },
    { key: "where", label: "Where it was lost", sample: "near Kothrud bus stand", half: true },
  ],
  guide: {
    what: "A lost mobile complaint tells the police station that your phone was lost and records its IMEI numbers. The stamped acknowledgement is used to block the phone on Sanchar Saathi (CEIR) and to ask the operator to block the SIM.",
    when: ["Your mobile phone is lost and you do not suspect theft", "You want to block the lost phone on Sanchar Saathi (CEIR)", "The mobile operator or insurer asks for a police complaint"],
    tips: ["For emergencies dial 112.", "Find the IMEI on the phone box or bill, or dial *#06# on the phone before it is lost.", "Get a duplicate SIM from your operator soon, so nobody can misuse the number.", CEIR_NOTE, "Lost a document instead? Use the lost documents complaint."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding loss of mobile phone",
    blocks: [
      p("I wish to inform you that I have lost my mobile phone " + or(v, "when", 16) + " " + or(v, "where", 16) + ". I searched for it in the nearby area but could not find it.", { gap: 8 }),
      p("The details of the mobile phone are as follows:", { align: "left", gap: 4 }),
      kv([
        ["Brand and model", or(v, "brand", 18) + (g(v, "colour") ? " (" + g(v, "colour") + ")" : "")],
        ["IMEI 1", or(v, "imei1", 16)],
        ...(g(v, "imei2") ? [["IMEI 2", g(v, "imei2")] as [string, string]] : []),
        ["SIM mobile number(s)", or(v, "sim", 14) + (g(v, "operator") ? " (" + g(v, "operator") + ")" : "")],
      ]),
      { t: "space", h: 6 },
      p(REQUEST_RECORD + " I need it to block the mobile phone on the Sanchar Saathi (CEIR) portal and to block the SIM card.", { gap: 6 }),
    ],
  }, ["For emergencies dial 112.", CEIR_NOTE]),
};

const lostDocuments: Template = {
  slug: "police-complaint-lost-documents",
  name: "Police complaint: lost documents",
  h1: "Police Complaint Letter Format for Lost Documents",
  title: "Lost Documents Complaint Letter to Police (Aadhaar, PAN, Passport, DL, RC) — Free PDF | PrintHub",
  description: "Complaint to the police for lost documents such as Aadhaar, PAN, passport, driving licence, RC or marksheet, with document numbers. Free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when Aadhaar, PAN, passport, driving licence, RC, marksheet or other documents are lost.",
  keywords: ["lost documents", "lost aadhaar", "lost pan", "lost passport", "lost rc", "lost licence", "document lost", "police complaint"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "docs", label: "Documents lost (one per line: document | number)", type: "rows", cols: ["Document", "Number"], sample: "Aadhaar card | XXXX XXXX 4321\nPAN card | ABCPJ1234K\nDriving licence | MH12 20150012345", hint: "One document per line. Separate the name and number with |" },
    { key: "when", label: "When they were lost", sample: "on 3 January 2027", half: true },
    { key: "where", label: "Where they were lost", sample: "while travelling from Kothrud to Shivajinagar", half: true },
    { key: "purpose", label: "Needed for (optional)", sample: "applying for duplicate documents", placeholder: "applying for duplicate documents" },
  ],
  guide: {
    what: "A lost documents complaint records that identity cards, certificates or vehicle papers were lost. Offices often ask for the police acknowledgement or e-FIR / lost article report before issuing a duplicate.",
    when: ["Aadhaar, PAN card, passport, driving licence, RC or marksheet is lost", "A bank, RTO, passport office or school asks for a police report of the loss", "You want a record in case someone misuses the lost documents"],
    tips: ["For emergencies dial 112.", "List every lost document with its number.", "Apply for the duplicate with the issuing office (for example UIDAI, the Income Tax PAN centre, the passport office or the RTO) and attach the police acknowledgement.", "For a lost passport, also inform the passport office; it may ask for its own annexure.", "Keep the stamped acknowledgement safely."],
  },
  build: (v) => {
    const rows = parseRows(g(v, "docs"), 2).filter((r) => r[0] || r[1]);
    return complaint(v, {
      subject: "Complaint regarding loss of documents",
      blocks: [
        p("I wish to inform you that I have lost the following documents " + or(v, "when", 16) + " " + or(v, "where", 16) + ". I searched for them but could not find them.", { gap: 8 }),
        { t: "table", head: ["Document", "Number"], rows: rows.length ? rows.map((r) => [r[0] || blank(16), r[1] || blank(12)]) : [[blank(16), blank(12)]], widths: [1.4, 1] },
        { t: "space", h: 6 },
        p(REQUEST_RECORD.replace(".", "") + " and for " + (g(v, "purpose") || "applying for duplicate documents") + ".", { gap: 6 }),
      ],
    }, ["Apply for duplicate documents with the office that issued them, and attach this acknowledgement."]);
  },
};

const lostArticles: Template = {
  slug: "police-complaint-lost-articles",
  name: "Police complaint: lost articles or bag",
  h1: "Police Complaint Letter Format for Lost Articles or Bag",
  title: "Lost Articles / Bag Complaint Letter to Police — Free Format PDF | PrintHub",
  description: "Complaint to the police station for a lost bag, purse, luggage or other articles, with a list of contents. Live A4 preview and free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when a bag, purse, luggage or other articles are lost.",
  keywords: ["lost bag", "lost articles", "lost purse", "lost luggage", "police complaint", "lost report"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "item", label: "What was lost", sample: "black backpack", half: true },
    { key: "when", label: "When it was lost", sample: "on 5 January 2027 at about 8 PM", half: true },
    { key: "where", label: "Where it was lost", sample: "in a city bus near Deccan Gymkhana", half: true },
    { key: "contents", label: "Contents / description (one per line)", type: "lines", sample: "Black backpack with laptop\nDell laptop, serial no. 7XY12Z3\nHouse keys\nCash Rs. 1,500" },
  ],
  guide: {
    what: "A lost articles complaint records that a bag, purse, luggage or other belongings were lost, with a description of the items.",
    when: ["A bag, purse, luggage or other article is lost in a bus, train, shop or public place", "An employer, insurer or office asks for a police report of the loss"],
    tips: ["For emergencies dial 112.", "Describe the article and list its contents.", "Mention any serial numbers.", "Keep the stamped acknowledgement."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding loss of " + or(v, "item", 14),
    blocks: [
      p("I wish to inform you that I have lost my " + or(v, "item", 14) + " " + or(v, "when", 16) + " " + or(v, "where", 16) + ". I searched for it but could not find it.", { gap: 8 }),
      p("The details are as follows:", { align: "left", gap: 4 }),
      { t: "ul", items: lines(g(v, "contents")).length ? lines(g(v, "contents")) : [blank(40)] },
      p(REQUEST_RECORD, { gap: 6 }),
    ],
  }, []),
};

const mobileTheft: Template = {
  slug: "police-complaint-mobile-theft",
  name: "Police complaint: mobile phone theft",
  h1: "Police Complaint / FIR Request Format for Mobile Phone Theft",
  title: "Mobile Phone Theft Complaint to Police — Free FIR Request Format PDF | PrintHub",
  description: "Complaint to the police when a mobile phone is stolen, with IMEI numbers, SIM details and the Sanchar Saathi blocking step. Free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when your mobile phone is stolen or snatched. Includes IMEI numbers and the Sanchar Saathi blocking step.",
  keywords: ["mobile theft", "phone stolen", "mobile chori", "snatching", "police complaint", "fir", "IMEI"],
  reference: CEIR,
  fields: [
    ...commonFields(),
    { key: "brand", label: "Phone brand and model", sample: "Redmi Note 12", half: true },
    { key: "imei1", label: "IMEI 1", sample: "864321051234567", half: true },
    { key: "imei2", label: "IMEI 2 (optional)", sample: "864321051234575", half: true },
    { key: "sim", label: "SIM mobile number(s)", sample: "98220 33333", half: true },
    { key: "when", label: "When it was stolen", sample: "on 5 January 2027 at about 9 PM", half: true },
    { key: "where", label: "Where it was stolen", sample: "near Kothrud bus stand", half: true },
    { key: "how", label: "How it happened", type: "textarea", sample: "Two persons on a motorcycle snatched the phone from my hand and rode away towards Paud Road." },
    { key: "suspect", label: "Suspect description (optional)", sample: "one wearing a black jacket" },
  ],
  guide: {
    what: "A mobile theft complaint asks the police to register the theft of your phone. Under section 173 of the BNSS, information about a cognizable offence can be given at any police station, irrespective of where the offence happened (Zero FIR), and a copy of the FIR is given free of cost.",
    when: ["Your mobile phone is stolen, snatched or pickpocketed", "You want to block the stolen phone on Sanchar Saathi (CEIR)"],
    tips: ["For emergencies dial 112.", "Report soon and note the IMEI numbers.", "Get a duplicate SIM from your operator.", CEIR_NOTE, "You can give the complaint at any police station; it is then sent to the station concerned (Zero FIR)."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding theft of mobile phone",
    blocks: [
      p("I wish to inform you that my mobile phone was stolen " + or(v, "when", 16) + " " + or(v, "where", 16) + ". " + (g(v, "how") ? cap(g(v, "how")).replace(/\.?$/, ".") : "") + (g(v, "suspect") ? " Description of the suspect: " + g(v, "suspect") + "." : ""), { gap: 8 }),
      p("The details of the mobile phone are as follows:", { align: "left", gap: 4 }),
      kv([
        ["Brand and model", or(v, "brand", 18)],
        ["IMEI 1", or(v, "imei1", 16)],
        ...(g(v, "imei2") ? [["IMEI 2", g(v, "imei2")] as [string, string]] : []),
        ["SIM mobile number(s)", or(v, "sim", 14)],
      ]),
      { t: "space", h: 6 },
      p(REQUEST_FIR + " I need it to block the mobile phone on the Sanchar Saathi (CEIR) portal.", { gap: 6 }),
    ],
  }, ["For emergencies dial 112.", CEIR_NOTE]),
};

const vehicleTheft: Template = {
  slug: "police-complaint-vehicle-theft",
  name: "Police complaint: vehicle theft",
  h1: "Police Complaint / FIR Request Format for Vehicle Theft",
  title: "Vehicle Theft Complaint to Police (Car, Bike) — Free FIR Request Format PDF | PrintHub",
  description: "Complaint to the police for a stolen car, bike or scooter, with registration, chassis, engine and insurance details. Free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when a car, bike, scooter or other vehicle is stolen. The insurer needs the FIR for a theft claim.",
  keywords: ["vehicle theft", "bike stolen", "car stolen", "gadi chori", "police complaint", "fir", "insurance"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "vehicle", label: "Vehicle type and model", sample: "Motorcycle - Honda Shine", half: true },
    { key: "reg", label: "Registration number", sample: "MH 12 AB 1234", half: true },
    { key: "chassis", label: "Chassis number", sample: "ME4JC123456789012", half: true },
    { key: "engine", label: "Engine number", sample: "JC12E3456789", half: true },
    { key: "colour", label: "Colour (optional)", sample: "Black", half: true },
    { key: "insurer", label: "Insurance company (optional)", sample: "New India Assurance", half: true },
    { key: "policy", label: "Policy number (optional)", sample: "32140031220100001234", half: true },
    { key: "when", label: "When it was stolen", sample: "between 8 PM on 4 January 2027 and 7 AM on 5 January 2027", half: true },
    { key: "where", label: "Where it was parked", sample: "outside my house at Omkar Society, Kothrud", half: true },
  ],
  guide: {
    what: "A vehicle theft complaint asks the police to register the theft of a car, bike or other vehicle, with its registration, chassis and engine numbers.",
    when: ["A car, motorcycle, scooter or other vehicle is stolen", "The insurance company asks for the FIR for a theft claim", "The RTO asks for the FIR to record the theft"],
    tips: ["For emergencies dial 112.", "Inform the police immediately.", "Inform the insurance company and the RTO soon after, and give them the FIR number.", "Keep the registration certificate, insurance policy and keys details ready.", "Note the chassis and engine numbers from the RC."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding theft of vehicle " + or(v, "reg", 12),
    blocks: [
      p("I wish to inform you that my vehicle was stolen " + or(v, "when", 20) + " from " + or(v, "where", 20) + ". I searched for it in the nearby area but could not find it.", { gap: 8 }),
      p("The details of the vehicle are as follows:", { align: "left", gap: 4 }),
      kv([
        ["Vehicle", or(v, "vehicle", 18) + (g(v, "colour") ? " (" + g(v, "colour") + ")" : "")],
        ["Registration number", or(v, "reg", 12)],
        ["Chassis number", or(v, "chassis", 16)],
        ["Engine number", or(v, "engine", 14)],
        ...(g(v, "insurer") || g(v, "policy") ? [["Insurance", [g(v, "insurer"), g(v, "policy") ? "Policy no. " + g(v, "policy") : ""].filter(Boolean).join(", ")] as [string, string]] : []),
      ]),
      { t: "space", h: 6 },
      p(REQUEST_FIR + " I need it to inform the insurance company and the RTO.", { gap: 6 }),
    ],
  }, ["For emergencies dial 112.", "Inform the insurance company soon. The insurer needs the FIR for a theft claim."]),
};

const burglary: Template = {
  slug: "police-complaint-house-theft-burglary",
  name: "Police complaint: house theft / burglary",
  h1: "Police Complaint / FIR Request Format for House Theft or Burglary",
  title: "House Theft / Burglary Complaint to Police — Free FIR Request Format PDF | PrintHub",
  description: "Complaint to the police for theft or burglary at home, with a table of stolen items and approximate values. Live A4 preview and free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when your house is burgled or things are stolen from home. Lists stolen items with approximate values.",
  keywords: ["burglary", "house theft", "house break", "ghar chori", "chori", "police complaint", "fir"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "when", label: "When it happened", sample: "between 10 AM and 6 PM on 5 January 2027", half: true },
    { key: "place", label: "Address of the house", sample: "Flat 6, Omkar Society, Kothrud, Pune", half: true },
    { key: "how", label: "What you found", type: "textarea", sample: "When we returned home, the main door lock was broken and the almirah was open." },
    { key: "items", label: "Stolen items (one per line: item | approx. value)", type: "rows", cols: ["Item", "Approx. value (Rs.)"], sample: "Gold chain, 20 grams | 1,40,000\nCash | 25,000\nLaptop | 45,000", hint: "One item per line. Separate the item and value with |" },
    { key: "witness", label: "Witnesses (optional)", sample: "Mr. Patil, neighbour" },
  ],
  guide: {
    what: "A burglary complaint asks the police to register a theft or house-breaking, with a list of stolen items and their approximate values.",
    when: ["Your house, shop or office is burgled", "Things are stolen from your home", "The insurer asks for the FIR for a theft claim"],
    tips: ["For emergencies dial 112.", "Do not touch the spot before the police see it, if possible.", "List each stolen item with its approximate value.", "Mention witnesses or CCTV, if any."],
  },
  build: (v) => {
    const rows = parseRows(g(v, "items"), 2).filter((r) => r[0] || r[1]);
    return complaint(v, {
      subject: "Complaint regarding theft / burglary at my house",
      blocks: [
        p("I wish to inform you that a theft / burglary took place at my house, " + or(v, "place", 24) + ", " + or(v, "when", 20) + ". " + (g(v, "how") ? cap(g(v, "how")).replace(/\.?$/, ".") : ""), { gap: 8 }),
        p("The stolen items are as follows:", { align: "left", gap: 4 }),
        { t: "table", head: ["S. No.", "Item", "Approx. value (Rs.)"], rows: (rows.length ? rows : [[blank(16), ""]]).map((r, i) => [String(i + 1), r[0] || blank(16), r[1] || blank(8)]), widths: [0.4, 2.2, 1], align: ["center", "left", "right"] },
        { t: "space", h: 6 },
        ...(g(v, "witness") ? [p("Witnesses: " + g(v, "witness") + ".", { align: "left", gap: 6 })] : []),
        p(REQUEST_FIR, { gap: 6 }),
      ],
    }, ["For emergencies dial 112.", "Do not touch anything at the spot before the police inspect it, if possible."]);
  },
};

const cyber: Template = {
  slug: "police-complaint-cyber-online-fraud",
  name: "Police complaint: cyber / online / UPI fraud",
  h1: "Police Complaint Letter Format for Cyber, Online or UPI Fraud",
  title: "Cyber Crime / Online / UPI Fraud Complaint Letter — Free Format PDF | PrintHub",
  description: "Complaint for online, UPI or cyber fraud with a transaction table (date, time, amount, UTR, bank), and the 1930 and cybercrime.gov.in steps. Free PDF.",
  category: POLICE_CATEGORY,
  summary: "Use this when money is lost to online, UPI, card or other cyber fraud. Call 1930 immediately.",
  keywords: ["cyber crime", "online fraud", "upi fraud", "cyber fraud", "1930", "police complaint", "fraud"],
  reference: CYBER,
  fields: [
    ...commonFields(),
    { key: "txns", label: "Transactions (one per line: date | time | amount | UTR/ref | bank)", type: "rows", cols: ["Date", "Time", "Amount (Rs.)", "UTR / Ref. no.", "Bank / app"], sample: "5 January 2027 | 11:20 AM | 15,000 | 600512345678 | SBI / PhonePe\n5 January 2027 | 11:24 AM | 9,500 | 600512345699 | SBI / PhonePe", hint: "One transaction per line. Separate columns with |" },
    { key: "how", label: "How the fraud happened", type: "textarea", sample: "I received a call from a person claiming to be from my bank, who asked for my UPI PIN. After I shared it, the money was debited." },
    { key: "suspect", label: "Suspect phone / UPI ID / website (optional)", sample: "+91 90000 11111, fraudster@upi" },
    { key: "ack", label: "1930 / cybercrime.gov.in acknowledgement no. (optional)", sample: "NCRP-2027-000123" },
  ],
  guide: {
    what: "A cyber fraud complaint gives the police the details of fraudulent online, UPI or card transactions. The national cybercrime portal says any victim of financial cyber fraud can dial helpline 1930, and asks victims to report immediately.",
    when: ["Money is debited through UPI, card, net banking or a fake link or call", "You have already called 1930 or reported on cybercrime.gov.in and want a written complaint", "The bank asks for a police complaint"],
    tips: ["For emergencies dial 112.", "Call 1930 immediately. Quick reporting gives the best chance of freezing the money.", "Report at cybercrime.gov.in.", "Inform your bank immediately and ask it to block the card / UPI.", "Keep screenshots, SMS alerts and transaction IDs."],
  },
  build: (v) => {
    const rows = parseRows(g(v, "txns"), 5).filter((r) => r.some(Boolean));
    return complaint(v, {
      subject: "Complaint regarding cyber / online fraud",
      blocks: [
        p("I wish to inform you that I have been cheated in an online / cyber fraud. " + (g(v, "how") ? cap(g(v, "how")).replace(/\.?$/, ".") : ""), { gap: 8 }),
        ...(rows.length ? [
          p("The transaction details are as follows:", { align: "left", gap: 4 }),
          { t: "table", head: ["Date", "Time", "Amount (Rs.)", "UTR / Ref. no.", "Bank / app"], rows: rows.map((r) => [0, 1, 2, 3, 4].map((i) => r[i] || "")), widths: [1.2, 0.8, 1, 1.3, 1.2], size: 9.5 },
          { t: "space", h: 6 },
        ] as Block[] : []),
        ...(g(v, "suspect") ? [p("Suspect details: " + g(v, "suspect") + ".", { align: "left", gap: 6 })] : []),
        ...(g(v, "ack") ? [p("I have reported this on helpline 1930 / cybercrime.gov.in, acknowledgement no. " + g(v, "ack") + ".", { align: "left", gap: 6 })] : []),
        p(REQUEST_FIR + " I have also informed my bank.", { gap: 6 }),
      ],
    }, ["Call 1930 immediately.", "Report the fraud at cybercrime.gov.in.", "Inform your bank immediately and ask it to block the card / UPI."]);
  },
};

const harassment: Template = {
  slug: "police-complaint-harassment-threat",
  name: "Police complaint: harassment / threat",
  h1: "Police Complaint Letter Format for Harassment or Threat",
  title: "Harassment / Threat Complaint Letter to Police — Free Format PDF | PrintHub",
  description: "Complaint to the police about harassment, threats or abuse, with incident details and witnesses. Live A4 preview and free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when someone harasses, threatens, abuses or stalks you.",
  keywords: ["harassment", "threat", "threatening calls", "stalking", "police complaint", "dhanki"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "against", label: "Complaint against (name, address if known)", type: "textarea", sample: "Mr. Ramesh Kale, Shop 4, Omkar Society, Kothrud, Pune" },
    { key: "when", label: "When it happened", sample: "on 5 January 2027 at about 7 PM", half: true },
    { key: "where", label: "Where it happened", sample: "outside my house", half: true },
    { key: "incident", label: "What happened", type: "textarea", sample: "He stopped me near the gate, abused me in filthy language and threatened to harm me and my family." },
    { key: "witness", label: "Witnesses (optional)", sample: "Mrs. Deshpande and Mr. Joshi, neighbours" },
    { key: "evidence", label: "Evidence (optional)", sample: "Call recordings and messages on my phone" },
  ],
  guide: {
    what: "A harassment or threat complaint tells the police about threats, abuse, stalking or repeated harassment and asks for protection and action.",
    when: ["Someone threatens, abuses or stalks you", "You receive threatening calls or messages", "Neighbours or others harass you repeatedly"],
    tips: ["Write what happened, with date, time and place.", "Name witnesses and mention evidence such as messages or recordings.", "For emergencies dial 112.", "If the police station refuses to record a cognizable complaint, section 173(4) of the BNSS allows you to write to the Superintendent of Police."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding harassment / threat",
    blocks: [
      p("I wish to inform you about harassment / threat by " + or(v, "against", 24).replace(/\n/g, ", ") + ".", { gap: 8 }),
      p("The incident took place " + or(v, "when", 16) + " " + or(v, "where", 16) + ". " + (g(v, "incident") ? cap(g(v, "incident")).replace(/\.?$/, ".") : ""), { gap: 8 }),
      ...(g(v, "witness") ? [p("Witnesses: " + g(v, "witness") + ".", { align: "left", gap: 6 })] : []),
      ...(g(v, "evidence") ? [p("Evidence: " + g(v, "evidence") + ".", { align: "left", gap: 6 })] : []),
      p("I request you to kindly take necessary action against the above person and provide protection to me and my family.", { gap: 6 }),
    ],
  }, ["For emergencies dial 112."]),
};

const missing: Template = {
  slug: "police-complaint-missing-person",
  name: "Police complaint: missing person",
  h1: "Missing Person Complaint Letter Format to Police",
  title: "Missing Person Complaint / Report to Police — Free Format PDF | PrintHub",
  description: "Report a missing person to the police with description, clothes, last seen details and a photo. Live A4 preview and free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this when a family member or other person is missing. Go to the police immediately; there is no waiting period.",
  keywords: ["missing person", "missing complaint", "gumshuda", "lapata", "police complaint", "missing report"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "relationTo", label: "Your relation to the missing person", sample: "son", options: ["son", "daughter", "father", "mother", "brother", "sister", "spouse", "other"], half: true },
    { key: "mname", label: "Missing person's name", sample: "Rohit Joshi", half: true },
    { key: "mage", label: "Age", sample: "16 years", half: true },
    { key: "mgender", label: "Gender", sample: "Male", half: true },
    { key: "mheight", label: "Height", sample: "5 ft 4 in", half: true },
    { key: "mbuild", label: "Build / complexion", sample: "Thin, wheatish", half: true },
    { key: "mclothes", label: "Clothes worn", sample: "Blue jeans and white T-shirt", half: true },
    { key: "mmarks", label: "Identification marks (optional)", sample: "Mole on left cheek", half: true },
    { key: "mphone", label: "Missing person's phone (optional)", sample: "+91 90000 22222", half: true },
    { key: "photoNote", label: "Photograph: will be provided to the police on request", type: "check", sample: "no" },
    { key: "lastseen", label: "Last seen (when and where)", type: "textarea", sample: "on 5 January 2027 at about 4 PM near Kothrud bus stand" },
    { key: "other", label: "Other details (optional)", type: "textarea", sample: "He left home saying he was going to tuition and did not return." },
  ],
  guide: {
    what: "A missing person complaint gives the police the description and last-seen details of a missing person so that the search can start.",
    when: ["A child, family member or other person is missing", "Someone left home and cannot be contacted"],
    tips: ["Go to the police station immediately. There is no waiting period before reporting a missing person.", "Carry a recent photograph.", "Mention clothes, identification marks and the last seen place and time.", "For emergencies dial 112."],
  },
  build: (v) => complaint(v, {
    subject: "Complaint regarding missing person - " + or(v, "mname", 14),
    blocks: [
      p("I wish to inform you that my " + or(v, "relationTo", 8) + ", " + or(v, "mname", 14) + ", is missing. The person was last seen " + or(v, "lastseen", 24).replace(/\n/g, ", ") + ". " + (g(v, "other") ? cap(g(v, "other")).replace(/\.?$/, ".") : ""), { gap: 8 }),
      p("The description of the missing person is as follows:", { align: "left", gap: 4 }),
      kv([
        ["Name", or(v, "mname", 14)],
        ["Age / gender", or(v, "mage", 6) + " / " + or(v, "mgender", 6)],
        ["Height", or(v, "mheight", 8)],
        ["Build / complexion", or(v, "mbuild", 12)],
        ["Clothes worn", or(v, "mclothes", 16)],
        ...(g(v, "mmarks") ? [["Identification marks", g(v, "mmarks")] as [string, string]] : []),
        ...(g(v, "mphone") ? [["Phone", g(v, "mphone")] as [string, string]] : []),
      ]),
      { t: "space", h: 6 },
      p("I request you to kindly register my complaint and take immediate steps to trace the missing person.", { gap: 6 }),
    ],
  }, ["Go to the police immediately. There is no waiting period for reporting a missing person.", "For emergencies dial 112."], { photo: true }),
};

const general: Template = {
  slug: "police-complaint-general",
  name: "Police complaint: general complaint",
  h1: "General Police Complaint Letter Format",
  title: "General Complaint Letter to Police Station — Free Format PDF | PrintHub",
  description: "Write a general complaint letter to the police station about any matter, with details and a request for action. Live A4 preview and free PDF download.",
  category: POLICE_CATEGORY,
  summary: "Use this for any other complaint to the police that does not fit the types above.",
  keywords: ["police complaint", "general complaint", "shikayat", "complaint letter police", "fir"],
  reference: BNSS_173,
  fields: [
    ...commonFields(),
    { key: "subject", label: "Subject", sample: "Complaint regarding nuisance by loudspeakers at night" },
    { key: "against", label: "Complaint against (optional)", sample: "the organisers of events at the open ground near Omkar Society" },
    { key: "details", label: "Details of the complaint", type: "textarea", sample: "Loudspeakers are played at high volume till late at night on the open ground, which disturbs residents, children and elderly people." },
    { key: "request", label: "Action requested (optional)", sample: "stop the use of loudspeakers after 10 PM" },
  ],
  guide: {
    what: "A general police complaint is a letter to the Station House Officer about any matter that needs police attention.",
    when: ["Noise, nuisance or disputes that need police help", "Any other matter that does not fit the specific complaint types"],
    tips: ["For emergencies dial 112.", "State the facts clearly with dates and places.", "Say what action you request.", "Keep the stamped acknowledgement."],
  },
  build: (v) => complaint(v, {
    subject: or(v, "subject", 30),
    blocks: [
      p("I wish to bring the following matter to your notice" + (g(v, "against") ? ", regarding " + g(v, "against") : "") + ".", { gap: 8 }),
      p(g(v, "details") ? cap(g(v, "details")).replace(/\.?$/, ".") : blank(60), { gap: 8 }),
      p("I request you to kindly look into the matter and " + (g(v, "request") || "take necessary action") + ".", { gap: 6 }),
    ],
  }, ["For emergencies dial 112."]),
};


/** One-line "use this when" list for the police complaints guide. */
export const POLICE_TYPES: { slug: string; type: string; use: string }[] = [
  { slug: lostMobile.slug, type: "Lost mobile phone", use: "Use this when your mobile phone is lost (not stolen)." },
  { slug: lostDocuments.slug, type: "Lost documents", use: "Use this when Aadhaar, PAN, passport, driving licence, RC, marksheet or other documents are lost." },
  { slug: lostArticles.slug, type: "Lost articles or bag", use: "Use this when a bag, purse, luggage or other articles are lost." },
  { slug: mobileTheft.slug, type: "Mobile phone theft", use: "Use this when your mobile phone is stolen or snatched." },
  { slug: vehicleTheft.slug, type: "Vehicle theft", use: "Use this when a car, bike or other vehicle is stolen." },
  { slug: burglary.slug, type: "House theft / burglary", use: "Use this when your house is burgled or things are stolen from home." },
  { slug: cyber.slug, type: "Cyber / online / UPI fraud", use: "Use this when money is lost to online, UPI or card fraud. Call 1930 immediately." },
  { slug: harassment.slug, type: "Harassment / threat", use: "Use this when someone harasses, threatens or stalks you." },
  { slug: missing.slug, type: "Missing person", use: "Use this when a person is missing. Go to the police immediately." },
  { slug: general.slug, type: "General complaint", use: "Use this for any other complaint to the police." },
];

const guide: Template = {
  slug: "police-complaint-types",
  name: "Police complaints: which type to use",
  h1: "Police Complaint Types - Which Complaint to Use",
  title: "Police Complaint Types: Lost Mobile, Theft, Cyber Fraud, Missing Person | PrintHub",
  description: "Guide to police complaint types: lost mobile, lost documents, theft, burglary, cyber / UPI fraud, harassment, missing person and general complaint. Free PDF.",
  category: POLICE_CATEGORY,
  summary: "Lists every police complaint type with a one-line “use this when…”, plus Zero FIR, e-FIR and free FIR copy notes.",
  keywords: ["police complaint", "police complaint types", "fir", "shikayat", "types of police complaint"],
  reference: BNSS_173,
  fields: [
    { key: "station", label: "Police station (optional)", sample: "", placeholder: "e.g. Kothrud Police Station", half: true },
    { key: "city", label: "City / district (optional)", sample: "", half: true },
  ],
  guide: {
    what: "This guide lists the police complaint types and says when to use each one. Open the matching template, fill it in and print it.",
    when: POLICE_TYPES.map((t) => t.type + ": " + t.use),
    tips: [
      "Under section 173 of the BNSS (in force from 1 July 2024), information about a cognizable offence can be given at any police station, irrespective of where the offence happened (Zero FIR), orally or by electronic communication (e-FIR; an electronic complaint must be signed within three days).",
      "A copy of the recorded FIR is given forthwith, free of cost, to the informant or the victim (section 173(2) BNSS).",
      "For emergencies dial 112. For financial cyber fraud dial 1930 and report at cybercrime.gov.in.",
    ],
  },
  build: (v) => ({
    blocks: [
      { t: "h1", text: "Police Complaint Types", size: 20, align: "center" },
      p("Choose the complaint that matches your situation. Each complaint is addressed to the Station House Officer.", { align: "center", gap: 10 }),
      { t: "table", head: ["Type", "Use this when"], rows: POLICE_TYPES.map((t) => [t.type, t.use]), widths: [1.1, 2.4], size: 10 },
      { t: "space", h: 10 },
      { t: "h2", text: "Good to know", style: "plain" },
      { t: "ul", items: [
        "Zero FIR: information about a cognizable offence can be given at any police station, irrespective of where the offence happened.",
        "e-FIR: information can be given by electronic communication; it is taken on record when signed within three days.",
        "You are entitled to a free copy of the FIR, given forthwith.",
        "For emergencies dial 112. For financial cyber fraud dial 1930 and report at cybercrime.gov.in.",
        "For a lost or stolen phone, block it on Sanchar Saathi (CEIR) with a copy of the police complaint / FIR.",
      ] },
      ...(g(v, "station") ? [{ t: "space", h: 6 } as Block, p("Police station: " + g(v, "station") + (g(v, "city") ? ", " + g(v, "city") : ""), { align: "left" })] : []),
    ],
    font: "serif",
    margin: 56,
  }),
};

export const POLICE_TEMPLATES: Template[] = [
  guide,
  lostMobile, lostDocuments, lostArticles, mobileTheft, vehicleTheft, burglary, cyber, harassment, missing, general,
];
