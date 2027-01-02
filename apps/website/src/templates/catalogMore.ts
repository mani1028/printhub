import type { Block, DocSpec, Run } from "./pdf";
import { fmtDate, parseRows, rupeesInWords, type Field, type Template, type Values } from "./catalog";

// Round 2: documents people commonly get typed at Xerox, DTP and internet shops.
// Official formats keep the prescribed wording; everything else is original text.

const g = (v: Values, k: string, fallback = "") => (v[k] ?? "").trim() || fallback;
const blank = (n = 14) => "_".repeat(n);
const or = (v: Values, k: string, n = 14) => g(v, k) || blank(n);
const date = (v: Values, k: string, n = 14) => (g(v, k) ? fmtDate(g(v, k)) : blank(n));
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const addr = (v: Values, k: string) => or(v, k, 36).replace(/\n/g, ", ");
const p = (text: string, extra: Partial<Extract<Block, { t: "p" }>> = {}): Block => ({ t: "p", runs: [{ text }], ...extra });
const pr = (runs: Run[], extra: Partial<Extract<Block, { t: "p" }>> = {}): Block => ({ t: "p", runs, ...extra });
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const STAMP_NOTE = "Print on stamp paper of the value required in your state.";
export const CHECKED = "checked Jan 2027";
const PSP = "https://www.passportindia.gov.in/psp/Annexures";

const dateField = (sample: string, label = "Date"): Field => ({ key: "date", label, type: "date", sample, half: true });
const placeField = (sample: string): Field => ({ key: "place", label: "Place", sample, half: true });

/** Formal letter skeleton used by bank, school, utility and complaint letters. */
function letter(o: {
  to: string[];
  date: string;
  subject: string;
  salutation?: string;
  paras: string[];
  bullets?: string[];
  close?: string;
  name: string;
  after?: string[];
  from?: string[];
  ref?: string;
}): Block[] {
  const b: Block[] = [];
  if (o.from?.length) {
    b.push(p("From,", { align: "left", gap: 1 }));
    for (const l of o.from) b.push(p(l, { align: "left", gap: 1 }));
    b.push({ t: "space", h: 8 });
  }
  b.push(p("To,", { align: "left", gap: 1 }));
  for (const l of o.to.length ? o.to : [blank(22)]) b.push(p(l, { align: "left", gap: 1 }));
  b.push({ t: "space", h: 8 });
  if (o.ref) b.push(pr([{ text: "Ref: " }, { text: o.ref }], { align: "left", gap: 1 }));
  b.push(pr([{ text: "Date: " }, { text: o.date }], { align: "left", gap: 10 }));
  b.push(pr([{ text: "Subject: ", b: true }, { text: o.subject }], { align: "left", gap: 10 }));
  b.push(p(o.salutation ?? "Respected Sir/Madam,", { align: "left", gap: 8 }));
  for (const t of o.paras) if (t) b.push(p(t, { gap: 8 }));
  if (o.bullets?.length) b.push({ t: "ul", items: o.bullets });
  b.push(p(o.close ?? "Thanking you,", { align: "left", gap: 2 }));
  b.push({ t: "sign", right: ["Yours faithfully,", "", o.name, ...(o.after ?? [])], gap: 14 });
  return b;
}

/** Affidavit skeleton. */
function affidavit(v: Values, title: string, statements: string[], opts: { deponentLabel?: string } = {}): DocSpec {
  const b: Block[] = [
    { t: "h1", text: title, size: 18, caps: true, spacing: 1.2 },
    { t: "space", h: 8 },
    p("I, " + or(v, "name", 20) + ", " + (g(v, "relation") || "son/daughter/wife") + " of " + or(v, "parent", 18) + ", aged about " + or(v, "age", 4) + " years, residing at " + addr(v, "address") + ", do hereby solemnly affirm and declare as under:", { gap: 8 }),
  ];
  statements.forEach((s, i) => b.push({ t: "p", runs: [{ text: i + 1 + ".   " }, { text: s }], align: "justify", gap: 6 }));
  b.push(
    { t: "space", h: 8 },
    { t: "h2", text: "Verification", style: "plain" },
    p("I, the above-named deponent, do hereby verify that the contents of this affidavit are true and correct to the best of my knowledge and belief, and that nothing material has been concealed therefrom.", { gap: 6 }),
    pr([{ text: "Place: " }, { text: or(v, "place", 12) }], { align: "left", gap: 1 }),
    pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "left", gap: 2 }),
    { t: "sign", right: [opts.deponentLabel ?? "DEPONENT", "", "(" + or(v, "name", 14) + ")"], gap: 40 },
  );
  return { blocks: b, font: "serif", margin: 64 };
}

const personFields = (name: string, parent: string, age: string, address: string, relation = "son"): Field[] => [
  { key: "name", label: "Your full name", sample: name },
  { key: "relation", label: "Son / daughter / wife of", sample: relation, placeholder: "son / daughter / wife", half: true },
  { key: "parent", label: "Father's / husband's name", sample: parent, half: true },
  { key: "age", label: "Age (years)", sample: age, half: true },
  { key: "address", label: "Residential address", type: "textarea", sample: address },
];
const endFields = (place: string, d: string): Field[] => [placeField(place), dateField(d)];

const AFFIDAVIT_TIPS = ["Write only facts that are true.", "Use the same spelling of names as in your ID proof.", "Carry your ID proof when you sign it before the notary or oath commissioner."];

export const MORE_TEMPLATES: Template[] = [
  // ---------------- Passport annexures ----------------
  {
    slug: "passport-annexure-e",
    name: "Passport Annexure E declaration",
    h1: "Passport Annexure E: Declaration of the Applicant",
    title: "Passport Annexure E Format — Free Declaration PDF | PrintHub",
    description: "Fill the Passport Annexure E specimen declaration on plain paper with the official wording. Live A4 preview and free PDF download.",
    category: "Passport & government",
    summary: "The applicant's declaration on plain paper submitted with a passport application.",
    keywords: ["passport", "annexure e", "annexure", "declaration", "passport declaration", "shapath"],
    source: { label: "Passport Seva, Annexures/Affidavits (Annexure E PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/AnnexureE.pdf" },
    fields: [
      { key: "name", label: "Your name", sample: "Ramesh Kumar Yadav" },
      { key: "parent", label: "Son / daughter / wife of (name)", sample: "Shiv Nath Yadav" },
      { key: "address", label: "Residing at", type: "textarea", sample: "H. No. 42, Shastri Nagar, Gorakhpur, Uttar Pradesh - 273001" },
      { key: "dob", label: "Date of birth", type: "date", sample: "1994-03-21", half: true },
      { key: "residentFrom", label: "Resident at this address from", sample: "June 2010", half: true },
      { key: "father", label: "Father's name", sample: "Shiv Nath Yadav" },
      { key: "mother", label: "Mother's name", sample: "Savitri Devi" },
      { key: "spouse", label: "Wife / husband (if married)", sample: "" },
      { key: "citizenship", label: "Citizen of India by", sample: "birth", placeholder: "birth / descent / registration / naturalization", half: true },
      { key: "repatriated", label: "Repatriated at Government expense?", sample: "no", placeholder: "no / yes", half: true },
      placeField("Gorakhpur"),
      dateField("2027-01-05"),
    ],
    guide: {
      what: "Annexure E is a declaration that a passport applicant signs on plain paper. It confirms the names of parents and spouse, residence, Indian citizenship and that none of the disqualifications in the Passports Act apply.",
      when: ["Applying for a fresh passport or re-issue when the Passport Seva Kendra asks for Annexure E", "When police verification or the passport office asks for a self-declaration"],
      tips: ["Print it on plain paper, as the official heading says.", "Strike out the citizenship option that does not apply, or type only the correct one.", "Sign it in the same way as on your application.", "Check the latest version on the Passport Seva website before submitting."],
    },
    build: (v) => {
      const rep = /^y/i.test(g(v, "repatriated", "no"));
      const blocks: Block[] = [
        { t: "h1", text: "ANNEXURE 'E'", size: 14 },
        { t: "h1", text: "SPECIMEN DECLARATION OF THE APPLICANT ON A PLAIN PAPER", size: 12 },
        { t: "space", h: 8 },
        p("I, " + or(v, "name", 24) + " (name), son/ daughter/ wife of Shri " + or(v, "parent", 22) + " residing at " + addr(v, "address") + " Date of Birth " + date(v, "dob") + " being an applicant for issue of passport, do hereby solemnly affirm and state the following:", { gap: 8 }),
        p("1. That the names of my parents and spouse are as follows:", { align: "left", gap: 3 }),
        p("(i) Father :  " + g(v, "father"), { align: "left", indent: 28, gap: 2 }),
        p("(ii) Mother :  " + g(v, "mother"), { align: "left", indent: 28, gap: 2 }),
        p("(iii) Wife/Husband :  " + g(v, "spouse"), { align: "left", indent: 28, gap: 6 }),
        p("2. That I am a continuous resident at the above mentioned address from " + or(v, "residentFrom", 18) + ".", { gap: 6 }),
        p("3. That I am a citizen of India by " + (g(v, "citizenship") || "birth/descent/registration/naturalization") + " and that I have neither acquired the citizenship of another country nor have surrendered or been terminated/ deprived of my citizenship of India.", { gap: 6 }),
        p("4. That I have not, at any time during the period of five years immediately preceding the date of this declaration, been convicted by any court in India for any offence involving moral turpitude and sentenced in respect thereof to imprisonment for not less than two years.", { gap: 6 }),
        p("5. That no proceedings in respect of any criminal offence alleged to have been committed by me are pending before any criminal court in India.", { gap: 6 }),
        p("6. That no warrant or summons for my appearance, and no warrant for my arrest, has been issued by a court under any law for the time being in force, and that my departure from India has not been prohibited by order of any such court.", { gap: 6 }),
        p(rep
          ? "7. That I was repatriated from abroad back to India at the expense of Government of India, but reimbursed expenditure incurred in connection with such repatriation."
          : "7. That I have never been repatriated from abroad back to India at the expense of Government of India.", { gap: 6 }),
        p("8. That I will not engage in activities prejudicial to the sovereignty and integrity of India.", { gap: 6 }),
        p("9. That my departure from India will not be detrimental to the security of India.", { gap: 6 }),
        p("10. That my presence outside India will not prejudice the friendly relations of India with any foreign country.", { gap: 6 }),
        { t: "space", h: 20 },
        { t: "sign", left: ["Place:  " + g(v, "place"), "Date:  " + (g(v, "date") ? fmtDate(g(v, "date")) : "")], right: ["(Signature of applicant)"], gap: 30 },
      ];
      return { blocks, font: "serif", margin: 60 };
    },
  },
  {
    slug: "passport-annexure-f",
    name: "Passport Annexure F (lost / damaged passport)",
    h1: "Passport Annexure F: Declaration for Lost or Damaged Passport",
    title: "Passport Annexure F Format — Lost or Damaged Passport Declaration PDF | PrintHub",
    description: "Prepare the Annexure F declaration for a passport in lieu of a lost or damaged passport, with the official wording. Live A4 preview and free PDF.",
    category: "Passport & government",
    summary: "Declaration submitted when applying for a passport in place of a lost or damaged one.",
    keywords: ["passport", "annexure f", "lost passport", "damaged passport", "declaration"],
    source: { label: "Passport Seva, Annexures/Affidavits (Annexure F PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/AnnexureF.pdf" },
    fields: [
      { key: "name", label: "Your name", sample: "Farhan Ali" },
      { key: "parent", label: "S/o, D/o, W/o (name)", sample: "Iqbal Ali" },
      { key: "address", label: "Residing at", type: "textarea", sample: "Flat 3B, Green Park Apartments, Park Circus, Kolkata - 700017" },
      { key: "q1", label: "1. How and when the passport was lost/damaged, FIR details, earlier losses", type: "textarea", sample: "The passport was lost on 12 December 2026 while travelling from Kolkata to Howrah by train. An FIR was lodged at Park Circus Police Station on 14 December 2026. No passport was lost or damaged earlier." },
      { key: "q2", label: "2. Travel on the lost/damaged passport", type: "textarea", sample: "I did not travel abroad on the lost passport." },
      { key: "q3", label: "3. TR concessions / FTs allowance", type: "textarea", sample: "Not applicable." },
      { key: "nri", label: "4. Non-resident Indian?", sample: "no", placeholder: "no / yes", half: true },
      { key: "nriDetails", label: "If yes, country and period of residence", sample: "", half: true },
      { key: "q5", label: "5. Any objection by the PIA", type: "textarea", sample: "No." },
      { key: "q6", label: "6. Deported at Government expense", type: "textarea", sample: "No." },
      dateField("2027-01-06"),
    ],
    guide: {
      what: "Annexure F is the declaration an applicant gives when applying for a new passport in place of one that was lost or damaged. It answers six questions about how the passport was lost, travel on it and other history.",
      when: ["Your passport is lost or stolen", "Your passport is damaged and you are applying for a replacement"],
      tips: ["Answer every question. Write \"No\" or \"Not applicable\" where needed.", "Keep a copy of the police report (FIR or lost article report) ready.", "Check the latest version on the Passport Seva website before submitting."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: "ANNEXURE 'F'", size: 14 },
        { t: "h1", text: "SPECIMEN DECLARATION OF APPLICANT FOR OBTAINING A PASSPORT IN LIEU OF LOST/ DAMAGED PASSPORT", size: 12 },
        { t: "space", h: 8 },
        p("I " + or(v, "name", 24) + " S/o, D/o, W/o Shri. " + or(v, "parent", 20) + " residing at " + addr(v, "address") + " solemnly affirm as follows:", { gap: 8 }),
        p("1. State how and when the passport was lost/ damaged and when FIR was lodged at which Police Station and how many passports were lost/ damaged earlier?", { align: "left", indent: 18, gap: 2 }),
        p(g(v, "q1") || blank(60), { align: "left", indent: 18, gap: 6 }),
        p("2. State whether you travelled on the lost/ damaged passport, if so state flight number and date and port of entry into India?", { align: "left", indent: 18, gap: 2 }),
        p(g(v, "q2") || blank(60), { align: "left", indent: 18, gap: 6 }),
        p("3. State whether you availed of any TR concessions/FTs allowance and if so details thereof?", { align: "left", indent: 18, gap: 2 }),
        p(g(v, "q3") || blank(60), { align: "left", indent: 18, gap: 6 }),
        p("4. State whether non-resident Indian and if resident abroad, the details of the residence as follows:", { align: "left", indent: 18, gap: 3 }),
      ];
      const nri = /^y/i.test(g(v, "nri", "no"));
      const det = g(v, "nriDetails");
      blocks.push({ t: "table", head: ["S. No.", "Name of the Country", "Length of residence", "Page Nos. of passport bearing departure and arrival stamps"], rows: [["1.", nri ? det : "Not applicable", "", ""], ["2.", "", "", ""], ["3.", "", "", ""]], widths: [0.7, 2.2, 2, 2.6] });
      blocks.push(
        p("5. State whether the Passport had any objection by the PIA and if so the details thereof.", { align: "left", indent: 18, gap: 2 }),
        p(g(v, "q5") || blank(60), { align: "left", indent: 18, gap: 6 }),
        p("6. State whether you were deported at any time at the expenses of the Government and if so was the expenditure incurred reimbursed to Government of India.", { align: "left", indent: 18, gap: 2 }),
        p(g(v, "q6") || blank(60), { align: "left", indent: 18, gap: 8 }),
        p("I further affirm that I will take utmost care of my passport if issued and the Government will be at liberty to take any legal action under the Passports Act, 1967, if the lapse is repeated.", { gap: 8 }),
        { t: "sign", left: ["Date: " + date(v, "date")], right: ["(Signature of applicant)"], gap: 40 },
      );
      return { blocks, font: "serif", margin: 60 };
    },
  },
  {
    slug: "passport-annexure-h",
    name: "Passport Annexure H (prior intimation letter)",
    h1: "Passport Annexure H: Prior Intimation Letter",
    title: "Passport Annexure H Format — Prior Intimation Letter PDF | PrintHub",
    description: "Fill the Annexure H prior intimation letter from a government, PSU or statutory body employee for a passport application. Live A4 preview and free PDF.",
    category: "Passport & government",
    summary: "Letter from a government, PSU or statutory body employee informing their office about a passport application.",
    keywords: ["passport", "annexure h", "prior intimation", "government employee", "pi letter"],
    source: { label: "Passport Seva, Annexures/Affidavits (Annexure H PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/AnnexureH.pdf" },
    fields: [
      placeField("Lucknow"),
      dateField("2027-01-07"),
      { key: "to", label: "Controlling / administrative authority (with address)", type: "textarea", sample: "The General Manager (HR)\nUttar Pradesh Power Corporation Ltd.\nShakti Bhawan, 14 Ashok Marg, Lucknow\nPIN: 226001" },
      { key: "rpo", label: "Regional Passport Office", sample: "Lucknow" },
      { key: "name", label: "Your name", sample: "Deepak Verma", half: true },
      { key: "dob", label: "Date of birth", type: "date", sample: "1988-11-02", half: true },
      { key: "designation", label: "Designation", sample: "Junior Engineer", half: true },
      { key: "office", label: "Name of office where working", sample: "Electricity Distribution Division II", half: true },
      { key: "org", label: "Name of organisation", sample: "Uttar Pradesh Power Corporation Ltd." },
      { key: "officeAddress", label: "Address of present office", type: "textarea", sample: "Vidyut Bhawan, Gomti Nagar, Lucknow - 226010" },
      { key: "resAddress", label: "Residential address", type: "textarea", sample: "B-27, Indira Nagar, Lucknow - 226016" },
    ],
    guide: {
      what: "Annexure H is a prior intimation letter that a government, PSU or statutory body employee gives to their administrative office before applying for a passport. The office signs and seals it to acknowledge receipt.",
      when: ["A government, PSU or statutory body employee applies for a passport and does not submit an Identity Certificate or NOC"],
      tips: ["Address it to your controlling or administrative authority.", "Get the employer's signature and office seal on the letter before submitting it.", "Check the latest version on the Passport Seva website."],
    },
    build: (v) => {
      const to = lines(g(v, "to"));
      const blocks: Block[] = [
        { t: "h1", text: "ANNEXURE 'H'", size: 14 },
        { t: "h1", text: "PRIOR INTIMATION (PI) LETTER FROM THE GOVERNMENT/PSU/STATUTORY BODY EMPLOYEE TO HIS/HER ADMINISTRATIVE OFFICE FOR SUBMISSION OF PASSPORT APPLICATION FOR HIMSELF/HERSELF (ON PLAIN PAPER)", size: 11 },
        { t: "space", h: 6 },
        pr([{ text: "Place: " }, { text: or(v, "place", 12) }], { align: "right", gap: 1 }),
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "right", gap: 10 }),
        p("[To be addressed to the Controlling/Administrative Authority with full postal address]", { align: "left", gap: 3 }),
        ...(to.length ? to : [blank(30)]).map((l) => p(l, { align: "left", gap: 1 })),
        { t: "space", h: 8 },
        pr([{ text: "Subject: ", b: true }, { text: "Prior Intimation for Submission of Passport Application." }], { align: "left", gap: 10 }),
        p("Sir/Madam,", { align: "left", gap: 8 }),
        p("I hereby give prior intimation that I am applying for an ordinary Passport to Regional Passport Office, " + or(v, "rpo", 20) + ". This is for your kind information and record.", { gap: 8 }),
        { t: "space", h: 16 },
        { t: "sign", left: ["Yours faithfully,"], right: [], gap: 4 },
        { t: "space", h: 10 },
        { t: "kv", rows: [
          ["Name", g(v, "name")],
          ["Date of Birth", g(v, "dob") ? fmtDate(g(v, "dob")) : ""],
          ["Designation", g(v, "designation")],
          ["Name of Office Where Working", g(v, "office")],
          ["Name of Organisation", g(v, "org")],
          ["Address of Present Office", lines(g(v, "officeAddress")).join(", ")],
          ["Residential Address", lines(g(v, "resAddress")).join(", ")],
        ], labelWidth: 230 },
        { t: "space", h: 10 },
        p("Employer Signature: ______________________", { align: "left", gap: 10 }),
        p("Employer Office Seal:", { align: "left", gap: 14 }),
        p("Note: The Prior Intimation Letter (under this Annexure) shall be accepted by the Passport Authority for processing the passport application if the same bears the signature and seal of the employer of the applicant acknowledging its receipt.", { size: 10 }),
      ];
      return { blocks, font: "serif", margin: 60 };
    },
  },
  {
    slug: "passport-annexure-d-minor",
    name: "Passport Annexure D (minor's passport)",
    h1: "Passport Annexure D: Declaration by Parents for a Minor's Passport",
    title: "Passport Annexure D Format — Minor Passport Declaration PDF | PrintHub",
    description: "Fill the Annexure D declaration by parents or guardians for a minor's passport, with the official wording. Live A4 preview and free PDF download.",
    category: "Passport & government",
    summary: "Declaration by parents or guardians when applying for a passport for a minor.",
    keywords: ["passport", "annexure d", "minor", "child passport", "parents declaration"],
    source: { label: "Passport Seva, Annexures/Affidavits (Annexure D PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/AnnexureD.pdf" },
    fields: [
      { key: "child", label: "Name of the minor child", sample: "Aadhya Sharma", half: true },
      { key: "childDob", label: "Date of birth of child", type: "date", sample: "2018-09-10", half: true },
      { key: "arn", label: "ARN no. (application reference)", sample: "27-1234567890", half: true },
      { key: "father", label: "Name of father", sample: "Nitin Sharma", half: true },
      { key: "fatherCit", label: "Father's citizenship", sample: "Indian", half: true },
      { key: "fatherPass", label: "Father's passport no.", sample: "P1234567", half: true },
      { key: "fatherPhone", label: "Father's contact no.", sample: "98200 11111", half: true },
      { key: "fatherEmail", label: "Father's email ID", sample: "nitin.sharma@example.com", half: true },
      { key: "fatherAddr", label: "Father's address", type: "textarea", sample: "12, Sai Dham, Andheri East, Mumbai - 400069" },
      { key: "mother", label: "Name of mother", sample: "Pooja Sharma", half: true },
      { key: "motherCit", label: "Mother's citizenship", sample: "Indian", half: true },
      { key: "motherPass", label: "Mother's passport no.", sample: "P7654321", half: true },
      { key: "motherPhone", label: "Mother's contact no.", sample: "98200 22222", half: true },
      { key: "motherEmail", label: "Mother's email ID", sample: "pooja.sharma@example.com", half: true },
      { key: "motherAddr", label: "Mother's address", type: "textarea", sample: "12, Sai Dham, Andheri East, Mumbai - 400069" },
      { key: "fatherId", label: "Father's ID (type and number)", sample: "Aadhaar ending 1234", half: true },
      { key: "motherId", label: "Mother's ID (type and number)", sample: "Aadhaar ending 5678", half: true },
      placeField("Mumbai"),
      dateField("2027-01-08"),
    ],
    guide: {
      what: "Annexure D is the declaration signed by the parents or legal guardian when applying for a passport for a child below 18. It confirms the child's details and that the parents take responsibility for the child's expenses.",
      when: ["Applying for a fresh passport or re-issue for a minor, when both parents consent"],
      tips: ["Print it on plain paper.", "If one parent has not given consent, Annexure C is used instead.", "A legal guardian must attach the court order appointing them.", "Check the latest version on the Passport Seva website."],
    },
    build: (v) => {
      const col = (side: "father" | "mother") => side;
      const pair = (label: string, a: string, b: string) => [label + " " + (g(v, a) || blank(16)), label + " " + (g(v, b) || blank(16))];
      const rows: string[][] = [
        pair("Name of father", "father", "mother").map((s, i) => (i === 1 ? s.replace("Name of father", "Name of Mother") : s)),
        pair("Citizenship", col("father") + "Cit", "motherCit"),
        pair("Passport No", "fatherPass", "motherPass"),
        pair("Contact No", "fatherPhone", "motherPhone"),
        pair("Email ID", "fatherEmail", "motherEmail"),
        ["Address " + (lines(g(v, "fatherAddr")).join(", ") || blank(16)), "Address " + (lines(g(v, "motherAddr")).join(", ") || blank(16))],
      ];
      const blocks: Block[] = [
        { t: "h1", text: "ANNEXURE 'D'", size: 14 },
        { t: "h1", text: "SPECIMEN DECLARATION BY APPLICANT'S PARENT(S) OR GUARDIAN FOR ISSUE OF PASSPORT TO MINOR", size: 12 },
        { t: "sub", text: "(On plain paper)", size: 11 },
        { t: "space", h: 6 },
        p("I/We, parent(s)/legal guardian of minor child whose details are mentioned below solemnly declare and affirm as under:-", { align: "left", gap: 6 }),
        p("Name of the minor child: " + or(v, "child", 22), { align: "left", indent: 24, gap: 2 }),
        p("Date of Birth: " + date(v, "childDob"), { align: "left", indent: 24, gap: 6 }),
        { t: "table", rows, widths: [1, 1] },
        p("1. That I/We am/are the mother/father/parent(s)/legal guardian(s) of the above minor child on whose behalf I/We am/are submitting passport application vide ARN no. " + or(v, "arn", 14) + ".", { gap: 6 }),
        p("2. The minor child mentioned above is a citizen of India. I/We solemnly declare that he /she has not lost, surrendered or has been deprived of his/her citizenship of India.", { gap: 6 }),
        p("3. I/We undertake the entire responsibility for his/her expenses.", { gap: 6 }),
        p("4. I/We hereby certify and undertake that if any information provided in the above declaration is found incorrect or misleading, following action may be taken by the Passport Authority for:", { gap: 4 }),
        p("a) Cancellation (impounding/ revocation) of the passport issued on the basis of this declaration;", { align: "left", indent: 24, gap: 2 }),
        p("b) Initiating criminal proceedings under relevant provisions of Bharatiya Nyaya Sanhita, 2023 and the Passports Act, 1967", { align: "left", indent: 24, gap: 10 }),
        { t: "table", rows: [
          ["Signature of father/legal guardian ____________", "Signature of Mother/Legal Guardian __________"],
          ["Name of father " + (g(v, "father") || blank(16)), "Name of Mother " + (g(v, "mother") || blank(16))],
          ["ID: " + (g(v, "fatherId") || blank(18)), "ID: " + (g(v, "motherId") || blank(18))],
        ], widths: [1, 1] },
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "left", gap: 1 }),
        pr([{ text: "Place: " }, { text: or(v, "place", 12) }], { align: "left", gap: 8 }),
        p("Note:", { align: "left", size: 10, gap: 2 }),
        p("1. In case of 'Legal guardian', copy of court order appointing 'Legal guardian' of minor to be attached.", { align: "left", size: 10, indent: 14, gap: 2 }),
        p("2. Section 5 of the Passports Act 1967 read with Rule 5 of the Passports Rules, 1980 stipulates that Passport Authority may make all such enquiry and may require an applicant to furnish such additional information, documents or certificates, as may be considered necessary by the Passport Authority for the proper disposal of the application required.", { size: 10 }),
      ];
      return { blocks, font: "serif", margin: 56 };
    },
  },
  {
    slug: "passport-annexure-j-marriage",
    name: "Passport Annexure J (joint marriage declaration)",
    h1: "Passport Annexure J: Joint Declaration in Lieu of Marriage Certificate",
    title: "Passport Annexure J Format — Joint Marriage Declaration PDF | PrintHub",
    description: "Fill the Annexure J joint declaration used in place of a marriage certificate for a passport, with the official wording. Live A4 preview and free PDF.",
    category: "Passport & government",
    summary: "Joint declaration by husband and wife used when there is no marriage certificate.",
    keywords: ["passport", "annexure j", "marriage", "spouse name", "joint declaration"],
    source: { label: "Passport Seva, Annexures/Affidavits (Annexure J PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/AnnexureJ.pdf" },
    fields: [
      { key: "applicant", label: "Name of the passport applicant", sample: "Kavita Joshi" },
      { key: "address", label: "Resident of (address)", type: "textarea", sample: "34, Model Town, Ludhiana, Punjab - 141002" },
      { key: "spouse", label: "Name of spouse", sample: "Manish Joshi" },
      { key: "husband", label: "Husband's name", sample: "Manish Joshi", half: true },
      { key: "husbandId", label: "Husband's ID (type and number)", sample: "Aadhaar ending 2468", half: true },
      { key: "wife", label: "Wife's name", sample: "Kavita Joshi", half: true },
      { key: "wifeId", label: "Wife's ID (type and number)", sample: "Aadhaar ending 1357", half: true },
      placeField("Ludhiana"),
      dateField("2027-01-09"),
    ],
    guide: {
      what: "Annexure J is a joint declaration signed by husband and wife. It is used with a passport application when a marriage certificate is not available, for example to add the spouse's name.",
      when: ["Adding or changing a spouse's name in a passport without a marriage certificate", "When the passport office asks for a joint declaration of marriage"],
      tips: ["Attach the latest joint photograph of husband and wife and self-attest it on the photo.", "Both husband and wife sign the declaration.", "Check the latest version on the Passport Seva website."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: "Annexure 'J'", size: 13, align: "right" },
        { t: "h1", text: "JOINT DECLARATION IN LIEU OF MARRIAGE CERTIFICATE", size: 13 },
        { t: "space", h: 10 },
        p("I " + or(v, "applicant", 24) + " (Name of the passport applicant) resident of " + addr(v, "address") + " declare and affirm as under:", { align: "left", gap: 8 }),
        p("1. That I am married with " + or(v, "spouse", 20) + " (Name of spouse) and has been living together as married couple.", { align: "left", gap: 6 }),
        p("2. That my passport be issued / reissued with my spouse name as " + or(v, "spouse", 20) + " (Name of the spouse).", { align: "left", indent: 14, gap: 6 }),
        p("3. That I solemnly affirm that the information given above is correct to the best of my knowledge and in case of litigation arising due to issue/reissue of my passport, I would be solely responsible for defending the case and not the passport issuing authority.", { gap: 8 }),
        { t: "table", rows: [["Latest joint photographs of husband and wife (to be self attested on the photo)\n\n\n\n\n\n\n\n\n\n\n\n"]], widths: [1] },
        { t: "sign", left: ["Place: " + g(v, "place")], right: ["Date: " + (g(v, "date") ? fmtDate(g(v, "date")) : "")], gap: 16 },
        { t: "space", h: 20 },
        { t: "table", rows: [
          ["(Signature of Applicant/husband)", "(Signature of Applicant/wife)"],
          ["Name " + (g(v, "husband") || blank(16)), "Name " + (g(v, "wife") || blank(16))],
          ["ID: " + (g(v, "husbandId") || blank(16)), "ID: " + (g(v, "wifeId") || blank(16))],
        ], widths: [1, 1] },
      ];
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // ---------------- Affidavits ----------------
  {
    slug: "affidavit-name-change",
    name: "Name change affidavit",
    h1: "Name Change Affidavit Format",
    title: "Name Change Affidavit Format — Free PDF Template | PrintHub",
    description: "Prepare a name change affidavit showing your old name and new name. Live A4 preview, free PDF download and printing at a PrintHub shop.",
    category: "Affidavits",
    summary: "Declares that your old name and new name belong to the same person.",
    keywords: ["affidavit", "name change", "naam badalna", "naam parivartan", "shapath patra", "halafnama"],
    legal: true,
    stamp: true,
    fields: [
      ...personFields("Sunita Devi", "Ram Lal", "38", "Ward No. 6, Gandhi Chowk, Satna, Madhya Pradesh - 485001", "wife"),
      { key: "oldName", label: "Old name", sample: "Sunita Devi", half: true },
      { key: "newName", label: "New name", sample: "Sunita Sharma", half: true },
      { key: "reason", label: "Reason for change (optional)", sample: "I have adopted my husband's surname after marriage" },
      { key: "idProof", label: "ID proof (optional)", sample: "Aadhaar ending 6789" },
      ...endFields("Satna", "2027-01-05"),
    ],
    guide: {
      what: "A name change affidavit is a sworn statement in which a person declares their old name and new name, and confirms that both names refer to the same person.",
      when: ["Changing your name or surname in Aadhaar, PAN, bank, passport or school records", "After marriage, when a surname is added or changed", "As part of the documents for a Gazette name change"],
      tips: [...AFFIDAVIT_TIPS, "For a Gazette notification, follow the Department of Publication guidelines as well."],
    },
    build: (v) => affidavit(v, "Affidavit for Change of Name", [
      "That my name was recorded as " + or(v, "oldName", 18) + " in my documents.",
      "That I have changed my name from " + or(v, "oldName", 18) + " to " + or(v, "newName", 18) + "." + (g(v, "reason") ? " " + cap(g(v, "reason")).replace(/\.?$/, ".") : ""),
      "That I shall hereafter be known as " + or(v, "newName", 18) + " for all purposes.",
      "That " + or(v, "oldName", 18) + " and " + or(v, "newName", 18) + " are the names of one and the same person, that is, myself.",
      "That I make this affidavit" + (g(v, "idProof") ? " (ID proof: " + g(v, "idProof") + ")" : "") + " to be submitted to the concerned authorities for correction of my name in my records.",
    ]),
  },
  {
    slug: "affidavit-education-gap",
    name: "Gap year / education gap affidavit",
    h1: "Education Gap (Gap Year) Affidavit Format",
    title: "Gap Certificate Affidavit Format — Education Gap Year Affidavit PDF | PrintHub",
    description: "Make an affidavit explaining a gap in education between school, college or a course. Live A4 preview and free PDF download.",
    category: "Affidavits",
    summary: "Explains a break in studies between two courses or admissions.",
    keywords: ["affidavit", "gap", "gap year", "education gap", "gap certificate", "shapath patra"],
    legal: true,
    stamp: true,
    fields: [
      ...personFields("Arjun Nair", "Suresh Nair", "21", "TC 14/220, Kowdiar, Thiruvananthapuram, Kerala - 695003"),
      { key: "prev", label: "Last course completed", sample: "Higher Secondary (Class 12)", half: true },
      { key: "prevYear", label: "Year completed", sample: "2024", half: true },
      { key: "next", label: "Course joined / to be joined", sample: "B.Sc. Computer Science", half: true },
      { key: "nextYear", label: "Year joined", sample: "2026", half: true },
      { key: "reason", label: "Reason for the gap", type: "textarea", sample: "I was preparing for entrance examinations and also helped my family during my father's illness" },
      { key: "institute", label: "Submitted to (optional)", sample: "the Principal, Government College, Thiruvananthapuram" },
      ...endFields("Thiruvananthapuram", "2027-01-05"),
    ],
    guide: {
      what: "An education gap affidavit explains why there is a break between finishing one course and starting the next. Colleges, universities and employers sometimes ask for it during admission or document checks.",
      when: ["College or university admission after a gap year", "Document verification for jobs, visas or further studies", "When a gap certificate is not available from the previous institution"],
      tips: [...AFFIDAVIT_TIPS, "Mention the exact years of the gap and a clear reason."],
    },
    build: (v) => affidavit(v, "Affidavit for Gap in Education", [
      "That I completed " + or(v, "prev", 18) + " in the year " + or(v, "prevYear", 6) + ".",
      "That I joined / am joining " + or(v, "next", 18) + " in the year " + or(v, "nextYear", 6) + ".",
      "That there is a gap in my education between " + or(v, "prevYear", 6) + " and " + or(v, "nextYear", 6) + ".",
      "That the reason for this gap is that " + (g(v, "reason") ? g(v, "reason").replace(/\.$/, "") : blank(40)) + ".",
      "That during this gap period I was not involved in any unlawful activity.",
      "That this affidavit is made" + (g(v, "institute") ? " for submission to " + g(v, "institute") : " for submission to the concerned institution") + ".",
    ]),
  },
  {
    slug: "affidavit-residence-address-proof",
    name: "Residence / address proof affidavit",
    h1: "Residence and Address Proof Affidavit Format",
    title: "Residence Proof Affidavit Format — Address Proof Affidavit PDF | PrintHub",
    description: "Prepare a residence or address proof affidavit stating where you live and since when. Live A4 preview and free PDF download.",
    category: "Affidavits",
    summary: "Declares your current residential address and how long you have lived there.",
    keywords: ["affidavit", "residence", "address proof", "niwas praman", "rehne ka", "shapath patra", "domicile"],
    legal: true,
    stamp: true,
    fields: [
      ...personFields("Lakshmi Narayanan", "Narayanan Pillai", "45", "Door No. 7/112, Gandhi Street, Peelamedu, Coimbatore, Tamil Nadu - 641004"),
      { key: "since", label: "Living at this address since", sample: "March 2016", half: true },
      { key: "purpose", label: "Purpose (optional)", sample: "applying for a new passport", half: true },
      ...endFields("Coimbatore", "2027-01-05"),
    ],
    guide: {
      what: "A residence affidavit is a sworn statement that you live at a particular address. It is used when other address proof, such as a utility bill or rent agreement, is not available.",
      when: ["Passport, bank or SIM applications when address proof is missing", "School admission or local certificates", "Applying for a ration card or voter ID"],
      tips: [...AFFIDAVIT_TIPS, "Write the full address with PIN code, exactly as you want it recorded."],
    },
    build: (v) => affidavit(v, "Affidavit for Proof of Residence", [
      "That I am an Indian citizen and the deponent named above.",
      "That I am residing at " + addr(v, "address") + " since " + or(v, "since", 10) + ".",
      "That the above address is my true and present residential address.",
      "That this affidavit is made" + (g(v, "purpose") ? " for the purpose of " + g(v, "purpose") : "") + " and for submission to the concerned authority as proof of my residence.",
    ]),
  },
  {
    slug: "affidavit-date-of-birth",
    name: "Date of birth affidavit",
    h1: "Date of Birth Affidavit Format",
    title: "Date of Birth Affidavit Format — Free DOB Affidavit PDF | PrintHub",
    description: "Prepare a date of birth affidavit declaring your correct date of birth, or explaining a difference between documents. Live A4 preview and free PDF.",
    category: "Affidavits",
    summary: "Declares the correct date of birth, or explains a mismatch between documents.",
    keywords: ["affidavit", "date of birth", "dob", "janm tithi", "birth date correction", "shapath patra"],
    legal: true,
    stamp: true,
    fields: [
      ...personFields("Imran Khan", "Salim Khan", "29", "H. No. 19-3-45, Charminar Road, Hyderabad, Telangana - 500002"),
      { key: "dob", label: "Correct date of birth", type: "date", sample: "1997-07-19", half: true },
      { key: "pob", label: "Place of birth (optional)", sample: "Hyderabad", half: true },
      { key: "wrongDob", label: "Wrong date in another document (optional)", sample: "21 July 1997", half: true },
      { key: "wrongDoc", label: "That document (optional)", sample: "school transfer certificate", half: true },
      ...endFields("Hyderabad", "2027-01-05"),
    ],
    guide: {
      what: "A date of birth affidavit is a sworn statement of a person's correct date of birth. It is also used to explain when one document shows a different date.",
      when: ["Correcting the date of birth in school, passport, PAN or service records", "When a birth certificate is not available", "When two documents show different dates of birth"],
      tips: [...AFFIDAVIT_TIPS, "Some corrections need a court order or official process; ask the office concerned what it accepts."],
    },
    build: (v) => {
      const st = [
        "That my correct date of birth is " + date(v, "dob") + (g(v, "pob") ? ", and I was born at " + g(v, "pob") : "") + ".",
      ];
      if (g(v, "wrongDob")) st.push("That my date of birth is wrongly recorded as " + g(v, "wrongDob") + (g(v, "wrongDoc") ? " in my " + g(v, "wrongDoc") : " in one of my documents") + ", which is incorrect.");
      st.push("That the date of birth stated above is true and correct to the best of my knowledge.");
      st.push("That this affidavit is made for submission to the concerned authority in support of my date of birth.");
      return affidavit(v, "Affidavit for Date of Birth", st);
    },
  },
  {
    slug: "income-self-declaration",
    name: "Income self-declaration",
    h1: "Income Self-Declaration Format",
    title: "Income Self Declaration Format — Free Income Affidavit PDF | PrintHub",
    description: "Make an income self-declaration or income affidavit with your occupation and annual income. Live A4 preview and free PDF download.",
    category: "Affidavits",
    summary: "Declares your occupation and annual income from all sources.",
    keywords: ["income", "self declaration", "income affidavit", "aay praman", "scholarship", "shapath patra"],
    legal: true,
    fields: [
      ...personFields("Geeta Patel", "Mohan Patel", "42", "12, Nehru Ward, Seoni, Madhya Pradesh - 480661", "wife"),
      { key: "occupation", label: "Occupation", sample: "tailoring work", half: true },
      { key: "income", label: "Annual income (Rs.)", sample: "96000", half: true },
      { key: "family", label: "Family members / dependants (optional)", sample: "my husband and two school-going children" },
      { key: "purpose", label: "Purpose (optional)", sample: "my daughter's scholarship application" },
      ...endFields("Seoni", "2027-01-05"),
    ],
    guide: {
      what: "An income self-declaration is a signed statement of a person's occupation and yearly income. It is often used when an official income certificate is not yet available.",
      when: ["Scholarship and fee concession applications", "Applying for schemes or loans that ask for income details", "School or college admissions with income-based benefits"],
      tips: ["State income from all sources.", "Many schemes need an income certificate issued by the revenue authority; check what is accepted.", "Write the amount in figures and words if possible."],
    },
    build: (v) => {
      const inc = g(v, "income");
      const words = inc ? rupeesInWords(inc) : "";
      return affidavit(v, "Self-Declaration of Income", [
        "That I am engaged in " + or(v, "occupation", 16) + ".",
        "That my total annual income from all sources is " + (inc ? "Rs. " + Number(inc.replace(/[^0-9.]/g, "")).toLocaleString("en-IN") : "Rs. " + blank(8)) + (words ? " (" + words + ")" : "") + ".",
        ...(g(v, "family") ? ["That my family consists of " + g(v, "family") + "."] : []),
        "That this declaration is made" + (g(v, "purpose") ? " for " + g(v, "purpose") : "") + " and the income stated above is true to the best of my knowledge.",
      ]);
    },
  },
  {
    slug: "affidavit-one-and-same-person",
    name: "One and same person affidavit (single name)",
    h1: "One and Same Person Affidavit Format",
    title: "One and Same Person Affidavit Format — Single Name / Name Difference PDF | PrintHub",
    description: "Prepare an affidavit stating that different spellings or forms of a name belong to one and the same person. Live A4 preview and free PDF download.",
    category: "Affidavits",
    summary: "Confirms that different spellings or versions of a name belong to the same person.",
    keywords: ["affidavit", "one and same person", "same person", "single name", "name difference", "ek hi vyakti", "shapath patra"],
    legal: true,
    stamp: true,
    fields: [
      ...personFields("Mohammed Irfan", "Abdul Rahman", "32", "H. No. 4-56, Banjara Colony, Karimnagar, Telangana - 505001"),
      { key: "names", label: "Different names / spellings", type: "lines", sample: "Mohammed Irfan\nMd. Irfan\nMohd. Irfan", hint: "One name per line" },
      { key: "docs", label: "Documents where they appear (optional)", sample: "Aadhaar, PAN card and school certificate" },
      ...endFields("Karimnagar", "2027-01-05"),
    ],
    guide: {
      what: "A one and same person affidavit is a sworn statement that two or more names, spellings or initials found in different documents belong to the same person.",
      when: ["A name is spelled differently across Aadhaar, PAN, passport or certificates", "Initials are expanded differently, for example \"Md.\" and \"Mohammed\"", "A person is known by a single name only"],
      tips: [...AFFIDAVIT_TIPS, "List every version of the name exactly as it appears in the documents."],
    },
    build: (v) => {
      const ns = lines(g(v, "names"));
      const listTxt = ns.length ? ns.map((n) => "\"" + n + "\"").join(", ") : blank(40);
      return affidavit(v, "Affidavit - One and the Same Person", [
        "That my name is " + or(v, "name", 18) + ".",
        "That my name appears as " + listTxt + (g(v, "docs") ? " in my " + g(v, "docs") : " in different documents") + ".",
        "That all the above names refer to one and the same person, that is, myself.",
        "That this affidavit is made for submission to the concerned authority to confirm that the above names belong to one and the same person.",
      ]);
    },
  },

  // ---------------- Gazette ----------------
  {
    slug: "gazette-name-change-proforma",
    name: "Gazette name change proforma (adult)",
    h1: "Gazette Name Change Proforma for Adults",
    title: "Gazette Name Change Format — Adult Proforma & Undertaking PDF | PrintHub",
    description: "Type the Gazette of India name change proforma for adults with two witnesses, as per the Department of Publication specimen. Live A4 preview and free PDF.",
    category: "Passport & government",
    summary: "The prescribed proforma for publishing a change of name in the Gazette of India, with witnesses.",
    keywords: ["gazette", "name change", "naam badalna", "proforma", "gazette notification", "rajpatra"],
    source: { label: "Department of Publication, Guidelines for change of Name – Adult / Major", url: "https://deptpub.gov.in/document-category/con-guidelines/" },
    fields: [
      { key: "oldName", label: "Old name", sample: "Ritu Kumari", half: true },
      { key: "newName", label: "New name", sample: "Ritu Singh", half: true },
      { key: "relation", label: "Son / daughter / wife of", sample: "daughter", half: true },
      { key: "parent", label: "Father's / husband's name", sample: "Anil Kumar", half: true },
      { key: "post", label: "Employed as (post, or \"not employed\")", sample: "Staff Nurse", half: true },
      { key: "company", label: "Office / company name", sample: "City Care Hospital", half: true },
      { key: "address", label: "Residential address", type: "textarea", sample: "Flat 9, Shivam Apartments, Boring Road, Patna, Bihar - 800001" },
      { key: "w1name", label: "Witness 1 full name", sample: "Sanjay Kumar", half: true },
      { key: "w1mobile", label: "Witness 1 mobile", sample: "98350 11111", half: true },
      { key: "w1addr", label: "Witness 1 address", sample: "12, Boring Road, Patna" },
      { key: "w2name", label: "Witness 2 full name", sample: "Anita Sinha", half: true },
      { key: "w2mobile", label: "Witness 2 mobile", sample: "98350 22222", half: true },
      { key: "w2addr", label: "Witness 2 address", sample: "45, Rajendra Nagar, Patna" },
    ],
    guide: {
      what: "To publish a change of name in the Gazette of India (Part IV), an adult submits a typed proforma signed in the old name, with two witnesses. The Department of Publication gives the specimen wording.",
      when: ["Changing your name officially through the Gazette of India", "When a passport office, bank or employer asks for a Gazette notification of name change"],
      tips: ["The proforma must be computer typed, in duplicate, and signed in your existing old name.", "Advertise the change in a local daily newspaper first and keep the original newspaper.", "Also prepare the undertaking, photographs, ID proof, fee and soft copy listed in the guidelines.", "Check the current fee and rules on the Department of Publication website."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: "SPECIMEN FOR CHANGE OF NAME FOR MAJOR", size: 13 },
        { t: "space", h: 12 },
        p("I hitherto known as " + or(v, "oldName", 16) + " " + (g(v, "relation") || "Son/daughter/Wife") + " of " + or(v, "parent", 16) + " employed as " + or(v, "post", 12) + " in the " + or(v, "company", 16) + " residing at " + addr(v, "address") + " have changed my name and shall hereafter be known as " + or(v, "newName", 16) + ".", { gap: 8 }),
        p("It is certified that I have complied with other legal requirements in this connection.", { align: "left", gap: 8 }),
        { t: "sign", right: [g(v, "oldName") || "Type here your Old Name", "Signature (in existing Old Name)"], gap: 40 },
        { t: "space", h: 20 },
      ];
      for (const [n, k] of [["1", "w1"], ["2", "w2"]] as const) {
        blocks.push(pr([{ text: "Witness No:- " + n, b: true }], { align: "left", gap: 4 }));
        blocks.push(pr([{ text: "Full Name " + (g(v, k + "name") || blank(22)) + "     Signature " + blank(22) }], { align: "left", gap: 2 }));
        blocks.push(pr([{ text: "Address " + (g(v, k + "addr") || blank(50)) }], { align: "left", gap: 2 }));
        blocks.push(pr([{ text: "Mobile " + (g(v, k + "mobile") || blank(16)) }], { align: "left", gap: 10 }));
      }
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // ---------------- Bank letters ----------------
  {
    slug: "bank-kyc-update-letter",
    name: "Bank KYC update letter",
    h1: "Bank KYC Update Request Letter Format",
    title: "KYC Update Letter to Bank — Free Request Format PDF | PrintHub",
    description: "Write a letter to your bank to update KYC details such as address, mobile number or ID proof. Live A4 preview and free PDF download.",
    category: "Bank & applications",
    summary: "Asks the bank to update your KYC details and lists the documents enclosed.",
    keywords: ["bank", "kyc", "kyc update", "bank letter", "account"],
    fields: [
      { key: "bank", label: "Bank and branch", type: "textarea", sample: "The Branch Manager\nCanara Bank, MG Road Branch\nBengaluru - 560001" },
      dateField("2027-01-07"),
      { key: "name", label: "Account holder name", sample: "Shalini Rao", half: true },
      { key: "account", label: "Account number", sample: "12345678901", half: true },
      { key: "changes", label: "Details to update", type: "lines", sample: "Mobile number: 98450 44444\nAddress: 21, 4th Cross, Indiranagar, Bengaluru - 560038", hint: "One detail per line" },
      { key: "docs", label: "Documents enclosed", type: "lines", sample: "Self-attested copy of Aadhaar card\nSelf-attested copy of PAN card" },
      { key: "phone", label: "Your phone", sample: "+91 98450 44444", half: true },
    ],
    guide: {
      what: "A KYC update letter asks the bank to update the personal details linked to your account, such as address, mobile number, email or identity proof.",
      when: ["The bank asks you to complete or refresh KYC", "Your address, mobile number or ID document has changed", "Your account services are restricted because KYC is pending"],
      tips: ["Write your account number clearly.", "Attach self-attested copies of the documents.", "Many banks have their own KYC form; submit it along with this letter if asked."],
    },
    build: (v) => ({
      blocks: letter({
        to: lines(g(v, "bank")),
        date: date(v, "date"),
        subject: "Request for updating KYC details - Account No. " + or(v, "account", 12),
        paras: ["I, " + or(v, "name", 18) + ", hold a savings/current account number " + or(v, "account", 12) + " at your branch. I request you to kindly update my KYC details in your records as follows:"],
        bullets: lines(g(v, "changes")).length ? lines(g(v, "changes")) : [blank(40)],
        close: "I am enclosing self-attested copies of the following documents:" ,
        name: "(" + or(v, "name", 14) + ")",
        after: ["Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
      }).slice(0, -1).concat(
        { t: "ul", items: lines(g(v, "docs")).length ? lines(g(v, "docs")) : [blank(30)] },
        p("I request you to kindly do the needful and confirm once the details are updated.", { gap: 6 }),
        p("Thanking you,", { align: "left", gap: 2 }),
        { t: "sign", right: ["Yours faithfully,", "", "(" + or(v, "name", 14) + ")", "Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean), gap: 14 },
      ),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "bank-account-closure-letter",
    name: "Bank account closure letter",
    h1: "Bank Account Closure Request Letter Format",
    title: "Bank Account Closure Letter Format — Free PDF Template | PrintHub",
    description: "Write a letter to close your bank account and return the cheque book and debit card. Live A4 preview and free PDF download.",
    category: "Bank & applications",
    summary: "Asks the bank to close an account and settle the remaining balance.",
    keywords: ["bank", "account closure", "close account", "bank letter", "khata band"],
    fields: [
      { key: "bank", label: "Bank and branch", type: "textarea", sample: "The Branch Manager\nState Bank of India, Civil Lines Branch\nNagpur - 440001" },
      dateField("2027-01-08"),
      { key: "name", label: "Account holder name", sample: "Prakash Deshmukh", half: true },
      { key: "account", label: "Account number", sample: "30987654321", half: true },
      { key: "reason", label: "Reason (optional)", sample: "I have moved to another city" },
      { key: "settle", label: "How to pay the balance", sample: "transfer the remaining balance to my account no. 50100123456789 with HDFC Bank, IFSC HDFC0001234", placeholder: "pay by cash / transfer to..." },
      { key: "returned", label: "Items returned", type: "lines", sample: "Unused cheque leaves (cheque book)\nDebit card" },
      { key: "phone", label: "Your phone", sample: "+91 98230 55555", half: true },
    ],
    guide: {
      what: "An account closure letter is a written request to the bank to close your savings or current account and pay out the remaining balance.",
      when: ["You no longer use an account", "You have moved or changed banks", "You want to avoid charges on an unused account"],
      tips: ["Cancel auto-debits and standing instructions before closing.", "Return unused cheque leaves and the debit card.", "Ask for an acknowledgement of the closure request."],
    },
    build: (v) => ({
      blocks: [
        ...letter({
          to: lines(g(v, "bank")),
          date: date(v, "date"),
          subject: "Request for closure of account no. " + or(v, "account", 12),
          paras: [
            "I, " + or(v, "name", 18) + ", hold account number " + or(v, "account", 12) + " at your branch. I wish to close this account" + (g(v, "reason") ? " because " + g(v, "reason").replace(/\.$/, "") : "") + ".",
            "I request you to kindly close the account and " + (g(v, "settle") || "pay the remaining balance to me") + ", after deducting any applicable charges.",
            ...(lines(g(v, "returned")).length ? ["I am returning the following:"] : []),
          ],
          bullets: lines(g(v, "returned")),
          close: "Kindly confirm the closure of the account in writing.",
          name: "(" + or(v, "name", 14) + ")",
          after: ["Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
        }),
      ],
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "bank-address-change-letter",
    name: "Bank address change letter",
    h1: "Bank Address Change Request Letter Format",
    title: "Address Change Letter to Bank — Free Request Format PDF | PrintHub",
    description: "Write a letter to your bank to change the address on your account, with old and new address. Live A4 preview and free PDF download.",
    category: "Bank & applications",
    summary: "Asks the bank to update the address on your account.",
    keywords: ["bank", "address change", "bank letter", "pata badalna"],
    fields: [
      { key: "bank", label: "Bank and branch", type: "textarea", sample: "The Branch Manager\nPunjab National Bank, Sector 17 Branch\nChandigarh - 160017" },
      dateField("2027-01-09"),
      { key: "name", label: "Account holder name", sample: "Harpreet Kaur", half: true },
      { key: "account", label: "Account number", sample: "0456000100123456", half: true },
      { key: "oldAddress", label: "Old address", type: "textarea", sample: "H. No. 112, Sector 22, Chandigarh - 160022" },
      { key: "newAddress", label: "New address", type: "textarea", sample: "H. No. 508, Sector 70, Mohali, Punjab - 160071" },
      { key: "docs", label: "Address proof enclosed", sample: "Self-attested copy of Aadhaar card" },
      { key: "phone", label: "Your phone", sample: "+91 98760 66666", half: true },
    ],
    guide: {
      what: "An address change letter asks the bank to replace the address recorded for your account with your new address.",
      when: ["You have moved to a new house or city", "Bank letters or cards are going to your old address"],
      tips: ["Write both the old and new address.", "Attach self-attested address proof.", "Also update your mobile number if it changed."],
    },
    build: (v) => ({
      blocks: letter({
        to: lines(g(v, "bank")),
        date: date(v, "date"),
        subject: "Request for change of address - Account No. " + or(v, "account", 12),
        paras: [
          "I, " + or(v, "name", 18) + ", hold account number " + or(v, "account", 12) + " at your branch. I have changed my residence and request you to update my address in your records.",
        ],
        bullets: ["Old address: " + addr(v, "oldAddress"), "New address: " + addr(v, "newAddress")],
        close: "I am enclosing " + (g(v, "docs") || "self-attested address proof") + " as proof of my new address. Kindly do the needful.",
        name: "(" + or(v, "name", 14) + ")",
        after: ["Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "bank-cheque-book-request",
    name: "Cheque book request letter",
    h1: "Cheque Book Request Letter Format",
    title: "Cheque Book Request Letter to Bank — Free Format PDF | PrintHub",
    description: "Write a simple letter to your bank asking for a new cheque book. Live A4 preview and free PDF download.",
    category: "Bank & applications",
    summary: "Asks the bank to issue a new cheque book for your account.",
    keywords: ["bank", "cheque book", "cheque", "bank letter"],
    fields: [
      { key: "bank", label: "Bank and branch", type: "textarea", sample: "The Branch Manager\nBank of Baroda, Ashram Road Branch\nAhmedabad - 380009" },
      dateField("2027-01-10"),
      { key: "name", label: "Account holder name", sample: "Mehul Shah", half: true },
      { key: "account", label: "Account number", sample: "23450100012345", half: true },
      { key: "leaves", label: "Number of leaves (optional)", sample: "25", half: true },
      { key: "delivery", label: "Collect from branch or by post?", sample: "I will collect it from the branch.", half: true },
      { key: "phone", label: "Your phone", sample: "+91 99090 77777", half: true },
    ],
    guide: {
      what: "A cheque book request letter asks the bank to issue a new cheque book for your account.",
      when: ["Your cheque book is finished", "You need a cheque book for the first time", "You cannot request it through internet or mobile banking"],
      tips: ["Write your account number clearly.", "Sign the letter as per your bank signature.", "Cheque books can often be requested through the bank's app or a branch kiosk too."],
    },
    build: (v) => ({
      blocks: letter({
        to: lines(g(v, "bank")),
        date: date(v, "date"),
        subject: "Request for issue of cheque book - Account No. " + or(v, "account", 12),
        paras: ["I, " + or(v, "name", 18) + ", hold account number " + or(v, "account", 12) + " at your branch. I request you to kindly issue me a new cheque book" + (g(v, "leaves") ? " of " + g(v, "leaves") + " leaves" : "") + " for the above account."],
        close: (g(v, "delivery") ? cap(g(v, "delivery")).replace(/\.?$/, ".") + " " : "") + "Kindly do the needful.",
        name: "(" + or(v, "name", 14) + ")",
        after: ["Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "bank-atm-card-block-letter",
    name: "ATM / debit card block letter",
    h1: "ATM / Debit Card Block Request Letter Format",
    title: "ATM Card Block Letter to Bank — Lost Debit Card Format PDF | PrintHub",
    description: "Write a letter to block a lost or stolen ATM/debit card and request a replacement. Live A4 preview and free PDF download.",
    category: "Bank & applications",
    summary: "Asks the bank to block a lost or stolen ATM/debit card.",
    keywords: ["bank", "atm", "debit card", "block card", "lost card", "card lost"],
    fields: [
      { key: "bank", label: "Bank and branch", type: "textarea", sample: "The Branch Manager\nUnion Bank of India, MG Road Branch\nKochi - 682011" },
      dateField("2027-01-11"),
      { key: "name", label: "Account holder name", sample: "Anitha Thomas", half: true },
      { key: "account", label: "Account number", sample: "520101000456789", half: true },
      { key: "card", label: "Card number (last 4 digits)", sample: "4321", half: true },
      { key: "when", label: "When it was lost / stolen", sample: "on 10 January 2027", half: true },
      { key: "replace", label: "Request replacement card?", sample: "yes", placeholder: "yes / no", half: true },
      { key: "phone", label: "Your phone", sample: "+91 94470 88888", half: true },
    ],
    guide: {
      what: "An ATM card block letter asks the bank to block a debit/ATM card that is lost, stolen or misused, so that nobody else can use it.",
      when: ["Your ATM or debit card is lost or stolen", "You notice a transaction you did not make"],
      tips: ["Block the card immediately through the bank's helpline, SMS or app, then give this letter if the bank asks.", "Write only the last 4 digits of the card.", "Ask for a replacement card if needed."],
    },
    build: (v) => ({
      blocks: letter({
        to: lines(g(v, "bank")),
        date: date(v, "date"),
        subject: "Request to block ATM/debit card - Account No. " + or(v, "account", 12),
        paras: ["I, " + or(v, "name", 18) + ", hold account number " + or(v, "account", 12) + " at your branch. My ATM/debit card ending with " + or(v, "card", 4) + " was lost/stolen " + or(v, "when", 12) + "."],
        close: "I request you to kindly block the above card immediately to prevent any misuse." + (/^y/i.test(g(v, "replace", "yes")) ? " I also request you to issue a replacement card." : ""),
        name: "(" + or(v, "name", 14) + ")",
        after: ["Account No. " + or(v, "account", 10), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },

  // ---------------- RTI ----------------
  {
    slug: "rti-application-central",
    name: "RTI application (Central Government)",
    h1: "RTI Application Format for Central Government Offices",
    title: "RTI Application Format — Central Government RTI Letter with Fee & BPL Note | PrintHub",
    description: "Write an RTI application to a Central Government public authority, with the Rs. 10 fee and BPL exemption note. Live A4 preview and free PDF download.",
    category: "Passport & government",
    summary: "Application under the RTI Act, 2005 to a Central Public Information Officer.",
    keywords: ["rti", "right to information", "suchna", "rti application", "cpio", "information"],
    source: { label: "RTI Rules, 2012 (DoPT), rules 3 and 5: Rs. 10 fee and BPL exemption; no application format is prescribed, so this is a plain-paper letter", url: "https://www.niti.gov.in/sites/default/files/2025-07/RTI%20Rules%20Final%20PDF.pdf" },
    fields: [
      { key: "cpio", label: "Public Information Officer / office", type: "textarea", sample: "The Central Public Information Officer\nOffice of the Regional Passport Officer\nBengaluru" },
      { key: "name", label: "Name of the applicant", sample: "Suresh Babu" },
      { key: "address", label: "Address", type: "textarea", sample: "No. 18, 2nd Main, Vijayanagar, Bengaluru - 560040" },
      { key: "dept", label: "Concerned department", sample: "Regional Passport Office, Bengaluru" },
      { key: "info", label: "Information required", type: "lines", sample: "Current status of my passport application, file no. BN-1234567890.\nDate on which police verification was completed.\nName and designation of the officer currently handling the file.", hint: "One point per line" },
      { key: "period", label: "Period for which information is asked", sample: "October 2026 to January 2027", half: true },
      { key: "bpl", label: "Below Poverty Line (BPL)?", sample: "no", placeholder: "no / yes", half: true },
      { key: "fee", label: "Fee paid by", sample: "Indian Postal Order No. 12F 345678", placeholder: "IPO / court fee stamp / DD / cash receipt" },
      { key: "phone", label: "Phone", sample: "+91 98860 99999", half: true },
      { key: "email", label: "Email (optional)", sample: "suresh.babu@example.com", half: true },
      placeField("Bengaluru"),
      dateField("2027-01-12"),
    ],
    guide: {
      what: "An RTI application is a written request under the Right to Information Act, 2005 asking a public authority for information. For Central Government offices it is addressed to the Central Public Information Officer (CPIO).",
      when: ["Checking the status of an application, pension, passport or complaint", "Asking for copies of records, rules or reports held by a government office", "Finding out reasons for a delay or decision"],
      tips: ["The Central RTI application fee is Rs. 10 under the RTI Rules, 2012. People below the poverty line do not pay the fee, but attach a copy of the BPL proof.", "State governments have their own RTI rules and fees.", "Ask for specific information and mention the time period.", "You can also file online at rtionline.gov.in for Central Government offices."],
    },
    build: (v) => {
      const bpl = /^y/i.test(g(v, "bpl", "no"));
      const info = lines(g(v, "info"));
      const blocks: Block[] = [
        { t: "h1", text: "Application under the Right to Information Act, 2005", size: 14 },
        { t: "space", h: 8 },
        p("To,", { align: "left", gap: 1 }),
        ...(lines(g(v, "cpio")).length ? lines(g(v, "cpio")) : [blank(26)]).map((l) => p(l, { align: "left", gap: 1 })),
        { t: "space", h: 10 },
        { t: "kv", rows: [
          ["1. Name of the Applicant", or(v, "name", 20)],
          ["2. Address", addr(v, "address")],
        ], labelWidth: 200 },
        p("3. Particulars of information", { align: "left", gap: 3 }),
        { t: "kv", rows: [["(a) Concerned department", or(v, "dept", 20)]], labelWidth: 200 },
        p("(b) Particulars of information required:", { align: "left", indent: 14, gap: 3 }),
      ];
      (info.length ? info : [blank(50)]).forEach((s, i) => blocks.push(p("(" + String.fromCharCode(105 + i) + ") " + s, { align: "left", indent: 36, gap: 2 })));
      blocks.push(
        { t: "space", h: 4 },
        { t: "kv", rows: [["Period for which information asked for", or(v, "period", 16)]], labelWidth: 260 },
        p("4. I state that the information sought does not fall within the restrictions contained in the Right to Information Act, 2005 and to the best of my knowledge it pertains to your office.", { gap: 6 }),
        p(bpl
          ? "5. I belong to the Below Poverty Line (BPL) category and am exempt from payment of the application fee. A copy of my BPL certificate / proof is enclosed."
          : "5. The application fee of Rs. 10/- is paid by " + or(v, "fee", 24) + ".", { gap: 8 }),
        { t: "sign", left: ["Place: " + or(v, "place", 10), "Date: " + date(v, "date")], right: ["Signature of Applicant", g(v, "email") ? "E-mail: " + g(v, "email") : "", g(v, "phone") ? "Tel. No.: " + g(v, "phone") : ""].filter(Boolean), gap: 30 },
      );
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // ---------------- School / college ----------------
  {
    slug: "bonafide-certificate-request",
    name: "Bonafide certificate request",
    h1: "Bonafide Certificate Request Letter Format",
    title: "Bonafide Certificate Request Letter — School / College Format PDF | PrintHub",
    description: "Write a letter to your school or college asking for a bonafide certificate. Live A4 preview and free PDF download.",
    category: "School & college",
    summary: "Asks the school or college to issue a bonafide (study) certificate.",
    keywords: ["bonafide", "school", "college", "certificate", "study certificate", "application"],
    fields: [
      { key: "to", label: "Addressed to", sample: "The Principal", half: true },
      { key: "school", label: "School / college name and city", sample: "St. Xavier's College, Mumbai", half: true },
      dateField("2027-01-06"),
      { key: "name", label: "Student's name", sample: "Riya Mehta", half: true },
      { key: "cls", label: "Class / course and year", sample: "B.Com, Second Year", half: true },
      { key: "roll", label: "Roll / admission no. (optional)", sample: "BCOM-2025-118", half: true },
      { key: "purpose", label: "Purpose", sample: "applying for a student bus pass", half: true },
      { key: "parent", label: "Parent's name (optional)", sample: "Ketan Mehta", half: true },
    ],
    guide: {
      what: "A bonafide certificate is a letter from a school or college confirming that a student is studying there. Students usually request it in writing.",
      when: ["Applying for a bus or train concession pass", "Opening a bank account or applying for a scholarship", "Passport, visa or exam applications"],
      tips: ["Mention the class, course and roll number.", "State why you need the certificate.", "Ask how many days the office takes to issue it."],
    },
    build: (v) => ({
      blocks: letter({
        to: [or(v, "to", 14), or(v, "school", 22)],
        date: date(v, "date"),
        subject: "Request for issue of Bonafide Certificate",
        paras: ["I, " + or(v, "name", 18) + ", am a student of " + or(v, "cls", 12) + (g(v, "roll") ? " (Roll / Admission No. " + g(v, "roll") + ")" : "") + " in your institution. I require a bonafide certificate for the purpose of " + or(v, "purpose", 20) + "."],
        close: "I request you to kindly issue the bonafide certificate at the earliest.",
        name: "(" + or(v, "name", 14) + ")",
        after: [g(v, "cls"), g(v, "parent") ? "Parent: " + g(v, "parent") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "transfer-certificate-request",
    name: "Transfer certificate (TC) request",
    h1: "Transfer Certificate (TC) Request Letter Format",
    title: "TC Request Letter Format — School / College Transfer Certificate PDF | PrintHub",
    description: "Write a letter requesting a transfer certificate from a school or college, with the reason. Live A4 preview and free PDF download.",
    category: "School & college",
    summary: "Asks the school or college to issue a transfer certificate.",
    keywords: ["tc", "transfer certificate", "school leaving", "school", "college"],
    fields: [
      { key: "to", label: "Addressed to", sample: "The Principal", half: true },
      { key: "school", label: "School / college name and city", sample: "Kendriya Vidyalaya No. 1, Bhopal", half: true },
      dateField("2027-01-07"),
      { key: "student", label: "Student's name", sample: "Kunal Sahu", half: true },
      { key: "cls", label: "Class and section", sample: "Class 9-A", half: true },
      { key: "parent", label: "Parent / guardian name", sample: "Dinesh Sahu", half: true },
      { key: "relation", label: "Relation", sample: "Father", half: true },
      { key: "reason", label: "Reason for transfer", sample: "my family is moving to Indore due to my job transfer" },
      { key: "dues", label: "Fee statement (optional)", sample: "All fees up to date have been paid." },
    ],
    guide: {
      what: "A transfer certificate (TC) request is a letter from a parent or student asking the school or college to issue the TC, which is needed to join another institution.",
      when: ["Moving to another city or school", "After completing a class or course and joining another institution"],
      tips: ["Mention the reason for leaving.", "Clear pending fees and return library books before applying.", "Check the name and date of birth on the TC when you receive it."],
    },
    build: (v) => ({
      blocks: letter({
        to: [or(v, "to", 14), or(v, "school", 22)],
        date: date(v, "date"),
        subject: "Request for issue of Transfer Certificate",
        paras: ["I am the " + (g(v, "relation") || "parent").toLowerCase() + " of " + or(v, "student", 16) + ", a student of " + or(v, "cls", 8) + " in your school/college. As " + or(v, "reason", 30) + ", I request you to kindly issue the Transfer Certificate of my ward." + (g(v, "dues") ? " " + cap(g(v, "dues")).replace(/\.?$/, ".") : "")],
        close: "Thanking you,",
        name: "(" + or(v, "parent", 14) + ")",
        after: [g(v, "relation") ? g(v, "relation") + " of " + (g(v, "student") || "the student") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "character-certificate-request",
    name: "Character certificate request",
    h1: "Character Certificate Request Letter Format",
    title: "Character Certificate Request Letter — School / College Format PDF | PrintHub",
    description: "Write a letter requesting a character certificate from your school, college or employer. Live A4 preview and free PDF download.",
    category: "School & college",
    summary: "Asks a school, college or employer to issue a character certificate.",
    keywords: ["character certificate", "conduct certificate", "school", "college", "application"],
    fields: [
      { key: "to", label: "Addressed to", sample: "The Principal", half: true },
      { key: "school", label: "Institution / organisation", sample: "Government Degree College, Warangal", half: true },
      dateField("2027-01-08"),
      { key: "name", label: "Your name", sample: "Sravani Reddy", half: true },
      { key: "cls", label: "Class / course / designation", sample: "B.Sc., Final Year", half: true },
      { key: "period", label: "Period of study / work (optional)", sample: "2023 to 2026", half: true },
      { key: "purpose", label: "Purpose", sample: "applying for a government job", half: true },
    ],
    guide: {
      what: "A character certificate confirms that a student's or employee's conduct was good. It is issued by a school, college or employer on request.",
      when: ["Job applications and document verification", "Admission to another institution", "Passport or police verification in some cases"],
      tips: ["Mention your course or designation and the period.", "State the purpose of the certificate."],
    },
    build: (v) => ({
      blocks: letter({
        to: [or(v, "to", 14), or(v, "school", 22)],
        date: date(v, "date"),
        subject: "Request for issue of Character Certificate",
        paras: ["I, " + or(v, "name", 18) + ", was/am a student/employee of " + or(v, "cls", 12) + " in your institution" + (g(v, "period") ? " during " + g(v, "period") : "") + ". I require a character certificate for the purpose of " + or(v, "purpose", 20) + "."],
        close: "I request you to kindly issue the character certificate at the earliest.",
        name: "(" + or(v, "name", 14) + ")",
        after: [g(v, "cls")].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
  {
    slug: "fee-concession-request",
    name: "Fee concession request",
    h1: "Fee Concession Request Letter Format",
    title: "Fee Concession Letter Format — School / College Fee Request PDF | PrintHub",
    description: "Write a polite letter to the school or college principal requesting a fee concession or instalments. Live A4 preview and free PDF download.",
    category: "School & college",
    summary: "Requests a reduction in fees or permission to pay in instalments.",
    keywords: ["fee concession", "fee", "school", "college", "fees kam", "instalment"],
    fields: [
      { key: "to", label: "Addressed to", sample: "The Principal", half: true },
      { key: "school", label: "School / college name and city", sample: "Delhi Public School, Ranchi", half: true },
      dateField("2027-01-09"),
      { key: "student", label: "Student's name", sample: "Ankit Oraon", half: true },
      { key: "cls", label: "Class / course", sample: "Class 10-B", half: true },
      { key: "parent", label: "Parent / guardian name", sample: "Birsa Oraon", half: true },
      { key: "relation", label: "Relation", sample: "Father", half: true },
      { key: "reason", label: "Reason", type: "textarea", sample: "I am the only earning member of my family and recently lost my job, so I am finding it difficult to pay the full fee at one time" },
      { key: "request", label: "What you request", sample: "a fee concession, or permission to pay the fee in three monthly instalments" },
    ],
    guide: {
      what: "A fee concession letter is a request from a parent or student to the school or college for a reduction in fees, or for time to pay in instalments.",
      when: ["The family faces financial difficulty", "A parent has lost a job or there is a medical emergency", "Asking to pay fees in instalments"],
      tips: ["Explain the reason honestly and briefly.", "Mention if the student has good attendance or results.", "Attach income proof if the school asks for it."],
    },
    build: (v) => ({
      blocks: letter({
        to: [or(v, "to", 14), or(v, "school", 22)],
        date: date(v, "date"),
        subject: "Request for fee concession for " + or(v, "student", 14),
        paras: [
          "I am the " + (g(v, "relation") || "parent").toLowerCase() + " of " + or(v, "student", 16) + ", studying in " + or(v, "cls", 8) + " in your institution.",
          (g(v, "reason") ? cap(g(v, "reason")).replace(/\.?$/, ".") : "Due to financial difficulties, I am unable to pay the full fee at present."),
          "I therefore request you to kindly grant " + (g(v, "request") || "a fee concession") + " for my ward.",
        ],
        close: "I shall be grateful for your kind consideration.",
        name: "(" + or(v, "parent", 14) + ")",
        after: [g(v, "relation") ? g(v, "relation") + " of " + (g(v, "student") || "the student") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },

  // ---------------- Utilities & civic ----------------
  {
    slug: "electricity-connection-name-transfer",
    name: "Electricity / water connection or name transfer request",
    h1: "Electricity or Water Connection and Name Transfer Request Format",
    title: "Electricity / Water Connection & Name Transfer Request Letter PDF | PrintHub",
    description: "Write a request for a new electricity or water connection, or to transfer a connection to a new owner's name. Live A4 preview and free PDF.",
    category: "Bank & applications",
    summary: "Requests a new connection or transfer of an existing connection to another name.",
    keywords: ["electricity", "water", "bijli", "connection", "name transfer", "meter", "new connection"],
    fields: [
      { key: "utility", label: "Electricity or water?", sample: "electricity", placeholder: "electricity / water", half: true },
      { key: "type", label: "New connection or name transfer?", sample: "name transfer", placeholder: "new connection / name transfer", half: true },
      { key: "office", label: "Office / department", type: "textarea", sample: "The Executive Engineer\nElectricity Distribution Division\nJaipur" },
      dateField("2027-01-10"),
      { key: "name", label: "Applicant's name", sample: "Vikas Agarwal", half: true },
      { key: "consumer", label: "Consumer / account no. (for transfer)", sample: "210123456789", half: true },
      { key: "prevOwner", label: "Present name on connection (for transfer)", sample: "Late Gopal Agarwal" },
      { key: "address", label: "Premises address", type: "textarea", sample: "Plot 22, Malviya Nagar, Jaipur, Rajasthan - 302017" },
      { key: "reason", label: "Reason (optional)", sample: "the property has been transferred to my name after the death of my father" },
      { key: "docs", label: "Documents enclosed", type: "lines", sample: "Copy of ID proof\nCopy of property papers / sale deed\nLatest paid bill" },
      { key: "phone", label: "Your phone", sample: "+91 94140 12121", half: true },
    ],
    guide: {
      what: "This request letter asks the electricity or water department for a new connection, or to change the name on an existing connection, for example after buying a house.",
      when: ["Moving into a new house that needs a connection", "Buying or inheriting a property and transferring the meter to your name", "Correcting the name on a bill"],
      tips: ["Most departments have an online application or a prescribed form; use it if required.", "Attach ID proof, ownership or rent proof and the latest bill.", "Clear pending dues before a name transfer."],
    },
    build: (v) => {
      const util = (g(v, "utility") || "electricity").toLowerCase();
      const transfer = /transfer/i.test(g(v, "type", "name transfer"));
      return {
        blocks: letter({
          to: lines(g(v, "office")),
          date: date(v, "date"),
          subject: transfer ? "Request for transfer of " + util + " connection to my name" + (g(v, "consumer") ? " - Consumer No. " + g(v, "consumer") : "") : "Request for a new " + util + " connection",
          paras: transfer
            ? [
                "The " + util + " connection" + (g(v, "consumer") ? " bearing Consumer No. " + g(v, "consumer") : "") + " at " + addr(v, "address") + " is at present in the name of " + or(v, "prevOwner", 16) + ".",
                "I, " + or(v, "name", 16) + ", request you to kindly transfer the above connection to my name" + (g(v, "reason") ? ", as " + g(v, "reason").replace(/\.$/, "") : "") + ".",
              ]
            : ["I, " + or(v, "name", 16) + ", request you to kindly provide a new " + util + " connection at my premises: " + addr(v, "address") + "." + (g(v, "reason") ? " " + cap(g(v, "reason")).replace(/\.?$/, ".") : "")],
          bullets: lines(g(v, "docs")),
          close: (lines(g(v, "docs")).length ? "I am enclosing copies of the required documents. " : "") + "I am ready to complete the required formalities and pay the prescribed charges. Kindly do the needful.",
          name: "(" + or(v, "name", 14) + ")",
          after: [g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
        }),
        font: "serif",
        margin: 64,
      };
    },
  },
  {
    slug: "municipal-complaint-letter",
    name: "Complaint letter to municipal office",
    h1: "Complaint Letter Format to a Municipal Office",
    title: "Municipal Complaint Letter Format — Garbage, Water, Road, Street Light PDF | PrintHub",
    description: "Write a complaint letter to the municipal corporation or panchayat about garbage, drainage, roads, water or street lights. Live A4 preview and free PDF.",
    category: "Letters",
    summary: "A general complaint to the municipal corporation, council or panchayat.",
    keywords: ["complaint", "municipal", "nagar nigam", "shikayat", "garbage", "drainage", "street light", "road", "panchayat"],
    fields: [
      { key: "office", label: "Office", type: "textarea", sample: "The Commissioner\nMunicipal Corporation\nIndore, Madhya Pradesh" },
      dateField("2027-01-11"),
      { key: "name", label: "Your name", sample: "Residents Welfare Association, Scheme 54", },
      { key: "address", label: "Your address", type: "textarea", sample: "Scheme 54, Vijay Nagar, Indore - 452010" },
      { key: "issue", label: "Subject / issue", sample: "irregular garbage collection in Scheme 54" },
      { key: "details", label: "Details of the problem", type: "textarea", sample: "Garbage has not been collected from our colony for the last ten days. Waste is piling up near the park and causing a bad smell and health risk to children and elderly residents." },
      { key: "location", label: "Location of the problem", sample: "Near Community Park, Scheme 54, Indore" },
      { key: "request", label: "Action requested", sample: "arrange regular garbage collection and clear the waste lying near the park" },
      { key: "phone", label: "Your phone", sample: "+91 98260 13131", half: true },
    ],
    guide: {
      what: "A municipal complaint letter informs the municipal corporation, council or panchayat about a local problem and asks for action.",
      when: ["Garbage is not collected", "Drains are blocked or overflowing", "Roads are damaged or street lights are not working", "Water supply problems"],
      tips: ["Describe the problem, location and how long it has continued.", "Attach photos if possible.", "Many cities have online complaint portals or apps; note the complaint number.", "Keep a stamped copy of the letter."],
    },
    build: (v) => ({
      blocks: letter({
        from: [or(v, "name", 18), ...lines(g(v, "address"))].filter(Boolean),
        to: lines(g(v, "office")),
        date: date(v, "date"),
        subject: "Complaint regarding " + or(v, "issue", 24),
        paras: [
          "I/We would like to bring to your kind notice the following problem:",
          g(v, "details") || blank(60),
          "Location: " + or(v, "location", 24),
        ],
        close: "I/We request you to kindly " + (g(v, "request") || "look into the matter and take necessary action") + " at the earliest.",
        name: "(" + or(v, "name", 14) + ")",
        after: [g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter(Boolean),
      }),
      font: "serif",
      margin: 64,
    }),
  },
];
