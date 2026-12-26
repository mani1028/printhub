import { createBackupSnapshot } from "./migrations";
import { inTauri } from "./tauri";

declare const __APP_VERSION__: string | undefined;

/** App version from package.json (injected by Vite). */
export const APP_VERSION: string =
	typeof __APP_VERSION__ === "string" && __APP_VERSION__ ? __APP_VERSION__ : "0.1.0";

export type UpdateCheckResult = {
	status: "up-to-date" | "available" | "unconfigured" | "error";
	currentVersion: string;
	availableVersion?: string;
	notes?: string;
	message: string;
};

const UPDATE_MANIFEST_URL =
	(import.meta.env.VITE_UPDATE_MANIFEST_URL as string | undefined)?.trim() ?? "";

function compareSemver(a: string, b: string): number {
	const pa = a.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
	const pb = b.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
	for (let i = 0; i < 3; i++) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
	// If no manifest endpoint is configured yet, return cleanly without throwing.
	if (!UPDATE_MANIFEST_URL) {
		return {
			status: "unconfigured",
			currentVersion: APP_VERSION,
			message: inTauri
				? "Auto-update endpoint not configured yet. See docs/AUTO_UPDATE.md to publish signed releases."
				: "Running in web preview. Signed desktop updates activate once installed and configured.",
		};
	}

	try {
		const res = await fetch(UPDATE_MANIFEST_URL, { cache: "no-store" });
		if (!res.ok) {
			return {
				status: "error",
				currentVersion: APP_VERSION,
				message: `Update server returned HTTP ${res.status}.`,
			};
		}
		const manifest = (await res.json()) as {
			version?: string;
			notes?: string;
		};
		const latest = (manifest.version ?? "").trim();
		if (latest && compareSemver(latest, APP_VERSION) > 0) {
			return {
				status: "available",
				currentVersion: APP_VERSION,
				availableVersion: latest,
				notes: manifest.notes,
				message: `PrintHub ${latest} is ready to install.`,
			};
		}
		return {
			status: "up-to-date",
			currentVersion: APP_VERSION,
			message: `You are on the latest version (v${APP_VERSION}).`,
		};
	} catch {
		return {
			status: "error",
			currentVersion: APP_VERSION,
			message: "Could not check for updates right now. Your shop data remains unaffected.",
		};
	}
}

export async function prepareSafeUpdateRestart(): Promise<{
	ok: boolean;
	backupId?: string;
	message: string;
}> {
	const snap = createBackupSnapshot("pre-update");
	return {
		ok: true,
		backupId: snap?.id,
		message: snap
			? `Saved pre-update backup (${snap.id}). Ready to restart when the counter is free.`
			: "Ready to restart when the counter is free.",
	};
}
