import { lazy, Suspense } from "react";
import { RotateCcw } from "lucide-react";
import { getWhatsAppTemplates } from "../lib/whatsapp";
import { useI18n } from "../i18n";
import type { Settings, WhatsAppTemplates } from "../lib/types";

const PickupWhatsAppTemplateField = lazy(() => import("./PickupWhatsAppTemplateField"));

export interface WhatsAppTemplatesCardProps {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	flash: (msg: string) => void;
}

const BILL_VARS = ["{name}", "{shop}", "{date}", "{items}", "{amount}", "{payment}", "{upi}", "{upi_line}"];
const KHATA_VARS = ["{name}", "{shop}", "{amount}", "{upi}", "{upi_line}"];

export function WhatsAppTemplatesCard({
	settings,
	patch,
	flash,
}: WhatsAppTemplatesCardProps) {
	const { t } = useI18n();
	const tpls = getWhatsAppTemplates(settings);

	const updateField = (key: keyof WhatsAppTemplates, value: string) => {
		patch({
			whatsappTemplates: {
				...tpls,
				[key]: value,
			},
		});
	};

	const appendVar = (key: keyof WhatsAppTemplates, token: string) => {
		const cur = tpls[key] ?? "";
		const sep = cur.endsWith(" ") || cur.endsWith("\n") || !cur ? "" : " ";
		updateField(key, cur + sep + token);
	};

	const resetAll = () => {
		patch({ whatsappTemplates: undefined });
		flash(t("common.saved"));
	};

	return (
		<div className="st-card">
			<div className="st-card-head">
				<div>
					<h3 className="st-card-title">{t("whatsapp.title")}</h3>
					<p className="st-card-desc">{t("whatsapp.desc")}</p>
				</div>
				<button type="button" className="btn small secondary" onClick={resetAll}>
					<RotateCcw size={13} aria-hidden="true" />
					<span>{t("whatsapp.resetDefaults")}</span>
				</button>
			</div>

			<div className="st-rows">
				<div className="st-field">
					<label htmlFor="wa-tpl-paid">{t("whatsapp.billLabel")} ({t("common.paid")})</label>
					<textarea
						id="wa-tpl-paid"
						className="ui-input wa-textarea"
						rows={4}
						value={tpls.billPaid}
						onChange={(e) => updateField("billPaid", e.target.value)}
					/>
					<div className="wa-var-chips">
						{BILL_VARS.map((v) => (
							<button
								key={v}
								type="button"
								className="wa-var-chip"
								onClick={() => appendVar("billPaid", v)}
							>
								{v}
							</button>
						))}
					</div>
				</div>

				<div className="st-field">
					<label htmlFor="wa-tpl-unpaid">{t("whatsapp.billLabel")} ({t("common.unpaid")})</label>
					<textarea
						id="wa-tpl-unpaid"
						className="ui-input wa-textarea"
						rows={4}
						value={tpls.billUnpaid}
						onChange={(e) => updateField("billUnpaid", e.target.value)}
					/>
					<div className="wa-var-chips">
						{BILL_VARS.map((v) => (
							<button
								key={v}
								type="button"
								className="wa-var-chip"
								onClick={() => appendVar("billUnpaid", v)}
							>
								{v}
							</button>
						))}
					</div>
				</div>

				<div className="st-field">
					<label htmlFor="wa-tpl-khata">{t("whatsapp.khataLabel")}</label>
					<textarea
						id="wa-tpl-khata"
						className="ui-input wa-textarea"
						rows={4}
						value={tpls.khataReminder}
						onChange={(e) => updateField("khataReminder", e.target.value)}
					/>
					<div className="wa-var-chips">
						{KHATA_VARS.map((v) => (
							<button
								key={v}
								type="button"
								className="wa-var-chip"
								onClick={() => appendVar("khataReminder", v)}
							>
								{v}
							</button>
						))}
					</div>
				</div>
				<Suspense fallback={null}>
					<PickupWhatsAppTemplateField settings={settings} patch={patch} />
				</Suspense>
			</div>
		</div>
	);
}

export default WhatsAppTemplatesCard;
