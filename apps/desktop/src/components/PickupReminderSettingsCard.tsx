import { useI18n } from "../i18n";
import { DEFAULT_PICKUP_REMINDER } from "../lib/pickups";
import type { Settings } from "../lib/types";
import "./TypingPickup.css";

export default function PickupReminderSettingsCard({
	settings,
	patch,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
}) {
	const { t } = useI18n();
	const cfg = { ...DEFAULT_PICKUP_REMINDER, ...(settings.pickupReminder ?? {}) };
	return (
		<div className="st-card ph-growth-card" id="pickup-reminder-settings">
			<div className="ph-growth-head">
				<div>
					<h3 className="st-h">{t("pickup.settingsTitle")}</h3>
					<p className="tp-settings-desc">{t("pickup.settingsDesc")}</p>
				</div>
				<label className="ph-toggle">
					<input
						type="checkbox"
						aria-label={t("pickup.settingsTitle")}
						checked={cfg.enabled}
						onChange={(e) => patch({ pickupReminder: { ...cfg, enabled: e.target.checked } })}
					/>
					<span>{cfg.enabled ? t("common.on") : t("common.off")}</span>
				</label>
			</div>
			{cfg.enabled && (
				<div className="ph-growth-form tp-form">
					<label className="ph-field tp-time">
						<span>{t("pickup.reminderTime")}</span>
						<input
							type="time"
							value={cfg.time}
							onChange={(e) => {
								if (e.target.value) patch({ pickupReminder: { ...cfg, time: e.target.value } });
							}}
						/>
					</label>
				</div>
			)}
		</div>
	);
}
