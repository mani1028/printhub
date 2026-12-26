/**
 * Smart printer routing for shops with one or many printers.
 *
 * - Manually switched-off printers are never picked.
 * - B&W jobs go to "B&W only" printers first, then "Both" printers; Colour jobs the same with "Colour only".
 * - Among matching printers an idle one is preferred (dedicated role, then the default printer,
 *   then the printer that has handled the fewest jobs). If all matching printers are busy
 *   (or only one printer is connected) the job joins the shortest queue and prints one-by-one.
 *
 * Pure functions only, so the behaviour is unit-tested without the UI.
 */
export type PrinterColorRole = "both" | "bw" | "color";
export interface PrinterRule {
	/** Manual On/Off switch. Missing means On. */
	enabled: boolean;
	/** Which kind of job this printer accepts. Missing means "both". */
	role: PrinterColorRole;
}
export type JobColor = "bw" | "color";
export interface BusyPrinter {
	requestId: string;
	token: string;
	fileName: string;
	startedAt: string;
}
export interface RouteInput {
	printers: string[];
	printerRules: Record<string, PrinterRule | undefined>;
	busyPrinters: Record<string, BusyPrinter | undefined>;
	queuedCounts: Record<string, number | undefined>;
	jobColor: JobColor;
	defaultPrinter?: string;
	/** Optional: jobs already handled per printer, used to share work evenly between idle printers. */
	printedCounts?: Record<string, number | undefined>;
}
export interface RouteResult {
	printer: string | null;
	/** True when the chosen printer is currently busy, so the job waits in that printer's queue. */
	queued: boolean;
	reason: string;
}

export const DEFAULT_PRINTER_RULE: PrinterRule = { enabled: true, role: "both" };

export function ruleFor(
	rules: Record<string, PrinterRule | undefined> | undefined,
	printer: string,
): PrinterRule {
	const r = rules?.[printer];
	const role: PrinterColorRole =
		r?.role === "bw" || r?.role === "color" ? r.role : "both";
	return { enabled: r?.enabled !== false, role };
}

export function roleLabel(role: PrinterColorRole): string {
	return role === "bw" ? "B&W only" : role === "color" ? "Colour only" : "Both";
}
export function roleShort(role: PrinterColorRole): string {
	return role === "bw" ? "B&W" : role === "color" ? "Colour" : "Both";
}

export function routePrinter(input: RouteInput): RouteResult {
	const { printers, printerRules, busyPrinters, queuedCounts, jobColor, defaultPrinter, printedCounts } = input;
	if (printers.length === 0) {
		return { printer: null, queued: false, reason: "No printers detected. Check the printer is on and connected." };
	}
	const enabled = printers.filter((p) => ruleFor(printerRules, p).enabled);
	if (enabled.length === 0) {
		return {
			printer: null,
			queued: false,
			reason: "All printers are manually turned off. Turn on at least one printer in Devices.",
		};
	}
	const matching = enabled.filter((p) => {
		const role = ruleFor(printerRules, p).role;
		return role === "both" || role === jobColor;
	});
	if (matching.length === 0) {
		return {
			printer: null,
			queued: false,
			reason: jobColor === "bw" ? "No enabled printer accepts B&W jobs" : "No enabled printer accepts Colour jobs",
		};
	}
	const dedicated = (p: string) => (ruleFor(printerRules, p).role === jobColor ? 0 : 1);
	const queued = (p: string) => queuedCounts[p] ?? 0;
	const printed = (p: string) => printedCounts?.[p] ?? 0;
	const isBusy = (p: string) => !!busyPrinters[p];
	const order = (a: string, b: string) =>
		dedicated(a) - dedicated(b) ||
		Number(b === defaultPrinter) - Number(a === defaultPrinter) ||
		queued(a) - queued(b) ||
		printed(a) - printed(b) ||
		printers.indexOf(a) - printers.indexOf(b);

	const idle = matching.filter((p) => !isBusy(p) && queued(p) === 0).sort(order);
	if (idle.length) {
		return { printer: idle[0], queued: false, reason: `Sent to idle printer ${idle[0]}.` };
	}
	// Everything matching is busy: join the shortest queue (busy job counts as one ahead).
	const load = (p: string) => queued(p) + (isBusy(p) ? 1 : 0);
	const byQueue = [...matching].sort(
		(a, b) => load(a) - load(b) || order(a, b),
	);
	return {
		printer: byQueue[0],
		queued: true,
		reason: `${byQueue[0]} is busy, so this job is queued next in line.`,
	};
}
