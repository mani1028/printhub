import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import { Download, HardDriveDownload, Upload } from "lucide-react";
import { Modal } from "./Modal";
import {
	backupSummaryParts,
	downloadShopBackup,
	parseShopBackup,
	type ShopBackupPreview,
	type ShopBackupSummary,
} from "../lib/backup";
import type { Job, KhataAccount, KhataEntry, Settings } from "../lib/types";

/* Settings → Shop & General → "Data & backup" card. */

export type DataBackupCardProps = {
	settings: Settings;
	jobs: Job[];
	khataAccounts: KhataAccount[];
	khataEntries: KhataEntry[];
	onRestore: (preview: ShopBackupPreview) => Promise<void> | void;
	flash: (m: string) => void;
	fail: (e: unknown) => void;
};

const fmtDate = (iso: string) => {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
};

export function DataBackupCard({
	settings,
	jobs,
	khataAccounts,
	khataEntries,
	onRestore,
	flash,
	fail,
}: DataBackupCardProps) {
	const { t } = useI18n();
	const inputRef = useRef<HTMLInputElement>(null);
	const [preview, setPreview] = useState<ShopBackupPreview | null>(null);
	const [fileName, setFileName] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	const now: ShopBackupSummary = {
		regularsCount: khataAccounts.length,
		khataEntriesCount: khataEntries.length,
		jobsCount: jobs.length,
		servicesCount: settings.services?.length ?? 0,
	};

	const onDownload = () => {
		try {
			const b = downloadShopBackup({ settings, jobs, khataAccounts, khataEntries });
			flash(
				"Backup downloaded · " + backupSummaryParts(b.summary).join(" · "),
			);
		} catch (e) {
			fail(e);
		}
	};

	const onFile = async (file: File | undefined) => {
		if (!file) return;
		setError("");
		try {
			const res = parseShopBackup(await file.text());
			if (!res.ok) {
				setError(res.error);
				return;
			}
			setFileName(file.name);
			setPreview(res.preview);
		} catch {
			setError("This file could not be read. Please try again.");
		}
	};

	const confirmRestore = async () => {
		if (!preview) return;
		setBusy(true);
		try {
			await onRestore(preview);
			setPreview(null);
		} catch (e) {
			fail(e);
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="card st-card dbk-card" aria-labelledby="dbk-title">
			<header className="st-card-head">
				<div className="st-card-head-text dbk-head">
					<span className="dbk-icon" aria-hidden>
						<HardDriveDownload size={18} />
					</span>
					<div>
						<h2 className="st-card-title" id="dbk-title">
							{t("settings.dataBackup")}
						</h2>
						<p className="st-card-desc">
							Save a copy of your shop settings, services, Khata balances, and
							billing history to one file. Restore it anytime if you switch or
							reset this PC.
						</p>
					</div>
				</div>
			</header>
			<div className="st-card-body">
				<p className="dbk-summary" data-testid="backup-summary">
					{t("settings.willBackupNow")} {backupSummaryParts(now).join(" · ")}
					{now.khataEntriesCount > 0
						? " · " +
							now.khataEntriesCount +
							" Khata " +
							(now.khataEntriesCount === 1 ? "entry" : "entries")
						: ""}
				</p>
				<div className="dbk-actions">
					<button type="button" className="btn" onClick={onDownload}>
						<Download size={16} aria-hidden /> {t("settings.downloadBackup")}
					</button>
					<button
						type="button"
						className="btn secondary"
						onClick={() => inputRef.current?.click()}
					>
						<Upload size={16} aria-hidden /> {t("settings.restoreFromFile")}
					</button>
					<input
						ref={inputRef}
						type="file"
						hidden
						accept=".json,application/json"
						aria-label="Choose backup file"
						onChange={(e) => {
							const f = e.currentTarget.files?.[0];
							e.currentTarget.value = "";
							void onFile(f);
						}}
					/>
				</div>
				{error && (
					<p className="dbk-error" role="alert">
						{error}
					</p>
				)}
				<p className="dbk-note">
					{t("settings.backupPrivacy")}
				</p>
			</div>

			<Modal
				open={Boolean(preview)}
				title="Restore this backup?"
				onClose={() => !busy && setPreview(null)}
				closeDisabled={busy}
				footer={
					<>
						<button
							type="button"
							className="btn secondary"
							disabled={busy}
							onClick={() => setPreview(null)}
						>
							Cancel
						</button>
						<button
							type="button"
							className="btn"
							disabled={busy}
							onClick={() => void confirmRestore()}
						>
							{busy ? "Restoring…" : "Restore backup"}
						</button>
					</>
				}
			>
				{preview && (
					<div className="dbk-preview">
						<p className="dbk-preview-file">{fileName}</p>
						<dl className="dbk-preview-grid">
							<div>
								<dt>Shop</dt>
								<dd>{preview.shopName || "—"}</dd>
							</div>
							<div>
								<dt>Saved on</dt>
								<dd>{fmtDate(preview.exportedAt)}</dd>
							</div>
						</dl>
						<ul className="dbk-preview-counts">
							<li>
								<strong>{preview.regularsCount}</strong>{" "}
								{preview.regularsCount === 1 ? "regular" : "regulars"}
							</li>
							<li>
								<strong>{preview.khataEntriesCount}</strong> Khata{" "}
								{preview.khataEntriesCount === 1 ? "entry" : "entries"}
							</li>
							<li>
								<strong>{preview.jobsCount}</strong>{" "}
								{preview.jobsCount === 1 ? "bill" : "bills"}
							</li>
							<li>
								<strong>{preview.servicesCount}</strong>{" "}
								{preview.servicesCount === 1 ? "service" : "services"}
							</li>
						</ul>
						<p className="dbk-preview-warn">
							This replaces the shop settings, services, Khata and billing
							history on this PC with the ones in this file. Your login and
							connection keys stay as they are.
						</p>
					</div>
				)}
			</Modal>
		</section>
	);
}

export default DataBackupCard;
