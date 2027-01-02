import { openExternalUrl } from "./tauri";
import { getCurrentLang, translate, type LanguageCode } from "../i18n";
import type { Job, KhataAccount, Settings, WhatsAppTemplates } from "./types";

export const DEFAULT_WHATSAPP_TEMPLATES_BY_LANG: Record<LanguageCode, WhatsAppTemplates> = {
	en: {
		billPaid:
			"Hi {name}, thank you for visiting {shop}!\n\nBill ({date}):\n{items}\nTotal: ₹{amount}\nStatus: Paid ({payment})\n\nThank you!",
		billUnpaid:
			"Hi {name}, here is your bill from {shop} ({date}):\n\n{items}\nTotal: ₹{amount}\nStatus: Unpaid\n{upi_line}\nThank you!",
		khataReminder:
			"Hi {name}, gentle reminder from {shop}. Your pending Khata balance is ₹{amount}.\n{upi_line}\nPlease settle at your convenience. Thank you!",
	},
	hi: {
		billPaid:
			"नमस्ते {name}, {shop} आने के लिए धन्यवाद!\n\nबिल ({date}):\n{items}\nकुल: ₹{amount}\nस्थिति: जमा ({payment})\n\nधन्यवाद!",
		billUnpaid:
			"नमस्ते {name}, {shop} से आपका बिल ({date}):\n\n{items}\nकुल: ₹{amount}\nस्थिति: बाकी\n{upi_line}\nधन्यवाद!",
		khataReminder:
			"नमस्ते {name}, {shop} की ओर से विनम्र याद दिलाना है कि आपका खाता बकाया ₹{amount} है।\n{upi_line}\nकृपया सुविधा अनुसार जमा करें। धन्यवाद!",
	},
	te: {
		billPaid:
			"నమస్కారం {name}, {shop} ను సందర్శించినందుకు ధన్యవాదాలు!\n\nబిల్ ({date}):\n{items}\nమొత్తం: ₹{amount}\nస్థితి: చెల్లించారు ({payment})\n\nధన్యవాదాలు!",
		billUnpaid:
			"నమస్కారం {name}, {shop} నుండి మీ బిల్ ({date}):\n\n{items}\nమొత్తం: ₹{amount}\nస్థితి: బాకీ\n{upi_line}\nధన్యవాదాలు!",
		khataReminder:
			"నమస్కారం {name}, {shop} నుండి చిన్న గుర్తుచేయుట. మీ ఖాతా బాకీ ₹{amount} ఉంది.\n{upi_line}\nదయచేసి వీలైనప్పుడు చెల్లించండి. ధన్యవాదాలు!",
	},
	ta: {
		billPaid:
			"வணக்கம் {name}, {shop}-க்கு வந்ததற்கு நன்றி!\n\nபில் ({date}):\n{items}\nமொத்தம்: ₹{amount}\nநிலை: செலுத்தப்பட்டது ({payment})\n\nநன்றி!",
		billUnpaid:
			"வணக்கம் {name}, {shop} வழங்கிய உங்கள் பில் ({date}):\n\n{items}\nமொத்தம்: ₹{amount}\nநிலை: நிலுவை\n{upi_line}\nநன்றி!",
		khataReminder:
			"வணக்கம் {name}, {shop}-இல் உங்கள் கணக்கு நிலுவை ₹{amount} உள்ளது.\n{upi_line}\nவசதிக்கு ஏற்ப செலுத்தவும். நன்றி!",
	},
	kn: {
		billPaid:
			"ನಮಸ್ಕಾರ {name}, {shop} ಗೆ ಭೇಟಿ ನೀಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು!\n\nಬಿಲ್ ({date}):\n{items}\nಒಟ್ಟು: ₹{amount}\nಸ್ಥಿತಿ: ಪಾವತಿ ({payment})\n\nಧನ್ಯವಾದಗಳು!",
		billUnpaid:
			"ನಮಸ್ಕಾರ {name}, {shop} ನಿಂದ ನಿಮ್ಮ ಬಿಲ್ ({date}):\n\n{items}\nಒಟ್ಟು: ₹{amount}\nಸ್ಥಿತಿ: ಬಾಕಿ\n{upi_line}\nಧನ್ಯವಾದಗಳು!",
		khataReminder:
			"ನಮಸ್ಕಾರ {name}, {shop} ನಿಂದ ಸೌಜನ್ಯದ ನೆನಪು. ನಿಮ್ಮ ಖಾತಾ ಬಾಕಿ ₹{amount} ಇದೆ.\n{upi_line}\nದಯವಿಟ್ಟು ಅನುಕೂಲವಾದಾಗ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು!",
	},
	ml: {
		billPaid:
			"നമസ്കാരം {name}, {shop} സന്ദർശിച്ചതിന് നന്ദി!\n\nബിൽ ({date}):\n{items}\nആകെ: ₹{amount}\nനില: അടച്ചു ({payment})\n\nനന്ദി!",
		billUnpaid:
			"നമസ്കാരം {name}, {shop}-ൽ നിന്നുള്ള നിങ്ങളുടെ ബിൽ ({date}):\n\n{items}\nആകെ: ₹{amount}\nനില: ബാക്കി\n{upi_line}\nനന്ദി!",
		khataReminder:
			"നമസ്കാരം {name}, {shop}-ൽ നിങ്ങളുടെ ഖാത ബാക്കി ₹{amount} ഉണ്ട്.\n{upi_line}\nസൗകര്യപ്പെടുമ്പോൾ അടയ്ക്കുക. നന്ദി!",
	},
	mr: {
		billPaid:
			"नमस्कार {name}, {shop} ला भेट दिल्याबद्दल धन्यवाद!\n\nबिल ({date}):\n{items}\nएकूण: ₹{amount}\nस्थिती: भरले ({payment})\n\nधन्यवाद!",
		billUnpaid:
			"नमस्कार {name}, {shop} कडून तुमचे बिल ({date}):\n\n{items}\nएकूण: ₹{amount}\nस्थिती: बाकी\n{upi_line}\nधन्यवाद!",
		khataReminder:
			"नमस्कार {name}, {shop} कडून नम्र आठवण. तुमचे खाते बाकी ₹{amount} आहे.\n{upi_line}\nकृपया सोयीनुसार भरा. धन्यवाद!",
	},
	bn: {
		billPaid:
			"নমস্কার {name}, {shop}-এ আসার জন্য ধন্যবাদ!\n\nবিল ({date}):\n{items}\nমোট: ₹{amount}\nঅবস্থা: পরিশোধিত ({payment})\n\nধন্যবাদ!",
		billUnpaid:
			"নমস্কার {name}, {shop} থেকে আপনার বিল ({date}):\n\n{items}\nমোট: ₹{amount}\nঅবস্থা: বাকি\n{upi_line}\nধন্যবাদ!",
		khataReminder:
			"নমস্কার {name}, {shop} থেকে বিনীত অনুরোধ। আপনার খাতার বাকি ₹{amount}।\n{upi_line}\nঅনুগ্রহ করে সুবিধামতো পরিশোধ করুন। ধন্যবাদ!",
	},
};

const UPI_LINE_PREFIX: Record<LanguageCode, string> = {
	en: "Pay via UPI",
	hi: "UPI से भुगतान करें",
	te: "UPI ద్వారా చెల్లించండి",
	ta: "UPI மூலம் செலுத்தவும்",
	kn: "UPI ಮೂಲಕ ಪಾವತಿಸಿ",
	ml: "UPI വഴി അടയ്ക്കുക",
	mr: "UPI द्वारे भरा",
	bn: "UPI-তে পরিশোধ করুন",
};

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplates = DEFAULT_WHATSAPP_TEMPLATES_BY_LANG.en;

export function getDefaultWhatsAppTemplates(lang?: LanguageCode): WhatsAppTemplates {
	const code = lang ?? getCurrentLang();
	return DEFAULT_WHATSAPP_TEMPLATES_BY_LANG[code] ?? DEFAULT_WHATSAPP_TEMPLATES_BY_LANG.en;
}

export function getWhatsAppTemplates(
	settings?: Pick<Settings, "whatsappTemplates" | "language"> | null,
): WhatsAppTemplates {
	const defaults = getDefaultWhatsAppTemplates(settings?.language);
	const raw = settings?.whatsappTemplates;
	return {
		billPaid: raw?.billPaid?.trim() || defaults.billPaid,
		billUnpaid: raw?.billUnpaid?.trim() || defaults.billUnpaid,
		khataReminder: raw?.khataReminder?.trim() || defaults.khataReminder,
	};
}

/**
 * Validates and normalises an Indian mobile number to 12 digits: 91XXXXXXXXXX.
 * Accepts 10 digits (e.g. 9876543210), +91..., 91..., or 0... with spaces/dashes.
 */
export function normalizeIndianMobile(raw?: string | null): string | null {
	if (!raw) return null;
	const digits = String(raw).replace(/\D/g, "");
	let ten = "";
	if (digits.length === 10) {
		ten = digits;
	} else if (digits.length === 11 && digits.startsWith("0")) {
		ten = digits.slice(1);
	} else if (digits.length === 12 && digits.startsWith("91")) {
		ten = digits.slice(2);
	} else {
		return null;
	}
	if (!/^[6-9]\d{9}$/.test(ten)) return null;
	return "91" + ten;
}

export function formatIndianMobile(raw?: string | null): string {
	const norm = normalizeIndianMobile(raw);
	if (!norm) return (raw ?? "").trim();
	const ten = norm.slice(2);
	return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

function fmtAmount(n: number): string {
	const r = Math.round((Number(n) || 0) * 100) / 100;
	return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export function renderWhatsAppTemplate(
	template: string,
	vars: Record<string, string>,
): string {
	let out = template;
	for (const [k, v] of Object.entries(vars)) {
		out = out.replaceAll("{" + k + "}", v);
	}
	return out
		.split("\n")
		.map((line) => line.trimEnd())
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

export function formatBillItemsSummary(job: Job): string {
	if (job.walkInItems && job.walkInItems.length > 0) {
		return job.walkInItems
			.map((it) => `• ${it.name} ×${it.qty} — ₹${fmtAmount(it.total)}`)
			.join("\n");
	}
	const lines: string[] = [];
	const mainLine =
		job.kind === "print"
			? `• ${job.title} (${job.pages}p × ${job.options?.copies ?? 1})`
			: `• ${job.title}`;
	lines.push(mainLine);
	if (job.requestedServices && job.requestedServices.length > 0) {
		for (const s of job.requestedServices) {
			lines.push(`• ${s.name}${s.price > 0 ? ` — ₹${fmtAmount(s.price)}` : ""}`);
		}
	}
	return lines.join("\n");
}

export function formatBillWhatsAppMessage(
	settings: Settings,
	job: Job,
	customerNameOverride?: string,
): string {
	const lang = settings.language ?? getCurrentLang();
	const tpls = getWhatsAppTemplates(settings);
	const shop = settings.shopName?.trim() || "PrintHub Shop";
	const upi = settings.upiId?.trim() || "";
	const upiLine = upi ? `${UPI_LINE_PREFIX[lang] ?? UPI_LINE_PREFIX.en}: ${upi}` : "";
	const name =
		customerNameOverride?.trim() ||
		job.customerName?.trim() ||
		job.khataAccountName?.trim() ||
		"Customer";
	const date = new Date(job.createdAt).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
	const payment =
		job.paymentMethod === "upi"
			? "UPI"
			: job.paymentMethod === "khata"
				? "Khata"
				: "Cash";
	const template = job.paid ? tpls.billPaid : tpls.billUnpaid;
	return renderWhatsAppTemplate(template, {
		name,
		shop,
		date,
		items: formatBillItemsSummary(job),
		amount: fmtAmount(job.amount),
		payment,
		token: job.token,
		upi,
		upi_line: upiLine,
	});
}

export function formatKhataReminderMessage(
	settings: Settings,
	account: Pick<KhataAccount, "name">,
	balance: number,
): string {
	const lang = settings.language ?? getCurrentLang();
	const tpls = getWhatsAppTemplates(settings);
	const shop = settings.shopName?.trim() || "PrintHub Shop";
	const upi = settings.upiId?.trim() || "";
	const upiLine = upi ? `${UPI_LINE_PREFIX[lang] ?? UPI_LINE_PREFIX.en}: ${upi}` : "";
	return renderWhatsAppTemplate(tpls.khataReminder, {
		name: account.name.trim() || "Customer",
		shop,
		amount: fmtAmount(balance),
		upi,
		upi_line: upiLine,
		date: new Date().toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short",
			year: "numeric",
		}),
	});
}

export function buildWhatsAppUrl(phone12: string, text: string): string {
	return `https://wa.me/${phone12}?text=${encodeURIComponent(text)}`;
}

export async function openWhatsApp(
	phoneRaw: string,
	text: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
	const norm = normalizeIndianMobile(phoneRaw);
	if (!norm) {
		return {
			ok: false,
			error: "Enter a valid 10-digit Indian mobile number (starts with 6–9).",
		};
	}
	const url = buildWhatsAppUrl(norm, text);
	try {
		await openExternalUrl(url);
		return { ok: true, url };
	} catch (e) {
		return {
			ok: false,
			error: e instanceof Error ? e.message : "Could not open WhatsApp.",
		};
	}
}

export const DEFAULT_READY_ALERT_BY_LANG: Record<LanguageCode, string> = {
	"en": "Hi {name}, your print order (Token {token}) at {shop} is ready to collect! Please pick it up at the counter.",
	"hi": "नमस्ते {name}, {shop} पर आपका प्रिंट ऑर्डर (टोकन {token}) लेने के लिए तैयार है! कृपया काउंटर से ले जाएं।",
	"te": "నమస్కారం {name}, {shop} వద్ద మీ ప్రింట్ ఆర్డర్ (టోకెన్ {token}) తీసుకోవడానికి సిద్ధంగా ఉంది! దయచేసి కౌంటర్ వద్ద తీసుకోండి.",
	"ta": "வணக்கம் {name}, {shop}-இல் உங்கள் பிரிண்ட் ஆர்டர் (டோக்கன் {token}) பெறத் தயாராக உள்ளது! கவுண்டரில் பெற்றுக்கொள்ளவும்.",
	"kn": "ನಮಸ್ಕಾರ {name}, {shop} ನಲ್ಲಿ ನಿಮ್ಮ ಪ್ರಿಂಟ್ ಆರ್ಡರ್ (ಟೋಕನ್ {token}) ಪಡೆಯಲು ಸಿದ್ಧವಾಗಿದೆ! ದಯವಿಟ್ಟು ಕೌಂಟರ್‌ನಲ್ಲಿ ಪಡೆಯಿರಿ.",
	"ml": "നമസ്കാരം {name}, {shop}-ൽ നിങ്ങളുടെ പ്രിന്റ് ഓർഡർ (ടോക്കൺ {token}) വാങ്ങാൻ തയ്യാറാണ്! ദയവായി കൗണ്ടറിൽ നിന്ന് വാങ്ങുക.",
	"mr": "नमस्कार {name}, {shop} येथे तुमची प्रिंट ऑर्डर (टोकन {token}) घेण्यासाठी तयार आहे! कृपया काउंटरवरून घेऊन जा.",
	"bn": "নমস্কার {name}, {shop}-এ আপনার প্রিন্ট অর্ডার (টোকেন {token}) সংগ্রহের জন্য প্রস্তুত! অনুগ্রহ করে কাউন্টার থেকে নিয়ে যান।"
};

export function formatReadyAlertMessage(settings: Settings, job: Job): string {
	const lang = settings.language ?? getCurrentLang();
	const custom = settings.whatsappTemplates?.readyAlert?.trim();
	const tpl = custom || DEFAULT_READY_ALERT_BY_LANG[lang] || DEFAULT_READY_ALERT_BY_LANG.en;
	const shop = settings.shopName?.trim() || "PrintHub Shop";
	const name = job.customerName?.trim() || "Customer";
	return renderWhatsAppTemplate(tpl, {
		name,
		shop,
		token: job.token || String(job.requestNo),
		amount: fmtAmount(job.amount),
	});
}

export function defaultPickupReminderTemplate(lang?: LanguageCode): string {
	return translate("pickup.waDefault", undefined, lang ?? getCurrentLang());
}

export function getPickupReminderTemplate(settings: Settings, fallbackLang?: LanguageCode): string {
	const custom = settings.whatsappTemplates?.pickupReminder;
	if (custom?.trim()) return custom;
	return defaultPickupReminderTemplate(fallbackLang ?? settings.language ?? getCurrentLang());
}

export function formatPickupReminderMessage(
	settings: Settings,
	job: Job,
	contact: { name: string },
	amountDue: number,
	lang?: LanguageCode,
): string {
	const code = lang ?? settings.language ?? getCurrentLang();
	const shop = settings.shopName?.trim() || "PrintHub Shop";
	const upi = settings.upiId?.trim() || "";
	const payment =
		job.paymentMethod === "khata"
			? translate("pickup.payKhata", undefined, code)
			: job.paid
				? translate("pickup.payPaid", undefined, code)
				: amountDue > 0
					? translate("pickup.payDue", { amount: fmtAmount(amountDue) }, code)
					: "";
	return renderWhatsAppTemplate(getPickupReminderTemplate(settings, code), {
		name: contact.name || translate("common.customer", undefined, code),
		shop,
		token: job.token || String(job.requestNo),
		item: job.title,
		amount: fmtAmount(amountDue),
		payment,
		upi: amountDue > 0 ? upi : "",
		upi_line: amountDue > 0 && upi ? (UPI_LINE_PREFIX[code] ?? UPI_LINE_PREFIX.en) + ": " + upi : "",
	});
}
