import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, Globe, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { useI18n } from "../i18n";
import { getMyPublicShop, saveMyPublicShop, type PublicShopProfileData } from "../lib/api";
import type { Settings } from "../lib/types";
import { WEBSITE_URL } from "../lib/website";
import { openWebsiteUrl } from "../lib/websiteLinks";

interface Props {
	settings: Settings;
	signedIn: boolean;
	onNotify: (msg: string, tone?: "ok" | "err") => void;
}

export default function PublicShopPageSettings({ settings, signedIn, onNotify }: Props) {
	const { t } = useI18n();
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [copied, setCopied] = useState(false);
	const [qrUrl, setQrUrl] = useState("");
	const [form, setForm] = useState<PublicShopProfileData>({
		enabled: false,
		slug: (settings.shopName || "my-shop").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-shop",
		display_name: settings.shopName || "",
		address: "",
		timings: "Mon–Sat · 9:00 AM – 9:00 PM",
		phone: "",
		whatsapp: "",
		maps_url: "",
		services: [],
		noindex: false,
	});
	const [selectedSvcIds, setSelectedSvcIds] = useState<Record<string, boolean>>({});

	useEffect(() => {
		if (!signedIn) return;
		let alive = true;
		setLoading(true);
		getMyPublicShop()
			.then((data) => {
				if (!alive) return;
				setForm(data);
				const map: Record<string, boolean> = {};
				for (const s of data.services || []) map[s.id] = true;
				setSelectedSvcIds(map);
			})
			.catch(() => {})
			.finally(() => {
				if (alive) setLoading(false);
			});
		return () => {
			alive = false;
		};
	}, [signedIn]);

	const pageUrl = `${WEBSITE_URL}/s/${encodeURIComponent((form.slug || "").trim().toLowerCase())}`;

	useEffect(() => {
		if (!form.enabled || !form.slug.trim()) {
			setQrUrl("");
			return;
		}
		QRCode.toDataURL(pageUrl, { width: 320, margin: 2 }).then(setQrUrl).catch(() => setQrUrl(""));
	}, [form.enabled, form.slug, pageUrl]);

	const availableServices = (settings.services || []).filter((s) => s.enabled);

	const handleSave = async () => {
		if (!signedIn) {
			onNotify(t("publicShop.signInFirst"), "err");
			return;
		}
		setSaving(true);
		try {
			const chosen = availableServices
				.filter((s) => selectedSvcIds[s.id])
				.map((s) => ({ id: s.id, name: s.name, price: Number(s.price) || 0, unit: s.unit || "page" }));
			const saved = await saveMyPublicShop({
				enabled: form.enabled,
				slug: form.slug.trim().toLowerCase(),
				display_name: form.display_name.trim() || settings.shopName || "PrintHub Shop",
				address: form.address.trim(),
				timings: form.timings.trim(),
				phone: form.phone.trim(),
				whatsapp: form.whatsapp.trim(),
				maps_url: form.maps_url.trim(),
				services: chosen,
				noindex: form.noindex,
			});
			setForm(saved);
			onNotify(t("publicShop.saved"), "ok");
		} catch (e: any) {
			onNotify(e?.message || t("publicShop.saveError"), "err");
		} finally {
			setSaving(false);
		}
	};

	const copyLink = async () => {
		try {
			await navigator.clipboard.writeText(pageUrl);
			setCopied(true);
			setTimeout(() => setCopied(false), 1800);
		} catch {}
	};

	const downloadPoster = async () => {
		try {
			const qrData = await QRCode.toDataURL(pageUrl, { width: 520, margin: 2 });
			const img = new Image();
			img.src = qrData;
			await new Promise((res, rej) => {
				img.onload = res;
				img.onerror = rej;
			});
			const canvas = document.createElement("canvas");
			canvas.width = 900;
			canvas.height = 1200;
			const ctx = canvas.getContext("2d");
			if (!ctx) return;
			ctx.fillStyle = "#ffffff";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.fillStyle = "#006fe6";
			ctx.fillRect(0, 0, canvas.width, 180);
			ctx.fillStyle = "#ffffff";
			ctx.font = "bold 46px sans-serif";
			ctx.textAlign = "center";
			ctx.fillText(form.display_name || settings.shopName || "PrintHub Shop", 450, 96);
			ctx.font = "24px sans-serif";
			ctx.fillText(t("publicShop.posterSub"), 450, 144);
			ctx.drawImage(img, 190, 240, 520, 520);
			ctx.fillStyle = "#0f172a";
			ctx.font = "bold 30px sans-serif";
			ctx.fillText(t("publicShop.posterScan"), 450, 835);
			ctx.fillStyle = "#334155";
			ctx.font = "22px sans-serif";
			if (form.timings) ctx.fillText(form.timings, 450, 895);
			if (form.address) ctx.fillText(form.address.slice(0, 62), 450, 940);
			ctx.fillStyle = "#006fe6";
			ctx.font = "bold 22px monospace";
			ctx.fillText(pageUrl, 450, 1020);
			ctx.fillStyle = "#64748b";
			ctx.font = "20px sans-serif";
			ctx.fillText("Powered by PrintHub", 450, 1130);

			const a = document.createElement("a");
			a.href = canvas.toDataURL("image/png");
			a.download = `${form.slug || "shop"}-poster-qr.png`;
			a.click();
		} catch {
			onNotify(t("publicShop.saveError"), "err");
		}
	};

	return (
		<div className="st-card ph-growth-card" id="public-shop-settings">
			<div className="ph-growth-head">
				<div className="ph-growth-title-wrap">
					<Globe size={18} />
					<div>
						<h3 className="st-h">{t("publicShop.title")}</h3>
						<p className="st-sub">{t("publicShop.subtitle")}</p>
					</div>
				</div>
				<label className="ph-toggle">
					<input
						type="checkbox"
						checked={form.enabled}
						onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
					/>
					<span>{form.enabled ? t("common.on") : t("common.off")}</span>
				</label>
			</div>

			{!signedIn && <p className="ph-muted-note">{t("publicShop.signInFirst")}</p>}
			{loading && <p className="ph-muted-note">{t("common.loading")}</p>}

			{form.enabled && (
				<div className="ph-growth-form">
					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("publicShop.slugLabel")}</span>
							<input
								type="text"
								value={form.slug}
								onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
								placeholder="my-print-shop"
							/>
							<small className="ph-hint">{pageUrl}</small>
						</label>
						<label className="ph-field">
							<span>{t("publicShop.displayName")}</span>
							<input
								type="text"
								value={form.display_name}
								onChange={(e) => setForm({ ...form, display_name: e.target.value })}
								placeholder={settings.shopName || "Sri Sai Xerox"}
							/>
						</label>
					</div>

					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("publicShop.address")}</span>
							<input
								type="text"
								value={form.address}
								onChange={(e) => setForm({ ...form, address: e.target.value })}
								placeholder={t("publicShop.addressPh")}
							/>
						</label>
						<label className="ph-field">
							<span>{t("publicShop.timings")}</span>
							<input
								type="text"
								value={form.timings}
								onChange={(e) => setForm({ ...form, timings: e.target.value })}
								placeholder="Mon–Sat · 9:00 AM – 9:00 PM"
							/>
						</label>
					</div>

					<div className="ph-grid-2">
						<label className="ph-field">
							<span>{t("publicShop.phoneWhatsapp")}</span>
							<input
								type="text"
								value={form.whatsapp}
								onChange={(e) => setForm({ ...form, whatsapp: e.target.value, phone: e.target.value })}
								placeholder="+91 98765 43210"
							/>
						</label>
						<label className="ph-field">
							<span>{t("publicShop.mapsLink")}</span>
							<input
								type="url"
								value={form.maps_url}
								onChange={(e) => setForm({ ...form, maps_url: e.target.value })}
								placeholder="https://maps.google.com/..."
							/>
						</label>
					</div>

					<div className="ph-field">
						<span>{t("publicShop.servicesToShow")}</span>
						<div className="ph-chip-checks">
							{availableServices.map((sv) => (
								<label key={sv.id} className="ph-chip-check">
									<input
										type="checkbox"
										checked={Boolean(selectedSvcIds[sv.id])}
										onChange={(e) =>
											setSelectedSvcIds((prev) => ({ ...prev, [sv.id]: e.target.checked }))
										}
									/>
									<span>
										{sv.name} · ₹{sv.price}/{sv.unit}
									</span>
								</label>
							))}
						</div>
					</div>

					<label className="ph-inline-check">
						<input
							type="checkbox"
							checked={form.noindex}
							onChange={(e) => setForm({ ...form, noindex: e.target.checked })}
						/>
						<span>{t("publicShop.noindexLabel")}</span>
					</label>

					<div className="ph-share-box">
						{qrUrl && <img src={qrUrl} alt="Shop page QR" className="ph-mini-qr" />}
						<div className="ph-share-meta">
							<div className="ph-share-url">{pageUrl}</div>
							<div className="ph-btn-row">
								<button type="button" className="btn btn-sec" onClick={copyLink}>
									{copied ? <Check size={14} /> : <Copy size={14} />}
									{copied ? t("common.copied") : t("publicShop.copyLink")}
								</button>
								<button type="button" className="btn btn-sec" onClick={downloadPoster}>
									<Download size={14} />
									{t("publicShop.downloadPoster")}
								</button>
								<button type="button" className="btn btn-sec" onClick={() => void openWebsiteUrl(pageUrl)}>
									<ExternalLink size={14} />
									{t("publicShop.openPage")}
								</button>
							</div>
						</div>
					</div>
				</div>
			)}

			<div className="ph-card-foot">
				<span className="ph-hint">
					<QrCode size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
					{t("publicShop.privacyNote")}
				</span>
				<button type="button" className="btn btn-pri" onClick={handleSave} disabled={saving || !signedIn}>
					{saving ? t("common.saving") : t("common.save")}
				</button>
			</div>
		</div>
	);
}
