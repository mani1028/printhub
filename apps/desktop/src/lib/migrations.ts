import { inTauri, saveDataBackup } from "./tauri";
import {
	defaultServices,
	normalizeServices,
	defaultSettings,
	ensurePersistedReceiveSlug,
	type Job,
	type Settings,
} from "./types";

export const CURRENT_SCHEMA_VERSION = 2;
const SCHEMA_KEY = "pb.schemaVersion";
const BACKUPS_KEY = "pb.backups";
const MAX_LOCAL_BACKUPS = 5;

export type LocalBackupSnapshot = {
	id: string;
	label: string;
	schemaVersion: number;
	createdAt: number;
	data: {
		settings: string | null;
		jobs: string | null;
		docs: string | null;
		reqno: string | null;
	};
};

export type MigrationReport = {
	fromVersion: number;
	toVersion: number;
	migrated: boolean;
	backupId?: string;
	preservedJobs: number;
	preservedServices: number;
};

function getStore(storage?: Storage): Storage | null {
	if (storage) return storage;
	if (typeof localStorage !== "undefined") return localStorage;
	return null;
}

export function listLocalBackups(storage?: Storage): LocalBackupSnapshot[] {
	const store = getStore(storage);
	if (!store) return [];
	try {
		const raw = JSON.parse(store.getItem(BACKUPS_KEY) ?? "[]");
		return Array.isArray(raw) ? raw : [];
	} catch {
		return [];
	}
}

export function createBackupSnapshot(
	label = "manual",
	storage?: Storage,
): LocalBackupSnapshot | null {
	const store = getStore(storage);
	if (!store) return null;
	const schemaVersion = Number(store.getItem(SCHEMA_KEY) ?? "1") || 1;
	const snapshot: LocalBackupSnapshot = {
		id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
		label,
		schemaVersion,
		createdAt: Date.now(),
		data: {
			settings: store.getItem("pb.settings"),
			jobs: store.getItem("pb.jobs"),
			docs: store.getItem("pb.docs"),
			reqno: store.getItem("pb.reqno"),
		},
	};
	const existing = listLocalBackups(store);
	const next = [snapshot, ...existing].slice(0, MAX_LOCAL_BACKUPS);
	try {
		store.setItem(BACKUPS_KEY, JSON.stringify(next));
	} catch {
		// If localStorage is near quota, trim to latest 2 snapshots without throwing.
		try {
			store.setItem(BACKUPS_KEY, JSON.stringify(next.slice(0, 2)));
		} catch {}
	}
	if (inTauri && !storage) {
		void saveDataBackup(label, JSON.stringify(snapshot)).catch(() => {});
	}
	return snapshot;
}

function repairReceiveSlugInStore(store: Storage): void {
	const raw = store.getItem("pb.settings");
	if (!raw) return;
	try {
		const parsed = JSON.parse(raw) as Settings;
		const fixed = ensurePersistedReceiveSlug(parsed);
		if (fixed.serverToken !== parsed.serverToken) {
			store.setItem("pb.settings", JSON.stringify(fixed));
		}
	} catch {
		/* leave malformed settings for the app to surface */
	}
}

export function migratePersistedState(storage?: Storage): MigrationReport {
	const store = getStore(storage);
	if (!store) {
		return {
			fromVersion: CURRENT_SCHEMA_VERSION,
			toVersion: CURRENT_SCHEMA_VERSION,
			migrated: false,
			preservedJobs: 0,
			preservedServices: 0,
		};
	}

	const rawSettings = store.getItem("pb.settings");
	const rawJobs = store.getItem("pb.jobs");
	let parsedSettings: Partial<Settings> | null = null;
	try {
		parsedSettings = rawSettings ? JSON.parse(rawSettings) : null;
	} catch {
		parsedSettings = null;
	}

	const storedVersion =
		Number(store.getItem(SCHEMA_KEY) ?? parsedSettings?.schemaVersion ?? 1) || 1;

	if (storedVersion >= CURRENT_SCHEMA_VERSION) {
		repairReceiveSlugInStore(store);
		let jobsCount = 0;
		try {
			const j = rawJobs ? JSON.parse(rawJobs) : [];
			jobsCount = Array.isArray(j) ? j.length : 0;
		} catch {}
		return {
			fromVersion: storedVersion,
			toVersion: CURRENT_SCHEMA_VERSION,
			migrated: false,
			preservedJobs: jobsCount,
			preservedServices: Array.isArray(parsedSettings?.services)
				? parsedSettings.services.length
				: 0,
		};
	}

	// Always save a pre-migration backup snapshot before mutating anything.
	const backup = createBackupSnapshot(`pre-migrate-v${storedVersion}-to-v${CURRENT_SCHEMA_VERSION}`, store);

	// Migrate settings v1 -> v2 while preserving EVERY user field.
	let preservedServices = 0;
	if (parsedSettings && typeof parsedSettings === "object") {
		const mergedServices =
			Array.isArray(parsedSettings.services) && parsedSettings.services.length > 0
				? normalizeServices(parsedSettings.services)
				: defaultServices;
		preservedServices = mergedServices.length;
		const nextSettings = ensurePersistedReceiveSlug({
			...defaultSettings,
			...parsedSettings,
			services: mergedServices,
			mobileOnlyMode: parsedSettings.mobileOnlyMode ?? false,
			previewAds: parsedSettings.previewAds ?? false,
			sampleAdsPreview: parsedSettings.sampleAdsPreview ?? true,
			autoMarkPaidOnPrint: parsedSettings.autoMarkPaidOnPrint ?? false,
			paymentTrackingEnabled: parsedSettings.paymentTrackingEnabled ?? true,
			printerRules:
				parsedSettings.printerRules && typeof parsedSettings.printerRules === "object"
					? parsedSettings.printerRules
					: {},
			schemaVersion: CURRENT_SCHEMA_VERSION,
		});
		store.setItem("pb.settings", JSON.stringify(nextSettings));
	}

	// Migrate jobs v1 -> v2 preserving all billing/payment/history fields.
	let preservedJobs = 0;
	if (rawJobs) {
		try {
			const parsedJobs = JSON.parse(rawJobs);
			if (Array.isArray(parsedJobs)) {
				const migratedJobs: Job[] = parsedJobs.map((j: Job) => ({
					...j,
					requestedServices: Array.isArray(j.requestedServices)
						? j.requestedServices
						: [],
				}));
				preservedJobs = migratedJobs.length;
				store.setItem("pb.jobs", JSON.stringify(migratedJobs));
			}
		} catch {
			// Leave raw jobs untouched if malformed.
		}
	}

	store.setItem(SCHEMA_KEY, String(CURRENT_SCHEMA_VERSION));

	repairReceiveSlugInStore(store);

	return {
		fromVersion: storedVersion,
		toVersion: CURRENT_SCHEMA_VERSION,
		migrated: true,
		backupId: backup?.id,
		preservedJobs,
		preservedServices,
	};
}
