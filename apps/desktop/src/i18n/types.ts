export type LanguageCode = "en" | "hi" | "te" | "ta" | "kn" | "ml" | "mr" | "bn";

export interface LanguageMeta {
	code: LanguageCode;
	nativeName: string;
	englishName: string;
	script: string;
}

export const DEFAULT_LANGUAGE: LanguageCode = "en";
export const LANGUAGE_STORAGE_KEY = "pb.language";

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
	{ code: "en", nativeName: "English", englishName: "English", script: "Latin" },
	{ code: "hi", nativeName: "हिन्दी", englishName: "Hindi", script: "Devanagari" },
	{ code: "te", nativeName: "తెలుగు", englishName: "Telugu", script: "Telugu" },
	{ code: "ta", nativeName: "தமிழ்", englishName: "Tamil", script: "Tamil" },
	{ code: "kn", nativeName: "ಕನ್ನಡ", englishName: "Kannada", script: "Kannada" },
	{ code: "ml", nativeName: "മലയാളം", englishName: "Malayalam", script: "Malayalam" },
	{ code: "mr", nativeName: "मराठी", englishName: "Marathi", script: "Devanagari" },
	{ code: "bn", nativeName: "বাংলা", englishName: "Bengali", script: "Bengali" },
] as const;

const VALID_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isLanguageCode(value: unknown): value is LanguageCode {
	return typeof value === "string" && VALID_CODES.has(value);
}

export function normalizeLanguageCode(value: unknown): LanguageCode {
	if (typeof value !== "string") return DEFAULT_LANGUAGE;
	const base = value.trim().toLowerCase().split(/[-_]/)[0];
	return isLanguageCode(base) ? base : DEFAULT_LANGUAGE;
}

export function readStoredLanguage(): LanguageCode {
	try {
		const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY);
		if (raw && isLanguageCode(raw)) return raw;
		const settingsRaw = localStorage.getItem("pb.settings");
		if (settingsRaw) {
			const parsed = JSON.parse(settingsRaw) as { language?: unknown };
			if (isLanguageCode(parsed?.language)) return parsed.language;
		}
	} catch {
		// ignore storage errors
	}
	return DEFAULT_LANGUAGE;
}
