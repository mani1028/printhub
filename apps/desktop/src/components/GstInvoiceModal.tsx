import { useMemo, useState } from "react";
import { Printer, Receipt, X } from "lucide-react";
import { useI18n } from "../i18n";
import {
	allocateGstInvoiceNumber,
	calculateGstInvoice,
	DEFAULT_GST_SETTINGS,
	renderGstInvoiceHtml,
	validateGstin,
	type GstInvoiceRecord,
	type GstLineItemInput,
	type GstSettings,
} from "../lib/gst";
import type { Job, Settings } from "../lib/types";
import { isTypingItem, typingGstLine } from "../lib/typing";

interface Props {
	job: Job;
	settings: Settings;
	onClose: () => void;
	onSaveInvoice: (invoice: GstInvoiceRecord, nextCounters: Record<string, number>) => void;
}

export default function GstInvoiceModal({ job, settings, onClose, onSaveInvoice }: Props) {
	const { t } = useI18n();
	const gst: GstSettings = { ...DEFAULT_GST_SETTINGS, ...(settings.gst ?? {}) };
	const existing = job.gstInvoice;

	const [isB2B, setIsB2B] = useState(existing ? existing.invoiceType === "B2B" : false);
	const [customerName, setCustomerName] = useState(existing?.customerName || job.customerName || "Walk-in Customer");
	const [customerGstin, setCustomerGstin] = useState(existing?.customerGstin || "");
	const [previewFormat, setPreviewFormat] = useState<"a4" | "80mm">("a4");

	const initialItems: GstLineItemInput[] = useMemo(() => {
		if (existing?.items?.length) {
			return existing.items.map((it) => ({
				description: it.description,
				sacHsn: it.sacHsn,
				quantity: it.quantity,
				unitPrice: it.unitPrice,
				gstRate: it.gstRate,
			}));
		}
		const rates = gst.serviceRates ?? {};
		if (job.walkInItems && job.walkInItems.length > 0) {
			return job.walkInItems.map((wi) => {
				if (wi.serviceId === "dtp" || (isTypingItem(wi) && !(settings.services || []).some((s) => s.name === wi.name && s.id !== "dtp"))) return typingGstLine(wi, gst);
					const svc = (settings.services || []).find((s) => s.name === wi.name);
				const cfg = (svc && rates[svc.id]) || { sacHsn: "", rate: 0 };
				return {
					description: wi.name,
					sacHsn: cfg.sacHsn,
					quantity: wi.qty,
					unitPrice: wi.unitPrice,
					gstRate: cfg.rate || 0,
				};
			});
		}
		const printCfg = rates[job.serviceId || "print"] ?? rates.print ?? { sacHsn: "", rate: 0 };
		return [
			{
				description: job.title || "Print Job",
				sacHsn: printCfg.sacHsn,
				quantity: 1,
				unitPrice: Number(job.amount) || 0,
				gstRate: printCfg.rate || 0,
			},
		];
	}, [existing, job, settings.services, gst.serviceRates]);

	const custCheck = useMemo(() => (isB2B && customerGstin.trim() ? validateGstin(customerGstin) : null), [isB2B, customerGstin]);

	const draftInvoice = useMemo(() => {
		if (existing) return existing;
		const alloc = allocateGstInvoiceNumber(gst.fyCounters, gst.invoicePrefix || "INV");
		return calculateGstInvoice({
			invoiceNumber: alloc.invoiceNumber,
			financialYear: alloc.financialYear,
			sellerLegalName: gst.legalName || settings.shopName || "PrintHub Shop",
			sellerGstin: gst.gstin,
			customerName,
			customerGstin: isB2B ? customerGstin : "",
			items: initialItems,
		});
	}, [existing, gst, settings.shopName, customerName, isB2B, customerGstin, initialItems]);

	const ensureIssued = (): GstInvoiceRecord => {
		if (existing) return existing;
		const alloc = allocateGstInvoiceNumber(gst.fyCounters, gst.invoicePrefix || "INV");
		const inv = calculateGstInvoice({
			invoiceNumber: alloc.invoiceNumber,
			financialYear: alloc.financialYear,
			sellerLegalName: gst.legalName || settings.shopName || "PrintHub Shop",
			sellerGstin: gst.gstin,
			customerName,
			customerGstin: isB2B ? customerGstin : "",
			items: initialItems,
		});
		onSaveInvoice(inv, alloc.nextCounters);
		return inv;
	};

	const handlePrint = (fmt: "80mm" | "a4") => {
		const inv = ensureIssued();
		const html = renderGstInvoiceHtml(inv, fmt);
		const win = window.open("", "_blank", fmt === "80mm" ? "width=380,height=700" : "width=880,height=920");
		if (!win) return;
		win.document.open();
		win.document.write(html);
		win.document.close();
		setTimeout(() => win.print(), 250);
	};

	return (
		<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t("gst.taxInvoice")}>
			<div className="modal-card ph-gst-modal">
				<div className="modal-head">
					<div className="ph-growth-title-wrap">
						<Receipt size={18} />
						<h3>{t("gst.taxInvoice")} — {draftInvoice.invoiceNumber}</h3>
					</div>
					<button type="button" className="icon-btn" onClick={onClose} aria-label={t("common.close")}>
						<X size={18} />
					</button>
				</div>

				{!existing && (
					<div className="ph-gst-controls">
						<div className="ph-range-bar">
							<button type="button" className={"ph-range-btn" + (!isB2B ? " on" : "")} onClick={() => setIsB2B(false)}>
								B2C ({t("gst.retail")})
							</button>
							<button type="button" className={"ph-range-btn" + (isB2B ? " on" : "")} onClick={() => setIsB2B(true)}>
								B2B ({t("gst.business")})
							</button>
						</div>
						<div className="ph-grid-2">
							<label className="ph-field">
								<span>{t("gst.customerName")}</span>
								<input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
							</label>
							{isB2B && (
								<label className="ph-field">
									<span>{t("gst.customerGstin")}</span>
									<input
										type="text"
										value={customerGstin}
										onChange={(e) => setCustomerGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15))}
										maxLength={15}
										className="ph-mono"
										placeholder="29AABCU9603R1ZM"
									/>
									{custCheck && (
										<small className={custCheck.valid ? "ph-valid-ok" : "ph-valid-err"}>
											{custCheck.valid ? `${custCheck.stateCode} — ${custCheck.stateName}` : custCheck.error}
										</small>
									)}
								</label>
							)}
						</div>
					</div>
				)}

				<div className="ph-range-bar" style={{ marginTop: 10 }}>
					<button type="button" className={"ph-range-btn" + (previewFormat === "a4" ? " on" : "")} onClick={() => setPreviewFormat("a4")}>
						{t("gst.formatA4")}
					</button>
					<button type="button" className={"ph-range-btn" + (previewFormat === "80mm" ? " on" : "")} onClick={() => setPreviewFormat("80mm")}>
						{t("gst.format80mm")}
					</button>
				</div>

				<iframe
					title="Tax invoice preview"
					className={"ph-inv-frame " + (previewFormat === "80mm" ? "thermal" : "a4")}
					srcDoc={renderGstInvoiceHtml(draftInvoice, previewFormat)}
				/>

				<div className="ph-card-foot">
					<button type="button" className="btn btn-sec" onClick={onClose}>
						{t("common.close")}
					</button>
					<div className="ph-btn-row">
						<button type="button" className="btn btn-sec" onClick={() => handlePrint("80mm")}>
							<Printer size={14} />
							{t("gst.print80mm")}
						</button>
						<button type="button" className="btn btn-pri" onClick={() => handlePrint("a4")}>
							<Printer size={14} />
							{t("gst.printA4")}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
