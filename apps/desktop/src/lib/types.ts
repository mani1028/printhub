import type { GstInvoiceRecord, GstSettings } from "./gst";
import type { PrinterRule } from "./printerRouter";
export type { PrinterColorRole, PrinterRule } from "./printerRouter";
import type { InkMode } from "./inkModes";
import type { LanguageCode } from "../i18n/types";
import type { TypingConfig, TypingMode } from "./typing";
import type { PickupReminderSettings } from "./pickups";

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
	/** Per-document Ink Saver override. Unset follows Settings (default Normal). */
	inkMode?: InkMode;
	/** Strength 5-100 for the Custom ink mode. */
	inkStrength?: number;
	/** Customer-visible approval required before Text Only prints. */
	inkTextOnlyApproved?: boolean;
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
	/** Times Ink Saver was applied to reach this file (1 = first ink-saver copy). */
	inkSaverCount?: number;
	/** Mode label of the last Ink Saver pass, e.g. "Smart Saver". */
	inkSaverMode?: string;
	/** Id of the true original document (carried forward on repeat passes). */
	inkSaverOriginalId?: string;
};

export type JobStatus =
	| "received"
	| "approved"
	| "printing"
	| "ready"
	| "collected"
	| "failed"
	| "cancelled";

export type StaffRole = "owner" | "cashier" | "operator";

export type StaffMember = {
	id: string;
	name: string;
	role: StaffRole;
	pin: string;
	active: boolean;
	phoneToken: string;
	createdAt: number;
};

export type ShopRole = "hub" | "station" | "standalone";

export type AutoDeletePolicy = "off" | "1h" | "6h" | "eod";

export type RequestedService = {
	id: string;
	name: string;
	price: number;
	unit?: string;
};

export type PaymentMethod = "cash" | "upi" | "khata";

export type KhataAccount = {
	id: string;
	name: string;
	phone?: string;
	notes?: string;
	createdAt: number;
};

export type KhataEntry = {
	id: string;
	accountId: string;
	kind: "charge" | "payment";
	amount: number;
	method?: "cash" | "upi";
	jobId?: string;
	reference?: string;
	note?: string;
	createdAt: number;
};

export type Job = {
	id: string;
	requestNo: number;
	token: string;
	/** Original token when created via customer "Print again from history". */
	reprintOf?: string;
	/** Optional GST Tax Invoice attached to this job or walk-in bill. */
	gstInvoice?: GstInvoiceRecord;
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
	updatedAt?: number;
	history?: { status: JobStatus; at: number; staffName?: string; stationName?: string }[];
	paid?: boolean;
	paymentMethod?: PaymentMethod;
	khataAccountId?: string;
	khataAccountName?: string;
	requestedServices?: RequestedService[];
	actedByStaffId?: string;
	actedByStaffName?: string;
	stationName?: string;
	claimedByStation?: string;
	version?: number;
	/** OS printer this request was routed to (shown as Printing / Queued / Printed badge). */
	assignedPrinter?: string;
	/** Ink Saver metadata mirrored from the document (times applied / mode / original). */
	inkSaverCount?: number;
	inkSaverMode?: string;
	inkSaverOriginalId?: string;
	/** True when the file on disk was cleared by the Auto-Delete Privacy Timer (billing metadata kept). */
	fileAutoDeleted?: boolean;
	/** Optional customer mobile number (for WhatsApp bills / reminders). */
	customerPhone?: string;
	/** Live estimate the customer saw on the upload page before submitting. */
	customerEstimate?: CustomerEstimate;
	/** Line items for a fast walk-in counter bill. */
	walkInItems?: WalkInItem[];
};

export type CustomerEstimate = {
	total: number;
	pages: number;
	summary: string;
	hasCounterPriced?: boolean;
};

export type WalkInItem = {
	id: string;
	name: string;
	qty: number;
	unitPrice: number;
	total: number;
	serviceId?: string;
	typingMode?: TypingMode;
	typingPages?: number;
	note?: string;
};

export type WhatsAppTemplates = {
	billPaid: string;
	billUnpaid: string;
	khataReminder: string;
	readyAlert?: string;
	pickupReminder?: string;
};

/** One type / size of a service with its own price, e.g. "4×6" ₹120. */
export interface ServiceVariant {
	id: string;
	label: string;
	/** Price in ₹. */
	price: number;
}

export type ServiceDef = {
	id: string;
	name: string;
	hint: string;
	unit: string;
	price: number;
	enabled: boolean;
	/** Pinned by the shop owner as a top service on the customer upload page. */
	featured?: boolean;
	/** True for services added by the shop owner (the 9 built-ins leave this unset). */
	custom?: boolean;
	/** Optional types / sizes with their own prices. */
	variants?: ServiceVariant[];
	/** Owner-configured Typing / DTP rates. Null means not set. */
	typing?: TypingConfig;
};

/** Lowest price a customer can pay: cheapest type/size when the service has any, else the base rate. */
export function serviceMinPrice(s: Pick<ServiceDef, "price" | "variants">): number {
	return s.variants && s.variants.length > 0
		? Math.min(...s.variants.map((v) => v.price))
		: s.price;
}

/** Service shape sent to the customer upload page (local LAN server + Cloud Bridge). */
export function shopServicePayload(svc: ServiceDef) {
	return {
		id: svc.id,
		name: svc.name,
		hint: svc.hint,
		unit: svc.unit,
		price: svc.price,
		featured: Boolean(svc.featured),
		variants: (svc.variants ?? []).map((v) => ({ label: v.label, price: v.price })),
	};
}

/**
 * Sanitise saved services. Keeps EVERY saved service (built-in or custom, even
 * unknown ids) and their variants; only falls back to the defaults when nothing
 * valid is saved. Older saves without custom/variants load unchanged.
 */
export function normalizeServices(raw: unknown): ServiceDef[] {
	if (!Array.isArray(raw)) return defaultServices;
	const out: ServiceDef[] = [];
	const seen = new Set<string>();
	for (const item of raw) {
		if (!item || typeof item !== "object") continue;
		const r = item as Record<string, unknown>;
		const id = typeof r.id === "string" ? r.id.trim() : "";
		const name = typeof r.name === "string" ? r.name : "";
		if (!id || !name.trim() || seen.has(id)) continue;
		seen.add(id);
		const price = Number(r.price);
		const svc: ServiceDef = {
			...(r as unknown as ServiceDef),
			id,
			name,
			hint: typeof r.hint === "string" ? r.hint : "",
			unit: typeof r.unit === "string" ? r.unit : "",
			price: Number.isFinite(price) && price >= 0 ? price : 0,
			enabled: r.enabled !== false,
		};
		if (Array.isArray(r.variants)) {
			const variants: ServiceVariant[] = [];
			const vSeen = new Set<string>();
			r.variants.forEach((v, i) => {
				if (!v || typeof v !== "object") return;
				const vr = v as Record<string, unknown>;
				const label = typeof vr.label === "string" ? vr.label.trim() : "";
				if (!label) return;
				const vp = Number(vr.price);
				let vid = typeof vr.id === "string" && vr.id ? vr.id : "v" + (i + 1);
				while (vSeen.has(vid)) vid += "_";
				vSeen.add(vid);
				variants.push({ id: vid, label, price: Number.isFinite(vp) && vp >= 0 ? vp : 0 });
			});
			if (variants.length) svc.variants = variants;
			else delete svc.variants;
		}
		if (id === "dtp" && !svc.custom && svc.name === "DTP / typing / resume") {
			svc.name = "Typing / DTP";
		}
		out.push(svc);
	}
	return out.length ? out : defaultServices;
}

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
	/** App & default customer page language. */
	language?: LanguageCode;
	pricingEnabled: boolean; // OFF by default at launch
	/** Rush hour: Fast print / Print dialog marks the bill Paid (Cash) when the job finishes printing. */
	autoMarkPaidOnPrint?: boolean;
	/** Cash / UPI payment tracking on Print requests and Billing. Enabled unless explicitly false. */
	paymentTrackingEnabled?: boolean;
	bwRate: number;
	colourRate: number;
	bwDuplexRate: number;
	colourDuplexRate: number;
	minimumOrder: number;
	retentionDays: number;
	/** Auto-delete completed/printed customer files on disk ("off" | "1h" | "6h" | "eod"). */
	autoDeletePolicy?: AutoDeletePolicy;
	/** Token queue display (counter pickup board) customization. Missing = defaults. */
	queueDisplay?: QueueDisplaySettings;
	/** Max customer PDF/file size in MB (default 100). Applied to PrintHub Cloud channel. */
	maxUploadMb: number;
	serverToken: string;
	serverPort: number;
	/** Optional Cloudflare hostname fallback when not using PrintHub Cloud. */
	publicHostname: string;
	/** Cloudflare named-tunnel token; never put in the QR URL. */
	tunnelToken: string;
	services: ServiceDef[];
	/** How many top services the customer upload page highlights: 2 (default) or 4. */
	featuredServiceCount?: 2 | 4;
	upiId?: string;
	/** Compressed data URL of the shop's own merchant QR (PhonePe/Paytm/GPay standee). Optional. */
	upiQrImage?: string;
	/** Which QR Billing → Collect shows. Default "upi_id" (dynamic amount QR). */
	upiMode?: "upi_id" | "merchant_qr";
	receiptFooter?: string;
	/** Owner switch for phone UPI pay. Off until the shop turns it on. */
	upiCollectEnabled?: boolean;
	/** Default Ink Saver for every print. `standard` is Normal (original unchanged). */
	inkSaverMode?: InkMode;
	/** Persisted state schema version (v2+). */
	schemaVersion?: number;
	/** Mobile-Only Shop Mode: print from phone OS print sheet without counter PC printer. */
	mobileOnlyMode?: boolean;
	/** Local-only layout preview for ad slots (default false; live ads stay OFF until remote flag turns on). */
	previewAds?: boolean;
	/** Show the planned sample ad placements (banner + muted video) on the customer upload page. Default ON while previewing layouts. */
	sampleAdsPreview?: boolean;
	/** Per-printer On/Off switch and colour role, keyed by OS printer name. */
	printerRules?: Record<string, PrinterRule>;
	/** Persisted staff companion key so /staff phone bookmarks survive restarts. */
	staffKey?: string;
	/** Remember whether Customer QR receiving was ON so it auto-starts on app reopen. */
	receivingEnabled?: boolean;
	/** Multi-PC shop role: Main Hub PC (default) or Station PC connected over shop Wi-Fi. */
	shopRole?: ShopRole;
	/** true once the owner picked Main Hub / Independent by hand; false/undefined = Automatic (follows the shop's Main Hub). */
	shopRoleManual?: boolean;
	/** Main Hub PC LAN URL when this PC is a Station PC (e.g. http://192.168.1.10:8791). */
	hubUrl?: string;
	/** Shared Hub connect token (generated on Main Hub PC, entered on Station PCs). */
	hubToken?: string;
	/** Friendly label for this counter (e.g. Reception PC, Counter 2). */
	stationName?: string;
	/** Shop staff members with roles, 4-digit PINs, and individual revocable phone tokens. */
	staff?: StaffMember[];
	/** Customisable WhatsApp click-to-chat message templates. */
	whatsappTemplates?: WhatsAppTemplates;
	/** Optional local end-of-day reminder for uncollected jobs. Off by default. */
	pickupReminder?: PickupReminderSettings;
	/** Optional GST billing settings (toggle, GSTIN, per-service SAC/HSN & rates, FY counters). */
	gst?: GstSettings;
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
		name: "Typing / DTP",
		hint: "Typing, resume, letters",
		unit: "job",
		price: 0,
		enabled: true,
		typing: { defaultMode: "page", perPage: null, flat: null },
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
	autoMarkPaidOnPrint: false,
	paymentTrackingEnabled: true,
	bwRate: 2,
	colourRate: 10,
	bwDuplexRate: 3,
	colourDuplexRate: 16,
	minimumOrder: 10,
	retentionDays: 1,
	autoDeletePolicy: "off",
	maxUploadMb: 100,
	/** Permanent customer path: /s/{serverToken} on LAN; preferred /b/{slug} on cloud. */
	serverToken: "",
	serverPort: 8791,
	publicHostname: "",
	tunnelToken: "",
	services: defaultServices,
	upiId: "",
	receiptFooter: "Thank you.",
	upiCollectEnabled: false,
	inkSaverMode: "standard",
	schemaVersion: 2,
	mobileOnlyMode: false,
	previewAds: false,
	sampleAdsPreview: true,
	printerRules: {},
	shopRole: "hub",
	shopRoleManual: false,
	hubUrl: "",
	hubToken: "",
	stationName: "",
	staff: [],
};

export const defaultOptions: PrintOptions = {
	colour: "bw",
	sides: "single",
	copies: 1,
	paper: "A4",
	pageRange: "",
	pagesPerSheet: 1,
};

/** Sum of the finishing add-ons (Spiral binding, Lamination, ...) a customer attached; 0 when pricing is off. */
export function requestedServicesTotal(
	s: Pick<Settings, "pricingEnabled">,
	list?: RequestedService[],
): number {
	if (!s.pricingEnabled || !list) return 0;
	return list.reduce((t, x) => t + (Number(x.price) > 0 ? Number(x.price) : 0), 0);
}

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

export const MAX_SERVICE_QTY = 10_000;

export function clampServiceQty(value: number): number {
	const n = Math.floor(Number(value) || 1);
	return Math.max(1, Math.min(MAX_SERVICE_QTY, n));
}

export function uid(): string {
	return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
		? crypto.randomUUID()
		: `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

let requestSeq = 0;
export function nextRequestNo(): number {
	requestSeq += 1;
	try {
		const prev = Number(localStorage.getItem("pb.requestSeq") || "0") || 0;
		const next = Math.max(prev + 1, requestSeq);
		requestSeq = next;
		localStorage.setItem("pb.requestSeq", String(next));
		return next;
	} catch {
		return requestSeq;
	}
}

export function newToken(existing: string[] = []): string {
	const used = new Set(existing.map((t) => t.toUpperCase()));
	for (let i = 0; i < 50; i++) {
		const n = Math.floor(1000 + Math.random() * 9000);
		const tok = `PB-${n}`;
		if (!used.has(tok)) return tok;
	}
	return `PB-${Date.now().toString().slice(-4)}`;
}

export async function sha256(buf: ArrayBuffer): Promise<string> {
	if (typeof crypto !== "undefined" && crypto.subtle) {
		const digest = await crypto.subtle.digest("SHA-256", buf);
		return Array.from(new Uint8Array(digest))
			.map((b) => b.toString(16).padStart(2, "0"))
			.join("");
	}
	return `len-${buf.byteLength}`;
}

export function fmtSize(bytes: number): string {
	const b = Math.max(0, Number(bytes) || 0);
	if (b < 1024) return `${b} B`;
	if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
	return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPrintedJob(job: Job): boolean {
	return job.status === "ready" || job.status === "collected" || job.status === "printing";
}

export function isBillableJob(job: Job): boolean {
	if (job.status === "cancelled" || job.status === "failed") return false;
	return job.amount > 0 || Boolean(job.paid);
}

export function printedUnpaidJobs(jobs: Job[]): Job[] {
	return jobs.filter((j) => isPrintedJob(j) && !j.paid && j.amount > 0 && j.paymentMethod !== "khata");
}

const RECEIVE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

/** Stable slug from shop name (LAN /s/… and preferred cloud /b/…). */
export function shopNameToReceiveSlug(shopName: string): string {
	let s = (shopName || "")
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48);
	if (!s) s = "shop";
	return s;
}

export function normalizeReceiveSlug(token: string | undefined): string {
	const t = (token ?? "").trim().toLowerCase();
	if (!t || !RECEIVE_SLUG_RE.test(t)) return "";
	return t;
}

export function receiveSlugForSettings(
	s: Pick<Settings, "shopName" | "serverToken">,
): string {
	const saved = normalizeReceiveSlug(s.serverToken);
	if (saved) return saved;
	return shopNameToReceiveSlug(s.shopName);
}

/** Persist a non-empty receive slug so restarts keep the same QR path. */
export function ensurePersistedReceiveSlug(settings: Settings): Settings {
	const slug = receiveSlugForSettings(settings);
	if (slug === settings.serverToken) return settings;
	return { ...settings, serverToken: slug };
}

export function newPhoneToken(): string {
	const raw = uid().replace(/[^a-zA-Z0-9]/g, "");
	return ("ph_" + raw).slice(0, 28);
}

/** Token queue display (counter pickup board) customization. */
export type QueueDisplayTheme = "match" | "light" | "dark";
export type QueueDisplaySettings = {
	/** OFF hides the Queue display button and shows a disabled notice on /queue. */
	enabled: boolean;
	/** Board theme: follow the app theme, or force light / dark. */
	theme: QueueDisplayTheme;
	/** OFF shows token numbers only (extra privacy). */
	showCustomerName: boolean;
	/** OFF shows Ready for pickup + Now printing only. */
	showWaitingList: boolean;
	/** Counter message shown at the bottom of the board. */
	footerMessage: string;
	/** Mirrors the app dark mode so "match" boards on TVs follow the app. */
	appDark?: boolean;
};
export const DEFAULT_QUEUE_DISPLAY: QueueDisplaySettings = {
	enabled: true,
	theme: "match",
	showCustomerName: true,
	showWaitingList: true,
	footerMessage: "Please collect your prints at the counter",
};
export function normalizeQueueDisplay(raw?: Partial<QueueDisplaySettings> | null): QueueDisplaySettings {
	const r = raw && typeof raw === "object" ? raw : {};
	const theme: QueueDisplayTheme = r.theme === "light" || r.theme === "dark" ? r.theme : "match";
	const footer = typeof r.footerMessage === "string" ? r.footerMessage.trim().slice(0, 120) : "";
	return {
		enabled: r.enabled !== false,
		theme,
		showCustomerName: r.showCustomerName !== false,
		showWaitingList: r.showWaitingList !== false,
		footerMessage: footer || DEFAULT_QUEUE_DISPLAY.footerMessage,
		appDark: r.appDark === true,
	};
}
