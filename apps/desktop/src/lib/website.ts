/**
 * Public Print Hub website. Override with VITE_WEBSITE_URL (no trailing slash needed),
 * e.g. http://127.0.0.1:5173 for local website dev. Default is the canonical domain
 * used in apps/website/public/sitemap.xml.
 */
export const WEBSITE_URL: string =
	(import.meta.env.VITE_WEBSITE_URL as string | undefined)
		?.trim()
		.replace(/\/+$/, "") || "https://printhub.app";

export const DOWNLOAD_URL = `${WEBSITE_URL}/download`;
