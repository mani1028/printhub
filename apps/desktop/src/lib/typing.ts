import type { GstLineItemInput, GstSettings } from "./gst";

export const TYPING_SERVICE_ID = "dtp";
export const TYPING_SERVICE_NAME = "Typing / DTP";

export type TypingMode = "page" | "flat";

export interface TypingConfig {
	defaultMode: TypingMode;
	perPage: number | null;
	flat: number | null;
}

export interface TypingServiceLike {
	id: string;
	name: string;
	hint?: string;
	unit?: string;
	price: number;
	enabled?: boolean;
	custom?: boolean;
	typing?: TypingConfig;
	variants?: { id: string; label: string; price: number }[];
}

export interface TypingWalkInItem {
	id: string;
	name: string;
	qty: number;
	unitPrice: number;
	total: number;
	serviceId?: string;
	typingMode?: TypingMode;
	typingPages?: number;
	note?: string;
}

export const EMPTY_TYPING_CONFIG: TypingConfig = {
	defaultMode: "page",
	perPage: null,
	flat: null,
};

export const roundMoney2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export function parseTypingRate(value: string | number | null | undefined): number | null {
	if (value === null || value === undefined) return null;
	if (typeof value === "string" && value.trim() === "") return null;
	const n = Number(value);
	if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return null;
	return roundMoney2(n);
}

export function getTypingConfig(services?: TypingServiceLike[] | null): TypingConfig {
	const s = services?.find((x) => x.id === TYPING_SERVICE_ID && !x.custom);
	const c = s?.typing;
	if (!c) return { ...EMPTY_TYPING_CONFIG };
	return {
		defaultMode: c.defaultMode === "flat" ? "flat" : "page",
		perPage: parseTypingRate(c.perPage),
		flat: parseTypingRate(c.flat),
	};
}

export function applyTypingConfig<T extends TypingServiceLike>(services: T[] | undefined, config: TypingConfig): T[] {
	const list = services ?? [];
	const clean: TypingConfig = {
		defaultMode: config.defaultMode === "flat" ? "flat" : "page",
		perPage: parseTypingRate(config.perPage),
		flat: parseTypingRate(config.flat),
	};
	let mode = clean.defaultMode;
	if (mode === "page" && clean.perPage === null && clean.flat !== null) mode = "flat";
	if (mode === "flat" && clean.flat === null && clean.perPage !== null) mode = "page";
	const rate = mode === "page" ? clean.perPage : clean.flat;
	const update = (s: T): T => ({
		...s,
		name: s.name === "DTP / typing / resume" ? TYPING_SERVICE_NAME : s.name,
		typing: clean,
		price: rate ?? 0,
		unit: mode === "page" ? "page" : "job",
	});
	if (list.some((s) => s.id === TYPING_SERVICE_ID && !s.custom)) {
		return list.map((s) => (s.id === TYPING_SERVICE_ID && !s.custom ? update(s) : s));
	}
	return [
		...list,
		update({
			id: TYPING_SERVICE_ID,
			name: TYPING_SERVICE_NAME,
			hint: "Typing, resume, letters",
			unit: "page",
			price: 0,
			enabled: true,
		} as unknown as T),
	];
}

export type TypingCalc =
	| { ok: true; pages: number; qty: number; unitPrice: number; total: number; mode: TypingMode }
	| { ok: false; error: "pages" | "rate" };

export function calculateTyping(config: TypingConfig, mode: TypingMode, pagesInput: string | number): TypingCalc {
	const pages =
		typeof pagesInput === "string" && pagesInput.trim() === "" ? NaN : Number(pagesInput);
	if (!Number.isInteger(pages) || pages < 1 || pages > 9999) return { ok: false, error: "pages" };
	const raw = mode === "flat" ? config.flat : config.perPage;
	const rate = parseTypingRate(raw);
	if (rate === null) return { ok: false, error: "rate" };
	if (mode === "flat") {
		return { ok: true, pages, qty: 1, unitPrice: rate, total: roundMoney2(rate), mode };
	}
	return { ok: true, pages, qty: pages, unitPrice: rate, total: roundMoney2(pages * rate), mode };
}

export function buildTypingItem(
	id: string,
	config: TypingConfig,
	mode: TypingMode,
	pagesInput: string | number,
	note = "",
): TypingWalkInItem | null {
	const calc = calculateTyping(config, mode, pagesInput);
	if (!calc.ok) return null;
	const cleanNote = note.trim().slice(0, 120);
	return {
		id,
		name: cleanNote ? TYPING_SERVICE_NAME + " · " + cleanNote : TYPING_SERVICE_NAME,
		qty: calc.qty,
		unitPrice: calc.unitPrice,
		total: calc.total,
		serviceId: TYPING_SERVICE_ID,
		typingMode: mode,
		typingPages: calc.pages,
		...(cleanNote ? { note: cleanNote } : {}),
	};
}

export function isTypingItem(it: { name?: string; serviceId?: string } | null | undefined): boolean {
	if (!it) return false;
	if (it.serviceId) return it.serviceId === TYPING_SERVICE_ID;
	const n = (it.name || "").trim().toLowerCase();
	return (
		n === "typing / dtp" ||
		n.startsWith("typing / dtp · ") ||
		n === "dtp / typing / resume" ||
		n.startsWith("dtp / typing / resume · ")
	);
}

export interface TypingJobLike {
	status?: string;
	kind?: string;
	serviceId?: string;
	pages?: number;
	amount?: number;
	walkInItems?: TypingWalkInItem[];
	requestedServices?: { id: string; name?: string; price: number }[];
}

export function typingTotalsForJob(j: TypingJobLike): { jobs: number; lines: number; pages: number; amount: number } {
	const out = { jobs: 0, lines: 0, pages: 0, amount: 0 };
	if (j.status === "cancelled") return out;
	if (j.walkInItems?.length) {
		for (const it of j.walkInItems) {
			if (!isTypingItem(it)) continue;
			out.lines += 1;
			out.pages += Number(it.typingPages ?? it.qty) || 0;
			out.amount += Number(it.total) || 0;
		}
	} else if (j.kind === "service" && j.serviceId === TYPING_SERVICE_ID) {
		out.lines = 1;
		out.pages = Number(j.pages) || 0;
		out.amount = Number(j.amount) || 0;
	} else if (j.requestedServices?.length) {
		for (const s of j.requestedServices) {
			if (s.id !== TYPING_SERVICE_ID) continue;
			out.lines += 1;
			out.pages += Number(j.pages) || 0;
			out.amount += Number(s.price) || 0;
		}
	}
	out.amount = roundMoney2(out.amount);
	out.jobs = out.lines > 0 ? 1 : 0;
	return out;
}

export function typingTotals(jobs: TypingJobLike[]) {
	const out = { jobs: 0, lines: 0, pages: 0, amount: 0 };
	for (const j of jobs) {
		const v = typingTotalsForJob(j);
		out.jobs += v.jobs;
		out.lines += v.lines;
		out.pages += v.pages;
		out.amount += v.amount;
	}
	out.amount = roundMoney2(out.amount);
	return out;
}

export function typingGstLine(
	item: Pick<TypingWalkInItem, "name" | "qty" | "unitPrice">,
	gst?: Pick<GstSettings, "serviceRates"> | null,
): GstLineItemInput {
	const cfg = gst?.serviceRates?.[TYPING_SERVICE_ID];
	return {
		description: item.name,
		sacHsn: cfg?.sacHsn || "",
		quantity: item.qty,
		unitPrice: item.unitPrice,
		gstRate: cfg?.rate || 0,
	};
}

export function reportTypingMapping(j: TypingJobLike & { requestedServices?: { id: string; name?: string; price: number }[] }) {
	const requested = j.requestedServices?.map((s) =>
		s.id === TYPING_SERVICE_ID ? TYPING_SERVICE_NAME : (s.name ?? ""),
	);
	if (j.walkInItems?.length) {
		return {
			requestedServices: requested,
			billItems: j.walkInItems.map((it) => ({
				name: isTypingItem(it) ? TYPING_SERVICE_NAME : it.name,
				qty: it.qty,
				price: it.unitPrice,
				total: it.total,
			})),
		};
	}
	if (j.kind === "service" && j.serviceId === TYPING_SERVICE_ID) {
		return {
			requestedServices: requested,
			billItems: [{ name: TYPING_SERVICE_NAME, qty: 1, price: Number(j.amount) || 0, total: Number(j.amount) || 0 }],
		};
	}
	if (j.kind === "print" && requested?.includes(TYPING_SERVICE_NAME) && j.requestedServices) {
		// Preserve the printing charge separately when a print job includes typing.
		const services = j.requestedServices.map((s, i) => ({
			name: requested[i],
			qty: 1,
			price: Number(s.price) || 0,
			total: Number(s.price) || 0,
		}));
		const serviceSum = services.reduce((sum, s) => sum + s.total, 0);
		const total = Number(j.amount) || 0;
		if (serviceSum <= total) {
			const printing = roundMoney2(total - serviceSum);
			return {
				requestedServices: requested,
				billItems: printing > 0
					? [{ name: "Document Print", qty: 1, price: printing, total: printing }, ...services]
					: services,
			};
		}
	}
	return { requestedServices: requested, billItems: undefined };
}
