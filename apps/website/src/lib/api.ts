import { apiErrorMessage } from "./apiError";
// FastAPI account/device client. Accounts only — documents never leave
// this computer. Set VITE_API_URL (e.g. https://api.yourdomain or
// http://127.0.0.1:8000 for local dev). Offline after first login: the
// stored profile lets the app open without network; API calls resume online.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
export const apiConfigured = Boolean(BASE);
const LS = { access: "ph.access", refresh: "ph.refresh", profile: "ph.profile", deviceId: "ph.devicePublicId" };

export type Profile = { id: string; display_name: string; shop_name: string;
  identities: { provider: string; email: string }[] };
export type DeviceInfo = { id: string; name: string; platform: string;
  device_public_id: string; printers: { name?: string }[]; online: boolean;
  revoked: boolean; last_seen_at: string | null };

export const storedProfile = (): Profile | null => {
  try { return JSON.parse(localStorage.getItem(LS.profile) ?? "null"); } catch { return null; }
};
export function devicePublicId(): string {
  let id = localStorage.getItem(LS.deviceId);
  if (!id) { id = "dev-" + crypto.randomUUID(); localStorage.setItem(LS.deviceId, id); }
  return id;
}
function saveTokens(d: { access_token: string; refresh_token: string; user: Profile }) {
  localStorage.setItem(LS.access, d.access_token);
  localStorage.setItem(LS.refresh, d.refresh_token);
  localStorage.setItem(LS.profile, JSON.stringify(d.user));
  return d.user;
}
export function signOutLocal() {
  localStorage.removeItem(LS.access); localStorage.removeItem(LS.refresh);
  localStorage.removeItem(LS.profile);
}

async function call<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
  if (!BASE) throw new Error("API not configured (set VITE_API_URL — see BUILD.md).");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) headers.Authorization = `Bearer ${localStorage.getItem(LS.access) ?? ""}`;
  let res: Response;
  try { res = await fetch(BASE + path, { ...init, headers }); }
  catch { throw new Error(`Cannot reach the PrintHub API at ${BASE}. Check internet / API server, or use demo mode.`); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiErrorMessage(data.detail, res.status));
  return data as T;
}
const post = (path: string, body: unknown, auth = false) =>
  call<any>(path, { method: "POST", body: JSON.stringify(body) }, auth);

export const register = async (email: string, password: string, shopName = "") =>
  saveTokens(await post("/auth/register", { email, password, shop_name: shopName }));
export const login = async (email: string, password: string) => {
  const d = await post("/auth/login", { email, password });
  if (d.role === "admin")
    throw new Error("This is the PrintHub admin account. Open the Admin dashboard at " + BASE + "/admin to continue.");
  return saveTokens(d);
};
export const forgotPassword = (email: string) =>
  post("/auth/forgot-password", { email }) as Promise<{ ok: boolean; message: string; dev_reset_token?: string }>;
export const resetPassword = (token: string, newPassword: string) =>
  post("/auth/reset-password", { token, new_password: newPassword }) as Promise<{ ok: boolean; message: string }>;
export const submitFeedback = (body: {
  kind: "contact" | "suggestion";
  topic: string;
  message: string;
  name?: string;
  email?: string;
  shop_name?: string;
}) => post("/feedback", body) as Promise<{ ok: boolean; id: string; message: string }>;
/** Google: desktop must first obtain a Google ID token (OAuth client ID
 * configured in Google Cloud Console + GOOGLE_CLIENT_ID on the API).
 * The token is verified server-side; linking a 2nd Google account uses
 * linkIdentity() while signed in. */
export const googleLogin = async (idToken: string) =>
  saveTokens(await post("/auth/google", { id_token: idToken }));
export const linkEmailIdentity = (email: string, password: string) =>
  post("/auth/link-identity", { provider: "email", email, password }, true);
export const linkGoogleIdentity = (idToken: string) =>
  post("/auth/link-identity", { provider: "google", id_token: idToken }, true);
export const deleteAccount = () => call("/me", { method: "DELETE" }, true);

export const listDevices = async (): Promise<DeviceInfo[]> =>
  (await call<{ devices: DeviceInfo[] }>("/devices", {}, true)).devices;
export const registerThisDevice = (name: string, platform: string, printers: unknown[] = []) =>
  post("/devices/register", { name, platform, device_public_id: devicePublicId(), printers }, true);
export const createPairingCode = () =>
  post("/devices/pairing-code", {}, true) as Promise<{ code: string; qr_payload: string; expires_in_minutes: number }>;
export const pairThisDevice = async (code: string, name: string, platform: string) => {
  const d = await post("/devices/pair", { code, name, platform, device_public_id: devicePublicId() });
  return saveTokens(d);
};
export const revokeDevice = (id: string) => call(`/devices/${id}`, { method: "DELETE" }, true);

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
  ads_mode?: "auto" | "forced_on" | "forced_off";
  min_shops?: number;
  active_shops?: number;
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
  website_templates?: AdSlotConfig;
  };
  b2b_sponsors: { name: string; url: string; tagline?: string }[];
};

export const DEFAULT_APP_CONFIG: AppRemoteConfig = {
  ads_enabled: false,
  ads_mode: "auto",
  min_shops: 5,
  active_shops: 0,
  min_shops_gate: 5,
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
    return { ...DEFAULT_APP_CONFIG, ...cached.config, slots: { ...DEFAULT_APP_CONFIG.slots, ...(cached.config.slots ?? {}) } };
  } catch {
    return null;
  }
}

export async function fetchAppConfig(): Promise<AppRemoteConfig> {
  if (!BASE) return DEFAULT_APP_CONFIG;
  const cached = readCachedAppConfig();
  if (cached) return cached;
  try {
    const r = await fetch(BASE + "/config/app", { method: "GET" });
    if (!r.ok) return DEFAULT_APP_CONFIG;
    const d = (await r.json()) as Partial<AppRemoteConfig>;
    const merged: AppRemoteConfig = {
      ...DEFAULT_APP_CONFIG,
      ...d,
      slots: { ...DEFAULT_APP_CONFIG.slots, ...(d.slots ?? {}) },
      b2b_sponsors: Array.isArray(d.b2b_sponsors) ? d.b2b_sponsors : [],
    };
    try { localStorage.setItem(APP_CONFIG_CACHE_KEY, JSON.stringify({ at: Date.now(), config: merged })); } catch { /* ignore */ }
    return merged;
  } catch {
    return DEFAULT_APP_CONFIG;
  }
}

export const apiBase = BASE;

export type PublicShopView = {
  slug: string;
  display_name: string;
  address: string;
  timings: string;
  phone: string;
  whatsapp: string;
  maps_url: string;
  services: { id: string; name: string; price: number; unit: string }[];
  bridge_slug: string;
  noindex: boolean;
};

export async function fetchPublicShop(slug: string): Promise<PublicShopView | null> {
  try {
    const r = await fetch((BASE || "") + "/public/shops/" + encodeURIComponent(slug.trim().toLowerCase()), {
      method: "GET",
    });
    if (!r.ok) return null;
    return (await r.json()) as PublicShopView;
  } catch {
    return null;
  }
}
