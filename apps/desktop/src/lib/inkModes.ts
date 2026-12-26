/** Pure ink-saver mode helpers (no PDF/canvas deps, safe to import eagerly). */
export type InkMode =
	"standard" | "smart" | "economy" | "textonly" | "protected" | "custom";

export const INK_MODES: { id: InkMode; label: string; hint: string }[] = [
	{
		id: "standard",
		label: "Normal",
		hint: "Original document, no changes (default)",
	},
	{
		id: "smart",
		label: "Smart Saver",
		hint: "Preserve text, lighten backgrounds & fills",
	},
	{
		id: "economy",
		label: "Economy",
		hint: "Stronger background/colour/image reduction",
	},
	{
		id: "textonly",
		label: "Text Only",
		hint: "Remove decorative images — needs your approval",
	},
	{
		id: "protected",
		label: "Protected",
		hint: "Official / QR / barcode documents, exact original",
	},
	{
		id: "custom",
		label: "Custom",
		hint: "Adjust optimization strength yourself",
	},
];

/** Modes that make sense as a shop-wide default (Text Only / Custom need per-document input). */
export const DEFAULT_INK_MODES: InkMode[] = [
	"standard",
	"smart",
	"economy",
	"protected",
];

/** Any stored/unknown value falls back to Normal (`standard`). */
export function printInkMode(raw: unknown): InkMode {
	return INK_MODES.some((mode) => mode.id === raw) ? (raw as InkMode) : "standard";
}

/** Settings default: unknown, Text Only or Custom values safely become Normal. */
export function defaultInkMode(raw: unknown): InkMode {
	return DEFAULT_INK_MODES.includes(raw as InkMode) ? (raw as InkMode) : "standard";
}

/** Effective mode: per-document override ?? Settings default ?? Normal. */
export function effectiveInkMode(override: unknown, settingsDefault: unknown): InkMode {
	return override ? printInkMode(override) : defaultInkMode(settingsDefault);
}

export function inkSaverChangesPrint(mode: InkMode): boolean {
	return mode !== "standard" && mode !== "protected";
}
