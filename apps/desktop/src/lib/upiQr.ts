import jsQR from "jsqr";
import { validUpiId } from "./upi";

/** Max size (px) of the saved Merchant QR preview. Keeps settings + safe backups small. */
const PREVIEW_MAX = 512;
/** Skip decode attempts above this edge length; we try smaller scales instead. */
const DECODE_SCALES = [2048, 1024, 640];
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export type UpiQrResult = {
	/** Compressed data URL of the uploaded QR (always set on success). */
	qrImageDataUrl: string;
	extractedUpiId?: string;
	merchantName?: string;
	merchantCode?: string;
	decodedRaw?: string;
};

export type UpiIdCheck = {
	valid: boolean;
	/** Handle after "@", lower-cased. */
	handle: string;
	/** True when the handle is a well-known PSP / bank handle. */
	known: boolean;
	/** True for long auto-generated merchant IDs such as paytmqr...@paytm. */
	merchantStyle: boolean;
	message: string;
};

/** Well known UPI handles. Unknown handles are still accepted (banks add new ones). */
const KNOWN_HANDLES = new Set([
	// BharatPe / Unity SFB / merchant PSPs & acquirers
	"unitype", "fbpe", "bharatpe", "yespay", "pinelabs", "razorpay", "cashfree", "payu", "eazypay", "mswipe",
	"paytmqr", "bqr", "ezeepay", "abfspay",
	// Consumer apps / wallets / PPI
	"ybl", "ibl", "axl", "paytm", "ptyes", "ptaxis", "pthdfc", "ptsbi", "okhdfcbank", "okicici", "okaxis", "oksbi",
	"apl", "rapl", "yapl", "waaxis", "wahdfcbank", "waicici", "wasbi", "upi", "cred", "superyes", "naviaxis",
	"jupiteraxis", "slice", "sliceaxis", "fam", "jio", "airtel", "airtelpaymentsbank", "freecharge", "mobikwik",
	"ikwik", "postbank", "bajaj", "tapicici", "pingpay", "timecosmos", "cosmos",
	// Banks
	"icici", "hdfcbank", "sbi", "axisbank", "kotak", "kmbl", "indus", "federal", "fbl", "barodampay", "cnrb", "pnb",
	"uboi", "idbi", "mahb", "cbin", "indianbank", "iob", "ucobank", "rbl", "yesbank", "yesbankltd", "sib", "kvb",
	"tmb", "csbpay", "equitas", "au", "aubank", "bandhan", "idfc", "idfcbank", "idfcfirst", "hsbc", "sc", "scbl",
	"citi", "dbs", "kbl", "boi", "unionbank", "unionbankofindia", "canarabank", "centralbank", "psb", "jkbank",
	"karurvysyabank", "dcb", "suryoday", "ujjivan", "esaf", "jana", "nsdl", "finobank",
	// Other small finance / co-op / payments banks seen on standees
	"jsfb", "utkarshbank", "shivalik", "dlb", "karb", "tjsb", "indianbk", "allbank", "syndicate", "andb", "obc",
	"uco", "axisb", "lvb", "lvbank", "fino", "jkb",
]);

/** True when the handle after "@" belongs to a well-known Indian bank / PSP (case-insensitive). */
export function isKnownUpiHandle(handle: string): boolean {
	return KNOWN_HANDLES.has((handle ?? "").trim().replace(/^@/, "").toLowerCase());
}

export function validateUpiId(upiId: string): UpiIdCheck {
	const value = (upiId ?? "").trim();
	if (!value) return { valid: false, handle: "", known: false, merchantStyle: false, message: "Enter your shop UPI ID." };
	if (!value.includes("@"))
		return { valid: false, handle: "", known: false, merchantStyle: false, message: "A UPI ID looks like name@bank or paytmqr...@paytm." };
	if (!validUpiId(value))
		return { valid: false, handle: "", known: false, merchantStyle: false, message: "This doesn't look like a valid UPI ID. Check for spaces or typos." };
	const [local, handleRaw] = [value.slice(0, value.indexOf("@")), value.slice(value.indexOf("@") + 1)];
	const handle = handleRaw.toLowerCase();
	const known = isKnownUpiHandle(handle);
	const merchantStyle = /^(paytmqr|bharatpe|gpay-|phonepe|q\d|yesb|pos\.|upi\.|[a-z]*\d{8,})/i.test(local) || local.length > 22;
	return {
		valid: true,
		handle,
		known,
		merchantStyle,
		message: known ? "Looks good — @" + handle + " is a recognised UPI handle." : "Valid format. We don't recognise the @" + handle + " bank handle, so use Test ₹1 QR to confirm it.",
	};
}

/** Parse a upi://pay?... payload (scheme is case-insensitive). */
export function parseUpiPayload(raw: string): { pa?: string; pn?: string; mc?: string } | null {
	const text = (raw ?? "").trim();
	const m = /^upi:\/\/pay\?(.*)$/is.exec(text);
	if (m) {
		const out: Record<string, string> = {};
		for (const part of m[1].split("&")) {
			if (!part) continue;
			const eq = part.indexOf("=");
			const key = (eq < 0 ? part : part.slice(0, eq)).trim().toLowerCase();
			const rawVal = eq < 0 ? "" : part.slice(eq + 1);
			let val = rawVal;
			try {
				val = decodeURIComponent(rawVal.replace(/\+/g, " "));
			} catch {
				/* keep raw */
			}
			if (!(key in out)) out[key] = val.replace(/\s+/g, " ").trim();
		}
		return { pa: out.pa || undefined, pn: out.pn || undefined, mc: out.mc || undefined };
	}
	// BharatQR / EMV merchant payloads start with 000201 and carry the VPA inside.
	if (/^000201/.test(text)) {
		const vpa = /([A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,30})/.exec(text);
		if (vpa) return { pa: vpa[1] };
	}
	return null;
}

function loadImage(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(url) });
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error("This file is not a readable image."));
		};
		img.src = url;
	});
}

function drawScaled(img: HTMLImageElement, maxEdge: number): HTMLCanvasElement {
	const w0 = img.naturalWidth || img.width;
	const h0 = img.naturalHeight || img.height;
	const scale = Math.min(1, maxEdge / Math.max(w0, h0));
	const w = Math.max(1, Math.round(w0 * scale));
	const h = Math.max(1, Math.round(h0 * scale));
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) throw new Error("Canvas is not available.");
	ctx.fillStyle = "#fff";
	ctx.fillRect(0, 0, w, h);
	ctx.drawImage(img, 0, 0, w, h);
	return canvas;
}

function decodeCanvas(canvas: HTMLCanvasElement): string | null {
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) return null;
	const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const hit = jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
	return hit?.data ?? null;
}

function compressPreview(img: HTMLImageElement): string {
	const canvas = drawScaled(img, PREVIEW_MAX);
	const png = canvas.toDataURL("image/png");
	// PNG keeps QR modules crisp; fall back to JPEG when the PNG is large (photos).
	if (png.length <= 220_000) return png;
	let jpeg = canvas.toDataURL("image/jpeg", 0.88);
	if (jpeg.length > 300_000) jpeg = canvas.toDataURL("image/jpeg", 0.7);
	return jpeg;
}

/** Read a merchant QR photo / screenshot entirely on this computer. */
export async function decodeUpiQrFile(file: File): Promise<UpiQrResult> {
	if (!file.type.startsWith("image/")) throw new Error("Choose a PNG, JPG or WebP image.");
	if (file.size > MAX_FILE_BYTES) throw new Error("That image is too large (max 20 MB).");
	const { img, revoke } = await loadImage(file);
	try {
		const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
		const tried = new Set<number>();
		let decodedRaw: string | undefined;
		for (const edge of DECODE_SCALES) {
			const eff = Math.min(edge, longest);
			if (tried.has(eff)) continue;
			tried.add(eff);
			try {
				const raw = decodeCanvas(drawScaled(img, eff));
				if (raw) {
					decodedRaw = raw;
					break;
				}
			} catch {
				/* try next scale */
			}
		}
		const qrImageDataUrl = compressPreview(img);
		const parsed = decodedRaw ? parseUpiPayload(decodedRaw) : null;
		// VPAs never contain spaces; strip any stray whitespace from the decoded payload.
		const pa = parsed?.pa?.replace(/\s+/g, "");
		return {
			qrImageDataUrl,
			extractedUpiId: pa && validUpiId(pa) ? pa : undefined,
			merchantName: parsed?.pn,
			merchantCode: parsed?.mc,
			decodedRaw,
		};
	} finally {
		revoke();
	}
}
