import { useI18n } from "../i18n";
import { useEffect, useRef, useState } from "react";
import {
	ArrowRight,
	CheckCircle2,
	Download,
	ExternalLink,
	RefreshCw,
	ShieldCheck,
	Sparkles,
} from "lucide-react";
import {
	CURRENT_APP_VERSION,
	detectPlatform,
	downloadPageUrl,
	fetchLatestRelease,
	formatReleaseDate,
	isNewerVersion,
	normalizeVersion,
	openDownloadUrl,
	resolveDownloadUrl,
	skipVersion,
	snoozeUpdates,
	type ReleaseManifest,
} from "../lib/releaseUpdate";
import { AdSlot } from "./AdSlot";
import { openWebsiteUrl, whatsNewUrl } from "../lib/websiteLinks";
import type { AppRemoteConfig } from "../lib/api";

/* In-app "new release available" popup (lazy-loaded from App.tsx). */

export function ReleaseUpdateModal({
	manifest,
	onClose,
	appConfig,
	previewAds = false,
}: {
	manifest: ReleaseManifest;
	onClose: () => void;
	/** Remote ads config (GET /config/app). The download-time slot stays hidden unless enabled. */
	appConfig?: AppRemoteConfig;
	previewAds?: boolean;
}) {
	const { t } = useI18n();
	const dialogRef = useRef<HTMLDivElement>(null);
	// True once the user clicked "Update now". The download is opened first; this only
	// switches the popup to its "download started" state (never delays the download).
	const [downloadStarted, setDownloadStarted] = useState(false);
	const latest = normalizeVersion(manifest.version);
	const current = normalizeVersion(CURRENT_APP_VERSION);
	const target = resolveDownloadUrl(manifest);
	const platform = detectPlatform();
	const date = formatReleaseDate(manifest.released_at);

	useEffect(() => {
		const prev = document.activeElement;
		dialogRef.current?.querySelector<HTMLElement>(".ru-primary")?.focus();
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("keydown", onKey);
			if (prev instanceof HTMLElement && prev.isConnected) prev.focus();
		};
	}, [onClose]);

	const onUpdate = () => {
		void openDownloadUrl(target.url);
		setDownloadStarted(true);
	};
	const onLater = () => {
		snoozeUpdates();
		onClose();
	};
	const onSkip = () => {
		skipVersion(latest);
		onClose();
	};

	const platformLabel =
		platform === "macos" ? "macOS" : platform === "windows" ? "Windows" : "";

	return (
		<div className="modal-backdrop ru-backdrop" data-testid="release-update-modal">
			<button type="button" className="modal-dismiss" aria-label="Close update notice" onClick={onClose} />
			<div
				ref={dialogRef}
				className="modal ru-modal"
				role="dialog"
				aria-modal="true"
				aria-labelledby="ru-title"
			>
				<div className="ru-hero">
					<span className="ru-badge">
						<Sparkles size={14} aria-hidden /> New release available
					</span>
					<h2 id="ru-title" className="ru-title">
						PrintHub v{latest} is ready
					</h2>
					<div className="ru-meta">
						<span className="ru-pill" aria-label={`Version ${current} to ${latest}`}>
							v{current} <ArrowRight size={13} aria-hidden /> v{latest}
						</span>
						{date && <span className="ru-date">Released {date}</span>}
					</div>
					<button type="button" className="modal-close ru-close" aria-label="Close" onClick={onClose}>
						×
					</button>
				</div>

				<div className="modal-body ru-body">
					{downloadStarted && (
						<div className="ru-started" role="status" aria-live="polite" data-testid="update-download-started">
							<CheckCircle2 size={20} aria-hidden />
							<div>
								<strong>{t("update.startedTitle")}</strong>
								<span>{target.direct ? t("update.startedBody") : t("update.startedBodyPage")}</span>
							</div>
						</div>
					)}
					{manifest.notes.length > 0 && (
						<section className="ru-notes" aria-labelledby="ru-notes-title">
							<h3 id="ru-notes-title">What&apos;s new</h3>
							<ul>
								{manifest.notes.map((n, i) => (
									<li key={i}>
										<CheckCircle2 size={15} aria-hidden />
										<span>{n}</span>
									</li>
								))}
							</ul>
						</section>
					)}
					<p className="ru-whats-new">
						<a
							href={whatsNewUrl(latest)}
							onClick={(e) => {
								e.preventDefault();
								void openWebsiteUrl(whatsNewUrl(latest));
							}}
						>
							{t("links.whatsNew")}
						</a>
					</p>
					<p className="ru-safe">
						<ShieldCheck size={18} aria-hidden />
						<span>
							Zero data loss — your shop settings, printers, Khata, and billing records stay safe.
						</span>
					</p>
					<p className="ru-hint">
						{target.direct
							? `Update now downloads the ${platformLabel} installer${target.filename ? ` (${target.filename})` : ""}. Install it over your current PrintHub — your data stays in place.`
							: "Update now opens the PrintHub download page, where you can get the latest installer for your computer."}{" "}
						<a
							href={downloadPageUrl(manifest)}
							onClick={(e) => {
								e.preventDefault();
								void openDownloadUrl(downloadPageUrl(manifest));
							}}
						>
							View download page
						</a>
					</p>
					{downloadStarted && appConfig && (
						<AdSlot
							slot="desktop_update_download"
							config={appConfig}
							preview={previewAds}
							className="ru-ad"
						/>
					)}
				</div>

				<div className="modal-foot ru-foot">
					{downloadStarted ? (
						<>
							<div className="ru-foot-secondary">
								<button type="button" className="btn ghost" onClick={onUpdate}>
									<ExternalLink size={15} aria-hidden /> {t("update.downloadAgain")}
								</button>
							</div>
							<button type="button" className="btn ru-primary" onClick={onClose}>
								{t("common.close")}
							</button>
						</>
					) : (
						<>
							<div className="ru-foot-secondary">
								<button type="button" className="btn ghost" onClick={onSkip}>
									Skip this version
								</button>
								<button type="button" className="btn secondary" onClick={onLater}>
									Remind me later
								</button>
							</div>
							<button type="button" className="btn ru-primary" onClick={onUpdate}>
								<Download size={16} aria-hidden /> Update now
							</button>
						</>
					)}
				</div>
			</div>
		</div>
	);
}

export default ReleaseUpdateModal;

/* Settings → Shop & General → compact "{t("settings.appUpdates")}" card (under Data & backup). */

type CheckState =
	| { kind: "idle" }
	| { kind: "checking" }
	| { kind: "up-to-date" }
	| { kind: "available"; version: string }
	| { kind: "error" };

export function AppUpdatesCard({
	onOpenRelease,
	flash,
}: {
	onOpenRelease: (m: ReleaseManifest) => void;
	flash?: (m: string) => void;
}) {
	const { t } = useI18n();
	const [state, setState] = useState<CheckState>({ kind: "idle" });
	const alive = useRef(true);
	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
		};
	}, []);

	// Quiet status check when the card appears (never opens the popup by itself).
	useEffect(() => {
		let cancelled = false;
		void fetchLatestRelease().then((m) => {
			if (cancelled || !m) return;
			setState((s) =>
				s.kind === "idle"
					? isNewerVersion(m.version, CURRENT_APP_VERSION)
						? { kind: "available", version: normalizeVersion(m.version) }
						: { kind: "up-to-date" }
					: s,
			);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	const onCheck = async () => {
		setState({ kind: "checking" });
		const m = await fetchLatestRelease();
		if (!alive.current) return;
		if (!m) {
			setState({ kind: "error" });
			return;
		}
		if (isNewerVersion(m.version, CURRENT_APP_VERSION)) {
			setState({ kind: "available", version: normalizeVersion(m.version) });
			onOpenRelease(m);
		} else {
			setState({ kind: "up-to-date" });
			flash?.(`PrintHub is up to date (v${normalizeVersion(CURRENT_APP_VERSION)}).`);
		}
	};

	const statusText =
		state.kind === "checking"
			? "Checking…"
			: state.kind === "available"
				? `v${state.version} available`
				: state.kind === "up-to-date"
					? "Up to date"
					: state.kind === "error"
						? "Could not check right now — you appear to be offline"
						: "";

	return (
		<section className="card st-card ru-card" aria-labelledby="ru-card-title" data-testid="app-updates-card">
			<div className="ru-card-row">
				<span className="dbk-icon" aria-hidden>
					<RefreshCw size={18} />
				</span>
				<div className="ru-card-text">
					<h2 className="st-card-title" id="ru-card-title">
						App updates
					</h2>
					<p className="st-card-desc">
						{t("settings.currentVersion")} <strong>v{normalizeVersion(CURRENT_APP_VERSION)}</strong>
						{statusText && (
							<>
								{" · "}
								<span
									className={
										"ru-card-status" +
										(state.kind === "available" ? " is-available" : state.kind === "up-to-date" ? " is-ok" : "")
									}
									data-testid="app-updates-status"
								>
									{statusText}
								</span>
							</>
						)}
					</p>
				</div>
				<button
					type="button"
					className="btn secondary ru-card-btn"
					disabled={state.kind === "checking"}
					onClick={() => void onCheck()}
				>
					<RefreshCw size={15} aria-hidden className={state.kind === "checking" ? "ru-spin" : undefined} />
					{state.kind === "checking" ? "Checking…" : t("settings.checkUpdates")}
				</button>
			</div>
		</section>
	);
}
