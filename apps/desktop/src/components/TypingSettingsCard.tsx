import { useI18n } from "../i18n";
import { DEFAULT_GST_SETTINGS } from "../lib/gst";
import {
	applyTypingConfig,
	getTypingConfig,
	TYPING_SERVICE_ID,
	TYPING_SERVICE_NAME,
	type TypingConfig,
	type TypingMode,
} from "../lib/typing";
import type { Settings } from "../lib/types";
import "./TypingPickup.css";

export default function TypingSettingsCard({
	settings,
	patch,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
}) {
	const { t } = useI18n();
	const config = getTypingConfig(settings.services);
	const service = settings.services?.find((s) => s.id === TYPING_SERVICE_ID && !s.custom);
	const gst = { ...DEFAULT_GST_SETTINGS, ...(settings.gst ?? {}) };
	const tax = gst.serviceRates?.[TYPING_SERVICE_ID] ?? { sacHsn: "", rate: 0 };

	const save = (next: TypingConfig) => {
		patch({ services: applyTypingConfig(settings.services, next) });
	};
	const rate = (key: "perPage" | "flat", value: string) => {
		if (value.trim() === "") {
			save({ ...config, [key]: null });
			return;
		}
		const n = Number(value);
		if (!Number.isFinite(n)) return;
		save({ ...config, [key]: Math.max(0, Math.min(1_000_000, n)) });
	};
	const setTax = (p: Partial<{ sacHsn: string; rate: number }>) => {
		patch({
			gst: {
				...gst,
				serviceRates: {
					...(gst.serviceRates ?? {}),
					[TYPING_SERVICE_ID]: { ...tax, ...p },
				},
			},
		});
	};

	return (
		<div className="st-card ph-growth-card" id="typing-settings-card">
			<div className="ph-growth-head">
				<div>
					<h3 className="st-h">{t("typing.title")}</h3>
					<p className="tp-settings-desc">{t("typing.settingsDesc")}</p>
				</div>
				<label className="ph-toggle">
					<input
						type="checkbox"
						checked={service ? service.enabled : true}
						onChange={(e) => {
							const enabled = e.target.checked;
							const list = service ? settings.services : applyTypingConfig(settings.services, config);
							patch({
								services: list.map((s) =>
									s.id === TYPING_SERVICE_ID && !s.custom ? { ...s, enabled } : s,
								),
							});
						}}
					/>
					<span>{!service || service.enabled ? t("common.on") : t("common.off")}</span>
				</label>
			</div>
			<div className="ph-growth-form tp-form">
				<div className="tp-grid-3">
					<label className="ph-field">
						<span>{t("typing.perPageRate")}</span>
						<input
							id="typing-per-page"
							type="number"
							min={0}
							max={1000000}
							step="0.01"
							inputMode="decimal"
							placeholder={t("typing.notSet")}
							value={config.perPage ?? ""}
							onChange={(e) => rate("perPage", e.target.value)}
						/>
					</label>
					<label className="ph-field">
						<span>{t("typing.flatRate")}</span>
						<input
							id="typing-flat"
							type="number"
							min={0}
							max={1000000}
							step="0.01"
							inputMode="decimal"
							placeholder={t("typing.notSet")}
							value={config.flat ?? ""}
							onChange={(e) => rate("flat", e.target.value)}
						/>
					</label>
					<label className="ph-field">
						<span>{t("typing.defaultMode")}</span>
						<select
							id="typing-default-mode"
							className="tp-select"
							value={config.defaultMode}
							onChange={(e) => save({ ...config, defaultMode: e.target.value as TypingMode })}
						>
							<option value="page">{t("typing.perPage")}</option>
							<option value="flat">{t("typing.flat")}</option>
						</select>
					</label>
				</div>
				{service && !service.typing && service.price > 0 && (
					<p className="small muted tp-note">
						{t("typing.previousRate", { price: String(service.price), service: TYPING_SERVICE_NAME })}
					</p>
				)}
				{gst.enabled && (
					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("gst.sacHsn")}</span>
							<input
								id="typing-sac"
								type="text"
								value={tax.sacHsn}
								placeholder={t("typing.notSet")}
								onChange={(e) => setTax({ sacHsn: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 12) })}
							/>
						</label>
						<label className="ph-field">
							<span>{t("gst.ratePct")}</span>
							<input
								id="typing-gst"
								type="number"
								min={0}
								max={100}
								step={0.5}
								value={tax.rate === 0 ? "" : tax.rate}
								placeholder="0"
								onChange={(e) => setTax({ rate: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
							/>
						</label>
					</div>
				)}
			</div>
		</div>
	);
}
