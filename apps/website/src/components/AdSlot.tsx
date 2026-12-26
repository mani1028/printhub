import { useState } from "react";
import type { AppRemoteConfig } from "../lib/api";

type SlotKey = keyof AppRemoteConfig["slots"];

export function AdSlot({
  slot,
  config,
}: {
  slot: SlotKey;
  config: AppRemoteConfig;
}) {
  const [showWhy, setShowWhy] = useState(false);

  const urlPreview =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview_ads") === "1";

  const slotCfg = config.slots[slot];
  const enabled = urlPreview || (config.ads_enabled && slotCfg?.enabled);

  // CRITICAL UX RULE: When ads are OFF (default), render null / zero height.
  if (!enabled) return null;

  return (
    <div className="web-ad-wrap">
      <aside className="web-ad-slot" data-ad-slot={slot} aria-label="Sponsored notice">
        <div className="web-ad-head">
          <span>Ad · Keeps Print Hub free</span>
          <button
            type="button"
            className="web-ad-why"
            aria-expanded={showWhy}
            onClick={() => setShowWhy((v) => !v)}
          >
            Why?
          </button>
        </div>
        {showWhy && <p className="web-ad-pop">{config.transparency_note}</p>}
        <div className="web-ad-body">
          <strong>Responsive sponsor banner ({slotCfg?.format || "responsive"})</strong>
          <span>Zero popups · Keeps Print Hub 100% free for every print shop</span>
        </div>
      </aside>
    </div>
  );
}
