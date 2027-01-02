import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import {
	getKeepInTray,
	getLaunchOnStartup,
	getWatchdogEnabled,
	inTauri,
	isTrayAvailable,
	restartApp,
	setKeepInTray,
	setLaunchOnStartup,
	setWatchdogEnabled,
} from "../lib/tauri";

function Toggle({
	label,
	on,
	disabled,
	onChange,
}: {
	label: string;
	on: boolean;
	disabled?: boolean;
	onChange: (v: boolean) => void;
}) {
	return (
		<label className="switch">
			<input
				type="checkbox"
				aria-label={label}
				checked={on}
				disabled={disabled}
				onChange={(e) => onChange(e.target.checked)}
			/>
			<span />
		</label>
	);
}

function Row({
	title,
	hint,
	on,
	disabled,
	onChange,
}: {
	title: string;
	hint: string;
	on: boolean;
	disabled?: boolean;
	onChange: (v: boolean) => void;
}) {
	return (
		<div className="setting-toggle">
			<div className="setting-toggle-text">
				<span className="setting-toggle-title">{title}</span>
				<p className="small muted setting-toggle-hint">{hint}</p>
			</div>
			<Toggle label={title} on={on} disabled={disabled} onChange={onChange} />
		</div>
	);
}

/** Settings → Backup & Updates: all-day counter reliability controls. */
export function ReliabilityCard({ flash }: { flash: (m: string) => void }) {
	const { t } = useI18n();
	const [keepInTray, setKeep] = useState(true);
	const [launch, setLaunch] = useState(false);
	const [watchdog, setWatchdog] = useState(true);
	const [trayOk, setTrayOk] = useState(true);
	const [busy, setBusy] = useState(false);
	const [restarting, setRestarting] = useState(false);

	useEffect(() => {
		if (!inTauri) return;
		let active = true;
		void Promise.allSettled([
			getKeepInTray(),
			getLaunchOnStartup(),
			getWatchdogEnabled(),
			isTrayAvailable(),
		]).then(([k, l, w, t]) => {
			if (!active) return;
			if (k.status === "fulfilled") setKeep(Boolean(k.value));
			if (l.status === "fulfilled") setLaunch(Boolean(l.value));
			if (w.status === "fulfilled") setWatchdog(Boolean(w.value));
			if (t.status === "fulfilled") setTrayOk(Boolean(t.value));
		});
		return () => {
			active = false;
		};
	}, []);

	const guard = async (fn: () => Promise<void>) => {
		setBusy(true);
		try {
			await fn();
		} catch (e) {
			flash(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	};

	const onKeep = (v: boolean) =>
		guard(async () => {
			setKeep(inTauri ? await setKeepInTray(v) : v);
			flash(
				v
					? "Closing the window now keeps PrintHub and your Customer QR running in the tray."
					: "Closing the window now quits PrintHub.",
			);
		});

	const onLaunch = (v: boolean) =>
		guard(async () => {
			const next = inTauri ? await setLaunchOnStartup(v) : v;
			setLaunch(next);
			flash(
				next
					? "PrintHub will start automatically when you log in."
					: "PrintHub will no longer start automatically.",
			);
		});

	const onWatchdog = (v: boolean) =>
		guard(async () => {
			setWatchdog(inTauri ? await setWatchdogEnabled(v) : v);
			flash(
				v
					? "Auto-recover is on: a frozen screen reloads itself after about a minute."
					: "Auto-recover is off.",
			);
		});

	const onRestart = async () => {
		if (restarting) return;
		if (!inTauri) {
			flash("Restart works in the installed PrintHub desktop app. Reloading the page instead.");
			window.location.reload();
			return;
		}
		setRestarting(true);
		try {
			await restartApp();
		} catch (e) {
			setRestarting(false);
			flash(e instanceof Error ? e.message : String(e));
		}
	};

	return (
		<section className="card settings-card settings-reliability" aria-labelledby="reliability-title">
			<h2 className="card-title" id="reliability-title">{t("settings.reliabilityTitle")}</h2>
			{!inTauri && (
				<p className="small muted reliability-browser-note">
					{t("settings.reliabilityPreview")}
				</p>
			)}
			<p className="small muted">
				{t("settings.reliabilityDesc")}</p>
			<div className="reliability-rows">
				<Row
					title={t("settings.keepInTray")}
					hint={t("settings.keepInTrayHint")}
					on={keepInTray}
					disabled={busy || !trayOk}
					onChange={onKeep}
				/>
				<Row
					title={t("settings.launchStartup")}
					hint={t("settings.launchStartupHint")}
					on={launch}
					disabled={busy}
					onChange={onLaunch}
				/>
				<Row
					title={t("settings.autoRecover")}
					hint={t("settings.autoRecoverHint")}
					on={watchdog}
					disabled={busy}
					onChange={onWatchdog}
				/>
			</div>
			<div className="row settings-actions" style={{ marginTop: 12 }}>
				<button
					type="button"
					className="btn secondary"
					disabled={restarting}
					onClick={onRestart}
				>
					{restarting ? t("common.loading") : t("settings.restartApp")}
				</button>
			</div>
			<p className="small muted" style={{ marginTop: 8 }}>
				{t("settings.restartAppHint")}</p>
		</section>
	);
}
