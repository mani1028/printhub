export type PickupAgeFilter = "all" | "hour" | "day" | "3days" | "week";

export interface PickupReminderSettings {
	enabled: boolean;
	/** Local time, HH:MM. */
	time: string;
}

export const DEFAULT_PICKUP_REMINDER: PickupReminderSettings = {
	enabled: false,
	time: "20:00",
};

export interface PickupJobLike {
	id: string;
	token: string;
	title: string;
	kind?: string;
	status: string;
	createdAt: number;
	updatedAt?: number;
	history?: { status: string; at: number }[];
	customerName?: string;
	customerPhone?: string;
	khataAccountId?: string;
	khataAccountName?: string;
	pages?: number;
	amount?: number;
	paid?: boolean;
	paymentMethod?: string;
	customerEstimate?: { total: number };
}

export function isPendingPickup(
	job: Pick<PickupJobLike, "status">,
	printerState?: string | null,
): boolean {
	if (job.status === "ready" || job.status === "printed") return true;
	return job.status === "printing" && printerState === "printed";
}

export function pickupReadyAt(job: PickupJobLike): number {
	const h = job.history ?? [];
	for (let i = h.length - 1; i >= 0; i--) {
		if ((h[i].status === "ready" || h[i].status === "printed") && Number.isFinite(h[i].at) && h[i].at > 0) {
			return h[i].at;
		}
	}
	if (job.updatedAt && Number.isFinite(job.updatedAt) && job.updatedAt > 0) return job.updatedAt;
	return Number.isFinite(job.createdAt) ? job.createdAt : 0;
}

export type PickupAgeUnit = "minutes" | "hours" | "days";

export function pickupAge(job: PickupJobLike, now: number): { ms: number; unit: PickupAgeUnit; value: number } {
	const start = pickupReadyAt(job);
	const ms = start > 0 ? Math.max(0, now - start) : 0;
	const minutes = Math.floor(ms / 60000);
	if (minutes < 60) return { ms, unit: "minutes", value: minutes };
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return { ms, unit: "hours", value: hours };
	return { ms, unit: "days", value: Math.floor(hours / 24) };
}

const MIN_AGE: Record<PickupAgeFilter, number> = {
	all: 0,
	hour: 3600000,
	day: 86400000,
	"3days": 3 * 86400000,
	week: 7 * 86400000,
};

export interface PickupAccountLike {
	id: string;
	name: string;
	phone?: string;
}

export function pickupContact(job: PickupJobLike, accounts: PickupAccountLike[] = []): { name: string; phone: string } {
	const acc = job.khataAccountId ? accounts.find((a) => a.id === job.khataAccountId) : undefined;
	return {
		name: job.customerName?.trim() || acc?.name?.trim() || job.khataAccountName?.trim() || "",
		phone: job.customerPhone?.trim() || acc?.phone?.trim() || "",
	};
}

export function pickupAmountDue(job: PickupJobLike, fallback = 0): number {
	if (job.paid || job.paymentMethod === "khata") return 0;
	const amount = Number(job.amount) || 0;
	if (amount > 0) return Math.round(amount * 100) / 100;
	const alt = fallback > 0 ? fallback : Number(job.customerEstimate?.total) || 0;
	return Math.max(0, Math.round(alt * 100) / 100);
}

export function canMovePickupToKhata(job: PickupJobLike, fallback = 0): boolean {
	return isPendingPickup(job, "printed") && !job.paid && job.paymentMethod !== "khata" && pickupAmountDue(job, fallback) > 0;
}

export function pendingPickups<T extends PickupJobLike>(
	jobs: T[],
	printerStates?: Record<string, { state?: string } | undefined>,
): T[] {
	return jobs.filter((j) => isPendingPickup(j, printerStates?.[j.id]?.state));
}

export function filterPendingPickups<T extends PickupJobLike>(
	jobs: T[],
	opts: {
		now: number;
		query?: string;
		age?: PickupAgeFilter;
		printerStates?: Record<string, { state?: string } | undefined>;
		accounts?: PickupAccountLike[];
	},
): T[] {
	const q = (opts.query ?? "").trim().toLowerCase();
	const min = MIN_AGE[opts.age ?? "all"] ?? 0;
	return pendingPickups(jobs, opts.printerStates)
		.filter((j) => {
			if (min > 0 && pickupAge(j, opts.now).ms < min) return false;
			if (!q) return true;
			const contact = pickupContact(j, opts.accounts);
			return [j.token, j.title, contact.name, contact.phone].some((v) =>
				(v || "").toLowerCase().includes(q),
			);
		})
		.sort((a, b) => pickupReadyAt(a) - pickupReadyAt(b));
}

export function localDayKey(now: Date): string {
	return (
		now.getFullYear() +
		"-" +
		String(now.getMonth() + 1).padStart(2, "0") +
		"-" +
		String(now.getDate()).padStart(2, "0")
	);
}

export function shouldShowPickupReminder(
	settings: PickupReminderSettings | undefined,
	now: Date,
	pendingCount: number,
	lastShownDay: string | null,
): boolean {
	if (!settings?.enabled || pendingCount <= 0) return false;
	if (lastShownDay === localDayKey(now)) return false;
	const [rawHour, rawMinute, ...rest] = (settings.time || DEFAULT_PICKUP_REMINDER.time).split(":");
	const valid = rest.length === 0 && rawHour !== undefined && rawMinute !== undefined && rawHour.length === 2 && rawMinute.length === 2 && Number.isInteger(Number(rawHour)) && Number.isInteger(Number(rawMinute)) && Number(rawHour) >= 0 && Number(rawHour) < 24 && Number(rawMinute) >= 0 && Number(rawMinute) < 60;
	const hour = valid ? Number(rawHour) : 20;
	const minute = valid ? Number(rawMinute) : 0;
	return now.getHours() * 60 + now.getMinutes() >= hour * 60 + minute;
}
