import "./WalkInBillModal.css";
import "./TypingPickup.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
	FileText,
	IndianRupee,
	Minus,
	Plus,
	Printer,
	Receipt,
	Search,
	Trash2,
	Wallet,
} from "lucide-react";
import { Modal } from "./Modal";
import { KhataPickerButton } from "./KhataPickerButton";
import { collectShowsMerchantQr, upiCounterReady, upiPayUri, validUpiId } from "../lib/upi";
import { normalizeIndianMobile } from "../lib/whatsapp";
import { useI18n } from "../i18n";
import type {
	Job,
	KhataAccount,
	KhataEntry,
	PaymentMethod,
	ServiceDef,
	Settings,
	WalkInItem,
} from "../lib/types";
import { uid } from "../lib/types";
import { openWebsiteUrl } from "../lib/websiteLinks";
import { WEBSITE_URL } from "../lib/website";
import { getTypingConfig } from "../lib/typing";

const TypingLinePanel = lazy(() => import("./TypingLinePanel"));

export interface WalkInBillResult {
	items: WalkInItem[];
	total: number;
	paymentMethod: PaymentMethod | "unpaid";
	customerName?: string;
	customerPhone?: string;
	khataAccount?: KhataAccount;
	printAfterSave: boolean;
}

export interface WalkInBillModalProps {
	open: boolean;
	settings: Settings;
	khataAccounts: KhataAccount[];
	khataEntries: KhataEntry[];
	onAddKhataAccount: (input: { name: string; phone?: string; notes?: string }) => KhataAccount;
	onSave: (result: WalkInBillResult) => Job | void;
	onClose: () => void;
	initialTyping?: boolean;
}

type QuickTile = {
	key: string;
	serviceId: string;
	name: string;
	unit: string;
	price: number;
	variants?: { id: string; label: string; price: number }[];
};

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const fmtRs = (n: number) => {
	const r = round2(n);
	return "₹" + (Number.isInteger(r) ? String(r) : r.toFixed(2));
};

export function printThermalReceipt(settings: Settings, job: Job) {
	const esc = (s: string) =>
		String(s || "")
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;");
	const dt = new Date(job.createdAt).toLocaleString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
	const itemsHtml =
		job.walkInItems && job.walkInItems.length > 0
			? job.walkInItems
					.map(
						(it) =>
							`<tr><td>${esc(it.name)} ×${it.qty}</td><td class="r">${esc(fmtRs(it.total))}</td></tr>`,
					)
					.join("")
			: `<tr><td>${esc(job.title)}</td><td class="r">${esc(fmtRs(job.amount))}</td></tr>`;
	const payLabel = !job.paid
		? "Unpaid"
		: job.paymentMethod === "upi"
			? "Paid · UPI"
			: job.paymentMethod === "khata"
				? `Khata${job.khataAccountName ? " · " + job.khataAccountName : ""}`
				: "Paid · Cash";
	const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(job.token)}</title>
<style>
@page{size:80mm auto;margin:4mm}
body{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;width:72mm;margin:0 auto;padding:8px;color:#111;font-size:12px;line-height:1.45}
h1{font-size:15px;margin:0 0 2px;text-align:center}
.c{text-align:center;color:#444;font-size:11px;margin:0}
hr{border:none;border-top:1px dashed #666;margin:8px 0}
table{width:100%;border-collapse:collapse}
td{padding:2px 0;vertical-align:top}
.r{text-align:right;white-space:nowrap}
.tot td{font-weight:700;font-size:14px;padding-top:6px;border-top:1px dashed #666}
.meta{font-size:11px;color:#333}
.foot{text-align:center;margin-top:10px;font-size:11px;color:#444}
@media print{body{padding:0}}
</style></head><body>
<h1>${esc(settings.shopName || "PrintHub Shop")}</h1>
${settings.address ? `<p class="c">${esc(settings.address)}</p>` : ""}
${settings.phone ? `<p class="c">${esc(settings.phone)}</p>` : ""}
<hr>
<div class="meta">Bill: <strong>${esc(job.token)}</strong> · #${job.requestNo}<br>Date: ${esc(dt)}${job.customerName ? `<br>Customer: ${esc(job.customerName)}` : ""}</div>
<hr>
<table><tbody>${itemsHtml}</tbody><tfoot><tr class="tot"><td>TOTAL</td><td class="r">${esc(fmtRs(job.amount))}</td></tr></tfoot></table>
<hr>
<div class="meta">Status: <strong>${esc(payLabel)}</strong>${settings.upiId ? `<br>UPI: ${esc(settings.upiId)}` : ""}</div>
<p class="foot">${esc(settings.receiptFooter || "Thank you.")}</p>
</body></html>`;
	const win = window.open("", "_blank", "width=380,height=600");
	if (!win) {
		window.print();
		return;
	}
	win.document.write(html);
	win.document.close();
	win.focus();
	setTimeout(() => {
		try {
			win.print();
		} catch {
			/* ignore */
		}
	}, 150);
}

export function WalkInBillModal({
	open,
	settings,
	khataAccounts,
	khataEntries,
	onAddKhataAccount,
	onSave,
	onClose,
	initialTyping = false,
}: WalkInBillModalProps) {
	const { t } = useI18n();
	const [items, setItems] = useState<WalkInItem[]>([]);
	const [activeId, setActiveId] = useState<string | null>(null);
	const [expandedTileKey, setExpandedTileKey] = useState<string | null>(null);
	const [tileFilter, setTileFilter] = useState("");
	const [typingOpen, setTypingOpen] = useState(initialTyping);
	const [customName, setCustomName] = useState("");
	const [customPrice, setCustomPrice] = useState("");
	const [customerName, setCustomerName] = useState("");
	const [customerPhone, setCustomerPhone] = useState("");
	const [payMethod, setPayMethod] = useState<PaymentMethod | "unpaid">("cash");
	const [selectedKhata, setSelectedKhata] = useState<KhataAccount | null>(null);
	const [upiQrUrl, setUpiQrUrl] = useState("");
	const [err, setErr] = useState("");
	const lastDigitRef = useRef<{ ts: number; buf: string }>({ ts: 0, buf: "" });

	// Reset when opened
	useEffect(() => {
		if (!open) return;
		setItems([]);
		setTypingOpen(initialTyping);
		setActiveId(null);
		setExpandedTileKey(null);
		setTileFilter("");
		setCustomName("");
		setCustomPrice("");
		setCustomerName("");
		setCustomerPhone("");
		setPayMethod("cash");
		setSelectedKhata(null);
		setErr("");
	}, [open, initialTyping]);

	const tiles = useMemo<QuickTile[]>(() => {
		const base: QuickTile[] = [
			{
				key: "bw-print",
				serviceId: "bw-print",
				name: "B&W Print",
				unit: "page",
				price: Number(settings.bwRate) || 2,
			},
			{
				key: "colour-print",
				serviceId: "colour-print",
				name: "Colour Print",
				unit: "page",
				price: Number(settings.colourRate) || 10,
			},
		];
		const svcs = (settings.services ?? []).filter((s: ServiceDef) => s.enabled !== false);
		for (const s of svcs) {
			base.push({
				key: "svc-" + s.id,
				serviceId: s.id,
				name: s.name,
				unit: s.unit || "item",
				price: Number(s.price) || 0,
				variants: s.variants && s.variants.length > 0 ? s.variants : undefined,
			});
		}
		const q = tileFilter.trim().toLowerCase();
		return q ? base.filter((t) => t.name.toLowerCase().includes(q)) : base;
	}, [settings.bwRate, settings.colourRate, settings.services, tileFilter]);

	const total = useMemo(
		() => round2(items.reduce((acc, it) => acc + it.total, 0)),
		[items],
	);

	const addItem = useCallback((name: string, unitPrice: number) => {
		const cleanPrice = Math.max(0, round2(unitPrice));
		setErr("");
		setItems((prev) => {
			const existing = prev.find(
				(x) => !x.typingMode && x.name.toLowerCase() === name.toLowerCase() && x.unitPrice === cleanPrice,
			);
			if (existing) {
				setActiveId(existing.id);
				return prev.map((x) =>
					x.id === existing.id
						? { ...x, qty: x.qty + 1, total: round2((x.qty + 1) * x.unitPrice) }
						: x,
				);
			}
			const next: WalkInItem = {
				id: uid(),
				name,
				qty: 1,
				unitPrice: cleanPrice,
				total: cleanPrice,
			};
			setActiveId(next.id);
			return [...prev, next];
		});
	}, []);

	const updateQty = useCallback((id: string, qty: number) => {
		const clamped = Math.max(1, Math.min(9999, Math.floor(qty) || 1));
		setItems((prev) =>
			prev.map((x) =>
				x.id === id && x.typingMode !== "flat"
					? {
							...x,
							qty: clamped,
							total: round2(clamped * x.unitPrice),
							...(x.typingMode === "page" ? { typingPages: clamped } : {}),
						}
					: x,
			),
		);
	}, []);

	const updatePrice = useCallback((id: string, unitPrice: number) => {
		const clean = Math.max(0, round2(unitPrice));
		setItems((prev) =>
			prev.map((x) =>
				x.id === id ? { ...x, unitPrice: clean, total: round2(x.qty * clean) } : x,
			),
		);
	}, []);

	const removeItem = useCallback((id: string) => {
		setItems((prev) => prev.filter((x) => x.id !== id));
		setActiveId((cur) => (cur === id ? null : cur));
	}, []);

	const handleAddCustom = () => {
		const n = customName.trim();
		const p = Number(customPrice);
		if (!n) return;
		addItem(n, Number.isFinite(p) && p >= 0 ? p : 0);
		setCustomName("");
		setCustomPrice("");
	};

	// UPI QR generation when UPI is selected
	const collectReady = upiCounterReady(settings);
	const showMerchantQr = collectShowsMerchantQr(settings);
	const hasDynamicId = validUpiId(settings.upiId ?? "");
	const payUri =
		open && payMethod === "upi" && total > 0 && !showMerchantQr && hasDynamicId
			? upiPayUri({
					pa: settings.upiId ?? "",
					pn: settings.shopName,
					am: total,
					tn: "PrintHub Walk-in",
					tr: "WALKIN",
				})
			: null;

	useEffect(() => {
		if (!payUri) {
			setUpiQrUrl("");
			return;
		}
		let live = true;
		QRCode.toDataURL(payUri, { width: 180, margin: 1 })
			.then((u) => {
				if (live) setUpiQrUrl(u);
			})
			.catch(() => {
				if (live) setUpiQrUrl("");
			});
		return () => {
			live = false;
		};
	}, [payUri]);

	const handleSubmit = useCallback(
		(printAfterSave: boolean) => {
			if (items.length === 0) {
				setErr(t("walkin.errNoItems"));
				return;
			}
			if (total <= 0) {
				setErr(t("walkin.errZeroTotal"));
				return;
			}
			if (payMethod === "khata" && !selectedKhata) {
				setErr(t("walkin.errNoKhata"));
				return;
			}
			const cleanPhone = customerPhone.trim();
			if (cleanPhone && !normalizeIndianMobile(cleanPhone)) {
				setErr(t("walkin.errBadPhone"));
				return;
			}
			const saved = onSave({
				items,
				total,
				paymentMethod: payMethod,
				customerName: customerName.trim() || selectedKhata?.name || undefined,
				customerPhone: cleanPhone || selectedKhata?.phone || undefined,
				khataAccount: payMethod === "khata" ? selectedKhata ?? undefined : undefined,
				printAfterSave,
			});
			if (printAfterSave && saved) {
				printThermalReceipt(settings, saved);
			}
			onClose();
		},
		[
			items,
			total,
			payMethod,
			selectedKhata,
			customerName,
			customerPhone,
			onSave,
			onClose,
			settings,
		],
	);

	// Keyboard shortcuts: Ctrl/Cmd+Enter to save, 1-9 for qty on active item when not typing in input
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
				e.preventDefault();
				handleSubmit(false);
				return;
			}
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
			if ((e.target as HTMLElement | null)?.closest?.("#walkin-typing")) return;
			if (/^[1-9]$/.test(e.key) && items.length > 0) {
				const targetId = activeId ?? items[items.length - 1]?.id;
				if (!targetId) return;
				const now = Date.now();
				const buf =
					now - lastDigitRef.current.ts < 650
						? (lastDigitRef.current.buf + e.key).slice(0, 3)
						: e.key;
				lastDigitRef.current = { ts: now, buf };
				const n = Number(buf);
				if (n > 0) updateQty(targetId, n);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, items, activeId, handleSubmit, updateQty]);

	return (
		<Modal open={open} title={t("walkin.title")} onClose={onClose} wide>
			<div className="walkin-grid">
				{/* Left: Quick service tiles */}
				<div className="walkin-left">
					<div className="walkin-search">
						<Search size={14} className="muted" aria-hidden="true" />
						<input
							aria-label={t("walkin.filterServices")}
							placeholder={t("walkin.filterServices")}
							value={tileFilter}
							onChange={(e) => setTileFilter(e.target.value)}
						/>
					</div>

					<div className="walkin-tiles" role="list" aria-label={t("walkin.quickServices")}>
						{tiles.map((tile) => {
							const hasVars = Boolean(tile.variants && tile.variants.length > 0);
							const isOpen = expandedTileKey === tile.key;
							const minPrice = hasVars
								? Math.min(...tile.variants!.map((v) => v.price))
								: tile.price;
							const isTyping =
								tile.serviceId === "dtp" &&
								(settings.services ?? []).some((s) => s.id === "dtp" && !s.custom);
							return (
								<div key={tile.key} className="walkin-tile-wrap" role="listitem">
									<button
										type="button"
										className={"walkin-tile" + (isOpen || (isTyping && typingOpen) ? " on" : "")}
										onClick={() => {
											if (isTyping) {
												setTypingOpen(!typingOpen);
												setExpandedTileKey(!typingOpen && hasVars ? tile.key : null);
											} else if (hasVars) {
												setExpandedTileKey(isOpen ? null : tile.key);
											} else {
												addItem(tile.name, tile.price);
											}
										}}
									>
										<span className="walkin-tile-name">{tile.name}</span>
										<span className="walkin-tile-price">
											{isTyping && !hasVars
												? (() => {
														const cfg = getTypingConfig(settings.services);
														const r = cfg.defaultMode === "flat" ? cfg.flat ?? cfg.perPage : cfg.perPage ?? cfg.flat;
														return r === null ? t("typing.notSet") : fmtRs(r);
													})()
												: hasVars ? t("walkin.fromPrice", { price: fmtRs(minPrice) }) : fmtRs(tile.price)}
										</span>
									</button>
									{hasVars && isOpen && (
										<div className="walkin-variants">
											{tile.variants!.map((v) => (
												<button
													key={v.id}
													type="button"
													className="walkin-var-chip"
													onClick={() => {
														addItem(`${tile.name} · ${v.label}`, v.price);
														setExpandedTileKey(null);
													}}
												>
													{v.label} · {fmtRs(v.price)}
												</button>
											))}
										</div>
									)}
								</div>
							);
						})}
					</div>

					{(() => {
						const svc = (settings.services ?? []).find((s) => s.id === "dtp");
						const available = !svc || (!svc.custom && svc.enabled !== false);
						if (!available) return null;
						return (
							<>
								{!svc && (
									<button type="button" className="btn small secondary" onClick={() => setTypingOpen(!typingOpen)}>
										{t("typing.title")}
									</button>
								)}
								{typingOpen ? (
									<Suspense fallback={<div className="muted small">{t("common.loading")}</div>}>
										<TypingLinePanel
											settings={settings}
											onAdd={(item) => {
												setErr("");
												setItems((prev) => [...prev, item]);
												setActiveId(item.id);
											}}
										/>
									</Suspense>
								) : (
									<button
										type="button"
										className="btn small secondary tp-inline"
										title={t("templates.title")}
										onClick={() => void openWebsiteUrl(WEBSITE_URL + "/templates?shop=1")}
									>
										<FileText size={14} aria-hidden="true" />
										{t("templates.open")}
									</button>
								)}
							</>
						);
					})()}

					<div className="walkin-custom">
						<input
							aria-label="Custom item name"
							placeholder={t("walkin.customItem")}
							value={customName}
							onChange={(e) => setCustomName(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									handleAddCustom();
								}
							}}
						/>
						<input
							aria-label="Custom item price"
							type="number"
							min={0}
							step="1"
							placeholder="₹"
							className="walkin-custom-price"
							value={customPrice}
							onChange={(e) => setCustomPrice(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									handleAddCustom();
								}
							}}
						/>
						<button
							type="button"
							className="btn small secondary"
							disabled={!customName.trim()}
							onClick={handleAddCustom}
						>
							<Plus size={14} aria-hidden="true" />
							<span>{t("walkin.add")}</span>
						</button>
					</div>
				</div>

				{/* Right: Current bill */}
				<div className="walkin-right">
					<div className="walkin-items">
						{items.length === 0 ? (
							<div className="walkin-empty muted small">
								{t("walkin.emptyItems")}
							</div>
						) : (
							items.map((it) => (
								<div
									key={it.id}
									className={"walkin-item" + (activeId === it.id ? " active" : "")}
									onClick={() => setActiveId(it.id)}
								>
									<div className="walkin-item-main">
										<strong>{it.name}</strong>
										{it.typingMode === "flat" && (
											<div className="muted small">{t("typing.flatPages", { pages: it.typingPages ?? 1 })}</div>
										)}
										<div className="walkin-item-controls">
											{it.typingMode !== "flat" && <div className="walkin-stepper">
												<button
													type="button"
													aria-label={`Decrease ${it.name} quantity`}
													onClick={(e) => {
														e.stopPropagation();
														updateQty(it.id, it.qty - 1);
													}}
												>
													<Minus size={12} aria-hidden="true" />
												</button>
												<input
													aria-label={`${it.name} quantity`}
													type="number"
													min={1}
													max={9999}
													value={it.qty}
													onChange={(e) => updateQty(it.id, Number(e.target.value))}
												/>
												<button
													type="button"
													aria-label={`Increase ${it.name} quantity`}
													onClick={(e) => {
														e.stopPropagation();
														updateQty(it.id, it.qty + 1);
													}}
												>
													<Plus size={12} aria-hidden="true" />
												</button>
											</div>}
											<span className="muted small">× ₹</span>
											<input
												aria-label={`${it.name} unit price`}
												type="number"
												min={0}
												step="0.5"
												className="walkin-price-input"
												value={it.unitPrice}
												onChange={(e) => updatePrice(it.id, Number(e.target.value))}
											/>
										</div>
									</div>
									<div className="walkin-item-end">
										<strong>{fmtRs(it.total)}</strong>
										<button
											type="button"
											className="walkin-del"
											aria-label={`Remove ${it.name}`}
											onClick={(e) => {
												e.stopPropagation();
												removeItem(it.id);
											}}
										>
											<Trash2 size={14} aria-hidden="true" />
										</button>
									</div>
								</div>
							))
						)}
					</div>

					<div className="walkin-total-bar">
						<span>{t("walkin.total")}</span>
						<strong>{fmtRs(total)}</strong>
					</div>

					<div className="walkin-cust-row">
						<input
							aria-label={t("walkin.customerName")}
							placeholder={t("walkin.customerName")}
							value={customerName}
							onChange={(e) => setCustomerName(e.target.value)}
						/>
						<input
							aria-label={t("walkin.customerPhone")}
							placeholder={t("walkin.customerPhone")}
							value={customerPhone}
							onChange={(e) => setCustomerPhone(e.target.value)}
						/>
					</div>

					<div className="walkin-pay-section">
						<span className="small muted">{t("walkin.paymentMethod")}</span>
						<div className="walkin-pay-pills" role="group" aria-label="Payment method">
							<button
								type="button"
								className={"walkin-pay-pill" + (payMethod === "cash" ? " on" : "")}
								onClick={() => setPayMethod("cash")}
							>
								<IndianRupee size={14} aria-hidden="true" />
								<span>{t("common.cash")}</span>
							</button>
							<button
								type="button"
								className={"walkin-pay-pill" + (payMethod === "upi" ? " on" : "")}
								onClick={() => setPayMethod("upi")}
							>
								<Wallet size={14} aria-hidden="true" />
								<span>UPI</span>
							</button>
							<button
								type="button"
								className={"walkin-pay-pill" + (payMethod === "khata" ? " on" : "")}
								onClick={() => setPayMethod("khata")}
							>
								<Receipt size={14} aria-hidden="true" />
								<span>{t("common.khata")}</span>
							</button>
						</div>

						{payMethod === "upi" && (
							<div className="walkin-upi-box">
								{(showMerchantQr || hasDynamicId) && total > 0 ? (
									showMerchantQr ? (
										<div className="walkin-upi-inner">
											<img
												src={settings.upiQrImage}
												alt="Shop UPI QR"
												className="walkin-upi-qr"
											/>
											<div className="small muted">
												Merchant QR · Customer enters <strong>{fmtRs(total)}</strong>
											</div>
										</div>
									) : upiQrUrl ? (
										<div className="walkin-upi-inner">
											<img
												src={upiQrUrl}
												alt="UPI QR for walk-in bill"
												className="walkin-upi-qr"
											/>
											<div className="small muted">
												Scan to pay <strong>{fmtRs(total)}</strong>
												<div>{settings.upiId}</div>
											</div>
										</div>
									) : null
								) : (
									<div className="small muted">
										{settings.upiId
											? `UPI ID: ${settings.upiId}`
											: t("walkin.upiNotSet")}
									</div>
								)}
							</div>
						)}

						{payMethod === "khata" && (
							<div className="walkin-khata-box">
								{selectedKhata ? (
									<div className="spread">
										<span className="small">
											Charging to <strong>{selectedKhata.name}</strong>
											{selectedKhata.phone ? ` (${selectedKhata.phone})` : ""}
										</span>
										<button
											type="button"
											className="linkish small"
											onClick={() => setSelectedKhata(null)}
										>
											Change
										</button>
									</div>
								) : (
									<KhataPickerButton
										accounts={khataAccounts}
										entries={khataEntries}
										amount={total}
										token="Walk-in"
										variant="billing"
										onCharge={(accId) => {
											const acc = khataAccounts.find((a) => a.id === accId);
											if (acc) {
												setSelectedKhata(acc);
												if (!customerName && acc.name) setCustomerName(acc.name);
												if (!customerPhone && acc.phone) setCustomerPhone(acc.phone);
											}
										}}
										onQuickCreateAndCharge={(inp) => {
											const acc = onAddKhataAccount(inp);
											setSelectedKhata(acc);
											if (!customerName && acc.name) setCustomerName(acc.name);
											if (!customerPhone && acc.phone) setCustomerPhone(acc.phone);
										}}
									/>
								)}
							</div>
						)}
					</div>

					{err && <p className="walkin-err" role="alert">{err}</p>}

					<div className="walkin-actions">
						<button
							type="button"
							className="btn"
							disabled={items.length === 0 || total <= 0}
							onClick={() => handleSubmit(false)}
						>
							{t("walkin.saveBill")} ({fmtRs(total)})
						</button>
						<button
							type="button"
							className="btn secondary"
							disabled={items.length === 0 || total <= 0}
							onClick={() => handleSubmit(true)}
						>
							<Printer size={14} aria-hidden="true" />
							<span>{t("walkin.saveAndPrint")}</span>
						</button>
						<button type="button" className="btn secondary" onClick={onClose}>
							{t("common.cancel")}
						</button>
					</div>

					<p className="walkin-hints muted">
						{t("walkin.shortcutHint")}
					</p>
				</div>
			</div>
		</Modal>
	);
}

export default WalkInBillModal;
