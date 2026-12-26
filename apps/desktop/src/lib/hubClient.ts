import type { Job, ServiceDef, StaffRole } from "./types";

export type HubPublicStaff = {
	id: string;
	name: string;
	role: StaffRole;
	active: boolean;
};

export type HubStateResponse = {
	ok: boolean;
	shopName: string;
	hubName: string;
	jobs: Job[];
	services: ServiceDef[];
	staff: HubPublicStaff[];
	hubUpdatedAt: number;
	connectedCount: number;
	version?: string;
};

export type HubPingResponse = {
	ok: boolean;
	shopName: string;
	hubName: string;
	version: string;
	connectedCount: number;
};

export type HubActionResponse = {
	ok: boolean;
	conflict?: boolean;
	idempotent?: boolean;
	message?: string;
	error?: string;
	currentStatus?: string;
	paymentMethod?: string | null;
	job?: Job;
	hubUpdatedAt?: number;
};

export function normalizeHubUrl(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) return "";
	const withoutHash = trimmed.split("#")[0].split("?")[0].trim();
	const withProto = /^https?:\/\//i.test(withoutHash)
		? withoutHash
		: `http://${withoutHash}`;
	return withProto.replace(/\/+$/, "");
}

/** Parses either a bare URL or a pasted hub connect link (http://192.168.1.10:8791#token=HUB-...). */
export function parseHubConnectLink(raw: string): { url: string; token?: string } {
	const trimmed = raw.trim();
	if (!trimmed) return { url: "" };
	const hashMatch = trimmed.match(/[#?&]token=([^&#\s]+)/i);
	const token = hashMatch ? decodeURIComponent(hashMatch[1]).trim() : undefined;
	return { url: normalizeHubUrl(trimmed), token };
}

export function formatHubConnectLink(hubUrl: string, hubToken: string): string {
	const base = normalizeHubUrl(hubUrl);
	if (!base) return "";
	return hubToken.trim()
		? `${base}#token=${encodeURIComponent(hubToken.trim())}`
		: base;
}

function hubHeaders(token: string, stationName?: string): Record<string, string> {
	const h: Record<string, string> = {
		"X-Hub-Token": token.trim(),
	};
	if (stationName && stationName.trim()) {
		h["X-Station-Name"] = stationName.trim();
	}
	return h;
}

export async function hubPing(
	hubUrl: string,
	hubToken: string,
	stationName?: string,
): Promise<HubPingResponse> {
	const base = normalizeHubUrl(hubUrl);
	if (!base) throw new Error("Enter the Main Hub PC address first.");
	const res = await fetch(`${base}/hub/v1/ping`, {
		headers: hubHeaders(hubToken, stationName),
	});
	const data = (await res.json().catch(() => ({}))) as HubPingResponse & { error?: string };
	if (!res.ok || !data.ok) {
		throw new Error(data.error || `Could not connect to Main Hub (${res.status})`);
	}
	return data;
}

export async function hubFetchState(
	hubUrl: string,
	hubToken: string,
	stationName?: string,
): Promise<HubStateResponse> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/state`, {
		headers: hubHeaders(hubToken, stationName),
	});
	const data = (await res.json().catch(() => ({}))) as HubStateResponse & { error?: string };
	if (!res.ok || !data.ok) {
		throw new Error(data.error || `Hub sync failed (${res.status})`);
	}
	return data;
}

export async function hubCreateJob(
	hubUrl: string,
	hubToken: string,
	job: Job,
	stationName?: string,
): Promise<{ ok: boolean; job: Job; hubUpdatedAt: number }> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/jobs`, {
		method: "POST",
		headers: {
			...hubHeaders(hubToken, stationName),
			"Content-Type": "application/json",
		},
		body: JSON.stringify(job),
	});
	const data = (await res.json().catch(() => ({}))) as {
		ok: boolean;
		job: Job;
		hubUpdatedAt: number;
		error?: string;
	};
	if (!res.ok || !data.ok) {
		throw new Error(data.error || "Could not add job to Main Hub");
	}
	return data;
}

export async function hubJobAction(
	hubUrl: string,
	hubToken: string,
	jobId: string,
	payload: {
		action: "claim" | "print" | "paid_cash" | "paid_upi" | "undo_paid" | "done" | "mark_ready" | "cancel";
		staffId?: string;
		staffName?: string;
		stationName?: string;
		expectedVersion?: number;
	},
): Promise<HubActionResponse> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/jobs/${encodeURIComponent(jobId)}/action`, {
		method: "POST",
		headers: {
			...hubHeaders(hubToken, payload.stationName),
			"Content-Type": "application/json",
		},
		body: JSON.stringify(payload),
	});
	const data = (await res.json().catch(() => ({}))) as HubActionResponse;
	if (res.status === 409 || data.conflict) {
		return { ...data, ok: false, conflict: true };
	}
	if (!res.ok || !data.ok) {
		throw new Error(data.error || data.message || "Hub action failed");
	}
	return data;
}

export async function hubDownloadFile(
	hubUrl: string,
	hubToken: string,
	docId: string,
	stationName?: string,
): Promise<{ bytes: Uint8Array; mime: string }> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/files/${encodeURIComponent(docId)}`, {
		headers: hubHeaders(hubToken, stationName),
	});
	if (!res.ok) {
		throw new Error(`Could not download file from Main Hub (${res.status})`);
	}
	const buf = await res.arrayBuffer();
	const mime = res.headers.get("Content-Type") || "application/pdf";
	return { bytes: new Uint8Array(buf), mime };
}

export async function hubUploadFile(
	hubUrl: string,
	hubToken: string,
	docId: string,
	dataBase64: string,
	stationName?: string,
): Promise<void> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/files/${encodeURIComponent(docId)}`, {
		method: "POST",
		headers: {
			...hubHeaders(hubToken, stationName),
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ dataBase64 }),
	});
	if (!res.ok) {
		throw new Error(`Could not upload file to Main Hub (${res.status})`);
	}
}

export async function hubVerifyPin(
	hubUrl: string,
	hubToken: string,
	pin: string,
	staffId?: string,
): Promise<HubPublicStaff> {
	const base = normalizeHubUrl(hubUrl);
	const res = await fetch(`${base}/hub/v1/staff/verify-pin`, {
		method: "POST",
		headers: {
			...hubHeaders(hubToken),
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ pin, staffId }),
	});
	const data = (await res.json().catch(() => ({}))) as {
		ok?: boolean;
		staff?: HubPublicStaff;
		error?: string;
	};
	if (!res.ok || !data.ok || !data.staff) {
		throw new Error(data.error || "Invalid PIN");
	}
	return data.staff;
}
