import { useMemo } from "react";
import { AlertCircle, CheckCircle2, FileText } from "lucide-react";
import { useI18n } from "../i18n";
import {
	DEFAULT_GST_SETTINGS,
	financialYearLabel,
	validateGstin,
	type GstSettings,
} from "../lib/gst";
import type { Settings } from "../lib/types";

interface Props {
	settings: Settings;
	onChange: (gst: GstSettings) => void;
}

export default function GstSettingsCard({ settings, onChange }: Props) {
	const { t } = useI18n();
	const gst: GstSettings = { ...DEFAULT_GST_SETTINGS, ...(settings.gst ?? {}) };
	const check = useMemo(() => (gst.gstin.trim() ? validateGstin(gst.gstin) : null), [gst.gstin]);
	const fy = financialYearLabel();
	const nextSeq = String((gst.fyCounters?.[fy] ?? 0) + 1).padStart(4, "0");

	const update = (patch: Partial<GstSettings>) => {
		onChange({ ...gst, ...patch });
	};

	const handleGstinChange = (raw: string) => {
		const normalized = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
		const res = validateGstin(normalized);
		update({
			gstin: normalized,
			stateCode: res.stateCode,
			stateName: res.stateName,
		});
	};

	const setServiceRate = (serviceId: string, patch: { sacHsn?: string; rate?: number }) => {
		const prev = gst.serviceRates?.[serviceId] ?? { sacHsn: "", rate: 0 };
		update({
			serviceRates: {
				...(gst.serviceRates ?? {}),
				[serviceId]: {
					sacHsn: patch.sacHsn !== undefined ? patch.sacHsn : prev.sacHsn,
					rate: patch.rate !== undefined ? Math.max(0, Math.min(100, patch.rate)) : prev.rate,
				},
			},
		});
	};

	const rows = [
		{ id: "print", name: t("gst.defaultPrint") },
		...(settings.services || []).filter((s) => s.enabled).map((s) => ({ id: s.id, name: s.name })),
	];

	return (
		<div className="st-card ph-growth-card" id="gst-settings-card">
			<div className="ph-growth-head">
				<div className="ph-growth-title-wrap">
					<FileText size={18} />
					<div>
						<h3 className="st-h">{t("gst.title")}</h3>
						<p className="st-sub">{t("gst.subtitle")}</p>
					</div>
				</div>
				<label className="ph-toggle">
					<input
						type="checkbox"
						checked={gst.enabled}
						onChange={(e) => update({ enabled: e.target.checked })}
					/>
					<span>{gst.enabled ? t("common.on") : t("common.off")}</span>
				</label>
			</div>

			{gst.enabled && (
				<div className="ph-growth-form">
					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("gst.gstinLabel")}</span>
							<input
								type="text"
								value={gst.gstin}
								onChange={(e) => handleGstinChange(e.target.value)}
								placeholder="36AABCU9603R1ZM"
								maxLength={15}
								className="ph-mono"
							/>
							{check && (
								<small className={check.valid ? "ph-valid-ok" : "ph-valid-err"}>
									{check.valid ? (
										<>
											<CheckCircle2 size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
											{check.stateCode} — {check.stateName}
										</>
									) : (
										<>
											<AlertCircle size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
											{check.error}
										</>
									)}
								</small>
							)}
						</label>
						<label className="ph-field">
							<span>{t("gst.legalName")}</span>
							<input
								type="text"
								value={gst.legalName}
								onChange={(e) => update({ legalName: e.target.value })}
								placeholder={settings.shopName || "Sri Sai Xerox & Digital Prints"}
							/>
						</label>
					</div>

					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("gst.stateLabel")}</span>
							<input
								type="text"
								readOnly
								value={gst.stateCode ? `${gst.stateCode} — ${gst.stateName}` : t("gst.autoFromGstin")}
							/>
						</label>
						<label className="ph-field">
							<span>{t("gst.prefixLabel")}</span>
							<input
								type="text"
								value={gst.invoicePrefix}
								onChange={(e) =>
									update({ invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12) })
								}
								placeholder="INV"
							/>
							<small className="ph-hint">
								{t("gst.nextNumber")}: <strong>{`${gst.invoicePrefix || "INV"}/${fy}/${nextSeq}`}</strong>
							</small>
						</label>
					</div>

					<div className="ph-field">
						<span>{t("gst.serviceRatesTitle")}</span>
						<table className="ph-tbl">
							<thead>
								<tr>
									<th>{t("reports.service")}</th>
									<th>{t("gst.sacHsn")}</th>
									<th className="r">{t("gst.ratePct")}</th>
								</tr>
							</thead>
							<tbody>
								{rows.map((r) => {
									const cur = gst.serviceRates?.[r.id] ?? { sacHsn: "", rate: 0 };
									return (
										<tr key={r.id}>
											<td>{r.name}</td>
											<td>
												<input
													type="text"
													className="ph-tbl-in"
													value={cur.sacHsn}
													onChange={(e) => setServiceRate(r.id, { sacHsn: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 12) })}
													placeholder="998912"
												/>
											</td>
											<td className="r">
												<input
													type="number"
													className="ph-tbl-in r"
													min={0}
													max={100}
													step={0.5}
													value={cur.rate === 0 ? "" : cur.rate}
													placeholder="0"
													onChange={(e) => setServiceRate(r.id, { rate: e.target.value === "" ? 0 : Number(e.target.value) })}
												/>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>

					<p className="ph-ca-note">
						<AlertCircle size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
						{t("gst.caNote")}
					</p>
				</div>
			)}
		</div>
	);
}
