// "Send template to shop": shop context passed by the shop's customer pages, and the
// Cloud Bridge upload, done exactly like the shop's own customer upload page.
import { apiBase } from "../lib/api";

export type ShopContext = { slug: string; name: string };
const KEY = "printhub.templateShop";
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,80}$/i;

/** Read ?sendto=<bridge slug> from the URL, keep it for this tab, or return the saved one. */
export function readShopContext(): ShopContext | null {
  if (typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get("shop") === "1") return null; // counter mode: staff print directly
    const fromUrl = (q.get("sendto") || "").trim();
    if (fromUrl && SLUG_RE.test(fromUrl)) {
      const saved = load();
      const ctx = { slug: fromUrl, name: saved && saved.slug === fromUrl ? saved.name : "" };
      sessionStorage.setItem(KEY, JSON.stringify(ctx));
      return ctx;
    }
    if (q.get("sendto") === "none") { sessionStorage.removeItem(KEY); return null; }
    return load();
  } catch { return null; }
}

function load(): ShopContext | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ShopContext;
    return v && typeof v.slug === "string" && SLUG_RE.test(v.slug) ? { slug: v.slug, name: String(v.name || "") } : null;
  } catch { return null; }
}

export function rememberShopName(slug: string, name: string) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ slug, name })); } catch { /* ignore */ }
}

export function clearShopContext() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export type ShopStatus = { online: boolean; shopName: string; maxUploadBytes: number; jwk: JsonWebKey | null };

export async function fetchShopStatus(slug: string, ref = ""): Promise<ShopStatus & { job?: { status?: string; tokenNumber?: string } | null }> {
  const r = await fetch((apiBase || "") + "/b/" + encodeURIComponent(slug) + "/status" + (ref ? "?ref=" + encodeURIComponent(ref) : ""), { cache: "no-store" });
  if (r.status === 404) throw new Error("This print shop was not found.");
  if (!r.ok) throw new Error("Could not reach the print shop. Please try again.");
  const d = await r.json();
  return {
    online: Boolean(d.online),
    shopName: String(d.shop_name || "Print shop"),
    maxUploadBytes: Number(d.max_upload_bytes) || 25 * 1024 * 1024,
    jwk: d.ecdhPublicJwk || null,
    job: d.job ?? null,
  };
}

function b64url(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function encryptForShop(plain: Uint8Array, shopPublicJwk: JsonWebKey) {
  const shopKey = await crypto.subtle.importKey("jwk", shopPublicJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const sharedBits = await crypto.subtle.deriveBits({ name: "ECDH", public: shopKey }, (eph as CryptoKeyPair).privateKey, 256);
  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  const aesKey = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: new TextEncoder().encode("printhub-bridge-v1") }, hkdfKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plain as BufferSource);
  const ephJwk = await crypto.subtle.exportKey("jwk", (eph as CryptoKeyPair).publicKey);
  return { ciphertext: new Uint8Array(cipherBuf), enc: { alg: "ECDH-ES+A256GCM", iv: b64url(iv), ephemeralPublicJwk: { kty: ephJwk.kty, crv: ephJwk.crv, x: ephJwk.x, y: ephJwk.y } } };
}

export async function sendPdfToShop(slug: string, pdf: Uint8Array, templateName: string): Promise<string> {
  const st = await fetchShopStatus(slug);
  if (!st.online || !st.jwk) throw new Error("This shop is offline right now. Please try again in a minute, or download the PDF and upload it from the shop's page.");
  if (pdf.length > st.maxUploadBytes) throw new Error("This PDF is over this shop's upload limit.");
  if (!window.crypto || !crypto.subtle) throw new Error("This browser cannot send securely. Please download the PDF and upload it from the shop's page.");
  const { ciphertext, enc } = await encryptForShop(pdf, st.jwk);
  const label = "From template: " + templateName;
  const meta = {
    filename: label + ".pdf",
    mime: "application/pdf",
    customerName: label,
    options: { colour: "bw", sides: "single", copies: 1, paper: "A4", pageRange: "", pagesPerSheet: 1, addons: [] },
    enc,
  };
  const metaB64 = btoa(unescape(encodeURIComponent(JSON.stringify(meta))));
  const r = await fetch((apiBase || "") + "/b/" + encodeURIComponent(slug) + "/upload", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-Printhub-Meta": metaB64 },
    body: ciphertext as BodyInit,
  });
  let out: { ok?: boolean; token?: string; detail?: string; error?: string } = {};
  try { out = await r.json(); } catch { /* ignore */ }
  if (!r.ok || !out.ok) throw new Error((typeof out.detail === "string" && out.detail) || out.error || "Upload failed (" + r.status + ")");
  return out.token || "";
}

export function receiptUrl(slug: string, token: string) {
  return (apiBase || "") + "/b/" + encodeURIComponent(slug) + "?receipt=" + encodeURIComponent(token);
}
