import { useI18n } from "../i18n";
import { defaultPickupReminderTemplate, getWhatsAppTemplates } from "../lib/whatsapp";
import type { Settings } from "../lib/types";

const VARS = ["{name}", "{shop}", "{token}", "{item}", "{amount}", "{payment}", "{upi}", "{upi_line}"];

export default function PickupWhatsAppTemplateField({
	settings,
	patch,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
}) {
	const { t, lang } = useI18n();
	const custom = settings.whatsappTemplates?.pickupReminder;
	const value = custom !== undefined && custom !== "" ? custom : defaultPickupReminderTemplate(lang);
	const set = (next: string) => {
		patch({
			whatsappTemplates: {
				...getWhatsAppTemplates(settings),
				...(settings.whatsappTemplates ?? {}),
				pickupReminder: next,
			},
		});
	};
	return (
		<div className="st-field">
			<label htmlFor="wa-tpl-pickup">{t("pickup.waLabel")}</label>
			<textarea
				id="wa-tpl-pickup"
				className="ui-input wa-textarea"
				rows={4}
				value={value}
				onChange={(e) => set(e.target.value)}
			/>
			<div className="wa-var-chips">
				{VARS.map((v) => (
					<button
						key={v}
						type="button"
						className="wa-var-chip"
						onClick={() => set(value + (value.endsWith(" ") || value.endsWith("\n") ? "" : " ") + v)}
					>
						{v}
					</button>
				))}
				{custom && (
					<button type="button" className="wa-var-chip" onClick={() => set("")}>
						{t("whatsapp.resetDefaults")}
					</button>
				)}
			</div>
		</div>
	);
}
