import { useEffect, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { useI18n } from "../i18n";
import { buildTypingItem, calculateTyping, getTypingConfig, roundMoney2, typingGstLine, type TypingMode } from "../lib/typing";
import { uid, type Settings, type WalkInItem } from "../lib/types";
import { openWebsiteUrl } from "../lib/websiteLinks";
import { WEBSITE_URL } from "../lib/website";
import "./TypingPickup.css";

const money = (n: number) => "₹" + (Number.isInteger(n) ? String(n) : n.toFixed(2));

export default function TypingLinePanel({
	settings,
	onAdd,
}: {
	settings: Settings;
	onAdd: (item: WalkInItem) => void;
}) {
	const { t } = useI18n();
	const config = getTypingConfig(settings.services);
	const initialMode: TypingMode =
		config.defaultMode === "page" && config.perPage === null && config.flat !== null
			? "flat"
			: config.defaultMode === "flat" && config.flat === null && config.perPage !== null
				? "page"
				: config.defaultMode;
	const [mode, setMode] = useState<TypingMode>(initialMode);
	const [pages, setPages] = useState("1");
	const [note, setNote] = useState("");

	useEffect(() => {
		setMode(initialMode);
	}, [initialMode]);

	const calc = calculateTyping(config, mode, pages);
	const picks = [
		t("typing.noteRent"),
		t("typing.noteAffidavit"),
		t("typing.noteResume"),
		t("typing.noteLetter"),
		t("typing.noteAssignment"),
	];
	const gstOn = Boolean(settings.gst?.enabled);
	const tax = gstOn
		? typingGstLine(
				{ name: "", qty: calc.ok ? calc.qty : 0, unitPrice: calc.ok ? calc.unitPrice : 0 },
				settings.gst,
			)
		: null;
	const taxAmount = calc.ok && tax ? roundMoney2((calc.total * tax.gstRate) / 100) : 0;

	const add = () => {
		const item = buildTypingItem(uid(), config, mode, pages, note);
		if (!item) return;
		onAdd(item);
		setPages("1");
		setNote("");
	};

	return (
		<section className="tp-typing" id="walkin-typing" aria-label={t("typing.title")}>
			<div className="tp-typing-head">
				<strong>{t("typing.title")}</strong>
				<button
					type="button"
					className="btn small secondary tp-inline"
					title={t("templates.title")}
					onClick={() => void openWebsiteUrl(WEBSITE_URL + "/templates?shop=1")}
				>
					<FileText size={14} aria-hidden="true" />
					{t("templates.open")}
				</button>
			</div>
			<div className="tp-typing-controls">
				<label className="ph-field">
					<span>{t("typing.chargeBy")}</span>
					<select className="tp-select" value={mode} onChange={(e) => setMode(e.target.value as TypingMode)}>
						<option value="page">
							{t("typing.perPage")}{config.perPage !== null ? " · " + money(config.perPage) : ""}
						</option>
						<option value="flat">
							{t("typing.flat")}{config.flat !== null ? " · " + money(config.flat) : ""}
						</option>
					</select>
				</label>
				<label className="ph-field tp-pages">
					<span>{t("common.pages")}</span>
					<input
						id="walkin-typing-pages"
						className="tp-input"
						type="number"
						min={1}
						max={9999}
						step={1}
						value={pages}
						onChange={(e) => setPages(e.target.value)}
					/>
				</label>
			</div>
			<input
				className="tp-input"
				aria-label={t("typing.note")}
				placeholder={t("typing.note")}
				maxLength={120}
				value={note}
				onChange={(e) => setNote(e.target.value)}
			/>
			<div className="tp-chips">
				{picks.map((p) => (
					<button
						key={p}
						type="button"
						className={"tp-chip" + (note === p ? " on" : "")}
						aria-pressed={note === p}
						onClick={() => setNote(note === p ? "" : p)}
					>
						{p}
					</button>
				))}
			</div>
			<div className="tp-typing-foot">
				<div className="small">
					{calc.ok ? (
						<strong>
							{mode === "page"
								? pages + " × " + money(calc.unitPrice) + " = " + money(calc.total)
								: t("typing.flatTotal", { price: money(calc.total) })}
						</strong>
					) : (
						<span className="muted">
							{calc.error === "rate" ? t("typing.rateMissing") : t("typing.invalidPages")}
						</span>
					)}
					{calc.ok && tax && (
						<div className="muted">
							{tax.sacHsn
								? t("typing.gstPreview", { sac: tax.sacHsn, rate: tax.gstRate, tax: money(taxAmount) })
								: tax.gstRate > 0
									? t("typing.gstPreviewNoSac", { rate: tax.gstRate, tax: money(taxAmount) })
									: t("typing.gstMissing")}
						</div>
					)}
				</div>
				<button type="button" className="btn small tp-inline" disabled={!calc.ok} onClick={add}>
					<Plus size={14} aria-hidden="true" />
					{t("typing.add")}
				</button>
			</div>
		</section>
	);
}
