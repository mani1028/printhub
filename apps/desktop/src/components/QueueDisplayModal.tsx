import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Job, QueueDisplaySettings } from "../lib/types";
import { normalizeQueueDisplay } from "../lib/types";
import { getHubInfo, inTauri, openLocalUrl, serverStatus } from "../lib/tauri";

type BoardTheme = "light" | "dark";
type LivePrintState = Record<string, { printer: string; state: "printing" | "queued" }>;

export type QueueDisplayModalProps = {
	jobs: Job[];
	/** Live OS printer queue state (a job sent to a busy printer shows as "queued"). */
	jobPrintState?: LivePrintState;
	shopName: string;
	/** App theme; used when the board theme setting is "match". */
	appDark: boolean;
	serverPort: number;
	/** Shop's Token queue display settings (Settings → Shop & General). */
	config?: Partial<QueueDisplaySettings> | null;
	onClose: () => void;
	/** Offline demo: in-app preview only; never show or copy the external /queue TV link. */
	offlineDemo?: boolean;
	onDemoSignIn?: () => void;
};

type Card = {
	id: string;
	token: string;
	name: string;
};

export const DEFAULT_QUEUE_FOOTER = "Please collect your prints at the counter";

function firstNameOnly(raw?: string): string {
	const trimmed = (raw ?? "").trim();
	if (!trimmed) return "";
	return Array.from(trimmed.split(/\s+/)[0] ?? "").slice(0, 18).join("");
}

function toMs(ts: number): number {
	return ts > 0 && ts < 1e12 ? ts * 1000 : ts;
}

function isToday(ts: number): boolean {
	if (!ts) return true;
	const d = new Date(toMs(ts));
	const n = new Date();
	return (
		d.getFullYear() === n.getFullYear() &&
		d.getMonth() === n.getMonth() &&
		d.getDate() === n.getDate()
	);
}

function changedAt(job: Job): number {
	return job.updatedAt && job.updatedAt > 0 ? job.updatedAt : job.createdAt || 0;
}

/** Buckets live jobs exactly like the /queue TV board, with a strict privacy projection. */
export function bucketQueueJobs(jobs: Job[], live?: LivePrintState) {
	const ready: Job[] = [];
	const printing: Job[] = [];
	const waiting: Job[] = [];
	for (const job of jobs) {
		if (!job.token || !job.token.trim()) continue;
		const liveState = live?.[job.id]?.state;
		if (job.status === "ready") {
			if (isToday(changedAt(job))) ready.push(job);
		} else if (job.status === "printing" || (liveState === "printing" && (job.status === "received" || job.status === "approved"))) {
			printing.push(job);
		} else if (job.status === "received" || job.status === "approved") {
			waiting.push(job);
		}
	}
	ready.sort((a, b) => changedAt(b) - changedAt(a));
	printing.sort((a, b) => changedAt(b) - changedAt(a));
	waiting.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
	const card = (job: Job): Card => ({
		id: job.id,
		token: job.token.trim(),
		name: firstNameOnly(job.customerName),
	});
	return {
		ready: ready.slice(0, 12).map(card),
		readyTotal: ready.length,
		printing: printing.slice(0, 6).map(card),
		printingTotal: printing.length,
		waiting: waiting.slice(0, 12).map(card),
		waitingTotal: waiting.length,
	};
}

async function copyText(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		/* fall through to legacy copy */
	}
	try {
		const ta = document.createElement("textarea");
		ta.value = text;
		ta.setAttribute("readonly", "");
		ta.style.position = "fixed";
		ta.style.opacity = "0";
		document.body.appendChild(ta);
		ta.select();
		const ok = document.execCommand("copy");
		ta.remove();
		return ok;
	} catch {
		return false;
	}
}

type LocalQueue = { running: boolean; openUrl: string; shareUrl: string };

async function readLocalQueue(port: number): Promise<LocalQueue> {
	const fallbackPort = port || 8791;
	const off: LocalQueue = {
		running: false,
		openUrl: `http://127.0.0.1:${fallbackPort}/queue`,
		shareUrl: `http://127.0.0.1:${fallbackPort}/queue`,
	};
	if (!inTauri) return off;
	try {
		const info = await getHubInfo(fallbackPort).catch(() => null);
		let running = Boolean(info?.running);
		let activePort = info?.port || fallbackPort;
		if (!running) {
			const st = await serverStatus().catch(() => null);
			running = Boolean(st?.running);
			if (st?.port) activePort = st.port;
		}
		const openUrl = `http://127.0.0.1:${activePort}/queue`;
		const shareUrl =
			info?.lanIp && info.lanIp !== "127.0.0.1" && info.lanIp !== "0.0.0.0"
				? `http://${info.lanIp}:${activePort}/queue`
				: openUrl;
		return { running, openUrl, shareUrl };
	} catch {
		return off;
	}
}

const Icon = {
	copy: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<rect x="9" y="9" width="12" height="12" rx="2.5" />
			<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
		</svg>
	),
	external: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M14 4h6v6" />
			<path d="M20 4 10 14" />
			<path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
		</svg>
	),
	sun: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="12" cy="12" r="4" />
			<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
		</svg>
	),
	moon: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
		</svg>
	),
	expand: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
		</svg>
	),
	shrink: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M9 3v4a2 2 0 0 1-2 2H3m18 0h-4a2 2 0 0 1-2-2V3M3 15h4a2 2 0 0 1 2 2v4m6 0v-4a2 2 0 0 1 2-2h4" />
		</svg>
	),
	close: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M18 6 6 18M6 6l12 12" />
		</svg>
	),
	check: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M20 6 9 17l-5-5" />
		</svg>
	),
};

function ReadyCard({ card, showName, isNew }: { card: Card; showName: boolean; isNew: boolean }) {
	return (
		<div className={"iqd-card iqd-ready-card" + (isNew ? " pop" : "")}>
			<div className="iqd-card-top">
				<span className="iqd-dot green" aria-hidden="true" />
				<span className="iqd-token">{card.token}</span>
			</div>
			<div className="iqd-card-bottom">
				{showName && card.name ? <span className="iqd-name">{card.name}</span> : <span className="iqd-name muted" aria-hidden="true" />}
				<span className="iqd-ready-tag">
					{Icon.check}
					Ready
				</span>
			</div>
		</div>
	);
}

export default function QueueDisplayModal({
	jobs,
	jobPrintState,
	shopName,
	appDark,
	serverPort,
	config,
	onClose,
	offlineDemo,
	onDemoSignIn,
}: QueueDisplayModalProps) {
	const cfg = useMemo(() => normalizeQueueDisplay(config), [config]);
	const baseTheme: BoardTheme = cfg.theme === "match" ? (appDark ? "dark" : "light") : cfg.theme;
	const [override, setOverride] = useState<BoardTheme | null>(null);
	const theme: BoardTheme = override ?? baseTheme;
	const [now, setNow] = useState(() => new Date());
	const [isFs, setIsFs] = useState(() => Boolean(document.fullscreenElement));
	const [local, setLocal] = useState<LocalQueue>({ running: false, openUrl: "", shareUrl: "" });
	const [toast, setToast] = useState<{ text: string; kind: "ok" | "info" } | null>(null);
	const toastTimer = useRef<number | undefined>(undefined);
	const closeRef = useRef<HTMLButtonElement>(null);
	const enteredFs = useRef(false);
	const knownReady = useRef<Set<string> | null>(null);

	// Settings theme changes win over a temporary on-board toggle.
	useEffect(() => {
		setOverride(null);
	}, [baseTheme]);

	const buckets = useMemo(() => bucketQueueJobs(jobs, jobPrintState), [jobs, jobPrintState]);

	const newReady = useMemo(() => {
		const prev = knownReady.current;
		const set = new Set<string>();
		if (prev) for (const c of buckets.ready) if (!prev.has(c.id)) set.add(c.id);
		return set;
	}, [buckets.ready]);
	useEffect(() => {
		knownReady.current = new Set(buckets.ready.map((c) => c.id));
	}, [buckets.ready]);

	const showToast = useCallback((text: string, kind: "ok" | "info" = "ok") => {
		setToast({ text, kind });
		window.clearTimeout(toastTimer.current);
		toastTimer.current = window.setTimeout(() => setToast(null), 3600);
	}, []);

	const close = useCallback(() => {
		if (enteredFs.current && document.fullscreenElement) {
			void document.exitFullscreen?.().catch(() => {});
		}
		onClose();
	}, [onClose]);

	useEffect(() => {
		const t = window.setInterval(() => setNow(new Date()), 10000);
		return () => window.clearInterval(t);
	}, []);

	useEffect(() => {
		let active = true;
		const read = () => {
			void readLocalQueue(serverPort).then((q) => {
				if (active) setLocal(q);
			});
		};
		read();
		const t = window.setInterval(read, 5000);
		return () => {
			active = false;
			window.clearInterval(t);
		};
	}, [serverPort]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				close();
			}
		};
		window.addEventListener("keydown", onKey, true);
		const onFs = () => setIsFs(Boolean(document.fullscreenElement));
		document.addEventListener("fullscreenchange", onFs);
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const previous = document.activeElement;
		closeRef.current?.focus();
		return () => {
			window.removeEventListener("keydown", onKey, true);
			document.removeEventListener("fullscreenchange", onFs);
			document.body.style.overflow = prevOverflow;
			window.clearTimeout(toastTimer.current);
			if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
		};
	}, [close]);

	const toggleTheme = () => setOverride(theme === "dark" ? "light" : "dark");

	const toggleFullscreen = async () => {
		try {
			if (document.fullscreenElement) {
				await document.exitFullscreen();
				enteredFs.current = false;
			} else {
				await document.documentElement.requestFullscreen();
				enteredFs.current = true;
			}
		} catch {
			showToast("Fullscreen is not available on this screen.", "info");
		}
	};

	const copyLink = async () => {
		if (offlineDemo) {
			showToast("Sign in free to share the /queue TV link.", "info");
			return;
		}
		const q = await readLocalQueue(serverPort);
		setLocal(q);
		if (!q.running) {
			showToast("Turn on Customer QR in Transfer to share on a TV or tablet", "info");
			return;
		}
		const ok = await copyText(q.shareUrl);
		showToast(ok ? "TV / tablet link copied: " + q.shareUrl : "TV / tablet link: " + q.shareUrl, "ok");
	};

	const openBrowser = async () => {
		if (offlineDemo) return;
		const q = await readLocalQueue(serverPort);
		setLocal(q);
		if (!q.running) {
			showToast("Turn on Customer QR in Transfer to share on a TV or tablet", "info");
			return;
		}
		try {
			if (inTauri) await openLocalUrl(q.openUrl);
			else window.open(q.openUrl, "_blank", "noopener,noreferrer");
		} catch {
			showToast("Could not open the queue display in your browser.", "info");
		}
	};

	const clock = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
	const title = shopName.trim() || "PrintHub Shop";
	const showName = cfg.showCustomerName;
	const showWaiting = cfg.showWaitingList;

	return (
		<div className="iqd-root" data-theme={theme} role="dialog" aria-modal="true" aria-label="Token Queue Display">
			<header className="iqd-topbar">
				<div className="iqd-brand">
					<div className="iqd-mark" aria-hidden="true">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M7 8V4h10v4" />
							<rect x="3" y="8" width="18" height="8" rx="2" />
							<path d="M7 13h10v7H7z" />
						</svg>
					</div>
					<div className="iqd-shop">{title}</div>
					<span className="iqd-live" role="status">
						<span className="dot" />
						Live
					</span>
				</div>
				<div className="iqd-top-right">
					<span className="iqd-clock" aria-label="Current time">{clock}</span>
					<span className="iqd-sep" aria-hidden="true" />
					<div className="iqd-tools">
						{!offlineDemo && (
						<button type="button" className="iqd-icon" onClick={() => void copyLink()} title="Copy TV / tablet link" aria-label="Copy TV / tablet link">
							{Icon.copy}
						</button>
						)}
						{offlineDemo && onDemoSignIn && (
							<button
								type="button"
								className="iqd-demo-signin"
								title="Sign in free to share the /queue TV link"
								onClick={() => {
									close();
									onDemoSignIn();
								}}
							>
								Sign in to share on TV
							</button>
						)}
						{!offlineDemo && local.running && (
							<button type="button" className="iqd-icon" onClick={() => void openBrowser()} title="Open in browser" aria-label="Open in browser">
								{Icon.external}
							</button>
						)}
						<button
							type="button"
							className="iqd-icon iqd-theme"
							onClick={toggleTheme}
							title={theme === "dark" ? "Switch to light" : "Switch to dark"}
							aria-label={theme === "dark" ? "Switch board to light" : "Switch board to dark"}
						>
							{theme === "dark" ? Icon.sun : Icon.moon}
						</button>
						<button type="button" className="iqd-icon" onClick={() => void toggleFullscreen()} title={isFs ? "Exit fullscreen" : "Fullscreen"} aria-label="Toggle fullscreen">
							{isFs ? Icon.shrink : Icon.expand}
						</button>
						<button type="button" className="iqd-icon iqd-close" ref={closeRef} onClick={close} title="Close (Esc)" aria-label="Close queue display">
							{Icon.close}
						</button>
					</div>
				</div>
			</header>

			<main className={"iqd-board" + (showWaiting ? "" : " no-waiting")}>
				<section className="iqd-zone iqd-ready" aria-label="Ready for pickup">
					<div className="iqd-zone-head">
						<h2>
							<span className="iqd-dot green" aria-hidden="true" />
							Ready for pickup
						</h2>
						<span className="iqd-count green">{buckets.readyTotal}</span>
					</div>
					<div className="iqd-ready-grid">
						{buckets.ready.length === 0 ? (
							<div className="iqd-empty">
								<span className="iqd-empty-ico green" aria-hidden="true">{Icon.check}</span>
								<strong>No prints ready yet</strong>
								<span>Finished orders will appear here for pickup</span>
							</div>
						) : (
							buckets.ready.map((c) => <ReadyCard key={c.id} card={c} showName={showName} isNew={newReady.has(c.id)} />)
						)}
					</div>
				</section>

				<aside className="iqd-rail">
					<section className="iqd-zone iqd-printing" aria-label="Now printing">
						<div className="iqd-zone-head">
							<h2>
								<span className="iqd-dot blue pulse" aria-hidden="true" />
								Now printing
							</h2>
							<span className="iqd-count blue">{buckets.printingTotal}</span>
						</div>
						<div className="iqd-print-list">
							{buckets.printing.length === 0 ? (
								<div className="iqd-empty small">
									<strong>Printers idle</strong>
									<span>Orders being printed will show here</span>
								</div>
							) : (
								buckets.printing.map((c) => (
									<div key={c.id} className="iqd-card iqd-print-card">
										<div className="iqd-print-main">
											<span className="iqd-token">{c.token}</span>
											{showName && c.name && <span className="iqd-name">{c.name}</span>}
										</div>
										<span className="iqd-print-tag">
											<span className="iqd-dot blue pulse" aria-hidden="true" />
											Printing now
										</span>
									</div>
								))
							)}
						</div>
					</section>

					{showWaiting && (
						<section className="iqd-zone iqd-next" aria-label="Up next">
							<div className="iqd-zone-head">
								<h2>
									<span className="iqd-dot slate" aria-hidden="true" />
									Up next
								</h2>
								<span className="iqd-count slate">{buckets.waitingTotal}</span>
							</div>
							{buckets.waiting.length === 0 ? (
								<div className="iqd-next-empty">No tokens waiting</div>
							) : (
								<ol className="iqd-next-list">
									{buckets.waiting.map((c, i) => (
										<li key={c.id} className="iqd-next-item">
											<span className="iqd-next-pos">{i + 1}</span>
											<span className="iqd-next-token">{c.token}</span>
											{showName && c.name && <span className="iqd-next-name">{c.name}</span>}
										</li>
									))}
								</ol>
							)}
						</section>
					)}
				</aside>
			</main>

			<footer className="iqd-footer">
				<span className="iqd-footer-msg">{cfg.footerMessage}</span>
				<span className="iqd-footer-brand">Powered by PrintHub</span>
			</footer>

			{toast && (
				<div className={"iqd-toast " + toast.kind} role="status">
					{toast.text}
				</div>
			)}
		</div>
	);
}
