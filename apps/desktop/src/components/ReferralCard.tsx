import { useEffect, useState } from "react";
import { Award, Check, Copy, Gift, Users } from "lucide-react";
import { useI18n } from "../i18n";
import { claimReferralCode, getMyReferral, type ReferralStatus } from "../lib/api";
import { WEBSITE_URL } from "../lib/website";

interface Props {
	signedIn: boolean;
	onNotify: (msg: string, tone?: "ok" | "err") => void;
}

export default function ReferralCard({ signedIn, onNotify }: Props) {
	const { t } = useI18n();
	const [status, setStatus] = useState<ReferralStatus | null>(null);
	const [loadFailed, setLoadFailed] = useState(false);
	const [copied, setCopied] = useState(false);
	const [claimCode, setClaimCode] = useState("");
	const [claiming, setClaiming] = useState(false);

	useEffect(() => {
		if (!signedIn) return;
		let alive = true;
		getMyReferral()
			.then((d) => {
				if (alive) setStatus(d);
			})
			.catch(() => { if (alive) setLoadFailed(true); });
		return () => {
			alive = false;
		};
	}, [signedIn]);

	const link = status?.referral_code ? `${WEBSITE_URL}/download?ref=${encodeURIComponent(status.referral_code)}` : "";

	const copyLink = async () => {
		if (!link) return;
		try {
			await navigator.clipboard.writeText(link);
			setCopied(true);
			setTimeout(() => setCopied(false), 1800);
		} catch {}
	};

	const handleClaim = async () => {
		const code = claimCode.trim().toUpperCase();
		if (!code) return;
		setClaiming(true);
		try {
			await claimReferralCode(code);
			setClaimCode("");
			const updated = await getMyReferral();
			setStatus(updated);
			onNotify(t("referral.claimed"), "ok");
		} catch (e: any) {
			onNotify(e?.message || t("referral.claimError"), "err");
		} finally {
			setClaiming(false);
		}
	};

	return (
		<div className="st-card ph-growth-card" id="referral-card">
			<div className="ph-growth-head">
				<div className="ph-growth-title-wrap">
					<Gift size={18} />
					<div>
						<h3 className="st-h">{t("referral.title")}</h3>
						<p className="st-sub">{t("referral.subtitle")}</p>
					</div>
				</div>
				{status?.founding_partner && (
					<span className="ph-partner-badge">
						<Award size={14} />
						{t("referral.foundingPartner")}
					</span>
				)}
			</div>

			{!signedIn ? (
				<p className="ph-muted-note">{t("referral.signInFirst")}</p>
			) : status ? (
				<div className="ph-growth-form">
					<div className="ph-ref-stats">
						<div className="ph-ref-stat">
							<span>{t("referral.yourCode")}</span>
							<strong className="ph-mono">{status.referral_code}</strong>
						</div>
						<div className="ph-ref-stat">
							<span>{t("referral.shopsReferred")}</span>
							<strong>
								<Users size={15} style={{ verticalAlign: "-2px", marginRight: 5 }} />
								{status.referral_count}
							</strong>
						</div>
						<div className="ph-ref-stat">
							<span>{t("referral.badgeGoal")}</span>
							<strong>
								{status.founding_partner
									? t("referral.unlocked")
									: `${status.referral_count} / ${status.badge_threshold}`}
							</strong>
						</div>
					</div>

					<div className="ph-share-row">
						<input type="text" readOnly value={link} aria-label={t("referral.shareLink")} />
						<button type="button" className="btn btn-pri" onClick={copyLink}>
							{copied ? <Check size={14} /> : <Copy size={14} />}
							{copied ? t("common.copied") : t("referral.copyLink")}
						</button>
					</div>

					{!status.referred_by_code ? (
						<div className="ph-claim-row">
							<input
								type="text"
								value={claimCode}
								onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
								placeholder={t("referral.enterCodePh")}
								maxLength={24}
							/>
							<button
								type="button"
								className="btn btn-sec"
								disabled={claiming || claimCode.trim().length < 3}
								onClick={handleClaim}
							>
								{t("referral.applyCode")}
							</button>
						</div>
					) : (
						<p className="ph-hint">
							{t("referral.referredBy")}: <strong>{status.referred_by_code}</strong>
						</p>
					)}
				</div>
			) : (
				<p className="ph-muted-note">{loadFailed ? t("referral.signInFirst") : t("common.loading")}</p>
			)}
		</div>
	);
}
