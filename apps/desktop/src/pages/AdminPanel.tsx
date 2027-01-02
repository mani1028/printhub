import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, LogOut, RefreshCw } from "lucide-react";
import { PageWrap } from "../components/PageWrap";
import {
	adminSessionEmail,
	adminSessionToken,
	apiBase,
	clearAdminSession,
	saveAdminSession,
	SHOP_FEATURE_LIST,
	type AdminAccount,
	type AdminConfig,
	type AdminShopPatch,
	type ShopFeatureKey,
	type ShopFeatures,
} from "../lib/api";

type AdsMode = "auto" | "on" | "off";
type AdsStatus = {
	enabled: boolean;
	mode: AdsMode;
	min_shops: number;
	active_shops: number;
	serving_now: boolean;
	waiting_for: number;
	has_ad_units: boolean;
	provider: string;
	gam_slots?: Record<string, { network: string; gam_path: string; gam_size: string; enabled: boolean }>;
	gam_sizes?: string[];
	website_slots?: Record<string, { enabled: boolean; unit_id: string }>;
};
type AdminShop = {
	id: string;
	name: string;
	slug: string;
	email: string;
	city: string;
	phone: string;
	device_count: number;
	online_devices: number;
	hub_count: number;
	station_count: number;
	jobs_count: number;
	owner_email: string;
	status: "online" | "active" | "inactive" | "suspended";
	account_status: "active" | "suspended";
	features: ShopFeatures;
	last_seen: string | null;
	created_at: string | null;
};
type AdminSuggestion = {
	id: string;
	shop_name: string;
	type: "suggestion" | "bug" | "feature";
	title: string;
	details: string;
	sender_name: string;
	sender_email: string;
	status: "new" | "reviewed" | "done";
	created_at: string | null;
};
type Overview = {
	admin_email?: string;
	total_shops: number;
	active_shops_30d: number;
	total_devices: number;
	online_devices: number;
	total_jobs: number;
	suggestions_new: number;
	ads_status: AdsStatus;
	shops: AdminShop[];
	suggestions: AdminSuggestion[];
	top_referrers?: {
		user_id: string;
		shop_name: string;
		display_name: string;
		referral_code: string;
		referral_count: number;
		founding_partner: boolean;
	}[];
};

const FALLBACK_URL = "http://127.0.0.1:8000";

const TYPE_LABEL = { bug: "Bug report", feature: "Feature request", suggestion: "Suggestion" } as const;
const STATUS_LABEL = { new: "New", reviewed: "Reviewed", done: "Done" } as const;

class AdminHttpError extends Error {
	status: number;
	constructor(message: string, status: number) {
		super(message);
		this.status = status;
	}
}

const cleanUrl = (u: string) => u.trim().replace(/\/+$/, "");

async function adminFetch<T>(
	base: string,
	path: string,
	opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<T> {
	const headers: Record<string, string> = {};
	if (opts.body !== undefined) headers["Content-Type"] = "application/json";
	if (opts.token) headers.Authorization = "Bearer " + opts.token;
	let res: Response;
	try {
		res = await fetch(cleanUrl(base) + path, {
			method: opts.method ?? "GET",
			headers,
			body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
			credentials: "omit",
		});
	} catch {
		throw new AdminHttpError("Cannot reach the server. Check the Server URL and your connection.", 0);
	}
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const detail = (data as { detail?: unknown }).detail;
		throw new AdminHttpError(
			typeof detail === "string" ? detail : "Request failed (" + res.status + ")",
			res.status,
		);
	}
	return data as T;
}

function fmtDate(iso: string | null): string {
	if (!iso) return "—";
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? "—"
		: d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
function ago(iso: string | null): string {
	if (!iso) return "never";
	const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
	if (s < 90) return "just now";
	if (s < 3600) return Math.round(s / 60) + " min ago";
	if (s < 86400) return Math.round(s / 3600) + " h ago";
	return Math.round(s / 86400) + " d ago";
}
function adsLine(a: AdsStatus): string {
	if (a.serving_now) return "Serving now";
	if (a.mode === "off") return "Switched off";
	if (a.mode === "auto" && a.waiting_for > 0)
		return "Waiting for " + a.waiting_for + " shop" + (a.waiting_for === 1 ? "" : "s");
	if (!a.has_ad_units) return "No ad unit set";
	return "Not serving";
}

export function AdminPanel({
	displayUrl,
	onSignedOut,
}: {
	/** Public API URL, only used for the "Open Web Portal" link. */
	displayUrl: string;
	/** Called after Sign out, or when the admin session expires (with a message). */
	onSignedOut: (message?: string) => void;
}) {
	// Signing in happens on the one shared PrintHub Sign-In screen; this panel only
	// receives the session that screen stored.
	const serverUrl = apiBase || displayUrl || FALLBACK_URL;
	const token = adminSessionToken();
	const [adminEmail, setAdminEmail] = useState(() => adminSessionEmail());
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [data, setData] = useState<Overview | null>(null);
	const [tab, setTab] = useState<"shops" | "ads" | "features" | "account" | "suggestions">("shops");
	const [config, setConfig] = useState<AdminConfig | null>(null);
	const [cf, setCf] = useState({ ads: false, bridge: true, maint: false, sample: false, threshold: "5", banner: "", support: "" });
	const [cfErr, setCfErr] = useState("");
	const [acct, setAcct] = useState({ name: "", email: "", cur: "", next: "", confirm: "" });
	const [acErr, setAcErr] = useState("");
	const [editing, setEditing] = useState<AdminShop | null>(null);
	const [form, setForm] = useState({ name: "", owner_email: "", slug: "", city: "", phone: "", status: "active" as "active" | "suspended" });
	const [formFeats, setFormFeats] = useState<Record<ShopFeatureKey, boolean>>({
		ads_enabled: true, cloud_bridge: true, shop_mode: true, ink_saver: true, multi_printer: true, staff_hub: true,
	});
	const [formErr, setFormErr] = useState("");
	const [search, setSearch] = useState("");
	const [fType, setFType] = useState("");
	const [fStatus, setFStatus] = useState("");
	const [adsMode, setAdsMode] = useState<AdsMode>("auto");
	const [minShops, setMinShops] = useState("5");
	const [provider, setProvider] = useState("adsense");
	const [gam, setGam] = useState<Record<string, { gam_path: string; gam_size: string }>>({});

	const onSignedOutRef = useRef(onSignedOut);
	onSignedOutRef.current = onSignedOut;
	const signOut = useCallback((msg = "") => {
		clearAdminSession();
		setData(null);
		onSignedOutRef.current(msg || undefined);
	}, []);

	const load = useCallback(async () => {
		if (!token) return;
		try {
			const [d, conf, acc] = await Promise.all([
				adminFetch<Overview>(serverUrl, "/api/v1/admin/overview", { token }),
				adminFetch<AdminConfig>(serverUrl, "/api/v1/admin/config", { token }),
				adminFetch<AdminAccount>(serverUrl, "/api/v1/admin/account", { token }),
			]);
			setData(d);
			setConfig(conf);
			setCf({
				ads: conf.ads_global_enabled, bridge: conf.cloud_bridge_enabled, maint: conf.maintenance_mode,
				sample: conf.sample_ads_preview === true,
				threshold: String(conf.ad_activation_shop_threshold), banner: conf.announcement_banner, support: conf.support_email,
			});
			setAcct((x) => ({ ...x, name: acc.name, email: acc.email }));
			if (d.admin_email) setAdminEmail(d.admin_email);
			setAdsMode(d.ads_status.mode);
			setMinShops(String(d.ads_status.min_shops));
			setProvider(d.ads_status.provider);
			if (d.ads_status.gam_slots) {
				const next: Record<string, { gam_path: string; gam_size: string }> = {};
				for (const [k, v] of Object.entries(d.ads_status.gam_slots)) next[k] = { gam_path: v.gam_path || "", gam_size: v.gam_size || "300x250" };
				setGam(next);
			}
			setError("");
		} catch (e) {
			if (e instanceof AdminHttpError && e.status === 401)
				signOut("Your admin session expired. Please sign in again.");
			else setError(e instanceof Error ? e.message : "Could not load the admin data.");
		}
	}, [token, serverUrl, signOut]);

	useEffect(() => {
		void load();
	}, [load]);

	const flash = (msg: string) => {
		setNotice(msg);
		window.setTimeout(() => setNotice(""), 2600);
	};

	const saveAds = async () => {
		const min = parseInt(minShops, 10);
		if (Number.isNaN(min) || min < 0) {
			setError("Enter a valid minimum number of shops.");
			return;
		}
		setBusy(true);
		try {
			await adminFetch(serverUrl, "/api/v1/admin/ads", {
				method: "PATCH",
				token,
				body: {
					enabled: adsMode === "auto" ? null : adsMode === "on",
					min_shops: min,
					provider,
					slots: Object.fromEntries(Object.entries(gam).map(([k, v]) => [k, { network: "gam", gam_path: v.gam_path.trim(), gam_size: v.gam_size }])),
				},
			});
			flash("Ads settings saved");
			await load();
		} catch (err) {
			if (err instanceof AdminHttpError && err.status === 401) signOut("Your admin session expired. Please sign in again.");
			else setError(err instanceof Error ? err.message : "Could not save.");
		} finally {
			setBusy(false);
		}
	};

	const openEdit = (s: AdminShop) => {
		setEditing(s);
		setForm({
			name: s.name, owner_email: s.owner_email || s.email || "", slug: s.slug || "", city: s.city || "",
			phone: s.phone || "", status: s.account_status || "active",
		});
		setFormFeats(Object.fromEntries(SHOP_FEATURE_LIST.map((f) => [f.key, !!s.features?.[f.key]])) as Record<ShopFeatureKey, boolean>);
		setFormErr("");
	};

	const saveShop = async () => {
		if (!editing) return;
		const body: AdminShopPatch = {
			name: form.name, owner_email: form.owner_email, city: form.city, phone: form.phone, status: form.status,
			features: formFeats,
		};
		if (form.slug.trim()) body.slug = form.slug.trim();
		setBusy(true);
		try {
			await adminFetch(serverUrl, "/api/v1/admin/shops/" + encodeURIComponent(editing.id), { method: "PATCH", token, body });
			setEditing(null);
			flash("Shop saved");
			await load();
		} catch (err) {
			if (err instanceof AdminHttpError && err.status === 401) signOut("Your admin session expired. Please sign in again.");
			else setFormErr(err instanceof Error ? err.message : "Could not save the shop.");
		} finally {
			setBusy(false);
		}
	};

	const saveConfig = async () => {
		const thr = parseInt(cf.threshold, 10);
		if (Number.isNaN(thr) || thr < 0) {
			setCfErr("Enter a valid shop threshold.");
			return;
		}
		setCfErr("");
		setBusy(true);
		try {
			const saved = await adminFetch<AdminConfig>(serverUrl, "/api/v1/admin/config", {
				method: "PATCH",
				token,
				body: {
					ads_global_enabled: cf.ads, ad_activation_shop_threshold: thr, cloud_bridge_enabled: cf.bridge,
					maintenance_mode: cf.maint, sample_ads_preview: cf.sample, announcement_banner: cf.banner, support_email: cf.support,
				},
			});
			setConfig(saved);
			flash("Feature controls saved");
			await load();
		} catch (err) {
			if (err instanceof AdminHttpError && err.status === 401) signOut("Your admin session expired. Please sign in again.");
			else setCfErr(err instanceof Error ? err.message : "Could not save.");
		} finally {
			setBusy(false);
		}
	};

	const saveAccount = async () => {
		setAcErr("");
		const body: Record<string, string> = { name: acct.name, email: acct.email };
		if (acct.cur || acct.next || acct.confirm) {
			if (!acct.cur) return setAcErr("Enter your current password to change it.");
			if (!acct.next) return setAcErr("Enter a new password.");
			if (acct.next !== acct.confirm) return setAcErr("New password and confirmation do not match.");
			body.current_password = acct.cur;
			body.new_password = acct.next;
		}
		setBusy(true);
		try {
			const saved = await adminFetch<AdminAccount & { admin_token?: string }>(serverUrl, "/api/v1/admin/account", {
				method: "PATCH",
				token,
				body,
			});
			// credentials may have changed: keep the signed-in session alive with the fresh token
			if (saved.admin_token) saveAdminSession(saved.admin_token, saved.email);
			setAdminEmail(saved.email);
			setAcct({ name: saved.name, email: saved.email, cur: "", next: "", confirm: "" });
			flash("Account saved");
		} catch (err) {
			if (err instanceof AdminHttpError && err.status === 401) signOut("Your admin session expired. Please sign in again.");
			else setAcErr(err instanceof Error ? err.message : "Could not save the account.");
		} finally {
			setBusy(false);
		}
	};

	const setStatus = async (id: string, status: "new" | "reviewed" | "done") => {
		try {
			await adminFetch(serverUrl, "/api/v1/admin/suggestions/" + encodeURIComponent(id), {
				method: "PATCH",
				token,
				body: { status },
			});
			flash("Marked " + STATUS_LABEL[status].toLowerCase());
			await load();
		} catch (err) {
			if (err instanceof AdminHttpError && err.status === 401) signOut("Your admin session expired. Please sign in again.");
			else setError(err instanceof Error ? err.message : "Could not update.");
		}
	};

	const shops = useMemo(() => {
		const q = search.trim().toLowerCase();
		return (data?.shops ?? []).filter(
			(s) => !q || [s.name, s.slug, s.email, s.city, s.phone].join(" ").toLowerCase().includes(q),
		);
	}, [data, search]);
	const suggestions = useMemo(
		() =>
			(data?.suggestions ?? []).filter(
				(g) => (!fType || g.type === fType) && (!fStatus || g.status === fStatus),
			),
		[data, fType, fStatus],
	);

	const portalUrl = cleanUrl(displayUrl || serverUrl) + "/admin";
	const actions = (
		<>
			<a className="btn secondary small" href={portalUrl} target="_blank" rel="noopener noreferrer">
				Open Web Portal <ExternalLink size={14} aria-hidden="true" />
			</a>
			<button type="button" className="btn secondary small" onClick={() => void load()}>
				<RefreshCw size={14} aria-hidden="true" /> Refresh
			</button>
			<button type="button" className="btn secondary small" onClick={() => signOut()}>
				<LogOut size={14} aria-hidden="true" /> Sign out
			</button>
		</>
	);

	const a = data?.ads_status;
	return (
		<PageWrap
			title="Admin panel"
			sub={adminEmail ? "Signed in as " + adminEmail : "PrintHub admin"}
			actions={actions}
			fullWidth
		>
			{error && (
				<div className="adm-alert" role="alert">
					{error}
				</div>
			)}
			<div className="adm-kpis">
				<div className="card adm-kpi">
					<span>Total shops</span>
					<strong>{data?.total_shops ?? "–"}</strong>
				</div>
				<div className="card adm-kpi">
					<span>Active (30d)</span>
					<strong>{data?.active_shops_30d ?? "–"}</strong>
				</div>
				<div className="card adm-kpi">
					<span>Online PCs</span>
					<strong>{data?.online_devices ?? "–"}</strong>
					<small>{data ? "of " + data.total_devices + " PCs" : ""}</small>
				</div>
				<div className="card adm-kpi">
					<span>Ads status</span>
					<strong>{a ? a.active_shops + " / " + a.min_shops + " shops" : "–"}</strong>
					<small>{a ? adsLine(a) : ""}</small>
				</div>
				<div className="card adm-kpi">
					<span>New suggestions</span>
					<strong>{data?.suggestions_new ?? "–"}</strong>
				</div>
			</div>

			<div className="adm-tabs" role="tablist" aria-label="Admin sections">
				{(
					[
						["shops", "Shops & Devices"],
						["ads", "Ads Control"],
						["features", "Feature Controls"],
						["account", "Admin Account"],
						["suggestions", "Suggestions"],
					] as const
				).map(([id, label]) => (
					<button
						key={id}
						type="button"
						role="tab"
						aria-selected={tab === id}
						className={"adm-tab" + (tab === id ? " on" : "")}
						onClick={() => setTab(id)}
					>
						{label}
						{id === "suggestions" && data && data.suggestions_new > 0 && (
							<span className="adm-count">{data.suggestions_new}</span>
						)}
					</button>
				))}
			</div>

			{tab === "shops" && (
				<section className="card adm-section" role="tabpanel">
					<div className="adm-bar">
						<h2>Shops &amp; Devices</h2>
						<input
							type="search"
							className="adm-search"
							placeholder="Search shop, slug, email or city"
							aria-label="Search shops"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</div>
					<div className="adm-table-wrap">
						<table className="adm-table">
							<thead>
								<tr>
									<th>Shop</th>
									<th>Hub / Station</th>
									<th>PCs</th>
									<th>Jobs</th>
									<th>Status</th>
									<th>Last seen</th>
									<th>Created</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{shops.map((s) => (
									<tr key={s.id}>
										<td>
											<div className="adm-name">{s.name}</div>
											<div className="adm-sub">
												{[s.slug && "/b/" + s.slug, s.email, s.city, s.phone].filter(Boolean).join(" · ")}
											</div>
										</td>
										<td>
											{s.hub_count} Hub / {s.station_count} Station
										</td>
										<td>
											{s.online_devices} online / {s.device_count}
										</td>
										<td>{s.jobs_count}</td>
										<td>
											<span className={"adm-badge " + (s.status === "online" ? "green" : s.status === "active" ? "blue" : s.status === "suspended" ? "red" : "")}>
												{s.status.charAt(0).toUpperCase() + s.status.slice(1)}
											</span>
										</td>
										<td>{ago(s.last_seen)}</td>
										<td>{fmtDate(s.created_at)}</td>
										<td className="adm-nowrap">
											<button type="button" className="btn secondary small" aria-label={"Edit " + s.name} onClick={() => openEdit(s)}>
												Edit
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{shops.length === 0 && <p className="adm-empty">No shops match.</p>}
					{data?.top_referrers && data.top_referrers.length > 0 && (
						<div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--border, #e2e8f0)" }}>
							<h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Top Referrers</h3>
							<div className="adm-tw">
								<table>
									<thead>
										<tr>
											<th>Shop</th>
											<th>Referral code</th>
											<th>Referred shops</th>
											<th>Badge</th>
										</tr>
									</thead>
									<tbody>
										{data.top_referrers.map((r) => (
											<tr key={r.user_id}>
												<td><strong>{r.shop_name}</strong></td>
												<td><code>{r.referral_code}</code></td>
												<td>{r.referral_count}</td>
												<td>{r.founding_partner ? <span className="adm-badge on">Founding Partner</span> : <span className="adm-muted">–</span>}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>
					)}
				</section>
			)}

			{tab === "ads" && a && (
				<section className="card adm-section" role="tabpanel">
					<div className="adm-bar">
						<h2>Ads Control</h2>
						<span className={"adm-badge " + (a.serving_now ? "green" : a.mode === "off" ? "" : "amber")}>{adsLine(a)}</span>
					</div>
					<p className="muted small">Changes apply live to every app and customer page within a few seconds.</p>
					<div className="adm-form">
						<div className="adm-full">
							<span className="adm-label" id="adm-mode-l">Ads switch</span>
							<div className="adm-seg" role="radiogroup" aria-labelledby="adm-mode-l">
								{(["auto", "on", "off"] as const).map((m) => (
									<label key={m} className={adsMode === m ? "on" : ""}>
										<input type="radio" name="adm-mode" checked={adsMode === m} onChange={() => setAdsMode(m)} />
										{m === "auto" ? "Auto" : m === "on" ? "On" : "Off"}
									</label>
								))}
							</div>
							<p className="adm-hint">Auto turns ads on once enough shops are active. On / Off force it for everyone.</p>
						</div>
						<div className="field">
							<label htmlFor="adm-min">Minimum active shops</label>
							<input id="adm-min" type="number" min={0} max={100000} value={minShops} onChange={(e) => setMinShops(e.target.value)} />
							<p className="adm-hint">
								{a.active_shops} shop{a.active_shops === 1 ? " is" : "s are"} active right now.
							</p>
						</div>
						<div className="field">
							<label htmlFor="adm-prov">Ad provider</label>
							<select id="adm-prov" value={provider} onChange={(e) => setProvider(e.target.value)}>
								{!["adsense", "b2b", "custom"].includes(provider) && <option value={provider}>{provider}</option>}
								<option value="adsense">AdSense</option>
								<option value="b2b">Direct sponsors (B2B)</option>
								<option value="custom">Custom</option>
							</select>
						</div>
						<div className="adm-full">
							<button type="button" className="btn" disabled={busy} onClick={() => void saveAds()}>
								Save ads settings
							</button>
							<div className="adm-full adm-gam">
								<span className="adm-label">Desktop and TV queue ads (Google Ad Manager)</span>
								<p className="adm-hint">These slots never use AdSense. Leave the ad unit path empty to keep a slot off. Sidebar and About show the Tips &amp; guides card while off or empty.</p>
								{([
									["desktop_sidebar_card", "Desktop sidebar card"],
									["desktop_about_card", "Desktop Account & About card"],
									["desktop_update_download", "Desktop update popup"],
									["queue_display_idle", "TV queue display idle strip"],
								] as const).map(([key, label]) => {
									const row = gam[key] || { gam_path: "", gam_size: key === "queue_display_idle" ? "728x90" : "300x250" };
									return (
										<div className="adm-gam-row" key={key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) 200px minmax(0,2fr) 110px", gap: 8, alignItems: "center", marginTop: 8 }}>
											<label htmlFor={"gam-path-" + key}>{label}</label>
											<select aria-label={label + " network"} value="gam" onChange={() => undefined}>
												<option value="gam">Google Ad Manager</option>
											</select>
											<input
												id={"gam-path-" + key}
												placeholder="/1234567/printhub_sidebar"
												value={row.gam_path}
												onChange={(e) => setGam({ ...gam, [key]: { ...row, gam_path: e.target.value } })}
											/>
											<select aria-label={label + " size"} value={row.gam_size} onChange={(e) => setGam({ ...gam, [key]: { ...row, gam_size: e.target.value } })}>
												{(a.gam_sizes || ["300x250", "320x50", "468x60", "728x90"]).map((sz) => <option key={sz} value={sz}>{sz}</option>)}
											</select>
										</div>
									);
								})}
							</div>
							<div className="adm-full" style={{ marginTop: 16 }}>
							<span className="adm-label">Website ads (Google AdSense)</span>
							<p className="adm-hint">These slots are off by default. Configure their environment variables on the server to turn them on.</p>
							{([["website_pages","Website pages"],["website_download","Website Download page"],["website_midpage","Website Home and Features"],["website_help","Website Help Center and What's new"],["website_shop_page","Website public shop page"],["website_templates","Website document templates"]] as [string, string][]).map(([key, label]) => {
							const slot = a.website_slots?.[key];
							return (<div key={key} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "6px 16px", padding: "8px 0", borderBottom: "1px solid rgba(100,116,139,.2)" }}>
							<strong>{label}</strong>
							<span className="adm-hint" style={{ margin: 0, overflowWrap: "anywhere" }}>{slot?.enabled ? "On" : "Off"} · {slot?.unit_id || "No ad unit"} · {"PRINTHUB_AD_SLOT_" + key.toUpperCase() + "_ENABLED"}</span>
							</div>);
							})}
							</div>
							{!a.has_ad_units && (
								<p className="adm-hint">No ad unit ID is configured on the server yet, so nothing can be shown even when ads are On.</p>
							)}
						</div>
					</div>
				</section>
			)}


			{tab === "features" && (
				<section className="card adm-section" role="tabpanel">
					<div className="adm-bar">
						<h2>Feature Controls</h2>
						<span className={"adm-badge " + (config?.maintenance_mode ? "amber" : "green")}>
							{config?.maintenance_mode ? "Maintenance on" : "All systems live"}
						</span>
					</div>
					<p className="muted small">Global PrintHub switches. Saved instantly and picked up by the desktop and web apps.</p>
					<div className="adm-form">
						<div className="adm-full adm-sw-grid">
							<label className="adm-sw">
								<input type="checkbox" role="switch" checked={cf.ads} onChange={(e) => setCf({ ...cf, ads: e.target.checked })} />
								<span className="adm-track" />
								<span>
									<b>Global ads enabled</b>
									<small>On = show ads now. Off = ads switch on automatically at the threshold.</small>
								</span>
							</label>
							<label className="adm-sw">
								<input type="checkbox" role="switch" checked={cf.bridge} onChange={(e) => setCf({ ...cf, bridge: e.target.checked })} />
								<span className="adm-track" />
								<span>
									<b>Cloud Bridge enabled</b>
									<small>Customer upload links work for every shop.</small>
								</span>
							</label>
							<label className="adm-sw">
								<input type="checkbox" role="switch" checked={cf.maint} onChange={(e) => setCf({ ...cf, maint: e.target.checked })} />
								<span className="adm-track" />
								<span>
									<b>Maintenance mode</b>
									<small>Pauses customer uploads while you update.</small>
								</span>
							</label>
							<label className="adm-sw">
								<input type="checkbox" role="switch" checked={cf.sample} onChange={(e) => setCf({ ...cf, sample: e.target.checked })} />
								<span className="adm-track" />
								<span>
									<b>Sample ads preview</b>
									<small>Show sample sponsor banner and 5-second video ad preview on customer pages for testing before live ads go live.</small>
								</span>
							</label>
						</div>
						<div className="field">
							<label htmlFor="adm-cf-thr">Ad activation shop threshold</label>
							<input id="adm-cf-thr" type="number" min={0} max={100000} value={cf.threshold} onChange={(e) => setCf({ ...cf, threshold: e.target.value })} />
							<p className="adm-hint">Active shops needed before ads switch on automatically (default 5).</p>
						</div>
						<div className="field">
							<label htmlFor="adm-cf-sup">Support email</label>
							<input id="adm-cf-sup" type="email" maxLength={320} placeholder="support@example.com" value={cf.support} onChange={(e) => setCf({ ...cf, support: e.target.value })} />
						</div>
						<div className="field adm-full">
							<label htmlFor="adm-cf-ban">Announcement banner</label>
							<input id="adm-cf-ban" type="text" maxLength={240} placeholder="Short message shown to shops (leave empty for none)" value={cf.banner} onChange={(e) => setCf({ ...cf, banner: e.target.value })} />
						</div>
						{cfErr && (
							<div className="adm-alert adm-full" role="alert">
								{cfErr}
							</div>
						)}
						<div className="adm-full">
							<button type="button" className="btn" disabled={busy} onClick={() => void saveConfig()}>
								Save feature controls
							</button>
						</div>
					</div>
				</section>
			)}

			{tab === "account" && (
				<section className="card adm-section" role="tabpanel">
					<div className="adm-bar">
						<h2>Admin Account</h2>
					</div>
					<p className="muted small">Your admin sign-in. Changes apply immediately to the PrintHub sign-in screen on web and desktop.</p>
					<form
						className="adm-form"
						autoComplete="off"
						onSubmit={(e) => {
							e.preventDefault();
							void saveAccount();
						}}
					>
						<div className="field">
							<label htmlFor="adm-ac-name">Name</label>
							<input id="adm-ac-name" type="text" maxLength={120} value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} />
						</div>
						<div className="field">
							<label htmlFor="adm-ac-email">Email</label>
							<input id="adm-ac-email" type="email" maxLength={320} value={acct.email} onChange={(e) => setAcct({ ...acct, email: e.target.value })} />
						</div>
						<div className="adm-full adm-sec">Change password (optional)</div>
						<div className="field">
							<label htmlFor="adm-ac-cur">Current password</label>
							<input id="adm-ac-cur" type="password" autoComplete="current-password" value={acct.cur} onChange={(e) => setAcct({ ...acct, cur: e.target.value })} />
						</div>
						<div />
						<div className="field">
							<label htmlFor="adm-ac-new">New password</label>
							<input id="adm-ac-new" type="password" autoComplete="new-password" value={acct.next} onChange={(e) => setAcct({ ...acct, next: e.target.value })} />
						</div>
						<div className="field">
							<label htmlFor="adm-ac-new2">Confirm new password</label>
							<input id="adm-ac-new2" type="password" autoComplete="new-password" value={acct.confirm} onChange={(e) => setAcct({ ...acct, confirm: e.target.value })} />
						</div>
						{acErr && (
							<div className="adm-alert adm-full" role="alert">
								{acErr}
							</div>
						)}
						<div className="adm-full">
							<button type="submit" className="btn" disabled={busy}>
								Save account
							</button>
						</div>
					</form>
				</section>
			)}

			{tab === "suggestions" && (
				<section className="card adm-section" role="tabpanel">
					<div className="adm-bar">
						<h2>Suggestions</h2>
						<div className="adm-filters">
							<select aria-label="Filter by type" value={fType} onChange={(e) => setFType(e.target.value)}>
								<option value="">All types</option>
								<option value="bug">Bug reports</option>
								<option value="feature">Feature requests</option>
								<option value="suggestion">Suggestions</option>
							</select>
							<select aria-label="Filter by status" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
								<option value="">All statuses</option>
								<option value="new">New</option>
								<option value="reviewed">Reviewed</option>
								<option value="done">Done</option>
							</select>
						</div>
					</div>
					<div className="adm-list">
						{suggestions.map((g) => (
							<article key={g.id} className="adm-item">
								<div className="adm-item-top">
									<span className={"adm-badge " + (g.type === "bug" ? "red" : g.type === "feature" ? "blue" : "")}>{TYPE_LABEL[g.type] ?? g.type}</span>
									<span className={"adm-badge " + (g.status === "new" ? "amber" : g.status === "done" ? "green" : "blue")}>{STATUS_LABEL[g.status] ?? g.status}</span>
								</div>
								<h3>{g.title}</h3>
								<p className="adm-details">{g.details}</p>
								<p className="adm-sub">
									{[g.shop_name, g.sender_name, g.sender_email].filter(Boolean).join(" · ") || "Anonymous"} — {fmtDate(g.created_at)}
								</p>
								<div className="adm-actions">
									{g.status === "new" && (
										<button type="button" className="btn secondary small" onClick={() => void setStatus(g.id, "reviewed")}>
											Reviewed
										</button>
									)}
									{g.status !== "done" && (
										<button type="button" className="btn small" onClick={() => void setStatus(g.id, "done")}>
											Done
										</button>
									)}
									{g.status !== "new" && (
										<button type="button" className="btn ghost small" onClick={() => void setStatus(g.id, "new")}>
											Reopen
										</button>
									)}
								</div>
							</article>
						))}
					</div>
					{suggestions.length === 0 && <p className="adm-empty">Nothing here yet.</p>}
				</section>
			)}

			{editing && (
				<div
					className="adm-modal-back"
					onMouseDown={(e) => {
						if (e.target === e.currentTarget) setEditing(null);
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") setEditing(null);
					}}
				>
					<form
						className="adm-modal"
						role="dialog"
						aria-modal="true"
						aria-labelledby="adm-edit-title"
						autoComplete="off"
						onSubmit={(e) => {
							e.preventDefault();
							void saveShop();
						}}
					>
						<h2 id="adm-edit-title">Edit {editing.name}</h2>
						<p className="muted small">Changes apply to this shop right away.</p>
						<div className="adm-form">
							<div className="field adm-full">
								<label htmlFor="adm-e-name">Shop name</label>
								<input id="adm-e-name" type="text" maxLength={200} required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
							</div>
							<div className="field">
								<label htmlFor="adm-e-email">Owner email</label>
								<input id="adm-e-email" type="email" maxLength={320} required value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} />
							</div>
							<div className="field">
								<label htmlFor="adm-e-slug">Slug</label>
								<input id="adm-e-slug" type="text" maxLength={64} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
								<p className="adm-hint">Customer link: /b/{form.slug.trim().toLowerCase() || "your-slug"}. Changing it breaks printed QR codes.</p>
							</div>
							<div className="field">
								<label htmlFor="adm-e-city">City</label>
								<input id="adm-e-city" type="text" maxLength={120} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
							</div>
							<div className="field">
								<label htmlFor="adm-e-phone">Phone</label>
								<input id="adm-e-phone" type="text" maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
							</div>
							<div className="field adm-full">
								<label htmlFor="adm-e-status">Status</label>
								<select id="adm-e-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "active" | "suspended" })}>
									<option value="active">Active</option>
									<option value="suspended">Suspended</option>
								</select>
								<p className="adm-hint">Suspended shops cannot sign in and their customer link goes offline.</p>
							</div>
							<div className="adm-full adm-sec">Features</div>
							<div className="adm-full adm-sw-grid">
								{SHOP_FEATURE_LIST.map((f) => (
									<label className="adm-sw" key={f.key}>
										<input
											type="checkbox"
											role="switch"
											checked={formFeats[f.key]}
											onChange={(e) => setFormFeats({ ...formFeats, [f.key]: e.target.checked })}
										/>
										<span className="adm-track" />
										<span>
											<b>{f.label}</b>
										</span>
									</label>
								))}
							</div>
							{formErr && (
								<div className="adm-alert adm-full" role="alert">
									{formErr}
								</div>
							)}
						</div>
						<div className="adm-modal-actions">
							<button type="button" className="btn secondary" onClick={() => setEditing(null)}>
								Cancel
							</button>
							<button type="submit" className="btn" disabled={busy}>
								Save changes
							</button>
						</div>
					</form>
				</div>
			)}
			{notice && (
				<div className="adm-toast" role="status">
					{notice}
				</div>
			)}
		</PageWrap>
	);
}
