/** Ink Saver bookkeeping helpers: badge text, apply count and original lookup (pure, no PDF deps). */
import { INK_MODES } from "./inkModes";
import type { DocItem, Job } from "./types";

export type InkSaverInfo = {
	/** How many times Ink Saver has been applied (1 = first ink-saver copy). */
	count: number;
	/** Human-readable mode, e.g. "Smart Saver" (unknown for legacy files). */
	mode?: string;
	/** Id of the true original document, when recorded. */
	originalId?: string;
};

type InkCarrier = Pick<DocItem, "name" | "inkSaverCount" | "inkSaverMode" | "inkSaverOriginalId">;

const MARK = /-inksaver/gi;

/** Display label for an Ink Saver mode id ("smart" -> "Smart Saver"). */
export function inkModeLabel(mode?: string): string | undefined {
	if (!mode) return undefined;
	return INK_MODES.find((m) => m.id === mode)?.label ?? mode;
}

/** Times "-inksaver" appears in a file name (legacy files carry no metadata). */
function inferCount(name: string): number {
	return (name.match(MARK) ?? []).length;
}

/**
 * Ink Saver status for a document and/or its print request. Falls back to the
 * file name ("-inksaver.pdf" => 1x) when no metadata was stored.
 */
export function inkSaverInfo(
	doc?: InkCarrier | null,
	job?: Pick<Job, "title" | "inkSaverCount" | "inkSaverMode" | "inkSaverOriginalId"> | null,
): InkSaverInfo | null {
	const name = doc?.name ?? job?.title ?? "";
	const stored = doc?.inkSaverCount ?? job?.inkSaverCount;
	const count = stored ?? inferCount(name);
	if (!(count > 0)) return null;
	return {
		count,
		mode: doc?.inkSaverMode ?? job?.inkSaverMode,
		originalId: doc?.inkSaverOriginalId ?? job?.inkSaverOriginalId,
	};
}

/** Job fields mirrored from a document's Ink Saver metadata. */
export function inkJobFields(doc: InkCarrier): Partial<Job> {
	const info = inkSaverInfo(doc);
	if (!info) return {};
	return {
		inkSaverCount: info.count,
		...(info.mode ? { inkSaverMode: info.mode } : {}),
		...(info.originalId ? { inkSaverOriginalId: info.originalId } : {}),
	};
}

/** Short pill text, e.g. "Ink saver · Smart Saver · 1×". */
export function inkBadgeText(info: InkSaverInfo): string {
	return ["Ink saver", info.mode, info.count + "×"].filter(Boolean).join(" · ");
}

/** Find the untouched original of an ink-saver copy (by recorded id, else by file name). */
export function findInkOriginal(
	docs: DocItem[],
	doc: DocItem | undefined,
): DocItem | undefined {
	if (!doc || !inkSaverInfo(doc)) return undefined;
	const byId = doc.inkSaverOriginalId
		? docs.find((d) => d.id === doc.inkSaverOriginalId && d.id !== doc.id)
		: undefined;
	if (byId) return byId;
	const ext = doc.name.match(/\.[^.]+$/)?.[0] ?? "";
	const base = doc.name.slice(0, doc.name.length - ext.length).replace(MARK, "");
	return docs.find((d) => d.id !== doc.id && d.name === base + ext && !inkSaverInfo(d));
}
