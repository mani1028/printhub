import { useI18n } from "../i18n";
import { useState } from "react";
import {
	CURRENT_SCHEMA_VERSION,
	createBackupSnapshot,
	listLocalBackups,
	type LocalBackupSnapshot,
} from "../lib/migrations";
import {
	APP_VERSION,
	checkForAppUpdate,
	prepareSafeUpdateRestart,
	type UpdateCheckResult,
} from "../lib/updater";

export function UpdatesAndBackupsCard({
	onUpdateFound,
	flash,
}: {
	onUpdateFound?: (res: UpdateCheckResult) => void;
	flash: (m: string) => void;
}) {
	const { t } = useI18n();
	const [checking, setChecking] = useState(false);
	const [result, setResult] = useState<UpdateCheckResult | null>(null);
	const [backups, setBackups] = useState<LocalBackupSnapshot[]>(() =>
		listLocalBackups(),
	);

	const onCheck = async () => {
		setChecking(true);
		try {
			const res = await checkForAppUpdate();
			setResult(res);
			if (res.status === "available") onUpdateFound?.(res);
		} finally {
			setChecking(false);
		}
	};

	const onSaveBackup = () => {
		const snap = createBackupSnapshot("manual");
		setBackups(listLocalBackups());
		if (snap) flash(`Saved local backup snapshot (${snap.id}).`);
	};

	const onPrepareRestart = async () => {
		const res = await prepareSafeUpdateRestart();
		setBackups(listLocalBackups());
		flash(res.message);
	};

	return (
		<section className="card settings-card settings-updates">
			<h2 className="card-title">{t("settings.updatesSafeBackups")}</h2>
			<p className="small muted">
				PrintHub v{APP_VERSION} · Data schema v{CURRENT_SCHEMA_VERSION}. Before any
				update or migration, PrintHub automatically saves a local backup snapshot
				(retaining the last 5) so jobs, bills, UPI ID, and services are never lost.
			</p>
			<div className="row settings-actions" style={{ marginTop: 10 }}>
				<button
					type="button"
					className="btn secondary"
					disabled={checking}
					onClick={onCheck}
				>
					{checking ? "Checking…" : t("settings.checkUpdates")}
				</button>
				<button
					type="button"
					className="btn secondary"
					onClick={onSaveBackup}
				>
					{t("settings.saveBackupNow")}
				</button>
			</div>
			{result && (
				<div className="update-status-box">
					<strong>
						{result.status === "available"
							? `Update ready: v${result.availableVersion}`
							: result.status === "up-to-date"
								? "Up to date"
								: "Update check"}
					</strong>
					<p className="small muted" style={{ margin: "4px 0 0" }}>
						{result.message}
					</p>
					{result.status === "available" && (
						<button
							type="button"
							className="btn primary"
							style={{ marginTop: 8 }}
							onClick={onPrepareRestart}
						>
							Backup &amp; restart when free
						</button>
					)}
				</div>
			)}
			<p className="small muted" style={{ marginTop: 10 }}>
				{t("settings.savedSnapshots")} <strong>{backups.length} / 5</strong>
				{backups[0]
					? ` · Latest: ${new Date(backups[0].createdAt).toLocaleString()}`
					: " · Automatic backup runs before every migration or update."}
			</p>
		</section>
	);
}
