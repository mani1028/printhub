// Paper / notary requirement shown as a badge on template cards and detail pages.
// On-screen only: nothing here is added to the preview, PDF or printout.
import type { Lang } from "./localize";

export type PaperLevel = "plain" | "affidavit" | "rent" | "maybe" | "check";

const AFFIDAVITS = [
  "affidavit-self-declaration", "affidavit-name-change", "affidavit-education-gap", "affidavit-residence-address-proof",
  "affidavit-date-of-birth", "affidavit-one-and-same-person",
];
const MAYBE = ["sale-receipt-house-vehicle", "no-objection-certificate", "authority-letter", "income-self-declaration"];
const CHECK = ["passport-annexure-f", "passport-annexure-j-marriage"];

export function paperLevel(slug: string): PaperLevel {
  if (AFFIDAVITS.includes(slug)) return "affidavit";
  if (slug === "rent-agreement-11-months") return "rent";
  if (MAYBE.includes(slug)) return "maybe";
  if (CHECK.includes(slug)) return "check";
  return "plain";
}

/** Templates where the stamp-paper layout option is offered. */
export function usesStampPaper(slug: string): boolean {
  const l = paperLevel(slug);
  return l === "affidavit" || l === "rent" || l === "maybe";
}

type Tri = [string, string, string]; // en, hi, te
export const PAPER_LABEL: Record<PaperLevel, Tri> = {
  plain: ["Plain paper", "सादा काग़ज़", "సాధారణ కాగితం"],
  affidavit: ["Stamp paper + notary", "स्टाम्प पेपर + नोटरी", "స్టాంప్ పేపర్ + నోటరీ"],
  rent: ["Stamp paper; usually notarised", "स्टाम्प पेपर; आमतौर पर नोटरी", "స్టాంప్ పేపర్; సాధారణంగా నోటరీ"],
  maybe: ["May need stamp paper / notary", "स्टाम्प पेपर / नोटरी लग सकता है", "స్టాంప్ పేపర్ / నోటరీ అవసరం కావచ్చు"],
  check: ["Check with the passport office", "पासपोर्ट कार्यालय से पूछें", "పాస్‌పోర్ట్ కార్యాలయాన్ని అడగండి"],
};

const AFTER: Record<PaperLevel, Tri> = {
  plain: ["Print on plain paper and sign it.", "सादे काग़ज़ पर प्रिंट करें और हस्ताक्षर करें।", "సాధారణ కాగితంపై ప్రింట్ చేసి సంతకం చేయండి."],
  affidavit: [
    "Buy e-stamp or stamp paper of the value your state requires, print the affidavit on it, then sign it before a notary or oath commissioner.",
    "अपने राज्य में निर्धारित मूल्य का ई-स्टाम्प या स्टाम्प पेपर लें, उस पर शपथ पत्र प्रिंट करें, फिर नोटरी या शपथ आयुक्त के सामने हस्ताक्षर करें।",
    "మీ రాష్ట్రం నిర్ణయించిన విలువ గల ఈ-స్టాంప్ లేదా స్టాంప్ పేపర్ తీసుకుని, దానిపై అఫిడవిట్ ప్రింట్ చేసి, నోటరీ లేదా ఓత్ కమిషనర్ ముందు సంతకం చేయండి.",
  ],
  rent: [
    "Buy e-stamp or stamp paper of the value your state requires and print the agreement on it. Both parties and witnesses sign it; it is usually notarised, and some states ask for registration.",
    "अपने राज्य में निर्धारित मूल्य का ई-स्टाम्प या स्टाम्प पेपर लें और उस पर किरायानामा प्रिंट करें। दोनों पक्ष और गवाह हस्ताक्षर करते हैं; आमतौर पर नोटरी कराई जाती है, और कुछ राज्य पंजीकरण माँगते हैं।",
    "మీ రాష్ట్రం నిర్ణయించిన విలువ గల ఈ-స్టాంప్ లేదా స్టాంప్ పేపర్ తీసుకుని దానిపై ఒప్పందాన్ని ప్రింట్ చేయండి. రెండు పక్షాలు మరియు సాక్షులు సంతకం చేస్తారు; సాధారణంగా నోటరీ చేయిస్తారు, కొన్ని రాష్ట్రాలు రిజిస్ట్రేషన్ కోరతాయి.",
  ],
  maybe: [
    "Plain paper is usually enough. If the person or office asking for it wants stamp paper or a notary, use e-stamp or stamp paper of the value your state requires and sign before a notary.",
    "आमतौर पर सादा काग़ज़ काफ़ी है। अगर माँगने वाला व्यक्ति या कार्यालय स्टाम्प पेपर या नोटरी चाहता है, तो अपने राज्य में निर्धारित मूल्य का ई-स्टाम्प या स्टाम्प पेपर लें और नोटरी के सामने हस्ताक्षर करें।",
    "సాధారణంగా సాధారణ కాగితం సరిపోతుంది. దీన్ని అడిగే వ్యక్తి లేదా కార్యాలయం స్టాంప్ పేపర్ లేదా నోటరీ కోరితే, మీ రాష్ట్రం నిర్ణయించిన విలువ గల ఈ-స్టాంప్ లేదా స్టాంప్ పేపర్ వాడి నోటరీ ముందు సంతకం చేయండి.",
  ],
  check: [
    "Print it, sign it, and ask the passport office or Passport Seva Kendra whether they need it on plain paper or sworn before a notary.",
    "इसे प्रिंट करें, हस्ताक्षर करें, और पासपोर्ट कार्यालय या पासपोर्ट सेवा केंद्र से पूछें कि यह सादे काग़ज़ पर चाहिए या नोटरी के सामने शपथ के साथ।",
    "దీన్ని ప్రింట్ చేసి సంతకం చేయండి, ఇది సాధారణ కాగితంపై కావాలా లేదా నోటరీ ముందు ప్రమాణం చేయాలా అని పాస్‌పోర్ట్ కార్యాలయం లేదా పాస్‌పోర్ట్ సేవా కేంద్రాన్ని అడగండి.",
  ],
};

const PLAIN_SOURCE: Record<string, Tri> = {
  "passport-annexure-e": ["The official Annexure E heading says “on a plain paper”.", "आधिकारिक अनुलग्नक E के शीर्षक में “सादे काग़ज़ पर” लिखा है।", "అధికారిక అనుబంధం E శీర్షికలో “సాధారణ కాగితంపై” అని ఉంది."],
  "passport-annexure-d-minor": ["The official Annexure D heading says “(On plain paper)”.", "आधिकारिक अनुलग्नक D के शीर्षक में “(सादे काग़ज़ पर)” लिखा है।", "అధికారిక అనుబంధం D శీర్షికలో “(సాధారణ కాగితంపై)” అని ఉంది."],
  "passport-annexure-h": ["The official Annexure H heading says “(on plain paper)”.", "आधिकारिक अनुलग्नक H के शीर्षक में “(सादे काग़ज़ पर)” लिखा है।", "అధికారిక అనుబంధం H శీర్షికలో “(సాధారణ కాగితంపై)” అని ఉంది."],
  "rti-application-central": ["The RTI Rules, 2012 do not prescribe an application format, so a plain-paper letter is accepted.", "RTI नियम, 2012 में आवेदन का कोई प्रारूप तय नहीं है, इसलिए सादे काग़ज़ पर पत्र स्वीकार होता है।", "RTI నిబంధనలు, 2012 దరఖాస్తు ఫార్మాట్‌ను నిర్దేశించవు, కాబట్టి సాధారణ కాగితంపై లేఖ స్వీకరించబడుతుంది."],
};
const CHECK_SOURCE: Tri = [
  "The official Passport Seva specimen does not say whether it must be on plain paper or sworn before a notary.",
  "पासपोर्ट सेवा का आधिकारिक नमूना यह नहीं बताता कि यह सादे काग़ज़ पर होना चाहिए या नोटरी के सामने शपथ के साथ।",
  "అధికారిక పాస్‌పోర్ట్ సేవా నమూనా ఇది సాధారణ కాగితంపై ఉండాలా లేదా నోటరీ ముందు ప్రమాణం చేయాలా అని చెప్పదు.",
];

const pick = (t: Tri, lang: Lang) => t[lang === "hi" ? 1 : lang === "te" ? 2 : 0];
export const paperLabel = (slug: string, lang: Lang = "en") => pick(PAPER_LABEL[paperLevel(slug)], lang);
export function afterPrinting(slug: string, lang: Lang = "en"): string {
  const level = paperLevel(slug);
  const src = PLAIN_SOURCE[slug] ? pick(PLAIN_SOURCE[slug], lang) + " " : level === "check" ? pick(CHECK_SOURCE, lang) + " " : "";
  return src + pick(AFTER[level], lang);
}
export const AFTER_TITLE: Tri = ["What to do after printing", "प्रिंट करने के बाद क्या करें", "ప్రింట్ చేసిన తర్వాత ఏమి చేయాలి"];
export const afterTitle = (lang: Lang = "en") => pick(AFTER_TITLE, lang);

const HEADER_AFTER: Record<PaperLevel, Tri> = {
  plain: ["Print on plain paper and sign it.", "सादे काग़ज़ पर प्रिंट करें और हस्ताक्षर करें।", "సాధారణ కాగితంపై ప్రింట్ చేసి సంతకం చేయండి."],
  affidavit: ["Use stamp paper or e-stamp and sign before a notary or oath commissioner.", "स्टाम्प पेपर या ई-स्टाम्प पर प्रिंट करें और नोटरी या शपथ आयुक्त के सामने हस्ताक्षर करें।", "స్టాంప్ పేపర్ లేదా ఈ-స్టాంప్‌పై ప్రింట్ చేసి నోటరీ ముందు సంతకం చేయండి."],
  rent: ["Print on stamp paper or e-stamp, have both parties sign, and usually get it notarised.", "स्टाम्प पेपर या ई-स्टाम्प पर प्रिंट करें, दोनों पक्षों से हस्ताक्षर कराएँ और आमतौर पर नोटरी कराएँ।", "స్టాంప్ పేపర్ లేదా ఈ-స్టాంప్‌పై ప్రింట్ చేసి, ఇరు పక్షాలు సంతకం చేసి, సాధారణంగా నోటరీ చేయించండి."],
  maybe: ["Print on plain paper and sign it, unless the receiving office asks for stamp paper or a notary.", "सादे काग़ज़ पर प्रिंट करें और हस्ताक्षर करें, जब तक संबंधित कार्यालय स्टाम्प पेपर या नोटरी न माँगे।", "సంబంధిత కార్యాలయం స్టాంప్ పేపర్ లేదా నోటరీ అడిగితే తప్ప, సాధారణ కాగితంపై ప్రింట్ చేసి సంతకం చేయండి."],
  check: ["Ask the passport office whether it needs plain paper or a notarised copy.", "पासपोर्ट कार्यालय से पूछें कि सादा काग़ज़ चाहिए या नोटरी की हुई प्रति।", "సాధారణ కాగితం కావాలా లేదా నోటరీ చేసిన ప్రతి కావాలా అని పాస్‌పోర్ట్ కార్యాలయాన్ని అడగండి."],
};
export const headerAfter = (slug: string, lang: Lang = "en") => pick(HEADER_AFTER[paperLevel(slug)], lang);
