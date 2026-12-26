import type { CSSProperties } from "react";
import type { Settings } from "./types";

export type QrStandeeBgPreset =
	| "lavender"
	| "white"
	| "mint"
	| "slate"
	| "warm"
	| "night"
	| "custom-color"
	| "custom-image";

export const QR_STANDEE_BG_PRESETS: {
	id: QrStandeeBgPreset;
	label: string;
	/** Picker chip */
	swatch: string;
	/** Top accent for standee (card body stays mostly white) */
	accent: string;
}[] = [
	{ id: "lavender", label: "Lavender", swatch: "#c7d2fe", accent: "#a5b4fc" },
	{ id: "white", label: "White", swatch: "#f1f5f9", accent: "#e2e8f0" },
	{ id: "mint", label: "Mint", swatch: "#6ee7b7", accent: "#34d399" },
	{ id: "slate", label: "Slate", swatch: "#cbd5e1", accent: "#94a3b8" },
	{ id: "warm", label: "Warm", swatch: "#fed7aa", accent: "#fb923c" },
	{
		id: "night",
		label: "Dark",
		swatch: "linear-gradient(180deg, #1e293b, #334155)",
		accent: "#334155",
	},
];

/** Light card with a short accent band — avoids a full-card colour wash */
function softStandeeSurface(accent: string): CSSProperties {
	const a = accent.trim() || "#e2e8f0";
	return {
		background: `linear-gradient(180deg, color-mix(in srgb, ${a} 22%, #ffffff) 0%, #ffffff 42%)`,
		borderColor: `color-mix(in srgb, ${a} 32%, #dce3eb)`,
	};
}

export function standeeBgClass(preset: string): string {
	const p = preset || "lavender";
	if (p === "custom-color" || p === "custom-image") return "";
	return `qr-standee--${p}`;
}

export function standeeBgStyle(s: Settings): CSSProperties {
	const preset = (s.qrStandeeBgPreset || "lavender") as QrStandeeBgPreset;
	if (
		preset === "custom-image" &&
		s.qrStandeeBgImageDataUrl.startsWith("data:image/")
	) {
		return {
			backgroundColor: "#ffffff",
			backgroundImage: `linear-gradient(rgba(255,255,255,0.94), rgba(255,255,255,0.98)), url(${s.qrStandeeBgImageDataUrl})`,
			backgroundSize: "cover",
			backgroundPosition: "center top",
		};
	}
	if (preset === "custom-color") {
		const c = s.qrStandeeBgColor?.trim() || "#eeedff";
		return softStandeeSurface(c);
	}
	const found = QR_STANDEE_BG_PRESETS.find((x) => x.id === preset);
	if (!found) return softStandeeSurface(QR_STANDEE_BG_PRESETS[0].accent);
	if (found.id === "white") {
		return { background: "#ffffff", borderColor: "var(--border, #dce3eb)" };
	}
	if (found.id === "night") {
		return { background: found.swatch };
	}
	return softStandeeSurface(found.accent);
}
