import type { Block, DocSpec, Run } from "./pdf";

export type FieldType = "text" | "textarea" | "date" | "lines" | "rows" | "check";
export type Field = {
  key: string;
  label: string;
  type?: FieldType;
  placeholder?: string;
  sample: string;
  hint?: string;
  cols?: string[]; // rows: column headings, cells separated by "|"
  half?: boolean;
  /** Render as a drop-down with these choices. */
  options?: string[];
};
export type Category = "Jobs & career" | "Letters" | "Personal & family" | "Legal & property" | "Money & billing" | "Passport & government" | "Affidavits" | "Bank & applications" | "School & college" | "Police complaints";
export type Values = Record<string, string>;
export type Template = {
  slug: string;
  name: string;
  h1: string;
  title: string; // <title>
  description: string; // meta description
  category: Category;
  summary: string;
  keywords: string[];
  legal?: boolean;
  /** Show the stamp paper note. */
  stamp?: boolean;
  /** Official format source, shown in the guide. */
  source?: { label: string; url: string };
  /** Official page with related rules (not a prescribed format), shown in the guide. */
  reference?: { label: string; url: string };
  /** Extra search terms, including romanized Hindi. */
  aliases?: string[];
  fields: Field[];
  guide: { what: string; when: string[]; tips: string[] };
  build: (v: Values) => DocSpec;
};

export const LEGAL_NOTE = "Sample format only. Stamp paper, notary and registration rules differ by state. Check with an advocate.";

export const CATEGORIES: Category[] = ["Passport & government", "Affidavits", "Bank & applications", "School & college", "Police complaints", "Jobs & career", "Letters", "Personal & family", "Legal & property", "Money & billing"];

// ---------- helpers ----------
const g = (v: Values, k: string, fallback = "") => (v[k] ?? "").trim() || fallback;
const blank = (n = 14) => "_".repeat(n);
const or = (v: Values, k: string, n = 14) => g(v, k) || blank(n);

export function fmtDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return s.trim();
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return Number(m[3]) + " " + months[Number(m[2]) - 1] + " " + m[1];
}
const date = (v: Values, k: string, n = 14) => (g(v, k) ? fmtDate(g(v, k)) : blank(n));

export function parseRows(s: string, cols: number): string[][] {
  return s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const cells = l.split("|").map((c) => c.trim());
      while (cells.length < cols) cells.push("");
      return cells.slice(0, cols);
    });
}
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function two(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
}
function three(n: number): string {
  return (n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") + (n % 100 ? two(n % 100) : "");
}
/** Indian numbering: 125000 -> "One Lakh Twenty Five Thousand". */
export function rupeesInWords(input: string): string {
  const clean = input.replace(/[^0-9.]/g, "");
  if (!clean) return "";
  let n = Math.floor(Number(clean));
  if (!Number.isFinite(n)) return "";
  if (n === 0) return "Zero Rupees Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push((crore > 99 ? rupeesInWords(String(crore)).replace(" Rupees Only", "") : three(crore)) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (thousand) parts.push(two(thousand) + " Thousand");
  if (n) parts.push(three(n));
  return parts.join(" ") + " Rupees Only";
}
export function money(s: string): string {
  const clean = s.replace(/[^0-9.]/g, "");
  if (!clean) return "";
  const n = Number(clean);
  if (!Number.isFinite(n)) return s;
  return "Rs. " + n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
const num = (s: string) => Number(s.replace(/[^0-9.]/g, "")) || 0;
const fmtNum = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const p = (text: string, extra: Partial<Extract<Block, { t: "p" }>> = {}): Block => ({ t: "p", runs: [{ text }], ...extra });
const pr = (runs: Run[], extra: Partial<Extract<Block, { t: "p" }>> = {}): Block => ({ t: "p", runs, ...extra });

const dateField = (sample: string, label = "Date"): Field => ({ key: "date", label, type: "date", sample, half: true });
const placeField = (sample: string): Field => ({ key: "place", label: "Place", sample, half: true });

// ---------- templates ----------
export const TEMPLATES: Template[] = [
  // 1. Fresher resume
  {
    slug: "resume-fresher",
    name: "Resume for freshers",
    h1: "Free Resume Format for Freshers",
    title: "Resume Format for Freshers — Free Template, PDF Download | PrintHub",
    description: "Make a clean one-page fresher resume online. Fill in your education, skills and projects, see a live A4 preview and download a free PDF to print.",
    category: "Jobs & career",
    summary: "A simple, ATS-friendly one-page resume for students and first-time job seekers.",
    keywords: ["resume", "cv", "fresher", "student", "first job", "biodata job"],
    fields: [
      { key: "name", label: "Full name", sample: "Ananya Reddy" },
      { key: "role", label: "Headline (optional)", sample: "B.Tech Graduate | Aspiring Software Developer", placeholder: "e.g. B.Com Graduate" },
      { key: "phone", label: "Phone", sample: "+91 98765 43210", half: true },
      { key: "email", label: "Email", sample: "ananya.reddy@example.com", half: true },
      { key: "city", label: "City", sample: "Hyderabad, Telangana", half: true },
      { key: "link", label: "LinkedIn / portfolio (optional)", sample: "linkedin.com/in/ananyareddy", half: true },
      { key: "objective", label: "Career objective", type: "textarea", sample: "Motivated computer science graduate looking for an entry-level software role where I can use my Java and Python skills, learn from experienced engineers and grow with the team." },
      { key: "education", label: "Education", type: "rows", cols: ["Course", "School / College", "Year", "Score"], sample: "B.Tech, Computer Science | JNTU Hyderabad | 2026 | 8.2 CGPA\nIntermediate (MPC) | Sri Chaitanya Junior College | 2022 | 94%\nSSC | Kendriya Vidyalaya | 2020 | 9.6 CGPA", hint: "One row per line. Separate columns with |" },
      { key: "skills", label: "Skills", type: "lines", sample: "Java, Python, HTML, CSS and JavaScript basics\nMySQL databases\nMS Office and Google Workspace\nGood communication in English, Telugu and Hindi", hint: "One skill per line" },
      { key: "projects", label: "Projects / internships", type: "lines", sample: "Library Management System (Java, MySQL) - built a desktop app to issue and return books with due-date reminders.\nCollege fest website (HTML, CSS) - designed the event schedule and registration pages.\nSummer internship at a local software firm - tested web forms and logged bugs.", hint: "One per line" },
      { key: "certs", label: "Certifications (optional)", type: "lines", sample: "Python for Everybody - Coursera, 2025\nTally Prime with GST - local computer institute, 2025" },
      { key: "extra", label: "Activities & achievements (optional)", type: "lines", sample: "Volunteer coordinator for the college tech fest, 2025\nSecond prize in inter-college coding contest, 2024" },
      { key: "languages", label: "Languages known (optional)", sample: "English, Hindi, Telugu" },
      { key: "declaration", label: "Add declaration line", type: "check", sample: "yes", half: true },
    ],
    guide: {
      what: "A fresher resume is a one-page summary of your education, skills, projects and achievements. Because you may not have work experience yet, it shows employers what you have learned and what you can do.",
      when: ["Campus placements and off-campus job drives", "Internship and trainee applications", "Walk-in interviews at companies, banks and shops", "Applying for government or private entrance tests that ask for a CV"],
      tips: ["Keep it to one page, in a single column with standard headings, so online job portals and applicant tracking systems (ATS) can read it.", "Save or upload the PDF itself rather than a photo or scan of it.", "Put your newest qualification first in the education table.", "Mention projects and internships with the tools you used.", "Check your phone number and email twice before printing.", "Carry 3–4 printed copies to interviews."],
    },
    build: (v) => {
      const contact = [g(v, "phone"), g(v, "email"), g(v, "city"), g(v, "link")].filter(Boolean).join("  |  ");
      const blocks: Block[] = [
        { t: "h1", text: or(v, "name", 20), font: "sans", size: 22, color: "#111827" },
      ];
      if (g(v, "role")) blocks.push({ t: "sub", text: g(v, "role"), size: 11.5 });
      if (contact) blocks.push({ t: "sub", text: contact, size: 9.5 });
      blocks.push({ t: "rule", color: "#374151", weight: 1 });
      const sec = (title: string, body: Block[]) => { blocks.push({ t: "h2", text: title, style: "underline", color: "#111827" }, ...body); };
      if (g(v, "objective")) sec("Career Objective", [p(g(v, "objective"), { align: "left" })]);
      const edu = parseRows(g(v, "education"), 4);
      if (edu.length) sec("Education", [{ t: "table", head: ["Course", "School / College", "Year", "Score"], rows: edu, widths: [3, 4.5, 1.3, 1.8], align: ["left", "left", "center", "center"] }]);
      const sk = lines(g(v, "skills"));
      if (sk.length) sec("Skills", [{ t: "ul", items: sk }]);
      const pj = lines(g(v, "projects"));
      if (pj.length) sec("Projects & Internships", [{ t: "ul", items: pj }]);
      const ce = lines(g(v, "certs"));
      if (ce.length) sec("Certifications", [{ t: "ul", items: ce }]);
      const ex = lines(g(v, "extra"));
      if (ex.length) sec("Activities & Achievements", [{ t: "ul", items: ex }]);
      if (g(v, "languages")) sec("Languages", [p(g(v, "languages"), { align: "left" })]);
      if (/^y/i.test(g(v, "declaration", "yes"))) {
        blocks.push({ t: "space", h: 2 }, p("Declaration: The above information is true to the best of my knowledge.  Place: " + (g(v, "city").split(",")[0] || blank(10)) + "   (" + or(v, "name", 16) + ")", { align: "left", size: 10 }));
        
      }
      return { blocks, font: "sans", margin: 48 };
    },
  },

  // 2. Experienced resume
  {
    slug: "resume-experienced",
    name: "Resume for experienced professionals",
    h1: "Free Resume Format for Experienced Professionals",
    title: "Resume Format for Experienced Candidates — Free PDF Template | PrintHub",
    description: "Create a professional resume for experienced candidates. Add your work history, skills and education, preview it on A4 and download a free PDF.",
    category: "Jobs & career",
    summary: "An ATS-friendly, single-column resume that puts your work experience first.",
    keywords: ["resume", "cv", "experienced", "professional", "work experience", "job change"],
    fields: [
      { key: "name", label: "Full name", sample: "Rahul Sharma" },
      { key: "role", label: "Current job title", sample: "Senior Accountant" },
      { key: "phone", label: "Phone", sample: "+91 91234 56780", half: true },
      { key: "email", label: "Email", sample: "rahul.sharma@example.com", half: true },
      { key: "city", label: "City", sample: "Pune, Maharashtra", half: true },
      { key: "link", label: "LinkedIn (optional)", sample: "linkedin.com/in/rahulsharma", half: true },
      { key: "summary", label: "Professional summary", type: "textarea", sample: "Detail-oriented accountant with 6 years of experience in bookkeeping, GST returns, bank reconciliation and monthly closing for trading and service businesses. Known for accurate records and on-time filings." },
      { key: "experience", label: "Work experience", type: "rows", cols: ["Job title", "Company, City", "Period", "Key work (separate points with ;)"], sample: "Senior Accountant | Mehta Traders Pvt. Ltd., Pune | Apr 2022 - Present | Handled GST returns for 3 branches; Prepared monthly P&L and balance sheet; Managed payments to 80+ vendors\nAccountant | Kulkarni & Associates | Jun 2019 - Mar 2022 | Maintained books in Tally; Filed TDS returns every quarter; Assisted in yearly audits", hint: "One job per line, newest first. Separate columns with |" },
      { key: "skills", label: "Skills", type: "lines", sample: "Tally Prime, GST and TDS filing\nMS Excel (pivot tables, VLOOKUP)\nBank reconciliation and payroll\nTeam coordination" },
      { key: "education", label: "Education", type: "rows", cols: ["Course", "College / University", "Year"], sample: "M.Com | Savitribai Phule Pune University | 2019\nB.Com | Fergusson College, Pune | 2017" },
      { key: "certs", label: "Certifications (optional)", type: "lines", sample: "GST Practitioner course - 2021" },
      { key: "languages", label: "Languages (optional)", sample: "English, Hindi, Marathi" },
    ],
    guide: {
      what: "An experienced resume highlights your work history, responsibilities and results. Recruiters usually spend only a few seconds on each resume, so the most recent and relevant experience should be easy to find.",
      when: ["Changing jobs or applying for a promotion", "Applying through job portals and company websites", "Sending your profile to a recruiter or placement agency"],
      tips: ["Use a single-column layout with standard headings so applicant tracking systems (ATS) can read it, and upload the PDF rather than a scan.", "List jobs from newest to oldest.", "Start each point with an action word such as managed, prepared or improved.", "Add numbers where you can, for example “handled 80+ vendors”.", "Keep it to one or two pages.", "Match your skills to the job description."],
    },
    build: (v) => {
      const contact = [g(v, "phone"), g(v, "email"), g(v, "city"), g(v, "link")].filter(Boolean).join("  |  ");
      const blocks: Block[] = [
        { t: "h1", text: or(v, "name", 18), font: "sans", size: 22, color: "#111827" },
      ];
      if (g(v, "role")) blocks.push({ t: "sub", text: g(v, "role"), size: 11.5 });
      if (contact) blocks.push({ t: "sub", text: contact, size: 9.5 });
      blocks.push({ t: "rule", color: "#374151", weight: 1 });
      const sec = (title: string, body: Block[]) => { blocks.push({ t: "h2", text: title, style: "underline", color: "#111827" }, ...body); };
      if (g(v, "summary")) sec("Professional Summary", [p(g(v, "summary"), { align: "left" })]);
      const sk = lines(g(v, "skills"));
      if (sk.length) sec("Skills", [{ t: "ul", items: sk }]);
      const exp = parseRows(g(v, "experience"), 4);
      if (exp.length) {
        blocks.push({ t: "h2", text: "Work Experience", style: "underline", color: "#111827" });
        for (const [title, company, period, work] of exp) {
          blocks.push(pr([{ text: title, b: true }, { text: period ? "    (" + period + ")" : "" }], { align: "left", gap: 1 }));
          if (company) blocks.push({ t: "p", runs: [{ text: company, i: true }], align: "left", gap: 2 });
          const pts = work.split(";").map((s) => s.trim()).filter(Boolean);
          if (pts.length) blocks.push({ t: "ul", items: pts });
        }
      }
      const edu = parseRows(g(v, "education"), 3);
      if (edu.length) sec("Education", [{ t: "table", head: ["Course", "College / University", "Year"], rows: edu, widths: [3, 5, 1.4], align: ["left", "left", "center"] }]);
      const ce = lines(g(v, "certs"));
      if (ce.length) sec("Certifications", [{ t: "ul", items: ce }]);
      if (g(v, "languages")) sec("Languages", [p(g(v, "languages"), { align: "left" })]);
      return { blocks, font: "sans", margin: 50 };
    },
  },

  // 3. Bio-data for marriage
  {
    slug: "biodata-for-marriage",
    name: "Bio-data for marriage",
    h1: "Free Marriage Bio-data Format",
    title: "Marriage Bio-data Format — Free Biodata Template PDF | PrintHub",
    description: "Create a neat marriage bio-data with personal, family and contact details. Live A4 preview, free PDF download, and easy printing at a PrintHub shop.",
    category: "Personal & family",
    summary: "A traditional bio-data with personal, family and contact details.",
    keywords: ["biodata", "bio data", "marriage", "matrimony", "shaadi"],
    fields: [
      { key: "name", label: "Full name", sample: "Priya Venkatesh" },
      { key: "dob", label: "Date of birth", type: "date", sample: "1998-08-14", half: true },
      { key: "tob", label: "Time of birth (optional)", sample: "06:45 AM", half: true },
      { key: "pob", label: "Place of birth (optional)", sample: "Madurai, Tamil Nadu", half: true },
      { key: "height", label: "Height", sample: "5 ft 4 in (163 cm)", half: true },
      { key: "complexion", label: "Complexion (optional)", sample: "Fair", half: true },
      { key: "marital", label: "Marital status (optional)", sample: "Never married", half: true },
      { key: "religion", label: "Religion", sample: "Hindu", half: true },
      { key: "caste", label: "Caste / community (optional)", sample: "—", half: true },
      { key: "tongue", label: "Mother tongue (optional)", sample: "Tamil", half: true },
      { key: "gotra", label: "Gotra (optional)", sample: "Kashyapa", half: true },
      { key: "rashi", label: "Rashi / nakshatra (optional)", sample: "Simha / Magha", half: true },
      { key: "manglik", label: "Manglik (optional)", sample: "No", half: true },
      { key: "education", label: "Education", sample: "M.Sc. Biotechnology" },
      { key: "occupation", label: "Occupation", sample: "Research Associate, Biotech Lab" },
      { key: "workLocation", label: "Work location (optional)", sample: "Bengaluru" },
      { key: "income", label: "Annual income (optional)", sample: "Rs. 6,00,000" },
      { key: "father", label: "Father's name & occupation", sample: "Venkatesh Iyer, Retired Bank Manager" },
      { key: "mother", label: "Mother's name & occupation", sample: "Lakshmi Venkatesh, Homemaker" },
      { key: "siblings", label: "Brothers / sisters", sample: "One elder brother (married)" },
      { key: "familyType", label: "Family type / values (optional)", sample: "Nuclear family, moderate" },
      { key: "native", label: "Native place", sample: "Madurai, Tamil Nadu" },
      { key: "contact", label: "Contact person & phone", sample: "Venkatesh Iyer, +91 90000 11111" },
      { key: "address", label: "Address", type: "textarea", sample: "12, Lake View Street, K. K. Nagar, Madurai - 625020" },
      { key: "about", label: "About me / hobbies (optional)", type: "textarea", sample: "I enjoy reading, classical music and cooking. Looking for a caring and understanding life partner." },
    ],
    guide: {
      what: "A marriage bio-data is a short profile shared between families who are considering a match. It lists personal details, education, work, family background and contact information on one page.",
      when: ["Sharing a profile with relatives or family friends", "Registering with a matrimony service that asks for a printed bio-data", "Meeting a prospective family for the first time"],
      tips: ["Keep it to one page and use a clear, readable layout.", "Fill only the details your family is comfortable sharing. Horoscope details such as gotra, rashi and manglik are optional.", "Paste a recent passport-size photo in the photo box, or turn the box off.", "Check names and phone numbers carefully."],
    },
    build: (v) => {
      const row = (label: string, key: string, isDate = false): [string, string][] => {
        const val = isDate ? (g(v, key) ? fmtDate(g(v, key)) : "") : g(v, key);
        return val && val !== "—" ? [[label, val]] : [];
      };
      const personal: [string, string][] = [
        ...row("Name", "name"), ...row("Date of birth", "dob", true), ...row("Time of birth", "tob"), ...row("Place of birth", "pob"),
        ...row("Height", "height"), ...row("Complexion", "complexion"), ...row("Marital status", "marital"),
        ...row("Religion", "religion"), ...row("Caste", "caste"), ...row("Mother tongue", "tongue"), ...row("Gotra", "gotra"),
        ...row("Rashi / Nakshatra", "rashi"), ...row("Manglik", "manglik"),
        ...row("Education", "education"), ...row("Occupation", "occupation"), ...row("Work location", "workLocation"), ...row("Annual income", "income"),
      ];
      const family: [string, string][] = [
        ...row("Father", "father"), ...row("Mother", "mother"), ...row("Brothers / Sisters", "siblings"), ...row("Family type", "familyType"), ...row("Native place", "native"),
      ];
      const contact: [string, string][] = [...row("Contact", "contact"), ...row("Address", "address")];
      const about = g(v, "about");
      const blocks: Block[] = [
        { t: "h1", text: "Bio-Data", size: 26, spacing: 3, caps: true, color: "#7c2d12" },
        { t: "rule", color: "#b45309", weight: 1.2 },
        { t: "h1", text: or(v, "name", 20), size: 17 },
        { t: "space", h: 6 },
      ];
      // No empty photo box: a photo is drawn only when one is uploaded (see images.ts).
      if (personal.length) blocks.push({ t: "h2", text: "Personal details", style: "plain", color: "#7c2d12" }, { t: "kv", rows: personal, labelWidth: 160 });
      if (family.length) blocks.push({ t: "h2", text: "Family details", style: "plain", color: "#7c2d12" }, { t: "kv", rows: family, labelWidth: 160 });
      if (contact.length) blocks.push({ t: "h2", text: "Contact details", style: "plain", color: "#7c2d12" }, { t: "kv", rows: contact, labelWidth: 160 });
      if (about) blocks.push({ t: "h2", text: "About me", style: "plain", color: "#7c2d12" }, p(about, { align: "left" }));
      return { blocks, font: "serif", margin: 60 };
    },
  },

  // 4. Leave letter - school
  {
    slug: "leave-letter-school",
    name: "Leave letter for school",
    h1: "Leave Letter Format for School Students",
    title: "Leave Letter for School — Free Student Application Format PDF | PrintHub",
    description: "Write a polite leave application for school in minutes. Fill in the student's details and reason, preview the letter on A4 and download a free PDF.",
    category: "Letters",
    summary: "A polite leave application from a parent or student to the class teacher or principal.",
    keywords: ["leave letter", "school", "student", "application", "sick leave"],
    fields: [
      { key: "to", label: "Addressed to", sample: "The Class Teacher" },
      { key: "school", label: "School name", sample: "Delhi Public School, Sector 12" },
      { key: "schoolCity", label: "School city", sample: "Noida" },
      { key: "student", label: "Student's name", sample: "Aarav Gupta" },
      { key: "cls", label: "Class and section", sample: "Class 7-B", half: true },
      { key: "roll", label: "Roll number (optional)", sample: "18", half: true },
      dateField("2027-01-04"),
      { key: "from", label: "Leave from", type: "date", sample: "2027-01-05", half: true },
      { key: "toDate", label: "Leave to", type: "date", sample: "2027-01-07", half: true },
      { key: "halfDay", label: "Half day only? (yes / no)", sample: "no", placeholder: "no / yes", half: true },
      { key: "reason", label: "Reason", type: "textarea", sample: "he has developed a viral fever and the doctor has advised him to rest for three days" },
      { key: "parent", label: "Parent / guardian name", sample: "Suresh Gupta" },
      { key: "relation", label: "Relation", sample: "Father", half: true },
      { key: "phone", label: "Parent's phone (optional)", sample: "+91 98100 22222", half: true },
    ],
    guide: {
      what: "A school leave letter is a short application asking the class teacher or principal to grant a student leave for one or more days. It gives the dates and the reason for the absence.",
      when: ["A student is sick and cannot attend school", "The family is travelling for a function or festival", "A student has to attend a family emergency", "Informing the school in advance about planned leave"],
      tips: ["Write it in advance when the leave is planned.", "Mention the exact dates and the number of days.", "For sick leave of several days, schools may ask for a doctor's note.", "A parent or guardian usually signs letters for younger students."],
    },
    build: (v) => {
      const half = /^y/i.test(g(v, "halfDay"));
      const days = g(v, "from") && g(v, "toDate") ? Math.round((Date.parse(g(v, "toDate")) - Date.parse(g(v, "from"))) / 86400000) + 1 : 0;
      const blocks: Block[] = [
        p("To,", { align: "left", gap: 1 }),
        p(or(v, "to", 18) + ",", { align: "left", gap: 1 }),
        p(or(v, "school", 24) + ",", { align: "left", gap: 1 }),
        p(or(v, "schoolCity", 12) + ".", { align: "left", gap: 10 }),
        pr([{ text: "Date: ", b: true }, { text: date(v, "date") }], { align: "left", gap: 12 }),
        pr([{ text: "Subject: ", b: true }, { text: half ? "Application for half-day leave" : "Application for leave of absence" }], { align: "left", gap: 12 }),
        p("Respected Sir/Madam,", { align: "left", gap: 8 }),
        p("I am writing to request leave for my ward, " + or(v, "student", 16) + ", a student of " + or(v, "cls", 8) + (g(v, "roll") ? " (Roll No. " + g(v, "roll") + ")" : "") + " in your school. " +
          (g(v, "reason") ? cap(g(v, "reason")) + "." : "Due to " + blank(20) + ".") , { gap: 8 }),
        p("I therefore request you to kindly grant " + (half ? "half-day leave on " + date(v, "from") : "leave from " + date(v, "from") + " to " + date(v, "toDate") + (days > 0 ? " (" + days + (days === 1 ? " day" : " days") + ")" : "")) + ". I will make sure that my ward completes any classwork or homework missed during this period.", { gap: 8 }),
        p("I shall be grateful for your kind consideration.", { align: "left", gap: 8 }),
        p("Thanking you,", { align: "left", gap: 4 }),
        { t: "sign", right: ["Yours faithfully,", "", g(v, "parent") || blank(16), (g(v, "relation") ? "(" + g(v, "relation") + " of " + (g(v, "student") || "the student") + ")" : ""), g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter((s, i) => s || i === 1), gap: 16 },
      ];
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 5. Leave letter - office
  {
    slug: "leave-letter-office",
    name: "Leave letter for office",
    h1: "Leave Application Format for Office Employees",
    title: "Leave Letter for Office — Free Employee Application Format PDF | PrintHub",
    description: "Draft a formal leave application for your office. Add leave dates, reason and contact details, preview it on A4 and download a free PDF to print or send.",
    category: "Letters",
    summary: "A formal leave application from an employee to their manager or HR.",
    keywords: ["leave letter", "office", "employee", "application", "casual leave", "sick leave"],
    fields: [
      { key: "name", label: "Your name", sample: "Kiran Patel" },
      { key: "designation", label: "Designation", sample: "Sales Executive", half: true },
      { key: "empId", label: "Employee ID (optional)", sample: "EMP-2041", half: true },
      { key: "dept", label: "Department (optional)", sample: "Sales", half: true },
      { key: "company", label: "Company name", sample: "Sunrise Retail Pvt. Ltd.", half: true },
      { key: "to", label: "Addressed to", sample: "The Reporting Manager" },
      dateField("2027-01-04"),
      { key: "leaveType", label: "Type of leave", sample: "casual leave", placeholder: "casual / sick / earned / half-day leave", half: true },
      { key: "days", label: "Number of days", sample: "2", half: true },
      { key: "from", label: "Leave from", type: "date", sample: "2027-01-11", half: true },
      { key: "toDate", label: "Leave to", type: "date", sample: "2027-01-12", half: true },
      { key: "reason", label: "Reason", type: "textarea", sample: "I have to attend my sister's wedding in Ahmedabad and help my family with the arrangements" },
      { key: "handover", label: "Work handover (optional)", sample: "My colleague Neha Joshi will handle urgent customer calls while I am away." },
      { key: "phone", label: "Contact number during leave (optional)", sample: "+91 99000 33333" },
      { key: "halfDay", label: "Half day only? (yes / no)", sample: "no", placeholder: "no / yes", half: true },
      { key: "resume", label: "Resume duty on (optional)", type: "date", sample: "2027-01-13", half: true },
    ],
    guide: {
      what: "An office leave letter is a formal request from an employee to a manager or HR department asking for approval to be absent from work on certain dates.",
      when: ["Casual leave for personal work or family functions", "Sick leave", "Planned vacation or earned leave", "Emergency leave that needs to be recorded in writing"],
      tips: ["Apply as early as company policy requires.", "Mention the type of leave and the exact dates.", "Say who will cover your work if that helps.", "Keep a copy or screenshot of the approved leave."],
    },
    build: (v) => {
      const half = /^y/i.test(g(v, "halfDay"));
      const days = half ? "" : g(v, "days");
      const blocks: Block[] = [
        p("To,", { align: "left", gap: 1 }),
        p(or(v, "to", 18) + ",", { align: "left", gap: 1 }),
        p(or(v, "company", 22).replace(/\.$/, "") + ".", { align: "left", gap: 10 }),
        pr([{ text: "Date: ", b: true }, { text: date(v, "date") }], { align: "left", gap: 12 }),
        pr([{ text: "Subject: ", b: true }, { text: "Application for " + (g(v, "leaveType") || "leave") + (days ? " for " + days + (days === "1" ? " day" : " days") : "") }], { align: "left", gap: 12 }),
        p("Respected Sir/Madam,", { align: "left", gap: 8 }),
        p("I, " + or(v, "name", 16) + ", working as " + or(v, "designation", 14) + (g(v, "dept") ? " in the " + g(v, "dept") + " department" : "") + (g(v, "empId") ? " (Employee ID: " + g(v, "empId") + ")" : "") + ", would like to request " + (g(v, "leaveType") || "leave") + (half ? " on " + date(v, "from") + " (half day)" : " from " + date(v, "from") + " to " + date(v, "toDate")) + ".", { gap: 8 }),
        p((g(v, "reason") ? cap(g(v, "reason")) + "." : "The reason for my leave is " + blank(24) + ".") + (g(v, "handover") ? " " + cap(g(v, "handover")).replace(/\.?$/, ".") : ""), { gap: 8 }),
        p("I kindly request you to approve my leave for the above " + (half ? "half day" : "dates") + "." + (g(v, "resume") && !half ? " I will resume duty on " + fmtDate(g(v, "resume")) + "." : "") + (g(v, "phone") ? " I can be reached on " + g(v, "phone") + " for anything urgent." : ""), { gap: 8 }),
        p("Thanking you,", { align: "left", gap: 4 }),
        { t: "sign", left: [], right: ["Yours sincerely,", "", or(v, "name", 16), g(v, "designation")].filter((s, i) => s || i === 1), gap: 16 },
      ];
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 6. Rent agreement
  {
    slug: "rent-agreement-11-months",
    name: "Rent agreement (residential, 11 months)",
    h1: "Residential Rent Agreement Format (11 Months)",
    title: "Rent Agreement Format for 11 Months — Free Residential Sample PDF | PrintHub",
    description: "Fill a sample 11-month residential rent agreement with landlord, tenant, rent and deposit details. Live A4 preview and free PDF download.",
    category: "Legal & property",
    summary: "A sample 11-month residential lease with rent, deposit and common terms.",
    keywords: ["rent agreement", "lease", "11 months", "residential", "tenant", "landlord", "kiraya"],
    legal: true,
    stamp: true,
    fields: [
      placeField("Bengaluru"),
      dateField("2027-01-10", "Agreement date"),
      { key: "landlord", label: "Landlord's name", sample: "Suresh Kumar" },
      { key: "landlordParent", label: "Landlord's father / spouse name", sample: "Late Ramesh Kumar" },
      { key: "landlordAddress", label: "Landlord's address", type: "textarea", sample: "No. 45, 3rd Cross, Jayanagar, Bengaluru - 560041" },
      { key: "tenant", label: "Tenant's name", sample: "Divya Nair" },
      { key: "tenantParent", label: "Tenant's father / spouse name", sample: "Mohan Nair" },
      { key: "tenantAddress", label: "Tenant's permanent address", type: "textarea", sample: "House No. 8, Temple Road, Thrissur, Kerala - 680001" },
      { key: "property", label: "Rented property address", type: "textarea", sample: "Flat No. 302, Green Residency, 5th Main, HSR Layout, Bengaluru - 560102" },
      { key: "start", label: "Start date", type: "date", sample: "2027-02-01", half: true },
      { key: "end", label: "End date (optional)", type: "date", sample: "2027-12-31", half: true },
      { key: "rent", label: "Monthly rent (Rs.)", sample: "18000", half: true },
      { key: "rentDay", label: "Rent due day of month", sample: "5", half: true },
      { key: "deposit", label: "Security deposit (Rs.)", sample: "100000", half: true },
      { key: "notice", label: "Notice period (months)", sample: "1", half: true },
      { key: "lockin", label: "Lock-in period (months, optional)", sample: "6", half: true },
      { key: "maintenance", label: "Monthly maintenance / society charges paid by (optional)", sample: "Tenant", placeholder: "Tenant / Landlord", half: true },
      { key: "increase", label: "Rent increase on renewal (%, optional)", sample: "5", half: true },
      { key: "fittings", label: "Fittings and fixtures provided (optional)", type: "textarea", sample: "3 ceiling fans, 8 LED lights, 1 geyser, modular kitchen fittings" },
      { key: "extra", label: "Extra terms (optional)", type: "lines", sample: "The tenant shall not keep pets without the written consent of the landlord.\nThe tenant shall park vehicles only in the allotted parking space.", hint: "One term per line" },
      { key: "witness1", label: "Witness 1 name", sample: "Arun Prasad", half: true },
      { key: "witness2", label: "Witness 2 name", sample: "Meena Rao", half: true },
    ],
    guide: {
      what: "A rent agreement records the terms on which a landlord rents a house or flat to a tenant: the rent, security deposit, duration, lock-in, notice period and responsibilities of both sides. Residential agreements are often made for 11 months, because under the Registration Act, 1908 a lease for more than one year must be registered.",
      when: ["Renting out or moving into a house, flat or room", "Renewing an existing tenancy", "When an employer, bank or office asks for proof of address or tenancy"],
      tips: ["Agreements are commonly made for 11 months so that registration is not compulsory; a lease for a term exceeding one year must be registered under section 17(1)(d) of the Registration Act, 1908.", "The Model Tenancy Act, 2021 is a model law that applies only in states that adopt it. Where it applies, the security deposit for a home cannot be more than two months' rent, and the written agreement is informed to the Rent Authority.", "Many states require rent agreements to be registered or stamped online; check your state's rules.", "Write the rent and deposit in both figures and words.", "List fittings such as fans, lights and geysers if you want them recorded.", "Read every clause before signing and keep a signed copy each.", "Stamp duty, notarisation and registration depend on your state and the length of the agreement."],
    },
    build: (v) => {
      const rent = g(v, "rent");
      const dep = g(v, "deposit");
      let n = 1;
      const clause = (n: number, runs: Run[]): Block => ({ t: "p", runs: [{ text: n + ". ", b: true }, ...runs], align: "justify", gap: 6 });
      const blocks: Block[] = [
        { t: "h1", text: "Rent Agreement", size: 20, caps: true, spacing: 1.5 },
        { t: "sub", text: "(Residential - 11 months)", size: 11 },
        { t: "space", h: 6 },
        p("This Rent Agreement is made at " + or(v, "place", 12) + " on " + date(v, "date") + " between:", { gap: 8 }),
        pr([{ text: or(v, "landlord", 18), b: true }, { text: ", son/daughter/spouse of " + or(v, "landlordParent", 16) + ", residing at " + or(v, "landlordAddress", 30) + ", hereinafter called the LANDLORD (which expression shall include his/her heirs and legal representatives), of the ONE PART;" }], { gap: 6 }),
        p("AND", { align: "center", gap: 6 }),
        pr([{ text: or(v, "tenant", 18), b: true }, { text: ", son/daughter/spouse of " + or(v, "tenantParent", 16) + ", residing at " + or(v, "tenantAddress", 30) + ", hereinafter called the TENANT (which expression shall include his/her heirs and legal representatives), of the OTHER PART." }], { gap: 8 }),
        p("The Landlord has agreed to let out the residential premises at " + or(v, "property", 36) + " (the \"Premises\") to the Tenant on the following terms and conditions:", { gap: 8 }),
        clause(n++, [{ text: "Period: ", b: true }, { text: "The tenancy shall be for a period of 11 (eleven) months starting from " + date(v, "start") + (g(v, "end") ? " and ending on " + fmtDate(g(v, "end")) : "") + ", and may be renewed with the mutual consent of both parties" + (g(v, "increase") ? ", at a rent increased by " + g(v, "increase") + "% unless otherwise agreed" : "") + "." }]),
        clause(n++, [{ text: "Rent: ", b: true }, { text: "The Tenant shall pay a monthly rent of " + (rent ? money(rent) : "Rs. " + blank(8)) + (rent && rupeesInWords(rent) ? " (" + rupeesInWords(rent) + ")" : "") + " on or before the " + ordinal(g(v, "rentDay") || "5") + " day of every English calendar month." }]),
        clause(n++, [{ text: "Security deposit: ", b: true }, { text: "The Tenant has paid an interest-free refundable security deposit of " + (dep ? money(dep) : "Rs. " + blank(8)) + (dep && rupeesInWords(dep) ? " (" + rupeesInWords(dep) + ")" : "") + ", which the Landlord shall refund at the time the Tenant vacates the Premises, after adjusting any unpaid dues." }]),
        clause(n++, [{ text: "Use: ", b: true }, { text: "The Tenant shall use the Premises only for residential purposes and shall not sublet or transfer it to any other person." }]),
        clause(n++, [{ text: "Maintenance: ", b: true }, { text: "The Tenant shall keep the Premises clean and in good condition and shall not make any structural changes without the written consent of the Landlord. Minor day-to-day repairs shall be borne by the Tenant and major repairs by the Landlord." }]),
        clause(n++, [{ text: "Charges: ", b: true }, { text: "The Tenant shall pay the electricity, water and other usage charges for the Premises during the tenancy. Property tax, if any, shall be paid by the Landlord." }]),
        ...(g(v, "maintenance") ? [clause(n++, [{ text: "Maintenance charges: ", b: true }, { text: "The monthly maintenance / society charges for the Premises shall be paid by the " + g(v, "maintenance") + "." }])] : []),
        ...(g(v, "fittings") ? [clause(n++, [{ text: "Fittings and fixtures: ", b: true }, { text: "The Landlord has provided the following fittings and fixtures, which the Tenant shall maintain and return in working condition, normal wear and tear excepted: " + g(v, "fittings").replace(/\n/g, ", ").replace(/\.$/, "") + "." }])] : []),
        clause(n++, [{ text: "Inspection: ", b: true }, { text: "The Landlord or his/her representative may inspect the Premises at a reasonable time after informing the Tenant." }]),
        clause(n++, [{ text: "Termination: ", b: true }, { text: "Either party may end this agreement before the end of the term by giving " + (g(v, "notice") || "1") + " month(s)' written notice to the other party." + (g(v, "lockin") ? " Neither party shall end the tenancy during the lock-in period of " + g(v, "lockin") + " months from the start date, except by mutual written consent." : "") }]),
        clause(n++, [{ text: "Handover: ", b: true }, { text: "On the expiry or termination of this agreement, the Tenant shall hand over vacant possession of the Premises to the Landlord in the same condition, normal wear and tear excepted." }]),
      ];
      for (const t of lines(g(v, "extra"))) clause(n++, [{ text: t }]) && blocks.push(clause(n - 1, [{ text: t }]));
      blocks.push(
        { t: "space", h: 6 },
        p("IN WITNESS WHEREOF, both parties have signed this agreement on the date mentioned above in the presence of the witnesses named below.", { gap: 6 }),
        { t: "sign", left: ["LANDLORD", "", "(" + or(v, "landlord", 14) + ")"], right: ["TENANT", "", "(" + or(v, "tenant", 14) + ")"], gap: 44 },
        { t: "space", h: 10 },
        p("WITNESSES:", { align: "left", gap: 2 }),
        { t: "sign", left: ["1. " + (g(v, "witness1") || blank(16))], right: ["2. " + (g(v, "witness2") || blank(16))], gap: 34 },
      );
      return { blocks, font: "serif", margin: 60, footer: "Sample format only - Page {page} of {pages}" };
    },
  },

  // 7. Affidavit / self-declaration
  {
    slug: "affidavit-self-declaration",
    name: "General affidavit / self-declaration",
    h1: "General Affidavit and Self-Declaration Format",
    title: "Affidavit Format — Free General Self-Declaration Template PDF | PrintHub",
    description: "Prepare a general affidavit or self-declaration with your details and statements. Live A4 preview and free PDF download for printing.",
    category: "Legal & property",
    summary: "A general sworn statement or self-declaration with numbered statements.",
    keywords: ["affidavit", "self declaration", "sworn statement", "declaration"],
    legal: true,
    stamp: true,
    fields: [
      { key: "name", label: "Your full name", sample: "Mohammed Irfan" },
      { key: "relation", label: "Son / daughter / wife of", sample: "son", placeholder: "son / daughter / wife", half: true },
      { key: "parent", label: "Father's / husband's name", sample: "Abdul Rahman", half: true },
      { key: "age", label: "Age", sample: "32", half: true },
      { key: "occupation", label: "Occupation (optional)", sample: "Shop owner", half: true },
      { key: "address", label: "Residential address", type: "textarea", sample: "H. No. 4-56, Banjara Colony, Karimnagar, Telangana - 505001" },
      { key: "purpose", label: "Purpose (optional)", sample: "proof of residence" },
      { key: "statements", label: "Statements", type: "lines", sample: "I am a citizen of India and reside at the address mentioned above.\nI have been living at the above address for the last 8 years.\nMy name is spelled as \"Mohammed Irfan\" in all my documents, and \"Md. Irfan\" refers to the same person.\nThe information given above is true and correct.", hint: "One statement per line" },
      placeField("Karimnagar"),
      dateField("2027-01-06"),
    ],
    guide: {
      what: "An affidavit is a written statement of facts that the person making it (the deponent) confirms to be true. A self-declaration is a similar statement signed by the person, often without an oath.",
      when: ["Confirming your name, address or date of birth", "Explaining a difference in spelling of a name across documents", "When an office, school or bank asks for a declaration", "Supporting an application with a written statement"],
      tips: ["Write only facts that you know to be true.", "Number each statement separately.", "Use the same name spelling as in your ID proof, or explain the difference.", "Some offices give their own affidavit format; use that if they do."],
    },
    build: (v) => {
      const st = lines(g(v, "statements"));
      const blocks: Block[] = [
        { t: "h1", text: "Affidavit", size: 20, caps: true, spacing: 2 },
        { t: "sub", text: "(Self-Declaration)", size: 11 },
        { t: "space", h: 8 },
        p("I, " + or(v, "name", 18) + ", " + (g(v, "relation") || "son/daughter/wife") + " of " + or(v, "parent", 16) + ", aged about " + or(v, "age", 4) + " years" + (g(v, "occupation") ? ", " + g(v, "occupation") : "") + ", residing at " + or(v, "address", 34) + ", do hereby solemnly affirm and declare as under:", { gap: 8 }),
      ];
      (st.length ? st : [blank(50), blank(50), blank(40)]).forEach((s, i) => blocks.push({ t: "p", runs: [{ text: i + 1 + ".  " }, { text: s }], align: "justify", gap: 5, indent: 0 }));
      if (g(v, "purpose")) blocks.push(p("This affidavit is made for the purpose of " + g(v, "purpose") + " and for submission to the concerned authority.", { gap: 6 }));
      blocks.push(
        { t: "space", h: 8 },
        { t: "h2", text: "Verification", style: "plain" },
        p("I, the above-named deponent, do hereby verify that the contents of this affidavit are true and correct to the best of my knowledge and belief, and that nothing material has been concealed.", { gap: 6 }),
        pr([{ text: "Place: " }, { text: or(v, "place", 12) }], { align: "left", gap: 1 }),
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "left", gap: 2 }),
        { t: "sign", right: ["DEPONENT", "", "(" + or(v, "name", 14) + ")"], gap: 40 },
      );
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 8. NOC
  {
    slug: "no-objection-certificate",
    name: "No-objection certificate (NOC)",
    h1: "No-Objection Certificate (NOC) Format",
    title: "NOC Format — Free No-Objection Certificate Template PDF | PrintHub",
    description: "Create a simple no-objection certificate (NOC) from an owner, employer or organisation. Fill the details, preview on A4 and download a free PDF.",
    category: "Legal & property",
    summary: "A simple NOC issued by an owner, employer or organisation.",
    keywords: ["noc", "no objection certificate", "no objection letter"],
    legal: true,
    fields: [
      { key: "issuer", label: "Issued by (name)", sample: "Lakshmi Narayanan" },
      { key: "issuerRole", label: "Designation / relation", sample: "Owner of the premises" },
      { key: "org", label: "Organisation / address of issuer", type: "textarea", sample: "No. 21, Gandhi Road, T. Nagar, Chennai - 600017" },
      dateField("2027-01-08"),
      { key: "ref", label: "Reference number (optional)", sample: "NOC/2027/014", half: true },
      { key: "person", label: "Person / organisation the NOC is for", sample: "Karthik Subramanian" },
      { key: "personDetail", label: "Their details (optional)", sample: "S/o Subramanian R., tenant since March 2024" },
      { key: "purpose", label: "Purpose of NOC", type: "textarea", sample: "applying for a new electricity service connection in his name at the premises No. 21, Gandhi Road, T. Nagar, Chennai - 600017" },
      { key: "validity", label: "Validity (optional)", sample: "This certificate is valid for three months from the date of issue." },
      { key: "contact", label: "Issuer's phone (optional)", sample: "+91 98400 12345", half: true },
      { key: "idProof", label: "Issuer's ID proof (optional)", sample: "Aadhaar ending 5566", half: true },
      placeField("Chennai"),
    ],
    guide: {
      what: "A no-objection certificate (NOC) is a letter in which a person or organisation states that they have no objection to someone doing something, such as applying for a connection, taking up a course or using a property.",
      when: ["A tenant applies for an electricity, gas or internet connection", "An employee applies for a passport, visa or higher studies", "A vehicle or property is transferred and the owner confirms no objection", "A society or association approves a request"],
      tips: ["Clearly name the person and the exact purpose.", "Add a reference number and date so it can be traced.", "Sign it and add a stamp if it is issued by an organisation.", "Ask the receiving office if they need a specific format."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: "No-Objection Certificate", size: 20, caps: true, spacing: 1.2 },
        { t: "rule", color: "#1d4ed8", weight: 1.2 },
        { t: "space", h: 4 },
      ];
      const meta: Block[] = [];
      if (g(v, "ref")) meta.push(pr([{ text: "Ref: " }, { text: g(v, "ref") }], { align: "left", gap: 1 }));
      meta.push(pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "right", gap: 12 }));
      blocks.push(...meta);
      blocks.push(
        p("TO WHOMSOEVER IT MAY CONCERN", { align: "center", gap: 12 }),
        p("I, " + or(v, "issuer", 18) + (g(v, "issuerRole") ? ", " + g(v, "issuerRole") : "") + (g(v, "org") ? ", " + g(v, "org").replace(/\n/g, ", ") : "") + ", do hereby certify that I have no objection to " + or(v, "person", 18) + (g(v, "personDetail") ? " (" + g(v, "personDetail") + ")" : "") + " " + (g(v, "purpose") ? g(v, "purpose").replace(/\.$/, "") : blank(40)) + ".", { gap: 8 }),
        p("This certificate is issued on request for the purpose stated above." + (g(v, "validity") ? " " + cap(g(v, "validity")).replace(/\.?$/, ".") : ""), { gap: 8 }),
        { t: "space", h: 6 },
        pr([{ text: "Place: " }, { text: or(v, "place", 12) }], { align: "left", gap: 1 }),
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "left", gap: 2 }),
        { t: "sign", right: ["Signature", "", "(" + or(v, "issuer", 14) + ")", g(v, "issuerRole"), g(v, "idProof") ? "ID proof: " + g(v, "idProof") : "", g(v, "contact") ? "Phone: " + g(v, "contact") : ""].filter((s, i) => s || i === 1), gap: 44 },
      );
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 9. Authority letter
  {
    slug: "authority-letter",
    name: "Authority letter",
    h1: "Authority Letter Format",
    title: "Authority Letter Format — Free Authorization Letter Template PDF | PrintHub",
    description: "Write an authority letter to let someone collect documents, receive a parcel or act for you. Live A4 preview and free PDF download.",
    category: "Letters",
    summary: "Authorise another person to collect documents, receive items or act for you.",
    keywords: ["authority letter", "authorization letter", "authorisation", "collect documents"],
    fields: [
      { key: "to", label: "Addressed to", type: "textarea", sample: "The Manager\nState Bank of India, Ameerpet Branch\nHyderabad" },
      dateField("2027-01-09"),
      { key: "name", label: "Your name (person giving authority)", sample: "Sunita Verma" },
      { key: "address", label: "Your address", type: "textarea", sample: "Flat 204, Sai Residency, Ameerpet, Hyderabad - 500016" },
      { key: "person", label: "Authorised person's name", sample: "Rohit Verma" },
      { key: "relation", label: "Relation (optional)", sample: "my son", half: true },
      { key: "idProof", label: "Their ID proof & number (optional)", sample: "Aadhaar ending 4321", half: true },
      { key: "task", label: "What they are authorised to do", type: "textarea", sample: "collect my cheque book and account statement for account number ending 7788, and to sign the acknowledgement for the same" },
      { key: "validTill", label: "Valid until (optional)", type: "date", sample: "2027-01-31", half: true },
      { key: "phone", label: "Your phone (optional)", sample: "+91 98480 44444", half: true },
      { key: "myId", label: "Your ID proof & number (optional)", sample: "Aadhaar ending 9090", half: true },
      { key: "theirPhone", label: "Authorised person's phone (optional)", sample: "+91 98110 55555", half: true },
    ],
    guide: {
      what: "An authority letter is a signed letter that allows another person to do a specific task on your behalf, such as collecting a document, receiving a delivery or submitting papers.",
      when: ["Someone else needs to collect documents, certificates or a cheque book for you", "A family member submits or collects papers at an office", "An employee is sent to collect goods or payments for a business"],
      tips: ["Describe the task exactly so the authority is not misunderstood.", "Mention the authorised person's ID proof if the office asks for it.", "Carry copies of both persons' ID proofs.", "Some banks and offices have their own authorisation form."],
    },
    build: (v) => {
      const toLines = lines(g(v, "to"));
      const blocks: Block[] = [
        { t: "h1", text: "Authority Letter", size: 19, caps: true, spacing: 1.5 },
        { t: "space", h: 6 },
        pr([{ text: "Date: ", b: true }, { text: date(v, "date") }], { align: "right", gap: 10 }),
        p("To,", { align: "left", gap: 1 }),
        ...(toLines.length ? toLines : [blank(20)]).map((l) => p(l, { align: "left", gap: 1 })),
        { t: "space", h: 10 },
        pr([{ text: "Subject: ", b: true }, { text: "Authorisation in favour of " + or(v, "person", 14) }], { align: "left", gap: 12 }),
        p("Respected Sir/Madam,", { align: "left", gap: 8 }),
        p("I, " + or(v, "name", 16) + ", residing at " + or(v, "address", 30).replace(/\n/g, ", ") + ", hereby authorise " + or(v, "person", 16) + (g(v, "relation") ? " (" + g(v, "relation") + ")" : "") + (g(v, "idProof") ? ", holder of " + g(v, "idProof") + "," : "") + " to " + (g(v, "task") ? g(v, "task").replace(/\.$/, "") : blank(40)) + " on my behalf.", { gap: 8 }),
        p("Any act done by the above-named person in connection with this task shall be treated as done by me." + (g(v, "validTill") ? " This authority is valid until " + fmtDate(g(v, "validTill")) + "." : ""), { gap: 8 }),
        p("I request you to kindly do the needful.", { align: "left", gap: 6 }),
        p("Thanking you,", { align: "left", gap: 2 }),
        { t: "sign", left: ["Signature of authorised person", "", "(" + or(v, "person", 12) + ")", g(v, "idProof"), g(v, "theirPhone") ? "Phone: " + g(v, "theirPhone") : ""].filter((s, i) => s || i === 1), right: ["Yours faithfully,", "", "(" + or(v, "name", 12) + ")", g(v, "myId") ? "ID proof: " + g(v, "myId") : "", g(v, "phone") ? "Phone: " + g(v, "phone") : ""].filter((s, i) => s || i === 1), gap: 40 },
      ];
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 10. Sale receipt
  {
    slug: "sale-receipt-house-vehicle",
    name: "House / vehicle sale receipt",
    h1: "Sale Receipt Format for House or Vehicle",
    title: "Sale Receipt Format — Free House & Vehicle Sale Receipt PDF | PrintHub",
    description: "Make a sale receipt for a house, plot, car or bike with buyer, seller, item and payment details. Live A4 preview and free PDF download.",
    category: "Legal & property",
    summary: "A receipt recording the sale of a house, plot, car or bike and the payment received.",
    keywords: ["sale receipt", "vehicle sale", "house sale", "bike sale receipt", "car sale"],
    legal: true,
    stamp: true,
    reference: { label: "Parivahan, Transfer of Ownership (Form 29 and Form 30)", url: "https://parivahan.gov.in/en/content/ownership-transfer" },
    fields: [
      { key: "itemType", label: "What is being sold", sample: "Vehicle", placeholder: "Vehicle / House / Plot", half: true },
      { key: "receiptNo", label: "Receipt number (optional)", sample: "SR-007", half: true },
      dateField("2027-01-12"),
      placeField("Jaipur"),
      { key: "seller", label: "Seller's name", sample: "Mahesh Chand Sharma" },
      { key: "sellerParent", label: "Seller's father / spouse name", sample: "Hari Prasad Sharma", half: true },
      { key: "sellerId", label: "Seller's ID proof (optional)", sample: "Aadhaar ending 1122", half: true },
      { key: "sellerAddress", label: "Seller's address", type: "textarea", sample: "B-14, Shastri Nagar, Jaipur, Rajasthan - 302016" },
      { key: "buyer", label: "Buyer's name", sample: "Pooja Meena" },
      { key: "buyerParent", label: "Buyer's father / spouse name", sample: "Rakesh Meena", half: true },
      { key: "buyerId", label: "Buyer's ID proof (optional)", sample: "Aadhaar ending 8899", half: true },
      { key: "buyerAddress", label: "Buyer's address", type: "textarea", sample: "45, Malviya Nagar, Jaipur, Rajasthan - 302017" },
      { key: "item", label: "Description of house / vehicle", type: "textarea", sample: "Honda Activa 6G scooter, Colour White" },
      { key: "regNo", label: "Vehicle registration number (vehicles only)", sample: "RJ-14-AB-1234", half: true },
      { key: "makeModel", label: "Make and model (vehicles only)", sample: "Honda Activa 6G, 2021", half: true },
      { key: "chassis", label: "Chassis number (vehicles only)", sample: "ME4JF509KL1234567", half: true },
      { key: "engine", label: "Engine number (vehicles only)", sample: "JF50ET1234567", half: true },
      { key: "odo", label: "Odometer reading, km (optional)", sample: "18,450", half: true },
      { key: "docs", label: "Documents handed over (optional)", sample: "Original RC, insurance copy, PUC certificate, 2 keys", half: true },
      { key: "survey", label: "Survey / plot / khata number (property only)", sample: "", half: true },
      { key: "area", label: "Area of property (property only)", sample: "", placeholder: "e.g. 1200 sq. ft.", half: true },
      { key: "amount", label: "Total sale amount (Rs.)", sample: "52000", half: true },
      { key: "paid", label: "Amount received now (Rs.)", sample: "52000", half: true },
      { key: "mode", label: "Payment mode", sample: "UPI", placeholder: "Cash / UPI / Bank transfer / Cheque", half: true },
      { key: "txn", label: "Transaction / cheque reference (optional)", sample: "UPI Ref 401212345678", half: true },
      { key: "witness1", label: "Witness 1 name", sample: "Dinesh Yadav", half: true },
      { key: "witness2", label: "Witness 2 name", sample: "Farhan Khan", half: true },
    ],
    guide: {
      what: "A sale receipt is a written record that a seller has sold an item such as a house, plot or vehicle to a buyer and has received payment. It lists both parties, the item, the price and how it was paid.",
      when: ["Selling a used bike, scooter or car to another person", "Recording an advance or full payment for a plot or house", "Keeping proof of payment for both buyer and seller"],
      tips: ["For a vehicle, write the registration, chassis and engine numbers exactly as in the RC, and list the documents handed over.", "For RC transfer after a normal sale, the seller reports the transfer in Form 29 and the buyer applies in Form 30 to the RTO: within 14 days if the vehicle is registered in the same state, or within 45 days if it is registered in another state (Parivahan).", "Mention the payment mode and reference number.", "Both parties and witnesses should sign.", "A receipt does not replace the official transfer of ownership, such as RC transfer or property registration."],
    },
    build: (v) => {
      const amt = g(v, "amount");
      const paid = g(v, "paid");
      const balance = amt && paid ? num(amt) - num(paid) : 0;
      const kind = g(v, "itemType") || "Property / Vehicle";
      const details: string[][] = [];
      const addD = (k: string, key: string) => { if (g(v, key)) details.push([k, g(v, key)]); };
      addD("Registration number", "regNo"); addD("Make and model", "makeModel"); addD("Chassis number", "chassis"); addD("Engine number", "engine"); addD("Odometer reading", "odo");
      addD("Survey / plot / khata number", "survey"); addD("Area", "area"); addD("Documents handed over", "docs");
      const vehicle = !!(g(v, "regNo") || g(v, "chassis") || g(v, "engine"));
      const blocks: Block[] = [
        { t: "h1", text: "Sale Receipt", size: 20, caps: true, spacing: 1.5 },
        { t: "sub", text: "(" + kind + ")", size: 11 },
        { t: "space", h: 4 },
      ];
      if (g(v, "receiptNo")) blocks.push(pr([{ text: "Receipt No.: " }, { text: g(v, "receiptNo") }], { align: "left", gap: 1 }));
      blocks.push(pr([{ text: "Date: " + date(v, "date") }, { text: "          Place: " + or(v, "place", 10) }], { align: "left", gap: 10 }));
      blocks.push(
        pr([{ text: "Seller: ", b: true }, { text: or(v, "seller", 18) + ", son/daughter/spouse of " + or(v, "sellerParent", 14) + ", residing at " + or(v, "sellerAddress", 28).replace(/\n/g, ", ") + (g(v, "sellerId") ? " (" + g(v, "sellerId") + ")" : "") + "." }], { gap: 6 }),
        pr([{ text: "Buyer: ", b: true }, { text: or(v, "buyer", 18) + ", son/daughter/spouse of " + or(v, "buyerParent", 14) + ", residing at " + or(v, "buyerAddress", 28).replace(/\n/g, ", ") + (g(v, "buyerId") ? " (" + g(v, "buyerId") + ")" : "") + "." }], { gap: 8 }),
        p("I, the Seller named above, have sold the following " + kind.toLowerCase() + " to the Buyer:", { gap: 4 }),
        p(g(v, "item") || blank(60), { align: "left", indent: 18, gap: 6 }),
        ...(details.length ? [{ t: "table", head: ["Particulars", "Details"], rows: details, widths: [2, 4] } as Block] : []),
        p("for a total sale consideration of " + (amt ? money(amt) : "Rs. " + blank(8)) + (amt && rupeesInWords(amt) ? " (" + rupeesInWords(amt) + ")" : "") + ".", { gap: 8 }),
        { t: "table", head: ["Particulars", "Amount"], rows: [
          ["Total sale amount", amt ? money(amt) : ""],
          ["Amount received" + (g(v, "mode") ? " by " + g(v, "mode") : "") + (g(v, "txn") ? " (" + g(v, "txn") + ")" : ""), paid ? money(paid) : ""],
          ["Balance, if any", amt && paid ? money(String(Math.max(0, balance))) : ""],
        ], widths: [4, 1.6], align: ["left", "right"] },
        p("I confirm that I have received " + (paid ? money(paid) : "Rs. " + blank(8)) + (paid && rupeesInWords(paid) ? " (" + rupeesInWords(paid) + ")" : "") + " from the Buyer" + (g(v, "mode") ? " by " + g(v, "mode") : "") + " and have handed over the " + kind.toLowerCase() + " along with the related documents in my possession. The " + kind.toLowerCase() + " is free from any known dues or claims, and I shall help the Buyer complete the transfer formalities." + (vehicle ? " The Seller shall sign Form 29 (notice of transfer of ownership) and the Buyer shall apply for transfer of ownership in Form 30 to the registering authority within the prescribed time." : ""), { gap: 8 }),
        { t: "sign", left: ["SELLER", "(" + or(v, "seller", 14) + ")"], right: ["BUYER", "(" + or(v, "buyer", 14) + ")"], gap: 40 },
        { t: "space", h: 4 },
        p("WITNESSES:", { align: "left", gap: 2 }),
        { t: "sign", left: ["1. " + (g(v, "witness1") || blank(16))], right: ["2. " + (g(v, "witness2") || blank(16))], gap: 22 },
      );
      return { blocks, font: "serif", margin: 50 };
    },
  },

  // 11. Cash payment receipt
  {
    slug: "cash-payment-receipt",
    name: "Cash payment receipt",
    h1: "Cash Payment Receipt Format",
    title: "Cash Receipt Format — Free Payment Receipt Template PDF | PrintHub",
    description: "Create a simple cash payment receipt with payer, amount in words, purpose and signature. Live A4 preview and free PDF download.",
    category: "Money & billing",
    summary: "A simple receipt confirming that a cash payment was received.",
    keywords: ["cash receipt", "payment receipt", "money receipt", "receipt format"],
    fields: [
      { key: "receiptNo", label: "Receipt number", sample: "CR-0125", half: true },
      dateField("2027-01-15"),
      { key: "receiver", label: "Received by (name / business)", sample: "Sharma Hardware Store" },
      { key: "payer", label: "Received from", sample: "Anita Deshpande" },
      { key: "amount", label: "Amount (Rs.)", sample: "4750", half: true },
      { key: "mode", label: "Payment mode", sample: "Cash", half: true },
      { key: "purpose", label: "Towards (purpose)", type: "textarea", sample: "purchase of paint, brushes and hardware items as per Bill No. 318" },
      { key: "balance", label: "Balance due, if any (Rs., optional)", sample: "", half: true },
      { key: "ref", label: "Cheque / UPI / transaction reference (optional)", sample: "", half: true },
      { key: "payerPhone", label: "Payer's phone (optional)", sample: "", half: true },
      { key: "payerSign", label: "Add payer's signature line", type: "check", sample: "no", half: true },
      placeField("Nagpur"),
    ],
    guide: {
      what: "A cash payment receipt is a short note from the person who received money, confirming who paid, how much, when and for what.",
      when: ["Receiving cash for goods or services", "Recording an advance or part payment", "Giving proof of payment for rent, fees or repairs"],
      tips: ["Write the amount in both figures and words.", "Number receipts in order so they are easy to track.", "Mention the bill or invoice number if there is one.", "The person receiving the money signs the receipt."],
    },
    build: (v) => {
      const amt = g(v, "amount");
      const blocks: Block[] = [
        { t: "h1", text: g(v, "receiver") || "Cash Receipt", size: 20, font: "sans", color: "#1d4ed8" },
        { t: "h1", text: "Cash Payment Receipt", size: 14, caps: true, spacing: 1.2 },
        { t: "rule", color: "#1d4ed8", weight: 1.2 },
        { t: "space", h: 4 },
        { t: "kv", rows: [["Receipt No.", or(v, "receiptNo", 10)], ["Date", date(v, "date")]], labelWidth: 130 },
        { t: "space", h: 4 },
        pr([{ text: "Received with thanks from " }, { text: or(v, "payer", 20), b: true }, { text: " the sum of " }, { text: amt ? money(amt) : "Rs. " + blank(8), b: true }, { text: amt && rupeesInWords(amt) ? " (" + rupeesInWords(amt) + ")" : "" }, { text: " by " + (g(v, "mode") || "cash").toLowerCase() + (g(v, "ref") ? " (" + g(v, "ref") + ")" : "") + " towards " + (g(v, "purpose") || blank(30)).replace(/\.$/, "") + "." }], { gap: 10 }),
        { t: "table", head: ["Description", "Amount"], rows: [[g(v, "purpose") || "Payment received", amt ? money(amt) : ""], ...(g(v, "balance") ? [["Balance due", money(g(v, "balance"))]] : []), ["Total received", amt ? money(amt) : ""]], widths: [4, 1.5], align: ["left", "right"], total: true },
        { t: "space", h: 6 },
        pr([{ text: "Place: " }, { text: or(v, "place", 10) }], { align: "left", gap: 2 }),
        { t: "sign", left: /^y/i.test(g(v, "payerSign")) ? ["Payer's signature", "", "(" + or(v, "payer", 14) + ")", g(v, "payerPhone") ? "Phone: " + g(v, "payerPhone") : ""].filter(Boolean) : (g(v, "payerPhone") ? ["Payer's phone: " + g(v, "payerPhone")] : []), right: ["Receiver's signature", "", "(" + or(v, "receiver", 14) + ")"], gap: 44 },
      ];
      return { blocks, font: "serif", margin: 60 };
    },
  },

  // 12. Experience letter
  {
    slug: "experience-letter",
    name: "Experience letter",
    h1: "Experience Letter Format",
    title: "Experience Letter Format — Free Work Experience Certificate PDF | PrintHub",
    description: "Prepare an experience letter for an employee with job title, dates and conduct. Live A4 preview on company letterhead style, free PDF download.",
    category: "Jobs & career",
    summary: "A letter confirming an employee's role, period of work and conduct.",
    keywords: ["experience letter", "experience certificate", "work certificate", "relieving"],
    fields: [
      { key: "company", label: "Company name", sample: "BrightPath Solutions Pvt. Ltd." },
      { key: "companyAddress", label: "Company address", sample: "3rd Floor, Tech Park, Hinjewadi, Pune - 411057" },
      { key: "ref", label: "Reference number (optional)", sample: "BPS/HR/2027/031", half: true },
      dateField("2027-01-20"),
      { key: "employee", label: "Employee name", sample: "Sneha Kulkarni" },
      { key: "empId", label: "Employee ID (optional)", sample: "BP-1187", half: true },
      { key: "designation", label: "Designation", sample: "Customer Support Executive", half: true },
      { key: "dept", label: "Department (optional)", sample: "Customer Success", half: true },
      { key: "from", label: "Worked from", type: "date", sample: "2023-06-12", half: true },
      { key: "to", label: "Worked to", type: "date", sample: "2027-01-15", half: true },
      { key: "duties", label: "Main responsibilities (optional)", type: "textarea", sample: "handling customer queries over phone and email, resolving complaints and maintaining customer records" },
      { key: "conduct", label: "Conduct", sample: "sincere, hardworking and professional" },
      { key: "salute", label: "Mr. / Ms. (optional)", sample: "Ms.", placeholder: "Mr. / Ms.", half: true },
      { key: "pronoun", label: "He / She / They", sample: "She", placeholder: "He / She / They", half: true },
      { key: "lastSalary", label: "Last drawn monthly gross salary (Rs., optional)", sample: "", half: true },
      { key: "purpose", label: "Issued for (optional)", sample: "", placeholder: "e.g. visa application", half: true },
      { key: "signatory", label: "Signatory name", sample: "Amit Joshi", half: true },
      { key: "signRole", label: "Signatory designation", sample: "HR Manager", half: true },
    ],
    guide: {
      what: "An experience letter is issued by an employer to confirm that a person worked in the organisation, the role they held and the period of employment. It often also mentions their conduct.",
      when: ["An employee leaves a job and asks for proof of experience", "Applying for a new job that asks for experience proof", "Applying for higher studies, visas or loans"],
      tips: ["Print it on company letterhead if available.", "Check the joining and leaving dates with HR records.", "Mention the last designation held.", "Sign and stamp it with the company seal."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: g(v, "company") || "Company Name", size: 20, font: "sans", color: "#1d4ed8" },
      ];
      if (g(v, "companyAddress")) blocks.push({ t: "sub", text: g(v, "companyAddress"), size: 10 });
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1.4 }, { t: "space", h: 8 });
      if (g(v, "ref")) blocks.push(pr([{ text: "Ref: " }, { text: g(v, "ref") }], { align: "left", gap: 1 }));
      blocks.push(
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "right", gap: 14 }),
        { t: "h1", text: "Experience Letter", size: 15, caps: true, spacing: 1.2 },
        { t: "space", h: 4 },
        p("TO WHOMSOEVER IT MAY CONCERN", { align: "center", gap: 12 }),
        p("This is to certify that " + (g(v, "salute") ? g(v, "salute") + " " : "") + or(v, "employee", 18) + (g(v, "empId") ? " (Employee ID: " + g(v, "empId") + ")" : "") + " worked with " + or(v, "company", 20) + " as " + or(v, "designation", 16) + (g(v, "dept") ? " in the " + g(v, "dept") + " department" : "") + " from " + date(v, "from") + " to " + date(v, "to") + ".", { gap: 8 }),
      );
      if (g(v, "duties")) blocks.push(p("During this period, " + who(v) + " was responsible for " + g(v, "duties").replace(/\.$/, "") + ".", { gap: 8 }));
      if (g(v, "lastSalary")) blocks.push(p("At the time of leaving, " + poss(v) + " last drawn gross salary was " + money(g(v, "lastSalary")) + " per month.", { gap: 8 }));
      blocks.push(
        p("We found " + who(v) + " to be " + (g(v, "conduct") || "sincere and hardworking") + " during the employment with us.", { gap: 8 }),
        p("We wish " + who(v) + " all the best in future endeavours." + (g(v, "purpose") ? " This letter is issued on request for " + g(v, "purpose").replace(/\.$/, "") + "." : ""), { gap: 8 }),
        p("For " + or(v, "company", 20), { align: "left", gap: 2 }),
        { t: "sign", left: [g(v, "signatory") || blank(14), g(v, "signRole") || "Authorised Signatory", "(Signature & seal)"].filter(Boolean), gap: 46 },
      );
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 13. Relieving letter
  {
    slug: "relieving-letter",
    name: "Relieving letter",
    h1: "Relieving Letter Format",
    title: "Relieving Letter Format — Free Employee Relieving Letter PDF | PrintHub",
    description: "Draft a relieving letter confirming an employee's resignation acceptance and last working day. Live A4 preview and free PDF download.",
    category: "Jobs & career",
    summary: "Confirms that an employee has been relieved from duties after resignation.",
    keywords: ["relieving letter", "resignation", "last working day", "hr letter"],
    fields: [
      { key: "company", label: "Company name", sample: "BrightPath Solutions Pvt. Ltd." },
      { key: "companyAddress", label: "Company address", sample: "3rd Floor, Tech Park, Hinjewadi, Pune - 411057" },
      { key: "ref", label: "Reference number (optional)", sample: "BPS/HR/2027/032", half: true },
      dateField("2027-01-20"),
      { key: "employee", label: "Employee name", sample: "Sneha Kulkarni" },
      { key: "empId", label: "Employee ID (optional)", sample: "BP-1187", half: true },
      { key: "designation", label: "Designation", sample: "Customer Support Executive", half: true },
      { key: "resignDate", label: "Resignation submitted on", type: "date", sample: "2026-12-16", half: true },
      { key: "lastDay", label: "Last working day", type: "date", sample: "2027-01-15", half: true },
      { key: "dues", label: "Dues / handover statement (optional)", sample: "You have handed over all company property and your dues have been settled as per company policy." },
      { key: "dept", label: "Department (optional)", sample: "Customer Success", half: true },
      { key: "joined", label: "Date of joining (optional)", type: "date", sample: "2023-06-12", half: true },
      { key: "salute", label: "Mr. / Ms. (optional)", sample: "Ms.", placeholder: "Mr. / Ms.", half: true },
      { key: "signatory", label: "Signatory name", sample: "Amit Joshi", half: true },
      { key: "signRole", label: "Signatory designation", sample: "HR Manager", half: true },
    ],
    guide: {
      what: "A relieving letter is issued by an employer when an employee leaves, confirming that the resignation was accepted and that the employee has been relieved of duties from a certain date.",
      when: ["An employee resigns and completes the notice period", "A new employer asks for proof that the candidate has left the previous job", "Full and final settlement is completed"],
      tips: ["Mention the date of resignation and the last working day.", "Issue it after handover and clearance are complete.", "Keep a signed copy for company records.", "It is often issued together with the experience letter."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: g(v, "company") || "Company Name", size: 20, font: "sans", color: "#1d4ed8" },
      ];
      if (g(v, "companyAddress")) blocks.push({ t: "sub", text: g(v, "companyAddress"), size: 10 });
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1.4 }, { t: "space", h: 8 });
      if (g(v, "ref")) blocks.push(pr([{ text: "Ref: " }, { text: g(v, "ref") }], { align: "left", gap: 1 }));
      blocks.push(
        pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "right", gap: 14 }),
        p("To,", { align: "left", gap: 1 }),
        p((g(v, "salute") ? g(v, "salute") + " " : "") + or(v, "employee", 18) + (g(v, "empId") ? " (Employee ID: " + g(v, "empId") + ")" : ""), { align: "left", gap: 12 }),
        pr([{ text: "Subject: ", b: true }, { text: "Relieving Letter" }], { align: "left", gap: 12 }),
        p("Dear " + firstName(v, "employee") + ",", { align: "left", gap: 8 }),
        p("With reference to your resignation letter dated " + date(v, "resignDate") + ", we wish to inform you that your resignation has been accepted. You are hereby relieved from your duties as " + or(v, "designation", 16) + " at " + or(v, "company", 20) + (g(v, "dept") ? " in the " + g(v, "dept") + " department" : "") + " at the close of business hours on " + date(v, "lastDay") + "." + (g(v, "joined") ? " You were employed with us from " + fmtDate(g(v, "joined")) + " to " + date(v, "lastDay") + "." : ""), { gap: 8 }),
      );
      if (g(v, "dues")) blocks.push(p(cap(g(v, "dues")).replace(/\.?$/, "."), { gap: 8 }));
      blocks.push(
        p("We thank you for your contribution to the organisation and wish you success in your future career.", { gap: 8 }),
        p("For " + or(v, "company", 20), { align: "left", gap: 2 }),
        { t: "sign", left: [g(v, "signatory") || blank(14), g(v, "signRole") || "Authorised Signatory", "(Signature & seal)"].filter(Boolean), gap: 46 },
        { t: "space", h: 16 },
        p("Acknowledgement: I have received this relieving letter.", { align: "left", size: 10, gap: 2 }),
        { t: "sign", right: ["(" + or(v, "employee", 14) + ")", "Date: " + blank(10)], gap: 36 },
      );
      return { blocks, font: "serif", margin: 64 };
    },
  },

  // 14. Offer letter
  {
    slug: "offer-letter",
    name: "Job offer letter",
    h1: "Job Offer Letter Format",
    title: "Offer Letter Format — Free Job Offer Letter Template PDF | PrintHub",
    description: "Create a job offer letter with position, joining date, salary and terms. Live A4 preview and free PDF download for printing on letterhead.",
    category: "Jobs & career",
    summary: "A job offer letter with position, joining date, salary and basic terms.",
    keywords: ["offer letter", "job offer", "appointment", "joining"],
    fields: [
      { key: "company", label: "Company name", sample: "Nova Retail Pvt. Ltd." },
      { key: "companyAddress", label: "Company address", sample: "Plot 12, Sector 18, Gurugram, Haryana - 122015" },
      { key: "ref", label: "Reference number (optional)", sample: "NR/HR/OL/2027/009", half: true },
      dateField("2027-01-18"),
      { key: "candidate", label: "Candidate name", sample: "Vikram Singh" },
      { key: "candidateAddress", label: "Candidate address (optional)", type: "textarea", sample: "H. No. 88, Sector 45, Gurugram, Haryana" },
      { key: "position", label: "Position offered", sample: "Store Supervisor", half: true },
      { key: "dept", label: "Department (optional)", sample: "Store Operations", half: true },
      { key: "joining", label: "Joining date", type: "date", sample: "2027-02-01", half: true },
      { key: "location", label: "Work location", sample: "Gurugram", half: true },
      { key: "salary", label: "Annual CTC (Rs.)", sample: "360000", half: true },
      { key: "probation", label: "Probation period (months)", sample: "6", half: true },
      { key: "acceptBy", label: "Accept offer by (optional)", type: "date", sample: "2027-01-25", half: true },
      { key: "terms", label: "Other terms (optional)", type: "lines", sample: "Your working hours and weekly offs will be as per the store roster.\nYou will be eligible for leave and other benefits as per company policy." },
      { key: "reporting", label: "Reporting to (optional)", sample: "Store Manager", half: true },
      { key: "notice", label: "Notice period (optional)", sample: "30 days", half: true },
      { key: "docs", label: "Documents to bring on joining (optional)", type: "lines", sample: "ID and address proof (Aadhaar / PAN)\nEducational certificates\nRelieving and experience letters from previous employer, if any\n2 passport-size photographs\nBank account details and UAN, if any" },
      { key: "signatory", label: "Signatory name", sample: "Ritu Malhotra", half: true },
      { key: "signRole", label: "Signatory designation", sample: "Head - Human Resources", half: true },
    ],
    guide: {
      what: "An offer letter is sent by an employer to a selected candidate, offering a job and stating the position, joining date, pay and main terms.",
      when: ["A company selects a candidate after interviews", "Confirming a job offer in writing before the joining date", "When a candidate needs proof of a job offer"],
      tips: ["Mention the position, joining date and salary clearly.", "State the probation period and where the candidate will work.", "Ask the candidate to sign and return a copy as acceptance.", "An appointment letter with full terms usually follows after joining."],
    },
    build: (v) => {
      const sal = g(v, "salary");
      const blocks: Block[] = [
        { t: "h1", text: g(v, "company") || "Company Name", size: 20, font: "sans", color: "#1d4ed8" },
      ];
      if (g(v, "companyAddress")) blocks.push({ t: "sub", text: g(v, "companyAddress"), size: 10 });
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1.4 }, { t: "space", h: 8 });
      if (g(v, "ref")) blocks.push(pr([{ text: "Ref: " }, { text: g(v, "ref") }], { align: "left", gap: 1 }));
      blocks.push(pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "right", gap: 12 }));
      blocks.push(p("To,", { align: "left", gap: 1 }), p(or(v, "candidate", 18), { align: "left", gap: 1 }));
      for (const l of lines(g(v, "candidateAddress"))) blocks.push(p(l, { align: "left", gap: 1 }));
      blocks.push(
        { t: "space", h: 10 },
        pr([{ text: "Subject: ", b: true }, { text: "Offer of Employment - " + or(v, "position", 14) }], { align: "left", gap: 12 }),
        p("Dear " + firstName(v, "candidate") + ",", { align: "left", gap: 8 }),
        p("With reference to your application and the interviews you attended, we are pleased to offer you the position of " + or(v, "position", 14) + (g(v, "dept") ? " in the " + g(v, "dept") + " department" : "") + " at " + or(v, "company", 20) + ", on the following terms:", { gap: 6 }),
      );
      const rows: [string, string][] = [
        ["Position", or(v, "position", 14)],
        ["Date of joining", date(v, "joining")],
        ["Place of work", or(v, "location", 12)],
        ["Annual CTC", sal ? money(sal) + (rupeesInWords(sal) ? " (" + rupeesInWords(sal) + ")" : "") : "Rs. " + blank(8)],
      ];
      if (g(v, "probation")) rows.push(["Probation period", g(v, "probation") + " months"]);
      if (g(v, "reporting")) rows.push(["Reporting to", g(v, "reporting")]);
      if (g(v, "notice")) rows.push(["Notice period", g(v, "notice")]);
      blocks.push({ t: "kv", rows, labelWidth: 150 });
      const terms = lines(g(v, "terms"));
      if (terms.length) blocks.push({ t: "ul", items: terms });
      const docs = lines(g(v, "docs"));
      if (docs.length) blocks.push(p("Please bring the following documents on your date of joining:", { align: "left", gap: 4 }), { t: "ul", items: docs });
      blocks.push(
        p("This offer is subject to verification of your documents and references." + (g(v, "acceptBy") ? " Please confirm your acceptance by signing and returning a copy of this letter on or before " + fmtDate(g(v, "acceptBy")) + "." : " Please sign and return a copy of this letter as a token of your acceptance."), { gap: 8 }),
        p("We look forward to welcoming you to our team.", { align: "left", gap: 6 }),
        p("For " + or(v, "company", 20), { align: "left", gap: 2 }),
        { t: "sign", left: [g(v, "signatory") || blank(14), g(v, "signRole") || "Authorised Signatory"].filter(Boolean), gap: 22 },
        { t: "space", h: 6 },
        { t: "rule", color: "#9ca3af", weight: 0.5 },
        p("Acceptance: I accept the offer on the terms stated above.        Signature: " + blank(14) + "        Date: " + blank(10), { align: "left", size: 10, gap: 2 }),
      );
      return { blocks, font: "serif", margin: 50 };
    },
  },

  // 15. Salary slip
  {
    slug: "salary-slip",
    name: "Salary slip",
    h1: "Salary Slip Format",
    title: "Salary Slip Format — Free Payslip Template with PDF Download | PrintHub",
    description: "Make a monthly salary slip with earnings and deductions. Totals and net pay are calculated automatically. Live A4 preview and free PDF download.",
    category: "Money & billing",
    summary: "A monthly payslip with earnings, deductions and net pay calculated for you.",
    keywords: ["salary slip", "payslip", "pay slip", "salary statement"],
    fields: [
      { key: "company", label: "Company name", sample: "Nova Retail Pvt. Ltd." },
      { key: "companyAddress", label: "Company address", sample: "Plot 12, Sector 18, Gurugram, Haryana - 122015" },
      { key: "month", label: "Salary month", sample: "December 2026", half: true },
      { key: "payDate", label: "Pay date", type: "date", sample: "2027-01-01", half: true },
      { key: "employee", label: "Employee name", sample: "Vikram Singh", half: true },
      { key: "empId", label: "Employee ID", sample: "NR-0452", half: true },
      { key: "designation", label: "Designation", sample: "Store Supervisor", half: true },
      { key: "dept", label: "Department", sample: "Store Operations", half: true },
      { key: "doj", label: "Date of joining", type: "date", sample: "2024-03-01", half: true },
      { key: "bank", label: "Bank account (optional)", sample: "HDFC Bank - XXXXXX3210", half: true },
      { key: "pan", label: "PAN (optional)", sample: "ABCDE1234F", half: true },
      { key: "days", label: "Paid days", sample: "31", half: true },
      { key: "uan", label: "UAN / PF number (optional)", sample: "100123456789", half: true },
      { key: "esiNo", label: "ESI number (optional)", sample: "", half: true },
      { key: "lop", label: "Loss of pay days (optional)", sample: "0", half: true },
      { key: "pf", label: "Provident fund (PF) deduction (Rs., optional)", sample: "1800", half: true },
      { key: "esi", label: "ESI deduction (Rs., optional)", sample: "", half: true },
      { key: "ptax", label: "Professional tax (Rs., optional)", sample: "200", half: true },
      { key: "tds", label: "TDS / income tax (Rs., optional)", sample: "0", half: true },
      { key: "earnings", label: "Earnings", type: "rows", cols: ["Earning", "Amount (Rs.)"], sample: "Basic salary | 15000\nHouse rent allowance | 6000\nConveyance allowance | 1600\nSpecial allowance | 5400", hint: "One row per line. Separate with |" },
      { key: "deductions", label: "Other deductions (optional)", type: "rows", cols: ["Deduction", "Amount (Rs.)"], sample: "", hint: "Other deductions, one row per line. Separate with |" },
    ],
    guide: {
      what: "A salary slip, or payslip, is a monthly statement given by an employer showing an employee's earnings, deductions and the net salary paid.",
      when: ["Employees receive their monthly salary", "Applying for a loan, credit card or visa", "Renting a house or proving income"],
      tips: ["Show earnings and deductions separately.", "Check that net pay equals total earnings minus total deductions.", "Include the employee ID and month.", "Keep payslips safely, as they contain personal details."],
    },
    build: (v) => {
      const earn = parseRows(g(v, "earnings"), 2);
      const ded = parseRows(g(v, "deductions"), 2);
      const stat: [string, string][] = [["Provident fund (PF)", "pf"], ["ESI", "esi"], ["Professional tax", "ptax"], ["TDS / income tax", "tds"]];
      for (const [label, key] of stat) if (g(v, key)) ded.unshift([label, g(v, key)]);
      const order = ["Provident fund (PF)", "ESI", "Professional tax", "TDS / income tax"];
      ded.sort((x, y) => { const a = order.indexOf(x[0]), b = order.indexOf(y[0]); return (a < 0 ? 9 : a) - (b < 0 ? 9 : b); });
      const te = earn.reduce((a, r) => a + num(r[1]), 0);
      const td = ded.reduce((a, r) => a + num(r[1]), 0);
      const net = te - td;
      const n = Math.max(earn.length, ded.length);
      const rows: string[][] = [];
      for (let i = 0; i < n; i++) rows.push([earn[i]?.[0] ?? "", earn[i] ? fmtNum(num(earn[i][1])) : "", ded[i]?.[0] ?? "", ded[i] ? fmtNum(num(ded[i][1])) : ""]);
      rows.push(["Total earnings", fmtNum(te), "Total deductions", fmtNum(td)]);
      const info: [string, string][] = [];
      const add = (k: string, val: string) => { if (val) info.push([k, val]); };
      add("Employee name", g(v, "employee")); add("Employee ID", g(v, "empId"));
      add("Designation", g(v, "designation")); add("Department", g(v, "dept"));
      add("Date of joining", g(v, "doj") ? fmtDate(g(v, "doj")) : ""); add("Bank account", g(v, "bank"));
      add("PAN", g(v, "pan")); add("UAN", g(v, "uan")); add("ESI number", g(v, "esiNo"));
      add("Paid days", g(v, "days")); add("Loss of pay days", g(v, "lop"));
      add("Pay date", g(v, "payDate") ? fmtDate(g(v, "payDate")) : "");
      const blocks: Block[] = [
        { t: "h1", text: g(v, "company") || "Company Name", size: 20, font: "sans", color: "#1d4ed8" },
      ];
      if (g(v, "companyAddress")) blocks.push({ t: "sub", text: g(v, "companyAddress"), size: 10 });
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1.4 }, { t: "h1", text: "Salary Slip" + (g(v, "month") ? " for " + g(v, "month") : ""), size: 13, caps: true, spacing: 1 });
      if (info.length) {
        // two-column info table
        const pairRows: string[][] = [];
        for (let i = 0; i < info.length; i += 2) pairRows.push([info[i][0], info[i][1], info[i + 1]?.[0] ?? "", info[i + 1]?.[1] ?? ""]);
        blocks.push({ t: "table", rows: pairRows, widths: [1.5, 2.2, 1.5, 2.2] });
      }
      blocks.push(
        { t: "table", head: ["Earnings", "Amount (Rs.)", "Deductions", "Amount (Rs.)"], rows, widths: [2.4, 1.4, 2.4, 1.4], align: ["left", "right", "left", "right"], total: true },
        { t: "table", rows: [["Net pay", "Rs. " + fmtNum(net)]], widths: [4, 1.6], align: ["left", "right"], total: true },
        p("Net pay in words: " + (rupeesInWords(String(Math.max(0, net))) || blank(30)), { align: "left", gap: 6 }),
        p("This is a computer-generated salary slip and does not require a signature.", { align: "center", size: 9, gap: 2 }),
      );
      return { blocks, font: "sans", margin: 54 };
    },
  },

  // 16. Invoice
  {
    slug: "invoice-simple",
    name: "Simple bill (non-GST bill of supply)",
    h1: "Simple Bill Format (Non-GST Bill of Supply)",
    title: "Bill Format — Free Non-GST Bill of Supply Template PDF | PrintHub",
    description: "Create a simple non-GST bill of supply with items, quantities, rates and totals. Amounts are calculated automatically. Live A4 preview and free PDF download.",
    category: "Money & billing",
    summary: "A clean bill without GST, with items, quantities, rates and total in words.",
    keywords: ["invoice", "bill", "bill format", "bill of supply", "non-gst bill"],
    fields: [
      { key: "business", label: "Your business name", sample: "Print Point Stationery" },
      { key: "businessAddress", label: "Business address", sample: "Shop 7, Main Market, Indore - 452001" },
      { key: "businessPhone", label: "Business phone (optional)", sample: "+91 93000 55555", half: true },

      { key: "invoiceNo", label: "Invoice number", sample: "INV-2027-0042", half: true },
      dateField("2027-01-16", "Invoice date"),
      { key: "customer", label: "Bill to (customer name)", sample: "Apex Coaching Classes" },
      { key: "customerAddress", label: "Customer address (optional)", type: "textarea", sample: "22, MG Road, Indore - 452001" },
      { key: "items", label: "Items", type: "rows", cols: ["Description", "Qty", "Rate (Rs.)"], sample: "A4 printing paper (ream) | 10 | 280\nWhiteboard markers (box) | 4 | 150\nSpiral binding | 25 | 30", hint: "One item per line. Separate with |" },

      { key: "discount", label: "Discount (Rs., optional)", sample: "100", half: true },
      { key: "payment", label: "Payment details (optional)", sample: "UPI: printpoint@examplebank" },
      { key: "notes", label: "Notes (optional)", sample: "Thank you for your business." },
    ],
    guide: {
      what: "This is a simple bill of supply without GST. It lists the goods or services supplied, quantities, rates and the total amount payable, and does not show any tax. It is meant for sellers who do not charge GST, such as small shops below the GST registration limit or those selling only exempt goods.",
      when: ["Billing a customer for goods or services", "Requesting payment from a business client", "Keeping sales records"],
      tips: ["Number bills in sequence.", "Check quantities and rates before sharing.", "Do not add GST to this bill. A business that is not registered under GST should not collect GST.", "If you need a GST tax invoice or a GST bill of supply, use the billing in the PrintHub shop app.", "Mention how the customer can pay."],
    },
    build: (v) => {
      const items = parseRows(g(v, "items"), 3);
      let sub = 0;
      const rows = items.map((r, i) => {
        const amt = num(r[1]) * num(r[2]);
        sub += amt;
        return [String(i + 1), r[0], r[1], fmtNum(num(r[2])), fmtNum(amt)];
      });
      const disc = num(g(v, "discount"));
      const taxable = Math.max(0, sub - disc);
      const total = taxable;
      const blocks: Block[] = [
        { t: "h1", text: g(v, "business") || "Business Name", size: 21, font: "sans", color: "#1d4ed8" },
      ];
      const subl = [g(v, "businessAddress"), g(v, "businessPhone") ? "Phone: " + g(v, "businessPhone") : ""].filter(Boolean).join("  |  ");
      if (subl) blocks.push({ t: "sub", text: subl, size: 10 });
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1.4 }, { t: "h1", text: "Bill of Supply", size: 15, caps: true, spacing: 2 }, { t: "sub", text: "(Non-GST bill)", size: 10 });
      blocks.push({ t: "table", rows: [
        ["Bill to:", g(v, "customer") || blank(16), "Bill No.", g(v, "invoiceNo") || blank(8)],
        ["", lines(g(v, "customerAddress")).join(", "), "Date", date(v, "date")],
      ], widths: [0.9, 3.2, 1.2, 1.6] });
      blocks.push({ t: "table", head: ["#", "Description", "Qty", "Rate (Rs.)", "Amount (Rs.)"], rows: rows.length ? rows : [["1", "", "", "", ""]], widths: [0.5, 4, 0.9, 1.3, 1.5], align: ["center", "left", "center", "right", "right"] });
      const sums: string[][] = [["Subtotal", fmtNum(sub)]];
      if (disc) sums.push(["Discount", "- " + fmtNum(disc)]);

      sums.push(["Total", "Rs. " + fmtNum(total)]);
      blocks.push({ t: "table", rows: sums, widths: [4, 1.6], align: ["right", "right"], total: true });
      blocks.push(p("Amount in words: " + (rupeesInWords(total.toFixed(2)) || blank(30)), { align: "left", gap: 6 }));
      if (g(v, "payment")) blocks.push(p("Payment details: " + g(v, "payment"), { align: "left", gap: 4 }));
      if (g(v, "notes")) blocks.push(p(g(v, "notes"), { align: "left", gap: 4 }));
      blocks.push(p("This is not a GST tax invoice and no GST is charged.", { align: "left", size: 9, gap: 2 }));
      blocks.push({ t: "sign", right: ["For " + or(v, "business", 14), "", "Authorised Signatory"], gap: 40 });
      return { blocks, font: "sans", margin: 54 };
    },
  },

  // 17. Job application / cover letter
  {
    slug: "job-application-cover-letter",
    name: "Job application / cover letter",
    h1: "Job Application and Cover Letter Format",
    title: "Cover Letter Format — Free Job Application Letter PDF | PrintHub",
    description: "Write a job application or cover letter for any post. Fill in the job title, your experience and contact details, preview on A4 and download a free PDF.",
    category: "Jobs & career",
    summary: "A formal application or cover letter to send with your resume.",
    keywords: ["cover letter", "job application", "application letter", "application for job"],
    fields: [
      { key: "name", label: "Your name", sample: "Arjun Menon" },
      { key: "address", label: "Your address", type: "textarea", sample: "Flat 5B, Palm Grove Apartments\nKochi, Kerala - 682016" },
      { key: "phone", label: "Phone", sample: "+91 97440 66666", half: true },
      { key: "email", label: "Email", sample: "arjun.menon@example.com", half: true },
      dateField("2027-01-13"),
      { key: "to", label: "Addressed to", type: "textarea", sample: "The Hiring Manager\nCoastal Logistics Pvt. Ltd.\nKochi, Kerala" },
      { key: "position", label: "Job title", sample: "Operations Executive", half: true },
      { key: "source", label: "Where you saw the job (optional)", sample: "your company's careers page", half: true },
      { key: "intro", label: "Opening paragraph (optional)", type: "textarea", sample: "I am writing to apply for the position of Operations Executive at your company. With a degree in business administration and two years of experience in warehouse operations, I am confident that I can contribute to your team from the first day." },
      { key: "body", label: "Why you are a good fit", type: "textarea", sample: "In my current role, I coordinate daily dispatch schedules, track shipments and work closely with transport vendors to avoid delays. I have helped reduce dispatch errors by keeping clear checklists and records. I enjoy solving problems calmly and working with different teams." },
      { key: "closing", label: "Closing paragraph (optional)", type: "textarea", sample: "I have attached my resume for your review. I would welcome the chance to discuss how my skills match your requirements. Thank you for your time and consideration." },
      { key: "enclosures", label: "Enclosures (optional)", sample: "Resume, copies of certificates" },
      { key: "experience", label: "Total experience (optional)", sample: "2 years", half: true },
      { key: "notice", label: "Notice period / availability (optional)", sample: "30 days", half: true },
      { key: "currentCtc", label: "Current CTC (optional)", sample: "", half: true },
      { key: "expectedCtc", label: "Expected CTC (optional)", sample: "", half: true },
    ],
    guide: {
      what: "A job application or cover letter introduces you to an employer and explains why you are applying for a particular job. It is usually sent along with your resume.",
      when: ["Applying for a job by email or through a company website", "Sending a printed application with your resume", "Applying for government or bank jobs that ask for an application letter"],
      tips: ["Address it to the hiring manager by name if you know it.", "Mention the exact job title.", "Keep it to one page and focus on what you can offer.", "Proofread for spelling mistakes before sending."],
    },
    build: (v) => {
      const blocks: Block[] = [
        { t: "h1", text: g(v, "name") || "Your Name", align: "left", size: 18, font: "sans", color: "#1d4ed8" },
      ];
      const contact = [...lines(g(v, "address")), [g(v, "phone"), g(v, "email")].filter(Boolean).join("  |  ")].filter(Boolean);
      for (const l of contact) blocks.push(p(l, { align: "left", gap: 1 }));
      blocks.push({ t: "rule", color: "#1d4ed8", weight: 1 }, { t: "space", h: 6 });
      blocks.push(pr([{ text: "Date: " }, { text: date(v, "date") }], { align: "left", gap: 10 }));
      blocks.push(p("To,", { align: "left", gap: 1 }));
      for (const l of lines(g(v, "to")).length ? lines(g(v, "to")) : [blank(20)]) blocks.push(p(l, { align: "left", gap: 1 }));
      blocks.push(
        { t: "space", h: 10 },
        pr([{ text: "Subject: ", b: true }, { text: "Application for the post of " + or(v, "position", 16) + (g(v, "source") ? " (as advertised on " + g(v, "source") + ")" : "") }], { align: "left", gap: 12 }),
        p("Dear Sir/Madam,", { align: "left", gap: 8 }),
        p(g(v, "intro") || "I am writing to apply for the position of " + or(v, "position", 16) + " at your organisation.", { gap: 8 }),
      );
      if (g(v, "body")) blocks.push(p(g(v, "body"), { gap: 8 }));
      const facts: string[] = [];
      if (g(v, "experience")) facts.push("Total experience: " + g(v, "experience"));
      if (g(v, "notice")) facts.push("Notice period / availability: " + g(v, "notice"));
      if (g(v, "currentCtc")) facts.push("Current CTC: " + g(v, "currentCtc"));
      if (g(v, "expectedCtc")) facts.push("Expected CTC: " + g(v, "expectedCtc"));
      if (facts.length) blocks.push({ t: "ul", items: facts });
      blocks.push(p(g(v, "closing") || "I have attached my resume for your consideration. I look forward to hearing from you.", { gap: 8 }));
      blocks.push({ t: "sign", left: ["Yours sincerely,", "", or(v, "name", 14), [g(v, "phone"), g(v, "email")].filter(Boolean).join("  |  ")].filter((s, i) => s || i === 1), gap: 10 });
      if (g(v, "enclosures")) blocks.push({ t: "space", h: 8 }, pr([{ text: "Enclosures: ", b: true }, { text: g(v, "enclosures") }], { align: "left" }));
      return { blocks, font: "serif", margin: 64 };
    },
  },
];

// ---------- shared text helpers ----------
function cap(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
function ordinal(s: string) {
  const n = parseInt(s, 10);
  if (!Number.isFinite(n)) return s;
  const suf = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return n + suf;
}
function who(v: Values) {
  const p = g(v, "pronoun").toLowerCase();
  return p === "he" ? "he" : p === "she" ? "she" : p === "they" ? "they" : firstName(v, "employee");
}
function poss(v: Values) {
  const p = g(v, "pronoun").toLowerCase();
  return p === "he" ? "his" : p === "she" ? "her" : p === "they" ? "their" : firstName(v, "employee") + "'s";
}
function firstName(v: Values, key: string) {
  const n = g(v, key);
  return n ? n.split(/\s+/)[0] : "the employee";
}

export function templateBySlug(slug: string) {
  return TEMPLATES.find((t) => t.slug === slug);
}
export function sampleValues(t: Template): Values {
  const out: Values = {};
  for (const f of t.fields) out[f.key] = f.sample;
  return out;
}

// Round 2 templates (passport annexures, affidavits, bank, school, civic).
import { MORE_TEMPLATES } from "./catalogMore";
TEMPLATES.push(...MORE_TEMPLATES);
import { POLICE_TEMPLATES } from "./catalogPolice";
TEMPLATES.push(...POLICE_TEMPLATES);
