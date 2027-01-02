import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Globe } from "lucide-react";
import enDict from "./locales/en.json";
import { loadLanguageFonts } from "./fonts";
import {
	DEFAULT_LANGUAGE,
	LANGUAGE_STORAGE_KEY,
	SUPPORTED_LANGUAGES,
	type LanguageCode,
	type LanguageMeta,
	isLanguageCode,
	readStoredLanguage,
} from "./types";

export {
	DEFAULT_LANGUAGE,
	LANGUAGE_STORAGE_KEY,
	SUPPORTED_LANGUAGES,
	isLanguageCode,
	normalizeLanguageCode,
	readStoredLanguage,
} from "./types";
export type { LanguageCode, LanguageMeta } from "./types";

export type Dict = Record<string, string>;
export type TranslationKey = keyof typeof enDict;
export type TranslationVars = Record<string, string | number>;

const cache: Partial<Record<LanguageCode, Dict>> = {
	en: enDict as Dict,
};

let activeLang: LanguageCode = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

async function loadDictionary(code: LanguageCode): Promise<Dict> {
	if (cache[code]) return cache[code]!;
	let mod: { default: Dict };
	switch (code) {
		case "hi":
			mod = await import("./locales/hi.json");
			break;
		case "te":
			mod = await import("./locales/te.json");
			break;
		case "ta":
			mod = await import("./locales/ta.json");
			break;
		case "kn":
			mod = await import("./locales/kn.json");
			break;
		case "ml":
			mod = await import("./locales/ml.json");
			break;
		case "mr":
			mod = await import("./locales/mr.json");
			break;
		case "bn":
			mod = await import("./locales/bn.json");
			break;
		default:
			return enDict as Dict;
	}
	cache[code] = mod.default;
	return mod.default;
}

function interpolate(template: string, vars?: TranslationVars): string {
	if (!vars) return template;
	return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
		if (Object.prototype.hasOwnProperty.call(vars, key)) {
			return String(vars[key]);
		}
		return match;
	});
}

function applyDocumentLang(code: LanguageCode) {
	if (typeof document !== "undefined") {
		document.documentElement.lang = code;
		document.documentElement.dataset.lang = code;
	}
}

export function getCurrentLang(): LanguageCode {
	return activeLang;
}

/** Synchronous translate helper usable outside React components. */
export function translate(key: string, vars?: TranslationVars, langOverride?: LanguageCode): string {
	const code = langOverride ?? activeLang;
	const dict = cache[code];
	const raw = (dict && dict[key]) ?? (enDict as Dict)[key] ?? key;
	return interpolate(raw, vars);
}

/** Programmatically switch app language (e.g. after backup restore). */
export async function setAppLanguage(code: LanguageCode): Promise<void> {
	const next: LanguageCode = isLanguageCode(code) ? code : DEFAULT_LANGUAGE;
	activeLang = next;
	try {
		localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
	} catch {
		// ignore
	}
	applyDocumentLang(next);
	await Promise.all([loadDictionary(next), loadLanguageFonts(next)]);
	listeners.forEach((fn) => fn());
}

export interface I18nContextValue {
	lang: LanguageCode;
	setLang: (code: LanguageCode) => void;
	t: (key: string, vars?: TranslationVars) => string;
	languages: readonly LanguageMeta[];
	loading: boolean;
}

const I18nContext = createContext<I18nContextValue>({
	lang: DEFAULT_LANGUAGE,
	setLang: () => {},
	t: (key, vars) => translate(key, vars, DEFAULT_LANGUAGE),
	languages: SUPPORTED_LANGUAGES,
	loading: false,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
	const [lang, setLangState] = useState<LanguageCode>(() => {
		const stored = readStoredLanguage();
		activeLang = stored;
		applyDocumentLang(stored);
		return stored;
	});
	const [loading, setLoading] = useState<boolean>(() => lang !== "en" && !cache[lang]);
	const [, setTick] = useState(0);

	useEffect(() => {
		const onExternal = () => {
			setLangState(activeLang);
			setTick((n) => n + 1);
		};
		listeners.add(onExternal);
		return () => {
			listeners.delete(onExternal);
		};
	}, []);

	useEffect(() => {
		let cancelled = false;
		activeLang = lang;
		applyDocumentLang(lang);
		if (lang === "en") {
			setLoading(false);
			return;
		}
		if (!cache[lang]) setLoading(true);
		Promise.all([loadDictionary(lang), loadLanguageFonts(lang)])
			.then(() => {
				if (!cancelled) {
					setLoading(false);
					setTick((n) => n + 1);
				}
			})
			.catch(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [lang]);

	const setLang = useCallback((code: LanguageCode) => {
		const next: LanguageCode = isLanguageCode(code) ? code : DEFAULT_LANGUAGE;
		activeLang = next;
		try {
			localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
		} catch {
			// ignore
		}
		applyDocumentLang(next);
		setLangState(next);
	}, []);

	const t = useCallback(
		(key: string, vars?: TranslationVars) => translate(key, vars, lang),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[lang, loading],
	);

	const value = useMemo<I18nContextValue>(
		() => ({ lang, setLang, t, languages: SUPPORTED_LANGUAGES, loading }),
		[lang, setLang, t, loading],
	);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
	return useContext(I18nContext);
}

export function LanguagePicker({
	variant = "settings",
	onChange,
}: {
	variant?: "compact" | "settings";
	onChange?: (code: LanguageCode) => void;
}) {
	const { lang, setLang, languages, t } = useI18n();
	const handle = (e: React.ChangeEvent<HTMLSelectElement>) => {
		const next = e.target.value as LanguageCode;
		if (!isLanguageCode(next)) return;
		setLang(next);
		onChange?.(next);
	};

	if (variant === "compact") {
		return (
			<label className="lang-picker-compact" title={t("lang.label")}>
				<Globe size={15} aria-hidden="true" />
				<select
					aria-label={t("lang.pickerAria")}
					value={lang}
					onChange={handle}
					className="lang-select-compact"
				>
					{languages.map((l) => (
						<option key={l.code} value={l.code}>
							{l.nativeName}
						</option>
					))}
				</select>
			</label>
		);
	}

	return (
		<div className="lang-picker-settings">
			<select
				aria-label={t("lang.pickerAria")}
				value={lang}
				onChange={handle}
				className="lang-select-settings"
			>
				{languages.map((l) => (
					<option key={l.code} value={l.code}>
						{l.code === "en" ? l.nativeName : `${l.nativeName} (${l.englishName})`}
					</option>
				))}
			</select>
		</div>
	);
}
