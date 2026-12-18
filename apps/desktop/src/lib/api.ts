import { apiErrorMessage } from "./apiError";

// FastAPI account/device client. Accounts only — documents never leave
// this computer. Set VITE_API_URL (e.g. https://api.yourdomain or
// http://127.0.0.1:8000 for local dev). Offline after first login: the
// stored profile lets the app open without network; API calls resume online.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
export const apiConfigured = Boolean(BASE);
const LS = { access: "pb.access", refresh: "pb.refresh", profile: "pb.profile", deviceId: "pb.devicePublicId" };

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
  catch { throw new Error(`Cannot reach the PrintHub API at ${BASE}. Check internet / API server, or use local test mode.`); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiErrorMessage(data.detail, res.status));
  return data as T;
}
const post = (path: string, body: unknown, auth = false) =>
  call<any>(path, { method: "POST", body: JSON.stringify(body) }, auth);

export const register = async (email: string, password: string, shopName = "") =>
  saveTokens(await post("/auth/register", { email, password, shop_name: shopName }));
export const login = async (email: string, password: string) =>
  saveTokens(await post("/auth/login", { email, password }));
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
