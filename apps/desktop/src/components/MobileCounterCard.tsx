import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { inTauri, rotateStaffKey, serverStatus } from "../lib/tauri";
import type { Settings } from "../lib/types";

export function MobileCounterCard({
	settings,
	patch,
	flash,
	fail,
	offlineDemo,
	onDemoSignIn,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	flash: (m: string) => void;
	fail: (e: unknown) => void;
	/** Offline demo: never load or show the /staff phone link or its QR. */
	offlineDemo?: boolean;
	onDemoSignIn?: () => void;
}) {
	const [staffUrl, setStaffUrl] = useState("");
	const [qrDataUrl, setQrDataUrl] = useState("");
	const [resetting, setResetting] = useState(false);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (offlineDemo) {
			setStaffUrl("");
			return;
		}
		let active = true;
		const load = async () => {
			if (!inTauri) {
				const host =
					settings.publicHostname?.trim() ||
					`127.0.0.1:${settings.serverPort || 8791}`;
				const proto = settings.publicHostname?.trim() ? "https" : "http";
				if (active) setStaffUrl(`${proto}://${host}/staff?key=demo-pairing-key`);
				return;
			}
			try {
				const st = await serverStatus();
				if (active) setStaffUrl(st.staffUrl || "");
				if (active && st.staffKey && st.staffKey !== settings.staffKey) {
					patch({ staffKey: st.staffKey });
				}
			} catch {}
		};
		void load();
		// Keep checking so the link appears once "receiving files" is started.
		const timer = inTauri ? setInterval(() => void load(), 4000) : undefined;
		return () => {
			active = false;
			if (timer) clearInterval(timer);
		};
	}, [settings.publicHostname, settings.serverPort, offlineDemo]);

	useEffect(() => {
		if (!staffUrl) {
			setQrDataUrl("");
			return;
		}
		let cancelled = false;
		void QRCode.toDataURL(staffUrl, { width: 180, margin: 1 })
			.then((u) => {
				if (!cancelled) setQrDataUrl(u);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [staffUrl]);

	useEffect(() => {
		if (!copied) return;
		const t = setTimeout(() => setCopied(false), 1800);
		return () => clearTimeout(t);
	}, [copied]);

	const onReset = async () => {
		if (
			!confirm(
				"Reset the phone link? Phones already using the old link will need to scan the new QR.",
			)
		)
			return;
		if (!inTauri) {
			flash("Phone link reset (preview mode).");
			return;
		}
		setResetting(true);
		try {
			const st = await rotateStaffKey();
			if (st.staffUrl) setStaffUrl(st.staffUrl);
			if (st.staffKey) patch({ staffKey: st.staffKey });
			flash("New phone link created — phones using the old link are signed out.");
		} catch (e) {
			fail(e);
		} finally {
			setResetting(false);
		}
	};

	const onCopy = async () => {
		if (!staffUrl) return;
		try {
			await navigator.clipboard.writeText(staffUrl);
			setCopied(true);
			flash("Phone link copied.");
		} catch {
			flash("Copy unavailable on this browser.");
		}
	};

	if (offlineDemo) {
		return (
			<section className="card mobile-counter-card">
				<div className="mobile-counter-head">
					<div className="mobile-counter-heading">
						<h2 className="card-title">Control from your phone</h2>
						<p className="small muted mobile-counter-steps">
							Open your print queue on a phone or tablet to mark jobs Paid or Done
							while away from this PC.
						</p>
					</div>
				</div>
				<div className="demo-lock-notice" role="note">
					<span className="demo-lock-notice-icon" aria-hidden="true">
						<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<rect x="4" y="10.5" width="16" height="10" rx="2.5" />
							<path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
						</svg>
					</span>
					<p>Sign in free to link extra computers, set up your Mobile Counter (/staff), or activate your shop QR.</p>
					<button type="button" className="btn small secondary" onClick={onDemoSignIn}>
						Sign in
					</button>
				</div>
			</section>
		);
	}

	return (
		<section className="card mobile-counter-card">
			<div className="mobile-counter-head">
				<div className="mobile-counter-heading">
					<h2 className="card-title">Control from your phone</h2>
					<p className="small muted mobile-counter-steps">
						Open your print queue on a phone or tablet to mark jobs Paid or Done
						while away from this PC.
					</p>
				</div>
			</div>

			{staffUrl ? (
				<div className="mobile-counter-body">
					<div className="mobile-counter-qr">
						{qrDataUrl ? (
							<img
								src={qrDataUrl}
								alt="QR code to open your print queue on a phone"
								width={132}
								height={132}
							/>
						) : null}
					</div>
					<div className="mobile-counter-info">
						<div className="staff-url-box">
							<code className="staff-url-code">{staffUrl}</code>
						</div>
						<p className="small muted mobile-counter-hint">
							Scan the QR with your phone camera, or copy the link and open it in
							the phone&apos;s browser.
						</p>
						<div className="mobile-counter-actions">
							<button type="button" className="btn" onClick={onCopy}>
								{copied ? "Copied!" : "Copy link"}
							</button>
							<button
								type="button"
								className="btn ghost mobile-counter-reset"
								disabled={resetting}
								onClick={() => void onReset()}
								title="Create a new link and sign out phones using the old one"
							>
								{resetting ? "Resetting…" : "Reset link"}
							</button>
						</div>
					</div>
				</div>
			) : (
				<p className="mobile-counter-idle" role="status">
					Start receiving files on Print requests to get your phone link.
				</p>
			)}
		</section>
	);
}
