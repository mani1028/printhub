import type { Settings } from "./types";

const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function validUpiId(id: string): boolean {
	const value = id.trim();
	if (!UPI_ID.test(value) || value.includes("..")) return false;
	const host = value.slice(value.indexOf("@") + 1);
	return !host.startsWith(".") && !host.endsWith(".") && !host.startsWith("-");
}

export function upiCollectReady(settings: Settings): boolean {
	return Boolean(
		settings.upiCollectEnabled &&
			validUpiId(settings.upiId ?? ""),
	);
}

export function upiAmount(amount: number): string | null {
	if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) return null;
	const paise = Math.round(amount * 100);
	if (paise <= 0 || Math.abs(paise / 100 - amount) > 0.001) return null;
	return (paise / 100).toFixed(2);
}

export function upiPayUri(opts: {
	pa: string;
	pn: string;
	am: number;
	tn: string;
	tr: string;
}): string | null {
	const amount = upiAmount(opts.am);
	const pa = opts.pa.trim();
	if (!amount || !validUpiId(pa)) return null;
	const query = [
		["pa", pa],
		["pn", (opts.pn.trim() || "PrintHub shop").slice(0, 50)],
		["am", amount],
		["cu", "INR"],
		["tn", opts.tn.trim().slice(0, 80)],
		["tr", opts.tr.replace(/[^A-Za-z0-9]/g, "").slice(0, 35)],
	]
		.filter(([, value]) => value)
		.map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
		.join("&");
	return `upi://pay?${query}`;
}

/** True when Billing → Collect should show the shop's uploaded merchant QR image. */
export function collectShowsMerchantQr(settings: Settings): boolean {
	if (!settings.upiQrImage) return false;
	return settings.upiMode === "merchant_qr" || !validUpiId(settings.upiId ?? "");
}

/** Collect button is available for a dynamic UPI QR (phone-pay ready) or an uploaded merchant QR. */
export function upiCounterReady(settings: Settings): boolean {
	return upiCollectReady(settings) || Boolean(settings.pricingEnabled && settings.upiQrImage);
}
