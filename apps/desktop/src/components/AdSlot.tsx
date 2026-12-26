import { useState } from "react";
import type { AppRemoteConfig } from "../lib/api";

type SlotKey = keyof AppRemoteConfig["slots"];

export function AdSlot({
	slot,
	config,
	preview = false,
}: {
	slot: SlotKey;
	config: AppRemoteConfig;
	preview?: boolean;
}) {
	const [showWhy, setShowWhy] = useState(false);

	const urlPreview =
		typeof window !== "undefined" &&
		new URLSearchParams(window.location.search).get("preview_ads") === "1";

	const slotCfg = config.slots[slot];
	const enabled = preview || urlPreview || (config.ads_enabled && slotCfg?.enabled);

	// CRITICAL UX RULE: When ads are OFF (default), render null / zero height.
	if (!enabled) return null;

	return (
		<aside
			className="ad-slot-card"
			data-ad-slot={slot}
			aria-label="Sponsored notice"
		>
			<div className="ad-slot-head">
				<span>Ad · Keeps Print Hub free</span>
				<button
					type="button"
					className="ad-why-btn"
					aria-expanded={showWhy}
					onClick={() => setShowWhy((v) => !v)}
				>
					Why?
				</button>
			</div>
			{showWhy && (
				<p className="ad-why-pop">
					{config.transparency_note}
				</p>
			)}
			<div className="ad-slot-body">
				<strong>Print supplies &amp; shop deals</strong>
				<span>Compact static card · never interrupts printing</span>
			</div>
		</aside>
	);
}
