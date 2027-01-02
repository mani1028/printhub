import { useI18n } from "../i18n";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Copy, Link2, Plus, Radio, RefreshCw, Server, Settings2 } from "lucide-react";
import {
	formatHubConnectLink,
	hubPing,
	parseHubConnectLink,
} from "../lib/hubClient";
import { getHubInfo, inTauri, type HubInfo } from "../lib/tauri";
import {
	apiConfigured,
	devicePublicId,
	listDevices,
	registerThisDevice,
	revokeDevice,
	SessionExpiredError,
	storedProfile,
	type ActiveHub,
	type DeviceInfo,
} from "../lib/api";
import type { Settings, ShopRole } from "../lib/types";

export type HubConnectionState = "idle" | "connected" | "reconnecting" | "error";

type PairingLike = { code: string };

const plural = (n: number, one: string, many = one + "s") => (n === 1 ? "1 " + one : n + " " + many);

/**
 * One simple "Shop computers" card. The first PC is automatically the Main PC; every other PC
 * connects to it by itself. The old Hub / Station / Independent choices live under "Advanced options".
 */
export function ShopHubCard({
	settings,
	patch,
	flash,
	fail,
	hubConnState,
	activeHub,
	onEnsureHubRunning,
	onTestConnect,
	onSignOut,
	createPairing,
	renderPairing,
	offlineDemo,
	onDemoSignIn,
}: {
	/** Offline demo: hide pairing codes, Main PC links and connect codes. */
	offlineDemo?: boolean;
	onDemoSignIn?: () => void;
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	flash: (m: string) => void;
	fail: (e: unknown) => void;
	hubConnState: HubConnectionState;
	hubConnLabel?: string;
	activeHub?: ActiveHub | null;
	onEnsureHubRunning: (force?: boolean) => Promise<void>;
	onTestConnect: (url: string, token: string) => Promise<void>;
	onSignOut: () => void;
	createPairing: () => Promise<PairingLike>;
	renderPairing: (pair: never, onClose: () => void) => ReactNode;
}) {
	const { t } = useI18n();
	const role: ShopRole =
		settings.shopRole === "station" || settings.shopRole === "standalone"
			? settings.shopRole
			: "hub";
	const hasAccount = !offlineDemo && apiConfigured && Boolean(storedProfile());
	const thisPublicId = devicePublicId();
	const [devs, setDevs] = useState<DeviceInfo[] | null>(null);
	const [loading, setLoading] = useState(hasAccount);
	const [error, setError] = useState<Error | null>(null);
	const [pair, setPair] = useState<PairingLike | null>(null);
	const [busy, setBusy] = useState<"pair" | "disconnect" | "role" | null>(null);

	const [hubInfo, setHubInfo] = useState<HubInfo | null>(null);
	const [copied, setCopied] = useState(false);
	const [nameDraft, setNameDraft] = useState(
		settings.stationName || settings.deviceName || "Counter PC",
	);
	const [urlDraft, setUrlDraft] = useState(settings.hubUrl || "");
	const [tokenDraft, setTokenDraft] = useState(settings.hubToken || "");
	const [testing, setTesting] = useState(false);

	const expired = error instanceof SessionExpiredError;

	const reload = useCallback(async () => {
		if (!hasAccount) return;
		try {
			setDevs(await listDevices());
			setError(null);
		} catch (e) {
			setError(e instanceof Error ? e : new Error(String(e)));
		} finally {
			setLoading(false);
		}
	}, [hasAccount]);

	useEffect(() => {
		if (!hasAccount) return;
		void reload();
		const t = setInterval(() => void reload(), 20_000);
		return () => clearInterval(t);
	}, [hasAccount, reload]);

	// Refresh the list a moment after this PC's role is (re)published.
	useEffect(() => {
		if (!hasAccount) return;
		const t = setTimeout(() => void reload(), 1800);
		return () => clearTimeout(t);
	}, [hasAccount, reload, role, activeHub?.device_id]);

	useEffect(() => setUrlDraft(settings.hubUrl || ""), [settings.hubUrl]);
	useEffect(() => setTokenDraft(settings.hubToken || ""), [settings.hubToken]);

	useEffect(() => {
		if (role !== "hub") return;
		if (!inTauri) {
			setHubInfo({
				hubToken: settings.hubToken || "HUB-PREVIEW8791",
				lanIp: "192.168.1.10",
				port: settings.serverPort || 8791,
				hubUrl: "http://192.168.1.10:" + (settings.serverPort || 8791),
				connectedCount: 0,
				running: true,
				hubUpdatedAt: Date.now(),
			});
			return;
		}
		let cancelled = false;
		const refresh = async () => {
			try {
				const info = await getHubInfo(settings.serverPort || 8791);
				if (!cancelled) {
					setHubInfo(info);
					if (info.hubToken && info.hubToken !== settings.hubToken) {
						patch({ hubToken: info.hubToken });
					}
				}
			} catch {
				/* ignore */
			}
		};
		void refresh();
		const t = setInterval(() => void refresh(), 3000);
		return () => {
			cancelled = true;
			clearInterval(t);
		};
	}, [role, settings.serverPort]);

	/** Ask the app to re-publish this PC's role / re-discover the Main PC right away. */
	const pokeShopSync = () => {
		setTimeout(() => window.dispatchEvent(new Event("printhub:shop-beat")), 400);
	};

	const makeMain = async () => {
		setBusy("role");
		patch({ shopRole: "hub", shopRoleManual: true });
		try {
			await onEnsureHubRunning(true);
			flash("This PC is now the Main PC. Your other computers will connect to it.");
		} catch (e) {
			fail(e);
		} finally {
			setBusy(null);
		}
		pokeShopSync();
	};
	const autoConnect = () => {
		patch({ shopRole: "station", shopRoleManual: false });
		flash("Automatic mode on: this PC connects to your Main PC, or becomes it if there is none.");
		pokeShopSync();
	};
	const useSeparately = () => {
		patch({ shopRole: "standalone", shopRoleManual: true });
		flash("This PC now works on its own queue and billing.");
		pokeShopSync();
	};

	const copyHubLink = async () => {
		if (!hubInfo) return;
		try {
			await navigator.clipboard.writeText(formatHubConnectLink(hubInfo.hubUrl, hubInfo.hubToken));
			setCopied(true);
			flash("Main PC link copied — paste it on another shop PC.");
			setTimeout(() => setCopied(false), 2000);
		} catch (e) {
			fail(e);
		}
	};

	const handleUrlChange = (val: string) => {
		const parsed = parseHubConnectLink(val);
		if (parsed.token) {
			setUrlDraft(parsed.url);
			setTokenDraft(parsed.token);
		} else {
			setUrlDraft(val);
		}
	};

	const commitName = async () => {
		const name = nameDraft.trim();
		if (!name || name === settings.stationName) return;
		patch({ stationName: name });
		if (hasAccount && !expired) {
			try {
				await registerThisDevice(name, navigator.platform || "");
				await reload();
			} catch {
				/* the name is saved locally; the list updates on the next sync */
			}
		}
	};

	const handleConnect = async () => {
		const parsed = parseHubConnectLink(urlDraft);
		const finalUrl = parsed.url || urlDraft.trim();
		const finalToken = (parsed.token || tokenDraft).trim();
		const finalName = nameDraft.trim() || settings.deviceName || "Counter PC";
		if (!finalUrl || !finalToken) {
			fail(new Error("Enter the Main PC address and connect code (or paste the full Main PC link)."));
			return;
		}
		setTesting(true);
		try {
			if (inTauri || /^https?:\/\//i.test(finalUrl)) {
				const pong = await hubPing(finalUrl, finalToken, finalName);
				patch({ shopRole: "station", hubUrl: finalUrl, hubToken: finalToken, stationName: finalName });
				await onTestConnect(finalUrl, finalToken);
				flash("Connected to " + (pong.shopName || pong.hubName || "your Main PC") + ".");
			}
		} catch (e) {
			fail(e);
		} finally {
			setTesting(false);
		}
	};

	const disconnect = async (d: DeviceInfo) => {
		if (!confirm("Disconnect " + d.name + " from your shop?")) return;
		setBusy("disconnect");
		try {
			await revokeDevice(d.id);
			setDevs((items) => items?.filter((x) => x.id !== d.id) ?? null);
			await reload();
		} catch (e) {
			setError(e instanceof Error ? e : new Error(String(e)));
		} finally {
			setBusy(null);
		}
	};

	const connected = hubConnState === "connected";
	const mainName = activeHub?.name || "Main PC";

	// Status pill for this PC
	let pill: { cls: string; text: string; icon: ReactNode };
	if (role === "hub") {
		const live = hubInfo?.running;
		pill = {
			cls: live ? "green" : "amber",
			icon: <Radio size={12} aria-hidden="true" />,
			text: !live
				? "Main PC · Starting…"
				: hubInfo && hubInfo.connectedCount > 0
					? "Main PC · " + hubInfo.connectedCount + " connected"
					: "Main PC · Ready for other PCs",
		};
	} else if (role === "station") {
		pill = {
			cls: connected ? "green" : activeHub || hubConnState === "reconnecting" ? "amber" : "muted",
			icon: <Link2 size={12} aria-hidden="true" />,
			text: connected
				? "Connected to " + mainName
				: activeHub
					? "Connecting to " + activeHub.name + "…"
					: "Looking for your Main PC…",
		};
	} else {
		pill = { cls: "muted", icon: <Server size={12} aria-hidden="true" />, text: "Using separate queue" };
	}

	// Rows: the account's computers, or just this PC when the list is not available.
	const thisName = settings.stationName || settings.deviceName || "This PC";
	const rows: (DeviceInfo & { isThis: boolean })[] = (devs ?? []).map((d) => ({
		...d,
		isThis: d.device_public_id === thisPublicId,
	}));
	if (!rows.some((r) => r.isThis)) {
		rows.unshift({
			id: "this-pc",
			name: thisName,
			platform: navigator.platform || "",
			device_public_id: thisPublicId,
			printers: [],
			online: true,
			revoked: false,
			last_seen_at: null,
			shop_role: role,
			isThis: true,
		});
	}
	rows.sort((a, b) => Number(b.isThis) - Number(a.isThis));

	// Solo shop: only this one computer, not connected to or running separately from another PC.
	const isSolo = rows.length <= 1 && role !== "station" && role !== "standalone";
	if (isSolo) {
		pill = {
			cls: "green",
			icon: <Check size={12} aria-hidden="true" />,
			text: "This computer · Ready",
		};
	}

	const badgeFor = (d: DeviceInfo & { isThis: boolean }) => {
		const r = d.isThis ? role : d.shop_role === "hub" ? "hub" : d.shop_role === "standalone" ? "standalone" : "station";
		if (r === "hub") return { cls: "blue", text: "Main PC" };
		if (r === "standalone") return { cls: "muted", text: "Separate" };
		return { cls: "green", text: "Connected" };
	};

	if (offlineDemo) {
		return (
			<section className="card section-card shop-computers-card">
				<div className="shop-computers-head">
					<div className="shop-computers-title">
						<h2 className="card-title">{t("devices.shopComputers")}</h2>
						<p className="small muted devices-lead">
							{t("devices.shopComputersDesc")}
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
		<section className="card section-card shop-computers-card">
			<div className="shop-computers-head">
				<div className="shop-computers-title">
					<h2 className="card-title">{t("devices.shopComputers")}</h2>
					<p className="small muted devices-lead">
						{isSolo
							? "Using PrintHub on 1 computer? Everything already works here. Add another PC anytime if your shop grows."
							: "Your first computer is automatically the Main PC. Any other computer you add connects to it on shop Wi-Fi."}
					</p>
				</div>
				<span className={"pill " + pill.cls + " shop-computers-status"}>
					{pill.icon}
					<span>{pill.text}</span>
				</span>
			</div>

			{!apiConfigured && <div className="notice">The account server is not configured.</div>}
			{apiConfigured && (!hasAccount || error) && (
				<div className="notice devices-notice">
					<p role={error ? "alert" : undefined}>
						{error?.message ?? "Sign in with your PrintHub account to add other computers."}
					</p>
					{!hasAccount || expired ? (
						<button type="button" className="btn secondary" onClick={onSignOut}>
							{expired ? "Sign in again" : "Sign in"}
						</button>
					) : (
						<button type="button" className="btn secondary" onClick={() => void reload()}>
							Retry
						</button>
					)}
				</div>
			)}
			{hasAccount && loading && (
				<p className="small muted" role="status">
					Loading your computers…
				</p>
			)}

			<div className="shop-computers-list">
				{rows.map((d) => {
					const badge = badgeFor(d);
					const isMain = badge.text === "Main PC";
					return (
						<div className={"shop-computer-row" + (d.isThis ? " this" : "")} key={d.id}>
							<div className="shop-computer-main">
								<strong className="shop-computer-name">
									{d.name}
									{d.isThis && <span className="shop-computer-tag">(This PC)</span>}
								</strong>
								<span className="small muted">
									{(d.platform || "Computer") + " · " + (d.printers.length ? plural(d.printers.length, "printer") : "No printers")}
								</span>
							</div>
							<div className="shop-computer-actions">
								{!(isSolo && d.isThis) && <span className={"pill " + badge.cls}>{badge.text}</span>}
								<span className={"pill " + (d.online ? "green" : "muted")}>
									{d.online ? "Online" : "Offline"}
								</span>
								{d.isThis && !isMain && role !== "standalone" && (
									<button
										type="button"
										className="btn small secondary"
										disabled={busy !== null}
										onClick={() => void makeMain()}
									>
										Make Main
									</button>
								)}
								{!d.isThis && (
									<button
										type="button"
										className="btn small danger"
										disabled={busy !== null || loading}
										onClick={() => void disconnect(d)}
									>
										Disconnect
									</button>
								)}
							</div>
						</div>
					);
				})}
			</div>

			{pair ? (
				renderPairing(pair as never, () => setPair(null))
			) : (
				<div className="shop-computers-add">
					<button
						type="button"
						className="btn primary"
						disabled={!hasAccount || expired || busy !== null}
						onClick={async () => {
							setBusy("pair");
							try {
								setPair(await createPairing());
							} catch (e) {
								setError(e instanceof Error ? e : new Error(String(e)));
							} finally {
								setBusy(null);
							}
						}}
					>
						<Plus size={16} aria-hidden="true" />
						{busy === "pair" ? "Creating code…" : "Add another PC"}
					</button>
					<span className="small muted">Install PrintHub on the new computer, then enter the 6-character code.</span>
				</div>
			)}

			<details className="hub-manual shop-advanced">
				<summary>
					<Settings2 size={14} aria-hidden="true" /> Advanced options
				</summary>
				<div className="shop-advanced-body">
					<label className="field hub-name-field">
						<span className="field-name">This PC name</span>
						<input
							type="text"
							value={nameDraft}
							onChange={(e) => setNameDraft(e.target.value)}
							onBlur={() => void commitName()}
							placeholder="Counter PC"
						/>
					</label>

					<div className="shop-advanced-group">
						<span className="field-name">How this PC works</span>
						<div className="hub-role-seg shop-role-seg" role="radiogroup" aria-label="How this PC works">
							<button
								type="button"
								role="radio"
								aria-checked={role === "hub"}
								className={"hub-seg-btn" + (role === "hub" ? " on" : "")}
								onClick={() => void makeMain()}
							>
								Make this PC Main
							</button>
							<button
								type="button"
								role="radio"
								aria-checked={role === "station"}
								className={"hub-seg-btn" + (role === "station" ? " on" : "")}
								onClick={autoConnect}
							>
								Auto-connect to Main PC
							</button>
							<button
								type="button"
								role="radio"
								aria-checked={role === "standalone"}
								className={"hub-seg-btn" + (role === "standalone" ? " on" : "")}
								onClick={useSeparately}
							>
								Use separately (own queue)
							</button>
						</div>
						<p className="small muted" style={{ margin: 0 }}>
							{role === "hub" && "This PC hosts the shared queue and billing for your other computers and phones."}
							{role === "station" && "This PC prints from the shared queue of your Main PC and follows it if its Wi-Fi address changes."}
							{role === "standalone" && "Jobs, billing and reports on this PC are kept separate from your other computers."}
						</p>
					</div>

					{role !== "standalone" && (
						<details className="hub-manual shop-manual">
							<summary>Manual / offline LAN setup</summary>
							<p className="small muted" style={{ margin: "8px 0 12px" }}>
								Only needed if this shop has no internet, or automatic connection doesn't find your Main PC.
							</p>
							{role === "hub" ? (
								<>
									<div className="hub-creds-grid">
										<div className="hub-cred-box">
											<span className="small muted">Main PC address</span>
											<code className="hub-code">{hubInfo?.hubUrl || "http://192.168.x.x:8791"}</code>
										</div>
										<div className="hub-cred-box">
											<span className="small muted">Connect code</span>
											<code className="hub-code">{hubInfo?.hubToken || "Generating…"}</code>
										</div>
									</div>
									<div className="row" style={{ gap: 8, marginTop: 12, flexWrap: "wrap" }}>
										<button type="button" className="btn secondary" disabled={!hubInfo} onClick={() => void copyHubLink()}>
											{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
											{copied ? "Copied link" : "Copy Main PC link"}
										</button>
										{!hubInfo?.running && inTauri && (
											<button type="button" className="btn secondary" onClick={() => void onEnsureHubRunning(true).catch(fail)}>
												<RefreshCw size={15} aria-hidden="true" />
												Start Main PC server
											</button>
										)}
									</div>
								</>
							) : (
								<>
									<div className="hub-station-form">
										<label className="field">
											<span className="field-name">Main PC address or pasted link</span>
											<input
												type="text"
												value={urlDraft}
												onChange={(e) => handleUrlChange(e.target.value)}
												placeholder="http://192.168.1.10:8791"
											/>
										</label>
										<label className="field">
											<span className="field-name">Connect code</span>
											<input
												type="text"
												value={tokenDraft}
												onChange={(e) => setTokenDraft(e.target.value)}
												placeholder="HUB-XXXXXXXXXXXXXXXX"
											/>
										</label>
									</div>
									<div className="row" style={{ gap: 8, marginTop: 10 }}>
										<button type="button" className="btn primary" disabled={testing} onClick={() => void handleConnect()}>
											{testing ? "Testing…" : "Test & Connect"}
										</button>
									</div>
								</>
							)}
						</details>
					)}
				</div>
			</details>
		</section>
	);
}
