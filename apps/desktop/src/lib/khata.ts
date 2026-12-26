import type { KhataAccount, KhataEntry } from "./types";

export const KHATA_ACCOUNTS_KEY = "printhub_khata_accounts_v1";
export const KHATA_ENTRIES_KEY = "printhub_khata_entries_v1";

export function loadKhataAccounts(): KhataAccount[] {
	try {
		const raw = JSON.parse(localStorage.getItem(KHATA_ACCOUNTS_KEY) ?? "[]");
		if (!Array.isArray(raw)) return [];
		return raw.filter(
			(a): a is KhataAccount =>
				Boolean(a && typeof a === "object" && typeof a.id === "string" && typeof a.name === "string"),
		);
	} catch {
		return [];
	}
}

export function saveKhataAccounts(accounts: KhataAccount[]): void {
	try {
		localStorage.setItem(KHATA_ACCOUNTS_KEY, JSON.stringify(accounts));
	} catch {
		// ignore quota errors
	}
}

export function loadKhataEntries(): KhataEntry[] {
	try {
		const raw = JSON.parse(localStorage.getItem(KHATA_ENTRIES_KEY) ?? "[]");
		if (!Array.isArray(raw)) return [];
		return raw.filter(
			(e): e is KhataEntry =>
				Boolean(
					e &&
						typeof e === "object" &&
						typeof e.id === "string" &&
						typeof e.accountId === "string" &&
						(e.kind === "charge" || e.kind === "payment") &&
						Number.isFinite(Number(e.amount)),
				),
		);
	} catch {
		return [];
	}
}

export function saveKhataEntries(entries: KhataEntry[]): void {
	try {
		localStorage.setItem(KHATA_ENTRIES_KEY, JSON.stringify(entries));
	} catch {
		// ignore quota errors
	}
}

export function roundMoney(n: number): number {
	return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function fmtRupee(n: number): string {
	const v = roundMoney(n);
	const formatted = Number.isInteger(v)
		? v.toLocaleString("en-IN")
		: v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	return "₹" + formatted;
}

export function accountBalance(entries: KhataEntry[], accountId: string): number {
	let bal = 0;
	for (const e of entries) {
		if (e.accountId !== accountId) continue;
		bal += e.kind === "charge" ? e.amount : -e.amount;
	}
	return roundMoney(bal);
}

export function totalOutstanding(accounts: KhataAccount[], entries: KhataEntry[]): number {
	const accIds = new Set(accounts.map((a) => a.id));
	const byAcc = new Map<string, number>();
	for (const e of entries) {
		if (!accIds.has(e.accountId)) continue;
		byAcc.set(e.accountId, (byAcc.get(e.accountId) ?? 0) + (e.kind === "charge" ? e.amount : -e.amount));
	}
	let total = 0;
	for (const bal of byAcc.values()) {
		if (bal > 0) total += bal;
	}
	return roundMoney(total);
}

export function accountLastActivity(account: KhataAccount, entries: KhataEntry[]): number {
	let latest = account.createdAt;
	for (const e of entries) {
		if (e.accountId === account.id && e.createdAt > latest) {
			latest = e.createdAt;
		}
	}
	return latest;
}

export function formatLedgerStatement(
	shopName: string,
	account: KhataAccount,
	entries: KhataEntry[],
): string {
	const sorted = entries
		.filter((e) => e.accountId === account.id)
		.sort((a, b) => a.createdAt - b.createdAt);
	let running = 0;
	const lines: string[] = [
		(shopName || "PrintHub Shop") + " — Regulars / Khata Statement",
		"Customer: " + account.name + (account.phone ? " (" + account.phone + ")" : ""),
		"Generated: " + new Date().toLocaleString("en-IN"),
		"----------------------------------------",
	];
	if (sorted.length === 0) {
		lines.push("No entries recorded yet.");
	} else {
		for (const e of sorted) {
			running = roundMoney(running + (e.kind === "charge" ? e.amount : -e.amount));
			const dt = new Date(e.createdAt).toLocaleString("en-IN", {
				day: "2-digit",
				month: "short",
				hour: "2-digit",
				minute: "2-digit",
			});
			const sign = e.kind === "charge" ? "+" : "-";
			const tag =
				e.kind === "charge"
					? e.reference ? "Charge (" + e.reference + ")" : "Charge"
					: "Payment (" + (e.method === "upi" ? "UPI" : "Cash") + ")";
			const notePart = e.note ? " · " + e.note : "";
			lines.push(dt + " | " + tag + notePart + " | " + sign + fmtRupee(e.amount) + " | Bal: " + fmtRupee(running));
		}
	}
	lines.push("----------------------------------------");
	lines.push("Current Balance Due: " + fmtRupee(Math.max(0, running)));
	return lines.join("\n");
}
