import type { LanguageCode } from "./types";

// Eagerly bundle lightweight script-only 400 weight CSS so language pickers
// render all native Indian scripts offline without fallback tofu boxes.
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-telugu/telugu-400.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-kannada/kannada-400.css";
import "@fontsource/noto-sans-malayalam/malayalam-400.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";

const loadedWeights = new Set<string>();

/** Lazy-loads medium/semibold/bold weights for the active Indic script. */
export async function loadLanguageFonts(lang: LanguageCode): Promise<void> {
	if (lang === "en") return;
	const scriptKey = lang === "mr" ? "hi" : lang;
	if (loadedWeights.has(scriptKey)) return;
	loadedWeights.add(scriptKey);
	try {
		switch (scriptKey) {
			case "hi":
				await Promise.all([
					import("@fontsource/noto-sans-devanagari/devanagari-500.css"),
					import("@fontsource/noto-sans-devanagari/devanagari-600.css"),
					import("@fontsource/noto-sans-devanagari/devanagari-700.css"),
				]);
				break;
			case "te":
				await Promise.all([
					import("@fontsource/noto-sans-telugu/telugu-500.css"),
					import("@fontsource/noto-sans-telugu/telugu-600.css"),
					import("@fontsource/noto-sans-telugu/telugu-700.css"),
				]);
				break;
			case "ta":
				await Promise.all([
					import("@fontsource/noto-sans-tamil/tamil-500.css"),
					import("@fontsource/noto-sans-tamil/tamil-600.css"),
					import("@fontsource/noto-sans-tamil/tamil-700.css"),
				]);
				break;
			case "kn":
				await Promise.all([
					import("@fontsource/noto-sans-kannada/kannada-500.css"),
					import("@fontsource/noto-sans-kannada/kannada-600.css"),
					import("@fontsource/noto-sans-kannada/kannada-700.css"),
				]);
				break;
			case "ml":
				await Promise.all([
					import("@fontsource/noto-sans-malayalam/malayalam-500.css"),
					import("@fontsource/noto-sans-malayalam/malayalam-600.css"),
					import("@fontsource/noto-sans-malayalam/malayalam-700.css"),
				]);
				break;
			case "bn":
				await Promise.all([
					import("@fontsource/noto-sans-bengali/bengali-500.css"),
					import("@fontsource/noto-sans-bengali/bengali-600.css"),
					import("@fontsource/noto-sans-bengali/bengali-700.css"),
				]);
				break;
		}
	} catch {
		// ignore font load failures; 400 weight and OS fonts remain available
	}
}
