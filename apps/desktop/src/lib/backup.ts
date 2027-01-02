import type {
	Job,
	KhataAccount,
	KhataEntry,
	Settings,
	StaffMember,
} from "./types";
import { isLanguageCode, LANGUAGE_STORAGE_KEY, readStoredLanguage, setAppLanguage } from "../i18n";
import {
	KHATA_ACCOUNTS_KEY,
	KHATA_ENTRIES_KEY,
	loadKhataAccounts,
	loadKhataEntries,
} from "./khata";

/* ------------------------------------------------------------------ *
 * 1-Click Local Backup & Restore.
 * One versioned JSON file with shop operational data only:
 * settings (incl. services, pricing, printer preferences), Khata
 * accounts + ledger, and billing / job history.
 * Never included: login session tokens, QR / tunnel / hub secrets,
 * staff PINs or staff phone tokens.
 * ------------------------------------------------------------------ */

export const BACKUP_APP = "PrintHub";
export const BACKUP_SCHEMA_VERSION = 1;

const SETTINGS_KEY = "pb.settings";
const JOBS_KEY = "pb.jobs";
const REQUEST_SEQ_KEY = "pb.requestSeq";

/** Settings fields that are secrets and must never be written to a backup. */
const SECRET_SETTING_KEYS = [
	"serverToken",
	"tunnelToken",
	"staffKey",
	"hubToken",
] as const;

type SafeStaff = Omit<StaffMember, "pin" | "phoneToken"> &
	Partial<Pick<StaffMember, "pin" | "phoneToken">>;

export type BackupSettings = Partial<Omit<Settings, "staff">> & {
	staff?: SafeStaff[];
};

export type ShopBackupData = {
	settings: BackupSettings | null;
	khataAccounts: KhataAccount[];
	khataEntries: KhataEntry[];
	jobs: Job[];
	requestSeq?: number;
};

export type ShopBackupSummary = {
	regularsCount: number;
	khataEntriesCount: number;
	jobsCount: number;
	servicesCount: number;
};

export type ShopBackup = {
	app: typeof BACKUP_APP;
	schemaVersion: typeof BACKUP_SCHEMA_VERSION;
	exportedAt: string;
	shopName: string;
	summary: ShopBackupSummary;
	data: ShopBackupData;
};

export type ShopBackupPreview = ShopBackupSummary & {
	shopName: string;
	exportedAt: string;
	data: ShopBackupData;
};

export type ParseResult =
	| { ok: true; preview: ShopBackupPreview }
	| { ok: false; error: string };

function safeParse<T>(raw: string | null, fallback: T): T {
	if (!raw) return fallback;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

/** Removes secrets from settings before they go into a backup file. */
export function stripSecrets(settings: Settings | BackupSettings): BackupSettings {
	const copy: Record<string, unknown> = { ...(settings as Record<string, unknown>) };
	for (const k of SECRET_SETTING_KEYS) delete copy[k];
	if (Array.isArray(copy.staff)) {
		copy.staff = (copy.staff as StaffMember[]).map((m) => {
			const { pin: _pin, phoneToken: _tok, ...rest } = m ?? ({} as StaffMember);
			return rest;
		});
	}
	return copy as BackupSettings;
}

function servicesCountOf(settings: BackupSettings | null | undefined): number {
	return Array.isArray(settings?.services) ? settings!.services!.length : 0;
}

export function backupFileName(d = new Date()): string {
	const p = (n: number) => String(n).padStart(2, "0");
	return (
		"printhub-backup-" +
		d.getFullYear() +
		"-" +
		p(d.getMonth() + 1) +
		"-" +
		p(d.getDate()) +
		".json"
	);
}

/** Builds the backup object from current app state (falls back to storage). */
export function buildShopBackup(input?: {
	settings?: Settings;
	jobs?: Job[];
	khataAccounts?: KhataAccount[];
	khataEntries?: KhataEntry[];
}): ShopBackup {
	const settings =
		input?.settings ??
		safeParse<Settings | null>(localStorage.getItem(SETTINGS_KEY), null);
	const jobs = input?.jobs ?? safeParse<Job[]>(localStorage.getItem(JOBS_KEY), []);
	const khataAccounts = input?.khataAccounts ?? loadKhataAccounts();
	const khataEntries = input?.khataEntries ?? loadKhataEntries();
	const seq = Number(localStorage.getItem(REQUEST_SEQ_KEY) || "0") || 0;
	const safeSettings = settings ? stripSecrets(settings) : null;
	return {
		app: BACKUP_APP,
		schemaVersion: BACKUP_SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		shopName: settings?.shopName ?? "",
		summary: {
			regularsCount: khataAccounts.length,
			khataEntriesCount: khataEntries.length,
			jobsCount: jobs.length,
			servicesCount: servicesCountOf(safeSettings),
		},
		data: {
			settings: safeSettings,
			khataAccounts,
			khataEntries,
			jobs,
			...(seq ? { requestSeq: seq } : {}),
		},
	};
}

/** Builds the backup and downloads it as printhub-backup-YYYY-MM-DD.json. */
export function downloadShopBackup(
	input?: Parameters<typeof buildShopBackup>[0],
): ShopBackup {
	const backup = buildShopBackup(input);
	const a = document.createElement("a");
	a.href = URL.createObjectURL(
		new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
	);
	a.download = backupFileName();
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 2000);
	return backup;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
	Boolean(v) && typeof v === "object" && !Array.isArray(v);

const NOT_BACKUP =
	"This file is not a PrintHub backup. Please choose a printhub-backup file you downloaded from Settings.";

/** Strictly validates a backup file's text and returns a safe preview. */
export function parseShopBackup(jsonText: string): ParseResult {
	let raw: unknown;
	try {
		raw = JSON.parse(jsonText);
	} catch {
		return { ok: false, error: "This file could not be read. It is not a valid backup file." };
	}
	if (!isObj(raw)) return { ok: false, error: NOT_BACKUP };
	if (raw.app !== BACKUP_APP) return { ok: false, error: NOT_BACKUP };
	if (raw.schemaVersion !== BACKUP_SCHEMA_VERSION)
		return {
			ok: false,
			error:
				"This backup was made by a different version of PrintHub and cannot be restored here.",
		};
	if (typeof raw.exportedAt !== "string" || Number.isNaN(Date.parse(raw.exportedAt)))
		return { ok: false, error: "This backup file is damaged (missing export date)." };
	if (!isObj(raw.data))
		return { ok: false, error: "This backup file is damaged (no data inside)." };
	const d = raw.data;
	const settings = d.settings == null ? null : d.settings;
	if (settings !== null && !isObj(settings))
		return { ok: false, error: "This backup file is damaged (shop settings are unreadable)." };
	if (settings && settings.services !== undefined && !Array.isArray(settings.services))
		return { ok: false, error: "This backup file is damaged (services list is unreadable)." };
	for (const [key, label] of [
		["khataAccounts", "Khata regulars"],
		["khataEntries", "Khata entries"],
		["jobs", "billing history"],
	] as const) {
		if (d[key] !== undefined && !Array.isArray(d[key]))
			return { ok: false, error: "This backup file is damaged (" + label + " unreadable)." };
	}
	const khataAccounts = ((d.khataAccounts as unknown[]) ?? []).filter(
		(a): a is KhataAccount =>
			isObj(a) && typeof a.id === "string" && typeof a.name === "string",
	);
	const khataEntries = ((d.khataEntries as unknown[]) ?? []).filter(
		(e): e is KhataEntry =>
			isObj(e) &&
			typeof e.id === "string" &&
			typeof e.accountId === "string" &&
			(e.kind === "charge" || e.kind === "payment") &&
			Number.isFinite(Number(e.amount)),
	);
	const jobs = ((d.jobs as unknown[]) ?? []).filter(
		(j): j is Job => isObj(j) && typeof j.id === "string",
	);
	// Never trust secrets that may have been added to a file by hand.
	const safeSettings = settings ? stripSecrets(settings as BackupSettings) : null;
	const seq = Number(d.requestSeq);
	return {
		ok: true,
		preview: {
			shopName: typeof raw.shopName === "string" ? raw.shopName : "",
			exportedAt: raw.exportedAt,
			regularsCount: khataAccounts.length,
			khataEntriesCount: khataEntries.length,
			jobsCount: jobs.length,
			servicesCount: servicesCountOf(safeSettings),
			data: {
				settings: safeSettings,
				khataAccounts,
				khataEntries,
				jobs,
				...(Number.isFinite(seq) && seq > 0 ? { requestSeq: seq } : {}),
			},
		},
	};
}

/**
 * Merges restored settings over the current ones, keeping this PC's own
 * secrets (QR slug, tunnel / hub tokens, staff key) and each staff
 * member's PIN / phone token when that staff member already exists here.
 */
export function mergeRestoredSettings(
	current: Settings,
	restored: BackupSettings | null,
): Settings {
	if (!restored) return current;
	const next: Settings = { ...current, ...(restored as Partial<Settings>) };
	next.serverToken = current.serverToken;
	next.tunnelToken = current.tunnelToken;
	if (current.staffKey !== undefined) next.staffKey = current.staffKey;
	if (current.hubToken !== undefined) next.hubToken = current.hubToken;
	if (Array.isArray(restored.staff)) {
		const cur = new Map((current.staff ?? []).map((m) => [m.id, m]));
		next.staff = restored.staff.map((m) => {
			const existing = cur.get(m.id);
			return {
				...(m as StaffMember),
				pin: existing?.pin ?? "",
				phoneToken: existing?.phoneToken ?? "",
			};
		});
	} else {
		next.staff = current.staff;
	}
	if (isLanguageCode(restored.language)) {
		next.language = restored.language;
		try { localStorage.setItem(LANGUAGE_STORAGE_KEY, restored.language); } catch {}
		void setAppLanguage(restored.language);
	}
	return next;
}

/** Writes restored Khata data to localStorage (state is updated by the caller). */
export function persistRestoredKhata(
	accounts: KhataAccount[],
	entries: KhataEntry[],
): void {
	localStorage.setItem(KHATA_ACCOUNTS_KEY, JSON.stringify(accounts));
	localStorage.setItem(KHATA_ENTRIES_KEY, JSON.stringify(entries));
}

/** Keeps request numbers moving forward after a restore. */
export function persistRestoredRequestSeq(jobs: Job[], seq?: number): void {
	const maxJob = jobs.reduce((m, j) => Math.max(m, Number(j.requestNo) || 0), 0);
	const cur = Number(localStorage.getItem(REQUEST_SEQ_KEY) || "0") || 0;
	const next = Math.max(cur, seq ?? 0, maxJob);
	if (next > 0) localStorage.setItem(REQUEST_SEQ_KEY, String(next));
}

export function backupSummaryParts(s: ShopBackupSummary): string[] {
	const plural = (n: number, one: string, many: string) =>
		n + " " + (n === 1 ? one : many);
	return [
		plural(s.regularsCount, "regular", "regulars"),
		plural(s.jobsCount, "bill", "bills"),
		plural(s.servicesCount, "service", "services"),
	];
}
