import { apiConfigured, apiFetchBase } from "./api";
import { inTauri } from "./tauri";
import { DOWNLOAD_URL, WEBSITE_URL } from "./website";

/**
 * Release update notifications.
 * The Cloud Bridge API publishes the latest release at GET /api/releases/latest
 * (apps/api/releases.json). The desktop app compares it with its own version
 * (from package.json via __APP_VERSION__) and shows a calm popup when newer.
 */

declare const __APP_VERSION__: string | undefined;

/** Installed app version, injected from package.json by Vite. */
export const CURRENT_APP_VERSION: string =
	typeof __APP_VERSION__ === "string" && __APP_VERSION__ ? __APP_VERSION__ : "0.1.0";

export type ReleaseDownload = { url: string; filename: string };

export type ReleaseManifest = {
	version: string;
	released_at: string;
	title: string;
	notes: string[];
	downloads: { macos: ReleaseDownload | null; windows: ReleaseDownload | null };
	download_page_url: string;
	mandatory: boolean;
};

export type ReleasePlatform = "macos" | "windows" | "other";

export const SKIPPED_VERSION_KEY = "printhub.update.skippedVersion";
export const SNOOZED_UNTIL_KEY = "printhub.update.snoozedUntil";
export const SNOOZE_MS = 24 * 60 * 60 * 1000;
export const RELEASE_CHECK_DELAY_MS = 3000;
export const RELEASE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

const clean = (v: string) => v.trim().replace(/^v/i, "");

function parseSemver(v: string): { nums: number[]; pre: string } {
	const core = clean(v).split("+")[0];
	const dash = core.indexOf("-");
	const main = dash >= 0 ? core.slice(0, dash) : core;
	const pre = dash >= 0 ? core.slice(dash + 1) : "";
	const nums = main.split(".").map((n) => {
		const x = parseInt(n, 10);
		return Number.isFinite(x) ? x : 0;
	});
	while (nums.length < 3) nums.push(0);
	return { nums, pre };
}

/** Compare two versions: >0 if a is newer, <0 if b is newer, 0 if equal. */
export function compareVersions(a: string, b: string): number {
	const pa = parseSemver(a);
	const pb = parseSemver(b);
	const len = Math.max(pa.nums.length, pb.nums.length);
	for (let i = 0; i < len; i++) {
		const diff = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
		if (diff !== 0) return diff > 0 ? 1 : -1;
	}
	// A release beats its own pre-release (1.0.0 > 1.0.0-beta.1).
	if (!pa.pre && pb.pre) return 1;
	if (pa.pre && !pb.pre) return -1;
	if (pa.pre !== pb.pre) return pa.pre > pb.pre ? 1 : -1;
	return 0;
}

export function isNewerVersion(latest: string, current: string): boolean {
	if (!latest || !clean(latest)) return false;
	return compareVersions(latest, current) > 0;
}

export function normalizeVersion(v: string): string {
	return clean(v || "");
}

function parseDownload(v: unknown): ReleaseDownload | null {
	if (!v || typeof v !== "object") return null;
	const o = v as { url?: unknown; filename?: unknown };
	const url = typeof o.url === "string" ? o.url.trim() : "";
	if (!url) return null;
	const filename =
		typeof o.filename === "string" && o.filename.trim()
			? o.filename.trim()
			: url.split("/").pop() || "";
	return { url, filename };
}

export function parseReleaseManifest(raw: unknown): ReleaseManifest | null {
	if (!raw || typeof raw !== "object") return null;
	const o = raw as Record<string, unknown>;
	const version = typeof o.version === "string" ? clean(o.version) : "";
	if (!version) return null;
	const notes = Array.isArray(o.notes)
		? o.notes.map((n) => String(n).trim()).filter(Boolean)
		: typeof o.notes === "string"
			? o.notes.split(/\r?\n/).map((n) => n.trim()).filter(Boolean)
			: [];
	const dl = (o.downloads && typeof o.downloads === "object" ? o.downloads : {}) as Record<string, unknown>;
	return {
		version,
		released_at: typeof o.released_at === "string" ? o.released_at : "",
		title: typeof o.title === "string" && o.title.trim() ? o.title.trim() : `PrintHub v${version}`,
		notes,
		downloads: { macos: parseDownload(dl.macos), windows: parseDownload(dl.windows) },
		download_page_url:
			typeof o.download_page_url === "string" && o.download_page_url.trim()
				? o.download_page_url.trim()
				: "/download",
		mandatory: o.mandatory === true,
	};
}

/**
 * Fetch the latest release manifest. Returns null on offline, timeout, missing
 * API configuration, or any invalid response — never throws.
 */
export async function fetchLatestRelease(
	baseUrl: string = apiFetchBase(),
	timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<ReleaseManifest | null> {
	const base = (baseUrl || "").replace(/\/+$/, "");
	if (!base && !apiConfigured) return null;
	if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
	const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
	const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
	try {
		const res = await fetch(`${base}/api/releases/latest`, {
			method: "GET",
			cache: "no-store",
			signal: ctrl?.signal,
		});
		if (!res.ok) return null;
		return parseReleaseManifest(await res.json());
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

// ------------------------------------------------------------ persistence
function lsGet(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}
function lsSet(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* storage unavailable — ignore */
	}
}

export function getSkippedVersion(): string | null {
	return lsGet(SKIPPED_VERSION_KEY);
}
export function skipVersion(version: string) {
	lsSet(SKIPPED_VERSION_KEY, clean(version));
}
export function getSnoozedUntil(): number {
	const n = Number(lsGet(SNOOZED_UNTIL_KEY));
	return Number.isFinite(n) ? n : 0;
}
export function snoozeUpdates(ms: number = SNOOZE_MS, now: number = Date.now()) {
	lsSet(SNOOZED_UNTIL_KEY, String(now + ms));
}

/** Whether the automatic startup/periodic check may show the popup for this release. */
export function shouldAutoPrompt(manifest: ReleaseManifest, now: number = Date.now()): boolean {
	if (!isNewerVersion(manifest.version, CURRENT_APP_VERSION)) return false;
	if (manifest.mandatory) return true;
	const skipped = getSkippedVersion();
	if (skipped && compareVersions(manifest.version, skipped) <= 0) return false;
	if (getSnoozedUntil() > now) return false;
	return true;
}

// ------------------------------------------------------------ platform / URLs
export function detectPlatform(): ReleasePlatform {
	if (typeof navigator === "undefined") return "other";
	const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
	const hint = `${nav.userAgentData?.platform || ""} ${nav.platform || ""} ${nav.userAgent || ""}`;
	if (/mac/i.test(hint) && !/iphone|ipad/i.test(hint)) return "macos";
	if (/win/i.test(hint)) return "windows";
	return "other";
}

/** Turn a manifest path ("/download", "/downloads/x.dmg") into an absolute website URL. */
export function absoluteWebsiteUrl(pathOrUrl: string): string {
	const v = (pathOrUrl || "").trim();
	if (/^https?:\/\//i.test(v)) return v;
	if (!v) return DOWNLOAD_URL;
	return `${WEBSITE_URL}${v.startsWith("/") ? "" : "/"}${v}`;
}

export function downloadPageUrl(manifest?: ReleaseManifest | null): string {
	return absoluteWebsiteUrl(manifest?.download_page_url || "/download");
}

/** Direct installer for this platform when published, otherwise the download page. */
export function resolveDownloadUrl(
	manifest: ReleaseManifest,
	platform: ReleasePlatform = detectPlatform(),
): { url: string; direct: boolean; filename?: string } {
	const dl =
		platform === "macos"
			? manifest.downloads.macos
			: platform === "windows"
				? manifest.downloads.windows
				: null;
	if (dl) return { url: absoluteWebsiteUrl(dl.url), direct: true, filename: dl.filename };
	return { url: downloadPageUrl(manifest), direct: false };
}

/** Open the download in the system browser (Tauri) or a new tab (browser preview). */
export async function openDownloadUrl(url: string): Promise<void> {
	if (!/^https?:\/\//i.test(url)) return;
	if (inTauri) {
		try {
			const { invoke } = await import("@tauri-apps/api/core");
			await invoke("open_download_url", { url });
			return;
		} catch {
			/* fall through to the browser fallback */
		}
	}
	window.open(url, "_blank", "noopener,noreferrer");
}

export function formatReleaseDate(iso: string): string {
	if (!iso) return "";
	const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
