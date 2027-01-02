import { useMemo } from "react";
import { FileText } from "lucide-react";
import "./TipsGuidesCard.css";
import { useI18n, type TranslationKey } from "../i18n";
import { WEBSITE_URL } from "../lib/website";
import { openWebsiteUrl } from "../lib/websiteLinks";

export const TIP_GUIDES: { slug: string; title: TranslationKey }[] = [
	{ slug: "printers", title: "tips.printers" },
	{ slug: "shop-qr", title: "tips.shopQr" },
	{ slug: "upi-payments", title: "tips.upi" },
	{ slug: "walk-in-bills", title: "tips.walkIn" },
	{ slug: "khata-reminders", title: "tips.khata" },
	{ slug: "token-queue", title: "tips.queue" },
	{ slug: "staff-pins", title: "tips.staff" },
	{ slug: "printing-modes", title: "tips.modes" },
	{ slug: "document-tools", title: "tips.tools" },
	{ slug: "backup-restore", title: "tips.backup" },
	{ slug: "language", title: "tips.language" },
	{ slug: "updating", title: "tips.updating" },
];

/** Non-ad help card. Rotates through the Help Center guides once per day. */
export function TipsGuidesCard({ className, offset = 0 }: { className?: string; offset?: number }) {
	const { t } = useI18n();
	const guide = useMemo(() => {
		const day = Math.floor(Date.now() / 86_400_000);
		return TIP_GUIDES[(day + offset) % TIP_GUIDES.length];
	}, [offset]);
	const href = WEBSITE_URL + "/help/" + guide.slug;
	return (
		<aside className={"tips-card" + (className ? " " + className : "")} data-tips-card="1">
			<span className="tips-card-kicker">{t("tips.title")}</span>
			<a
				href={href}
				className="tips-card-link"
				onClick={(e) => {
					e.preventDefault();
					void openWebsiteUrl(href);
				}}
			>
				{t(guide.title)}
			</a>
			<a
				href={WEBSITE_URL + "/help"}
				className="tips-card-all"
				onClick={(e) => {
					e.preventDefault();
					void openWebsiteUrl(WEBSITE_URL + "/help");
				}}
			>
				{t("tips.allGuides")}
			</a>
			<a
				href={WEBSITE_URL + "/templates?shop=1"}
				className="tips-card-all tips-card-templates"
				title={t("templates.title")}
				onClick={(e) => {
					e.preventDefault();
					void openWebsiteUrl(WEBSITE_URL + "/templates?shop=1");
				}}
			>
				<FileText size={14} aria-hidden="true" />
				{t("templates.open")}
			</a>
		</aside>
	);
}
