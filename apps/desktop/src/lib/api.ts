import { apiErrorMessage } from "./apiError";
import { inTauri, updateBridgeToken } from "./tauri";

// FastAPI account/device client. Accounts only — documents never leave
// this computer. Set VITE_API_URL (e.g. https://api.yourdomain or
// http://127.0.0.1:8000 for local dev). Offline after first login: the
// stored profile lets the app open without network; API calls resume online.
const configuredUrl =
	(import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ??
	"";
/** Shown on login; may differ from fetch base in dev (proxy). */
export const apiDisplayUrl = configuredUrl;
export const apiConfigured = Boolean(configuredUrl);
const BASE = import.meta.env.DEV && apiConfigured ? "/ph-api" : configuredUrl;
/** Fetch base for public API calls (Vite /ph-api proxy in browser dev). */
export function apiFetchBase(): string {
	return BASE;
}

export async function pingApi(): Promise<{ ok: boolean; message: string }> {
	if (!apiConfigured)
		return { ok: false, message: "VITE_API_URL not set in .env" };
	try {
		const r = await fetch(`${BASE}/health`, { method: "GET" });
		const d = await r.json().catch(() => ({}));
		if (!r.ok) return { ok: false, message: `API returned ${r.status}` };
		if (d?.service === "printhub-api" || d?.ok)
			return { ok: true, message: "Connected" };
		return { ok: false, message: "Unexpected health response" };
	} catch (e) {
		return {
			ok: false,
			message: e instanceof Error ? e.message : "Network error",
		};
	}
}
const LS = {
	access: "pb.access",
	refresh: "pb.refresh",
	profile: "pb.profile",
	deviceId: "pb.devicePublicId",
	serverDeviceId: "pb.serverDeviceId",
};

export type Profile = {
	id: string;
	display_name: string;
	shop_name: string;
	identities: { provider: string; email: string }[];
};
export type DeviceInfo = {
	id: string;
	name: string;
	platform: string;
	device_public_id: string;
	printers: { name?: string }[];
	online: boolean;
	revoked: boolean;
	last_seen_at: string | null;
	shop_role?: "" | "hub" | "station" | "standalone";
	hub_url?: string;
	hub_token?: string;
};
export type ActiveHub = {
	device_id: string;
	name: string;
	hub_url: string;
	hub_token: string;
	online: boolean;
};
export type ShopHeartbeat = {
	shop_role?: "hub" | "station" | "standalone";
	hub_url?: string;
	hub_token?: string;
};
type SessionTokens = {
	access_token: string;
	refresh_token: string;
	user: Profile;
};

class ApiRequestError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
	}
}

export class SessionExpiredError extends Error {
	constructor() {
		super("Your account session expired. Sign in again to continue.");
	}
}
export class SessionChangedError extends Error {
	constructor() {
		super("The signed-in account changed while this request was running.");
	}
}
let sessionVersion = 0;
let refreshing: { token: string; promise: Promise<string> } | undefined;

export const storedProfile = (): Profile | null => {
	try {
		return JSON.parse(localStorage.getItem(LS.profile) ?? "null");
	} catch {
		return null;
	}
};
export function devicePublicId(): string {
	let id = localStorage.getItem(LS.deviceId);
	if (!id) {
		id = "dev-" + crypto.randomUUID();
		localStorage.setItem(LS.deviceId, id);
	}
	return id;
}
function saveTokens(d: SessionTokens) {
	localStorage.setItem(LS.access, d.access_token);
	localStorage.setItem(LS.refresh, d.refresh_token);
	localStorage.setItem(LS.profile, JSON.stringify(d.user));
	if (inTauri && d.access_token) {
		void updateBridgeToken(d.access_token).catch(() => {});
	}
	return d.user;
}
function startSession(tokens: SessionTokens) {
	sessionVersion++;
	return saveTokens(tokens);
}
function clearTokens() {
	localStorage.removeItem(LS.access);
	localStorage.removeItem(LS.refresh);
}
export function signOutLocal() {
	sessionVersion++;
	clearTokens();
	localStorage.removeItem(LS.profile);
}

async function request<T>(
	path: string,
	init: RequestInit,
	token?: string,
): Promise<T> {
	if (!BASE)
		throw new Error("API not configured (set VITE_API_URL — see BUILD.md).");
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};
	if (token) headers.Authorization = `Bearer ${token}`;
	let res: Response;
	try {
		res = await fetch(BASE + path, { ...init, headers });
	} catch {
		throw new Error(
			`Cannot reach the PrintHub API at ${BASE}. Check internet / API server, or use local test mode.`,
		);
	}
	const data = await res.json().catch(() => ({}));
	if (!res.ok)
		throw new ApiRequestError(
			apiErrorMessage(data?.detail, res.status),
			res.status,
		);
	return data as T;
}

const isUnauthorized = (error: unknown) =>
	error instanceof ApiRequestError && error.status === 401;
const isAccessRejected = (error: unknown) =>
	error instanceof ApiRequestError &&
	error.status === 401 &&
	error.message !== "Invalid Google ID token";

function refreshAccess(
	token: string,
	accountId: string,
	sameLogin: () => boolean,
) {
	if (refreshing?.token === token) return refreshing.promise;
	const isCurrentSession = () =>
		sameLogin() && localStorage.getItem(LS.refresh) === token;
	const promise = request<SessionTokens>("/auth/refresh", {
		method: "POST",
		body: JSON.stringify({ refresh_token: token }),
	})
		.then((session) => {
			if (!sameLogin()) throw new SessionChangedError();
			if (!isCurrentSession() || session?.user?.id !== accountId)
				throw new SessionExpiredError();
			if (
				typeof session.access_token !== "string" ||
				!session.access_token ||
				typeof session.refresh_token !== "string" ||
				!session.refresh_token
			) {
				throw new Error(
					"PrintHub returned an incomplete session. Please try again.",
				);
			}
			saveTokens(session);
			return session.access_token;
		})
		.catch((error) => {
			if (!sameLogin()) throw new SessionChangedError();
			if (!isUnauthorized(error)) throw error;
			if (isCurrentSession()) clearTokens();
			throw new SessionExpiredError();
		})
		.finally(() => {
			if (refreshing?.promise === promise) refreshing = undefined;
		});
	refreshing = { token, promise };
	return promise;
}

async function call<T>(
	path: string,
	init: RequestInit = {},
	auth = false,
): Promise<T> {
	if (!auth || !BASE) return request<T>(path, init);
	const accountId = storedProfile()?.id;
	const version = sessionVersion;
	const sameLogin = () =>
		sessionVersion === version && storedProfile()?.id === accountId;
	const send = (token: string) =>
		request<T>(path, init, token).then(
			(result) => {
				if (!sameLogin()) throw new SessionChangedError();
				return result;
			},
			(error) => {
				if (!sameLogin()) throw new SessionChangedError();
				throw error;
			},
		);
	const access = localStorage.getItem(LS.access);
	if (access) {
		try {
			return await send(access);
		} catch (error) {
			if (!isAccessRejected(error)) throw error;
		}
	}
	const refresh = localStorage.getItem(LS.refresh);
	if (!sameLogin()) throw new SessionChangedError();
	if (!accountId || !refresh) throw new SessionExpiredError();
	const latestAccess = localStorage.getItem(LS.access);
	// Another request may already have rotated the token that just got rejected.
	const token =
		latestAccess && latestAccess !== access
			? latestAccess
			: await refreshAccess(refresh, accountId, sameLogin);
	if (!sameLogin()) throw new SessionChangedError();
	if (localStorage.getItem(LS.access) !== token)
		throw new SessionExpiredError();
	try {
		return await send(token);
	} catch (error) {
		if (!isAccessRejected(error)) throw error;
		if (sameLogin() && localStorage.getItem(LS.access) === token) clearTokens();
		throw new SessionExpiredError();
	}
}

const post = (path: string, body: unknown, auth = false) =>
	call<any>(path, { method: "POST", body: JSON.stringify(body) }, auth);

export const register = async (
	email: string,
	password: string,
	shopName = "",
	referralCode = "",
) =>
	startSession(
		await post("/auth/register", {
			email,
			password,
			shop_name: shopName,
			...(referralCode.trim() ? { referral_code: referralCode.trim().toUpperCase() } : {}),
		}),
	);
export const login = async (email: string, password: string) => {
	const d = await post("/auth/login", { email, password });
	if (d?.role === "admin")
		throw new Error("This is the PrintHub admin account. Sign in on the main sign-in screen.");
	return startSession(d);
};
/** API base used for fetches (dev proxy aware). */
export const apiBase = BASE;
// The admin session lives in sessionStorage only (cleared when the app closes) and is
// never mixed with the shop's own account tokens (localStorage).
const SS_ADMIN = { token: "ph.admin.token", email: "ph.admin.email" };
export const adminSessionToken = () => sessionStorage.getItem(SS_ADMIN.token) ?? "";
export const adminSessionEmail = () => sessionStorage.getItem(SS_ADMIN.email) ?? "";
export function saveAdminSession(token: string, email: string) {
	sessionStorage.setItem(SS_ADMIN.token, token);
	sessionStorage.setItem(SS_ADMIN.email, email);
}
export function clearAdminSession() {
	sessionStorage.removeItem(SS_ADMIN.token);
	sessionStorage.removeItem(SS_ADMIN.email);
}
// ---- Admin panel: shop editing, global feature controls and admin account (types shared with AdminPanel)
export type ShopFeatureKey = "ads_enabled" | "cloud_bridge" | "shop_mode" | "ink_saver" | "multi_printer" | "staff_hub";
export const SHOP_FEATURE_LIST: ReadonlyArray<{ key: ShopFeatureKey; label: string }> = [
	{ key: "ads_enabled", label: "Ads enabled" },
	{ key: "cloud_bridge", label: "Cloud Bridge" },
	{ key: "shop_mode", label: "Shop Mode" },
	{ key: "ink_saver", label: "Ink Saver" },
	{ key: "multi_printer", label: "Multi-printer" },
	{ key: "staff_hub", label: "Staff Hub" },
];
export type ShopFeatures = Record<ShopFeatureKey, boolean> & { custom_services: boolean; notes: string };
export type AdminShopPatch = {
	name?: string;
	owner_email?: string;
	slug?: string;
	city?: string;
	phone?: string;
	status?: "active" | "suspended";
	features?: Partial<ShopFeatures>;
};
export type AdminConfig = {
	ads_global_enabled: boolean;
	ad_activation_shop_threshold: number;
	cloud_bridge_enabled: boolean;
	maintenance_mode: boolean;
	announcement_banner: string;
	default_trial_days: number;
	free_tier_label: string;
	support_email: string;
	support_whatsapp: string;
	/** Admin-only: show the sample sponsor banner + 5-second video ad preview on customer pages. */
	sample_ads_preview?: boolean;
};
export type AdminAccount = { name: string; email: string; updated_at: string | null };
export type SignInResult =
	| { role: "shop"; profile: Profile }
	| { role: "admin"; email: string };
/** Unified sign-in: the same form works for shop accounts and the PrintHub admin. */
export const signIn = async (
	email: string,
	password: string,
): Promise<SignInResult> => {
	const d = await post("/auth/login", { email, password });
	if (d?.role === "admin") {
		const token = String(d.admin_token || d.token || "");
		if (!token) throw new Error("PrintHub returned an incomplete admin session. Please try again.");
		saveAdminSession(token, String(d.email || email));
		return { role: "admin", email: String(d.email || email) };
	}
	return { role: "shop", profile: startSession(d) };
};
export const forgotPassword = (email: string) =>
	post("/auth/forgot-password", { email }) as Promise<{
		ok: boolean;
		message: string;
		dev_reset_token?: string;
	}>;
export const resetPassword = (token: string, newPassword: string) =>
	post("/auth/reset-password", {
		token,
		new_password: newPassword,
	}) as Promise<{ ok: boolean; message: string }>;
export const submitFeedback = (body: {
	kind: "contact" | "suggestion";
	topic: string;
	message: string;
	name?: string;
	email?: string;
	shop_name?: string;
}) =>
	post("/feedback", body, Boolean(localStorage.getItem(LS.access))) as Promise<{
		ok: boolean;
		id: string;
		message: string;
	}>;
/** Mirrors a suggestion into the PrintHub Admin panel (POST /api/v1/suggestions).
 * Best effort: never throws, so the local "sent" experience never breaks when offline. */
export const submitAdminSuggestion = async (body: {
	type: "suggestion" | "bug" | "feature";
	title: string;
	details: string;
	shop_name?: string;
	sender_name?: string;
	sender_email?: string;
}): Promise<boolean> => {
	if (!apiConfigured) return false;
	try {
		await post(
			"/api/v1/suggestions",
			body,
			Boolean(localStorage.getItem(LS.access)),
		);
		return true;
	} catch {
		return false;
	}
};
/** Google: desktop must first obtain a Google ID token (OAuth client ID
 * configured in Google Cloud Console + GOOGLE_CLIENT_ID on the API).
 * The token is verified server-side; linking a 2nd Google account uses
 * linkIdentity() while signed in. */
export const googleLogin = async (idToken: string) =>
	startSession(await post("/auth/google", { id_token: idToken }));
export const linkEmailIdentity = (email: string, password: string) =>
	post("/auth/link-identity", { provider: "email", email, password }, true);
export const linkGoogleIdentity = (idToken: string) =>
	post("/auth/link-identity", { provider: "google", id_token: idToken }, true);
export const fetchMyShopAdsEnabled = async (): Promise<boolean> => {
	const me = await call<{ features?: { ads_enabled?: boolean } }>("/me", { method: "GET" }, true);
	// Older API versions omit the feature map; the platform default is on.
	return me.features?.ads_enabled !== false;
};
export const deleteAccount = () => call("/me", { method: "DELETE" }, true);

export const listDevices = async (): Promise<DeviceInfo[]> =>
	(await call<{ devices: DeviceInfo[] }>("/devices", {}, true)).devices;
/** Devices plus the shop's currently online Main Hub PC (if one has published its LAN address). */
export const listDevicesWithHub = async (): Promise<{
	devices: DeviceInfo[];
	activeHub: ActiveHub | null;
}> => {
	const r = await call<{ devices: DeviceInfo[]; active_hub?: ActiveHub | null }>(
		"/devices",
		{},
		true,
	);
	return { devices: r.devices, activeHub: r.active_hub ?? null };
};
export const registerThisDevice = (
	name: string,
	platform: string,
	printers?: unknown[],
): Promise<DeviceInfo> =>
	post(
		"/devices/register",
		{ name, platform, device_public_id: devicePublicId(), printers },
		true,
	);
export const createPairingCode = () =>
	post("/devices/pairing-code", {}, true) as Promise<{
		code: string;
		qr_payload: string;
		expires_in_minutes: number;
	}>;
export const pairThisDevice = async (
	code: string,
	name: string,
	platform: string,
) => {
	// Accept either the bare code or the full printhub://pair?code=... link.
	const bare = (code.match(/[?&]code=([^&\s]+)/)?.[1] ?? code).trim();
	const d = await post("/devices/pair", {
		code: bare,
		name,
		platform,
		device_public_id: devicePublicId(),
	});
	return startSession(d);
};
export const revokeDevice = (id: string) =>
	call(`/devices/${id}`, { method: "DELETE" }, true);
export const savedServerDeviceId = () => localStorage.getItem(LS.serverDeviceId);
export const saveServerDeviceId = (id: string) => {
	if (id) localStorage.setItem(LS.serverDeviceId, id);
};
export const sendDeviceHeartbeat = (
	deviceId: string,
	printers?: unknown[],
	shop?: ShopHeartbeat,
) =>
	post(
		`/devices/${deviceId}/heartbeat`,
		{ ...(printers ? { printers } : {}), ...(shop ?? {}) },
		true,
	);

/** Access JWT for native WebSocket bridge (Rust connects with this). */
export function accessToken(): string | null {
	return localStorage.getItem(LS.access);
}

/** Absolute API origin for desktop bridge (not the Vite /ph-api proxy). */
export function apiOrigin(): string {
	return configuredUrl;
}

export type AdSlotConfig = {
	enabled: boolean;
	format: string;
	unit_id: string;
	/** Desktop and TV queue slots only: Google Ad Manager. */
	network?: "gam";
	gam_path?: string;
	gam_size?: string;
};

export type AppRemoteConfig = {
	ads_enabled: boolean;
	min_shops_gate: number;
	provider: string;
	transparency_note: string;
	slots: {
		customer_waiting_video: AdSlotConfig;
		customer_waiting_rect: AdSlotConfig;
		customer_qr_footer: AdSlotConfig;
		desktop_sidebar_card: AdSlotConfig;
		website_pages: AdSlotConfig;
	website_download: AdSlotConfig;
	desktop_update_download: AdSlotConfig;
	desktop_about_card: AdSlotConfig;
	queue_display_idle: AdSlotConfig;
	customer_offline: AdSlotConfig;
	customer_history: AdSlotConfig;
	website_midpage: AdSlotConfig;
	website_help: AdSlotConfig;
	website_shop_page: AdSlotConfig;
	website_templates: AdSlotConfig;
	};
	b2b_sponsors: { name: string; url: string; tagline?: string }[];
};

export const DEFAULT_APP_CONFIG: AppRemoteConfig = {
	ads_enabled: false,
	min_shops_gate: 50,
	provider: "adsense",
	transparency_note:
		"Print Hub is 100% free — no monthly rent, no per-print fees. A small ad helps cover server and update costs.",
	slots: {
		customer_waiting_video: { enabled: false, format: "muted-video-15s", unit_id: "" },
		customer_waiting_rect: { enabled: false, format: "300x250", unit_id: "" },
		customer_qr_footer: { enabled: false, format: "320x50", unit_id: "" },
		desktop_sidebar_card: { enabled: false, format: "compact-static", unit_id: "" },
		website_pages: { enabled: false, format: "responsive", unit_id: "" },
	website_download: { enabled: false, format: "responsive", unit_id: "" },
	desktop_update_download: { enabled: false, format: "compact", unit_id: "" },
	desktop_about_card: { enabled: false, format: "compact-static", unit_id: "" },
	queue_display_idle: { enabled: false, format: "sponsor-strip", unit_id: "" },
	customer_offline: { enabled: false, format: "300x250", unit_id: "" },
	customer_history: { enabled: false, format: "compact-static", unit_id: "" },
	website_midpage: { enabled: false, format: "responsive", unit_id: "" },
	website_help: { enabled: false, format: "responsive", unit_id: "" },
	website_shop_page: { enabled: false, format: "responsive", unit_id: "" },
	website_templates: { enabled: false, format: "responsive", unit_id: "" },
	},
	b2b_sponsors: [],
};

const APP_CONFIG_CACHE_KEY = "printhub.appConfig.v1";
const APP_CONFIG_TTL_MS = 60 * 60 * 1000;

function readCachedAppConfig(): AppRemoteConfig | null {
	try {
		const raw = localStorage.getItem(APP_CONFIG_CACHE_KEY);
		if (!raw) return null;
		const cached = JSON.parse(raw) as { at?: number; config?: AppRemoteConfig };
		if (!cached || typeof cached.at !== "number" || !cached.config) return null;
		if (Date.now() - cached.at > APP_CONFIG_TTL_MS) return null;
		return {
			...DEFAULT_APP_CONFIG,
			...cached.config,
			slots: { ...DEFAULT_APP_CONFIG.slots, ...(cached.config.slots ?? {}) },
		};
	} catch {
		return null;
	}
}

/** Ads/app config, cached locally for 1 hour so the API is not called on every launch. */
export async function fetchAppConfig(): Promise<AppRemoteConfig> {
	if (!apiConfigured) return DEFAULT_APP_CONFIG;
	const cached = readCachedAppConfig();
	if (cached) return cached;
	try {
		const r = await fetch(`${BASE}/config/app`, { method: "GET" });
		if (!r.ok) return DEFAULT_APP_CONFIG;
		const d = (await r.json()) as Partial<AppRemoteConfig>;
		const merged: AppRemoteConfig = {
			...DEFAULT_APP_CONFIG,
			...d,
			slots: {
				...DEFAULT_APP_CONFIG.slots,
				...(d.slots ?? {}),
			},
			b2b_sponsors: Array.isArray(d.b2b_sponsors) ? d.b2b_sponsors : [],
		};
		try {
			localStorage.setItem(APP_CONFIG_CACHE_KEY, JSON.stringify({ at: Date.now(), config: merged }));
		} catch {
			/* storage unavailable: keep in memory only */
		}
		return merged;
	} catch {
		return DEFAULT_APP_CONFIG;
	}
}

export interface PublicShopServiceItem {
	id: string;
	name: string;
	price: number;
	unit: string;
}

export interface PublicShopProfileData {
	enabled: boolean;
	slug: string;
	display_name: string;
	address: string;
	timings: string;
	phone: string;
	whatsapp: string;
	maps_url: string;
	services: PublicShopServiceItem[];
	bridge_slug?: string;
	noindex: boolean;
}

export const getMyPublicShop = (): Promise<PublicShopProfileData> =>
	call<PublicShopProfileData>("/me/public-shop", { method: "GET" }, true);

export const saveMyPublicShop = (body: Omit<PublicShopProfileData, "bridge_slug">): Promise<PublicShopProfileData> =>
	call<PublicShopProfileData>("/me/public-shop", { method: "PUT", body: JSON.stringify(body) }, true);

export interface ReferralStatus {
	referral_code: string;
	referral_count: number;
	founding_partner: boolean;
	badge_threshold: number;
	referred_by_code: string | null;
}

export const getMyReferral = (): Promise<ReferralStatus> =>
	call<ReferralStatus>("/me/referral", { method: "GET" }, true);

export const claimReferralCode = (code: string): Promise<{ ok: boolean; referred_by_code: string }> =>
	post("/me/referral/claim", { code: code.trim().toUpperCase() }, true);
