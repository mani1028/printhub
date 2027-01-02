import { useState } from "react";
import { useI18n } from "../i18n";
import type { AppRemoteConfig } from "../lib/api";
import { GamBanner, gamPathValid } from "./GamBanner";
import { TipsGuidesCard } from "./TipsGuidesCard";

type SlotKey = keyof AppRemoteConfig["slots"];

/**
 * Desktop ad slots use Google Ad Manager only (never AdSense).
 * Sidebar and About show the non-ad Tips & guides card when the ad is off, still loading, or empty.
 * The update popup shows nothing when the ad is off or empty.
 * Admin "preview ads" shows a clearly labelled local test frame (no request to Google).
 */
export function AdSlot({
	slot,
	config,
	preview = false,
	className,
}: {
	slot: SlotKey;
	config: AppRemoteConfig;
	preview?: boolean;
	className?: string;
}) {
	const { t } = useI18n();
	const [showWhy, setShowWhy] = useState(false);
	const [empty, setEmpty] = useState(false);
	const [filled, setFilled] = useState(false);

	const urlPreview =
		typeof window !== "undefined" &&
		new URLSearchParams(window.location.search).get("preview_ads") === "1";
	const previewing = preview || urlPreview;

	const slotCfg = config.slots[slot] as AppRemoteConfig["slots"][SlotKey] & {
		network?: string;
		gam_path?: string;
		gam_size?: string;
	};
	const configured = String(slotCfg?.gam_path || "").trim();
	const path = configured && gamPathValid(configured) ? configured : previewing ? "test-local" : "";
	const gamReady =
		Boolean(path) &&
		(previewing || (slotCfg?.network === "gam" && Boolean(config.ads_enabled && slotCfg?.enabled)));
	const tipsFallback = slot === "desktop_sidebar_card" || slot === "desktop_about_card";

	if (!gamReady || empty) {
		if (tipsFallback) return <TipsGuidesCard className={className} offset={slot === "desktop_about_card" ? 3 : 0} />;
		return null;
	}

	const ad = (
		<aside
			className={"ad-slot-card gam-slot" + (className ? " " + className : "")}
			data-ad-slot={slot}
			aria-label="Advertisement"
			hidden={!filled}
		>
			<div className="ad-slot-head">
				<span>{t("ads.label")}</span>
				<button
					type="button"
					className="ad-why-btn"
					aria-expanded={showWhy}
					onClick={() => setShowWhy((v) => !v)}
				>
					{t("ads.why")}
				</button>
			</div>
			{showWhy && <p className="ad-why-pop">{config.transparency_note}</p>}
			<GamBanner
				slot={{ ...slotCfg, gam_path: path }}
				fallbackSize={slot === "queue_display_idle" ? "728x90" : "300x250"}
				onEmpty={() => setEmpty(true)}
				onFilled={() => setFilled(true)}
			/>
		</aside>
	);

	if (!filled && tipsFallback) {
		return (
			<>
				<TipsGuidesCard className={className} offset={slot === "desktop_about_card" ? 3 : 0} />
				<div style={{ display: "none" }}>{ad}</div>
			</>
		);
	}
	return ad;
}
