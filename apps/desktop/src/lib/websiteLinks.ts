import { openExternalUrl } from "./tauri";
import { WEBSITE_URL } from "./website";

/** Open a PrintHub website page (Help Center, What's new) in the system browser. */
export async function openWebsiteUrl(url: string): Promise<void> {
	if (!url.startsWith(WEBSITE_URL + "/")) return;
	try {
		await openExternalUrl(url);
	} catch {
		window.open(url, "_blank", "noopener,noreferrer");
	}
}

export function whatsNewUrl(version?: string): string {
	const v = (version || "").trim().replace(/^v/i, "");
	return WEBSITE_URL + "/whats-new" + (v ? "#v" + encodeURIComponent(v) : "");
}
