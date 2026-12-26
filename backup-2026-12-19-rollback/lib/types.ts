export type TwoUpLayout = "side-by-side" | "stacked";

export type PrintOptions = {
	colour: "bw" | "colour";
	sides: "single" | "double";
	copies: number;
	paper: "A4" | "A3" | "A5" | "Legal";
	pageRange: string;
	/** 1 = normal, 2/4 = N-up on one sheet (macro/xerox style). */
	pagesPerSheet: 1 | 2 | 4;
	twoUpLayout?: TwoUpLayout;
};

export type DocItem = {
	id: string;
	name: string;
	size: number;
	pages: number;
	mime: string;
	source: "import" | "qr" | "editor" | "sample";
	hash: string;
	duplicate: boolean;
	dataUrl: string; // review build keeps bytes locally; desktop build also saves to app-data
	savedPath?: string;
	createdAt: number;
	options: PrintOptions;
};

export type JobStatus =
	| "received"
	| "approved"
	| "printing"
	| "ready"
	| "collected"
	| "failed"
	| "cancelled";

export type Job = {
	id: string;
	requestNo: number;
	token: string;
	uploadId?: string;
	originalPath?: string;
	title: string;
	kind: "print" | "service";
	serviceId?: string;
	docId?: string;
	status: JobStatus;
	options?: PrintOptions;
	pages: number;
	amount: number; // 0 when pricing is off
	customerName?: string;
	/** Snapshot from QR upload; used to revert shop overrides. */
	customerOptions?: PrintOptions;
	note?: string;
	createdAt: number;
};

export type ServiceDef = {
	id: string;
	name: string;
	hint: string;
	unit: string;
	price: number;
	enabled: boolean;
};

export type Settings = {
	shopName: string;
	/** Shown on customer QR standee (counter / modal). */
	qrTagline: string;
	/** Data URL (jpeg/png) — optional shop logo on QR card. */
	shopLogoDataUrl: string;
	qrStandeeBgPreset: string;
	qrStandeeBgColor: string;
	qrStandeeBgImageDataUrl: string;
	ownerName: string;
	phone: string;
	address: string;
	deviceName: string;
	shopMode: boolean;
	darkMode: boolean;
	pricingEnabled: boolean; // OFF by default at launch
	bwRate: number;
	colourRate: number;
	bwDuplexRate: number;
	colourDuplexRate: number;
	minimumOrder: number;
	retentionDays: number;
	/** Max customer PDF/file size in MB (default 100). Applied to PrintHub Cloud channel. */
	maxUploadMb: number;
	serverToken: string;
	serverPort: number;
	/** Optional Cloudflare hostname fallback when not using PrintHub Cloud. */
	publicHostname: string;
	/** Cloudflare named-tunnel token; never put in the QR URL. */
	tunnelToken: string;
	services: ServiceDef[];
};

/** Preview helper: named public host → HTTPS; else LAN (live app uses quick tunnel when hostname empty). */
export function customerQrUrl(opts: {
	token: string;
	port: number;
	lanIp?: string;
	publicHostname?: string;
}): string {
	const host = (opts.publicHostname ?? "")
		.trim()
		.replace(/^https?:\/\//i, "")
		.replace(/\/+$/, "");
	if (host) return `https://${host}/s/${opts.token}`;
	const ip = (opts.lanIp ?? "127.0.0.1").trim() || "127.0.0.1";
	return `http://${ip}:${opts.port}/s/${opts.token}`;
}

export const defaultServices: ServiceDef[] = [
	{
		id: "photocopy",
		name: "Photocopy",
		hint: "Xerox copies by page count",
		unit: "page",
		price: 2,
		enabled: true,
	},
	{
		id: "scan",
		name: "Scan to PDF",
		hint: "Scan documents to PDF / phone",
		unit: "page",
		price: 5,
		enabled: true,
	},
	{
		id: "passport",
		name: "Passport photos",
		hint: "Photo layout sheet, cut-ready",
		unit: "sheet",
		price: 60,
		enabled: true,
	},
	{
		id: "idcard",
		name: "ID card print",
		hint: "Front + back on one sheet",
		unit: "card",
		price: 30,
		enabled: true,
	},
	{
		id: "lamination",
		name: "Lamination",
		hint: "A4 / ID size lamination",
		unit: "sheet",
		price: 40,
		enabled: true,
	},
	{
		id: "binding",
		name: "Spiral binding",
		hint: "Project / notes binding",
		unit: "book",
		price: 60,
		enabled: true,
	},
	{
		id: "dtp",
		name: "DTP / typing / resume",
		hint: "Typing, resume, letters",
		unit: "job",
		price: 50,
		enabled: true,
	},
	{
		id: "formhelp",
		name: "Online form help",
		hint: "Applications, tickets, exams",
		unit: "form",
		price: 50,
		enabled: true,
	},
	{
		id: "browsing",
		name: "Internet browsing",
		hint: "PC session timer billing",
		unit: "30 min",
		price: 20,
		enabled: true,
	},
];

export const defaultSettings: Settings = {
	shopName: "",
	qrTagline: "",
	shopLogoDataUrl: "",
	qrStandeeBgPreset: "lavender",
	qrStandeeBgColor: "#eeedff",
	qrStandeeBgImageDataUrl: "",
	ownerName: "",
	phone: "",
	address: "",
	deviceName: "Office PC",
	shopMode: false,
	darkMode: false,
	pricingEnabled: false,
	bwRate: 2,
	colourRate: 10,
	bwDuplexRate: 3,
	colourDuplexRate: 16,
	minimumOrder: 10,
	retentionDays: 1,
	maxUploadMb: 100,
	serverToken: Math.random().toString(36).slice(2, 10),
	serverPort: 8791,
	publicHostname: "",
	tunnelToken: "",
	services: defaultServices,
};

export const defaultOptions: PrintOptions = {
	colour: "bw",
	sides: "single",
	copies: 1,
	paper: "A4",
	pageRange: "",
	pagesPerSheet: 1,
};

export function quote(s: Settings, pages: number, o: PrintOptions): number {
	if (!s.pricingEnabled) return 0;
	const mult =
		o.paper === "A3"
			? 2
			: o.paper === "A5"
				? 0.6
				: o.paper === "Legal"
					? 1.5
					: 1;
	const rate =
		o.colour === "colour"
			? o.sides === "double"
				? s.colourDuplexRate
				: s.colourRate
			: o.sides === "double"
				? s.bwDuplexRate
				: s.bwRate;
	const units = o.sides === "double" ? Math.ceil(pages / 2) : pages;
	return Math.max(s.minimumOrder, Math.ceil(units * rate * mult * o.copies));
}

/** Pages that will hit the printer given total pages and optional range string. */
export function pagesToPrint(totalPages: number, pageRange: string): number {
	try {
		return parseRange(pageRange.trim() || `1-${totalPages}`, totalPages).length;
	} catch {
		return totalPages;
	}
}

export function parseRange(range: string, total: number): number[] {
	const t = range.trim();
	if (!t) return Array.from({ length: total }, (_, i) => i + 1);
	const out = new Set<number>();
	for (const part of t.split(",")) {
		const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
		if (!m)
			throw new Error(`Invalid page range: "${part.trim()}" (example: 1-5, 8)`);
		const a = Number(m[1]);
		const b = m[2] ? Number(m[2]) : a;
		if (a < 1 || b > total || a > b)
			throw new Error(`Page range ${a}-${b} is outside 1-${total}`);
		for (let i = a; i <= b; i++) out.add(i);
	}
	return [...out].sort((x, y) => x - y);
}

export const fmtSize = (n: number) =>
	n < 1024
		? `${n} B`
		: n < 1048576
			? `${(n / 1024).toFixed(1)} KB`
			: `${(n / 1048576).toFixed(2)} MB`;
export const uid = () =>
	Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const newToken = () => "PB-" + Math.floor(1000 + Math.random() * 9000);

const REQNO_KEY = "pb.reqno";
export function nextRequestNo(): number {
	const n = Math.max(1040, Number(localStorage.getItem(REQNO_KEY) ?? "1047"));
	const next = n + 1;
	localStorage.setItem(REQNO_KEY, String(next));
	return next;
}

export async function sha256(buf: ArrayBuffer): Promise<string> {
	const h = await crypto.subtle.digest("SHA-256", buf);
	return [...new Uint8Array(h)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}
