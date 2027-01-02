import { useState } from "react";
import type { AppRemoteConfig } from "../lib/api";

type SlotKey = keyof AppRemoteConfig["slots"];

const SLOT_COPY: Partial<Record<SlotKey, { title: string; sub: string }>> = {
  website_help: {
    title: "Print supplies and offers for print shops",
    sub: "A small sponsor message helps keep PrintHub free for every print shop",
  },
  website_midpage: {
    title: "Print supplies and offers for print shops",
    sub: "A small sponsor message helps keep PrintHub free for every print shop",
  },
  website_shop_page: {
    title: "Print supplies and offers near you",
    sub: "A small sponsor message helps keep PrintHub free for local print shops",
  },
  website_download: {
    title: "Sponsor message (responsive / 300×250)",
    sub: "Shown only after your download has started · never delays it",
  },
};

export function AdSlot({
  slot,
  config,
  className,
}: {
  slot: SlotKey;
  config: AppRemoteConfig;
  className?: string;
}) {
  const [showWhy, setShowWhy] = useState(false);

  const urlPreview =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview_ads") === "1";

  const slotCfg = config.slots[slot];
  const enabled = urlPreview || (config.ads_enabled && slotCfg?.enabled);

  // CRITICAL UX RULE: When ads are OFF (default), render null / zero height.
  if (!enabled) return null;

  const copy = SLOT_COPY[slot] ?? {
    title: `Responsive sponsor banner (${slotCfg?.format || "responsive"})`,
    sub: "Zero popups · Keeps Print Hub 100% free for every print shop",
  };

  return (
    <div className={"web-ad-wrap" + (className ? " " + className : "")}>
      <aside className="web-ad-slot" data-ad-slot={slot} data-ad-unit-id={slotCfg?.unit_id || undefined} aria-label="Advertisement">
        <div className="web-ad-head">
          <span className="web-ad-label">{slot === "website_download" ? <strong>Advertisement</strong> : "Advertisement · Keeps PrintHub free"}</span>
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
          <strong>{copy.title}</strong>
          <span>{copy.sub}</span>
        </div>
      </aside>
    </div>
  );
}
