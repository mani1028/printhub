import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { localDayKey, pendingPickups, shouldShowPickupReminder } from "../lib/pickups";
import type { Job, Settings } from "../lib/types";
import "./TypingPickup.css";

const KEY = "pb.pickupReminderDay";

export default function PickupEndOfDayReminder({
	settings,
	jobs,
	onView,
}: {
	settings: Settings;
	jobs: Job[];
	onView: () => void;
}) {
	const { t } = useI18n();
	const [visible, setVisible] = useState(false);
	const jobsRef = useRef(jobs);
	jobsRef.current = jobs;
	const count = pendingPickups(jobs).length;
	const enabled = Boolean(settings.pickupReminder?.enabled);
	const time = settings.pickupReminder?.time ?? "20:00";

	useEffect(() => {
		if (!enabled) {
			setVisible(false);
			return;
		}
		const check = () => {
			let last: string | null = null;
			try {
				last = localStorage.getItem(KEY);
			} catch {
				/* Storage may be unavailable. */
			}
			const now = new Date();
			if (shouldShowPickupReminder({ enabled, time }, now, pendingPickups(jobsRef.current).length, last)) {
				try {
					localStorage.setItem(KEY, localDayKey(now));
				} catch {
					/* Ignore storage errors. */
				}
				setVisible(true);
			}
		};
		check();
		const id = window.setInterval(check, 60000);
		return () => window.clearInterval(id);
	}, [enabled, time]);

	useEffect(() => {
		if (count === 0) setVisible(false);
	}, [count]);

	if (!enabled || !visible || count === 0) return null;
	return (
		<section className="toast-stack tp-reminder" aria-live="polite">
			<div className="toast-item" role="status">
				<span className="toast-text">
					{count === 1 ? t("pickup.reminderOne") : t("pickup.reminderMany", { count })}
				</span>
				<button
					type="button"
					className="toast-action"
					onClick={() => {
						setVisible(false);
						onView();
					}}
				>
					{t("pickup.view")}
				</button>
				<button
					type="button"
					className="toast-close"
					aria-label={t("common.close")}
					onClick={() => setVisible(false)}
				>
					×
				</button>
			</div>
		</section>
	);
}
