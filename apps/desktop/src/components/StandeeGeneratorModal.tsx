import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { PDFDocument } from "pdf-lib";
import { Download, Printer } from "lucide-react";
import { Modal } from "./Modal";
import { bytesToDataUrl } from "../lib/pdfTools";
import type { Settings } from "../lib/types";
import { browserPrintPdf } from "./IdCardSheetTool";

/* ------------------------------------------------------------------ *
 * Printable Counter Standee Generator.
 * The poster is drawn once on a canvas in millimetre coordinates; the
 * on-screen preview and the exported PDF use the same drawing routine,
 * so the print matches the preview exactly. The QR is drawn module by
 * module (vector-sharp at any DPI).
 * ------------------------------------------------------------------ */

export type StandeeFormat = "a4" | "a5";
export type StandeeStyle = "blue" | "minimal";

const PAGE_MM: Record<StandeeFormat, { w: number; h: number }> = {
	a4: { w: 210, h: 297 },
	a5: { w: 148, h: 210 },
};
const MM_TO_PT = 72 / 25.4;
const EXPORT_DPI = 300;
const BLUE = "#2563eb";
const FONT = '"Outfit Variable", Outfit, Inter, system-ui, sans-serif';

export type StandeeContent = {
	shopName: string;
	logoDataUrl: string;
	qrUrl: string;
	services: string[];
	upiAvailable: boolean;
};

/** Top enabled services: pinned (★) first, then the rest in saved order. */
export function topStandeeServices(settings: Settings, max = 3): string[] {
	const enabled = (settings.services ?? []).filter((s) => s.enabled);
	const ordered = [
		...enabled.filter((s) => s.featured),
		...enabled.filter((s) => !s.featured),
	];
	return ordered.slice(0, max).map((s) => s.name.trim()).filter(Boolean);
}

export function standeeUpiAvailable(settings: Settings): boolean {
	return (
		Boolean(settings.upiCollectEnabled) &&
		Boolean(settings.upiId?.trim() || settings.upiQrImage)
	);
}

type DrawOpts = {
	format: StandeeFormat;
	style: StandeeStyle;
	showUpi: boolean;
	showServices: boolean;
	content: StandeeContent;
	logo: HTMLImageElement | null;
};

function roundRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
) {
	const rr = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + rr, y);
	ctx.arcTo(x + w, y, x + w, y + h, rr);
	ctx.arcTo(x + w, y + h, x, y + h, rr);
	ctx.arcTo(x, y + h, x, y, rr);
	ctx.arcTo(x, y, x + w, y, rr);
	ctx.closePath();
}

function fitText(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxW: number,
	size: number,
	weight: number,
	min = size * 0.55,
) {
	let s = size;
	ctx.font = `${weight} ${s}px ${FONT}`;
	while (ctx.measureText(text).width > maxW && s > min) {
		s -= 0.25;
		ctx.font = `${weight} ${s}px ${FONT}`;
	}
	return s;
}

function drawQr(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	size: number,
) {
	const qr = QRCode.create(text || "https://printhub.app", {
		errorCorrectionLevel: "M",
	});
	const n = qr.modules.size;
	const quiet = 2; // modules of white margin
	const m = size / (n + quiet * 2);
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(x, y, size, size);
	ctx.fillStyle = "#0b1220";
	for (let r = 0; r < n; r++)
		for (let c = 0; c < n; c++)
			if (qr.modules.get(r, c))
				ctx.fillRect(
					x + (c + quiet) * m,
					y + (r + quiet) * m,
					m + 0.02,
					m + 0.02,
				);
}

/** Official NPCI UPI mark: two forward-slanted solid wedges. */
function drawUpiMark(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
) {
	const k = size / 24;
	const poly = (pts: number[][], fill: string) => {
		ctx.beginPath();
		pts.forEach(([px, py], i) =>
			i ? ctx.lineTo(x + px * k, y + py * k) : ctx.moveTo(x + px * k, y + py * k),
		);
		ctx.closePath();
		ctx.fillStyle = fill;
		ctx.fill();
	};
	poly(
		[
			[13.6, 2.5],
			[21.2, 12],
			[9.2, 21.5],
		],
		"#097939",
	);
	poly(
		[
			[7.8, 2.5],
			[15.4, 12],
			[3.4, 21.5],
		],
		"#ED752E",
	);
}

function drawLogoOrInitials(
	ctx: CanvasRenderingContext2D,
	o: DrawOpts,
	cx: number,
	cy: number,
	size: number,
	onBlue: boolean,
) {
	const x = cx - size / 2;
	const y = cy - size / 2;
	ctx.save();
	roundRect(ctx, x, y, size, size, size * 0.22);
	ctx.clip();
	if (o.logo) {
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(x, y, size, size);
		const s = Math.max(size / o.logo.naturalWidth, size / o.logo.naturalHeight);
		const w = o.logo.naturalWidth * s;
		const h = o.logo.naturalHeight * s;
		ctx.drawImage(o.logo, cx - w / 2, cy - h / 2, w, h);
	} else {
		ctx.fillStyle = onBlue ? "#ffffff" : "#eaf1ff";
		ctx.fillRect(x, y, size, size);
		const initials =
			o.content.shopName
				.split(/\s+/)
				.filter(Boolean)
				.slice(0, 2)
				.map((w) => w[0]?.toUpperCase() ?? "")
				.join("") || "PS";
		ctx.fillStyle = BLUE;
		ctx.font = `700 ${size * 0.4}px ${FONT}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(initials, cx, cy + size * 0.02);
	}
	ctx.restore();
}

function drawPoster(
	canvas: HTMLCanvasElement,
	pxPerMm: number,
	o: DrawOpts,
) {
	const { w: W, h: H } = PAGE_MM[o.format];
	// Layout scale relative to A4.
	const k = W / 210;
	canvas.width = Math.round(W * pxPerMm);
	canvas.height = Math.round(H * pxPerMm);
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	ctx.setTransform(pxPerMm, 0, 0, pxPerMm, 0, 0);
	const blue = o.style === "blue";
	const shop = o.content.shopName.trim() || "Your print shop";

	// Background
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, W, H);

	let y: number;
	if (blue) {
		const bandH = 62 * k;
		ctx.fillStyle = BLUE;
		ctx.fillRect(0, 0, W, bandH);
		// soft decorative circles
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, W, bandH);
		ctx.clip();
		ctx.fillStyle = "rgba(255,255,255,0.08)";
		ctx.beginPath();
		ctx.arc(W - 8 * k, 4 * k, 34 * k, 0, Math.PI * 2);
		ctx.fill();
		ctx.beginPath();
		ctx.arc(6 * k, bandH - 2 * k, 22 * k, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
		const logo = 18 * k;
		drawLogoOrInitials(ctx, o, W / 2, 17 * k, logo, true);
		ctx.fillStyle = "#ffffff";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		fitText(ctx, shop, W - 30 * k, 11 * k, 800);
		ctx.fillText(shop, W / 2, 34.5 * k);
		ctx.fillStyle = "rgba(255,255,255,0.92)";
		const head = "Scan to Print — No WhatsApp Needed";
		fitText(ctx, head, W - 24 * k, 6.2 * k, 600);
		ctx.fillText(head, W / 2, 48.5 * k);
		y = bandH;
	} else {
		ctx.strokeStyle = BLUE;
		ctx.lineWidth = 1.6 * k;
		roundRect(ctx, 5 * k, 5 * k, W - 10 * k, H - 10 * k, 4 * k);
		ctx.stroke();
		const logo = 17 * k;
		drawLogoOrInitials(ctx, o, W / 2, 21 * k, logo, false);
		ctx.fillStyle = "#0f172a";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		fitText(ctx, shop, W - 30 * k, 10.5 * k, 800);
		ctx.fillText(shop, W / 2, 37.5 * k);
		ctx.fillStyle = BLUE;
		const head = "Scan to Print — No WhatsApp Needed";
		fitText(ctx, head, W - 24 * k, 6 * k, 700);
		ctx.fillText(head, W / 2, 48 * k);
		ctx.strokeStyle = "#dbe6fb";
		ctx.lineWidth = 0.4 * k;
		ctx.beginPath();
		ctx.moveTo(W / 2 - 30 * k, 54.5 * k);
		ctx.lineTo(W / 2 + 30 * k, 54.5 * k);
		ctx.stroke();
		y = 56 * k;
	}

	// QR card
	const services = o.showServices ? o.content.services.slice(0, 3) : [];
	const upi = o.showUpi && o.content.upiAvailable;
	const footerY = H - 12 * k;
	const bottomReserve =
		(services.length ? 22 * k : 0) + (upi ? 15 * k : 0) + 16 * k;
	const stepsH = 30 * k;
	const qrTop = y + 10 * k;
	const avail = footerY - bottomReserve - stepsH - qrTop;
	const qrSize = Math.max(60 * k, Math.min(104 * k, avail - 8 * k));
	const pad = 4 * k;
	const cardX = W / 2 - qrSize / 2 - pad;
	ctx.save();
	ctx.shadowColor = "rgba(15, 23, 42, 0.10)";
	ctx.shadowBlur = 4 * k * pxPerMm * 0.6;
	ctx.shadowOffsetY = 1 * k;
	roundRect(ctx, cardX, qrTop, qrSize + pad * 2, qrSize + pad * 2, 4 * k);
	ctx.fillStyle = "#ffffff";
	ctx.fill();
	ctx.restore();
	roundRect(ctx, cardX, qrTop, qrSize + pad * 2, qrSize + pad * 2, 4 * k);
	ctx.strokeStyle = "#e5ecf6";
	ctx.lineWidth = 0.5 * k;
	ctx.stroke();
	drawQr(ctx, o.content.qrUrl, W / 2 - qrSize / 2, qrTop + pad, qrSize);

	// Steps strip
	const stepsY = qrTop + qrSize + pad * 2 + 8 * k;
	const steps = ["Scan QR", "Upload PDF / Photo", "Print & Pay by UPI"];
	const stripX = 14 * k;
	const stripW = W - 28 * k;
	roundRect(ctx, stripX, stepsY, stripW, stepsH - 6 * k, 3.5 * k);
	ctx.fillStyle = blue ? "#f3f7ff" : "#f8fafc";
	ctx.fill();
	const colW = stripW / 3;
	steps.forEach((label, i) => {
		const cx = stripX + colW * i + colW / 2;
		const cy = stepsY + 8 * k;
		ctx.beginPath();
		ctx.arc(cx, cy, 4.2 * k, 0, Math.PI * 2);
		ctx.fillStyle = BLUE;
		ctx.fill();
		ctx.fillStyle = "#ffffff";
		ctx.font = `700 ${4.6 * k}px ${FONT}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(String(i + 1), cx, cy + 0.1 * k);
		ctx.fillStyle = "#0f172a";
		fitText(ctx, label, colW - 5 * k, 5 * k, 600);
		ctx.fillText(label, cx, stepsY + 17.5 * k);
		if (i < 2) {
			const ax = stripX + colW * (i + 1);
			ctx.strokeStyle = "#94a3b8";
			ctx.lineWidth = 0.5 * k;
			ctx.beginPath();
			ctx.moveTo(ax - 2 * k, cy - 1.6 * k);
			ctx.lineTo(ax, cy);
			ctx.lineTo(ax - 2 * k, cy + 1.6 * k);
			ctx.stroke();
		}
	});

	let by = stepsY + stepsH + 2 * k;

	// Services
	if (services.length) {
		ctx.fillStyle = "#64748b";
		ctx.font = `600 ${3.6 * k}px ${FONT}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("ALSO AT THIS SHOP", W / 2, by + 2 * k);
		const pillH = 9 * k;
		const gap = 3 * k;
		ctx.font = `600 ${4 * k}px ${FONT}`;
		const widths = services.map((s) => ctx.measureText(s).width + 9 * k);
		const total = widths.reduce((a, b) => a + b, 0) + gap * (services.length - 1);
		let px = W / 2 - total / 2;
		const py = by + 6 * k;
		services.forEach((s, i) => {
			roundRect(ctx, px, py, widths[i], pillH, pillH / 2);
			ctx.fillStyle = "#ffffff";
			ctx.fill();
			ctx.strokeStyle = "#cfdcf5";
			ctx.lineWidth = 0.4 * k;
			ctx.stroke();
			ctx.fillStyle = "#1e3a8a";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(s, px + widths[i] / 2, py + pillH / 2 + 0.1 * k);
			px += widths[i] + gap;
		});
		by = py + pillH + 5 * k;
	}

	// UPI pill
	if (upi) {
		const label = "UPI Accepted";
		ctx.font = `700 ${4.4 * k}px ${FONT}`;
		const tw = ctx.measureText(label).width;
		const mark = 6.5 * k;
		const pillW = tw + mark + 11 * k;
		const pillH = 10 * k;
		const px = W / 2 - pillW / 2;
		roundRect(ctx, px, by, pillW, pillH, pillH / 2);
		ctx.fillStyle = "#ffffff";
		ctx.fill();
		ctx.strokeStyle = "#d7e0ee";
		ctx.lineWidth = 0.4 * k;
		ctx.stroke();
		drawUpiMark(ctx, px + 4 * k, by + (pillH - mark) / 2, mark);
		ctx.fillStyle = "#0f172a";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(label, px + 4 * k + mark + 3 * k, by + pillH / 2 + 0.1 * k);
	}

	// Footer
	ctx.textBaseline = "middle";
	ctx.font = `500 ${3.8 * k}px ${FONT}`;
	const a = "Powered by ";
	ctx.font = `700 ${3.8 * k}px ${FONT}`;
	const bW = ctx.measureText("PrintHub").width;
	ctx.font = `500 ${3.8 * k}px ${FONT}`;
	const aW = ctx.measureText(a).width;
	const fx = W / 2 - (aW + bW) / 2;
	ctx.textAlign = "left";
	ctx.fillStyle = "#64748b";
	ctx.fillText(a, fx, footerY);
	ctx.font = `700 ${3.8 * k}px ${FONT}`;
	ctx.fillStyle = BLUE;
	ctx.fillText("PrintHub", fx + aW, footerY);
}

async function posterPdf(o: DrawOpts): Promise<Uint8Array> {
	const canvas = document.createElement("canvas");
	drawPoster(canvas, EXPORT_DPI / 25.4, o);
	const blob = await new Promise<Blob | null>((res) =>
		canvas.toBlob(res, "image/png"),
	);
	if (!blob) throw new Error("Could not render the standee.");
	const png = new Uint8Array(await blob.arrayBuffer());
	const { w, h } = PAGE_MM[o.format];
	const doc = await PDFDocument.create();
	const img = await doc.embedPng(png);
	const page = doc.addPage([w * MM_TO_PT, h * MM_TO_PT]);
	page.drawImage(img, { x: 0, y: 0, width: w * MM_TO_PT, height: h * MM_TO_PT });
	doc.setTitle(`${o.content.shopName || "Shop"} — counter standee`);
	doc.setCreator("PrintHub");
	return doc.save();
}

function loadLogo(url: string): Promise<HTMLImageElement | null> {
	if (!url) return Promise.resolve(null);
	return new Promise((resolve) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = url;
	});
}

export type StandeeGeneratorModalProps = {
	open: boolean;
	onClose: () => void;
	settings: Settings;
	/** Live Cloud Bridge customer URL when the Customer QR is running. */
	liveQrUrl?: string;
	/** Fallback permanent URL (`<API>/b/{slug}`) when known. */
	fallbackQrUrl?: string;
	onSavePdf: (dataUrl: string, name: string) => Promise<void> | void;
	fail: (e: unknown) => void;
};

export function StandeeGeneratorModal({
	open,
	onClose,
	settings,
	liveQrUrl,
	fallbackQrUrl,
	onSavePdf,
	fail,
}: StandeeGeneratorModalProps) {
	const [format, setFormat] = useState<StandeeFormat>("a4");
	const [style, setStyle] = useState<StandeeStyle>("blue");
	const [showUpi, setShowUpi] = useState(true);
	const [showServices, setShowServices] = useState(true);
	const [logo, setLogo] = useState<HTMLImageElement | null>(null);
	const [busy, setBusy] = useState(false);
	const canvasRef = useRef<HTMLCanvasElement>(null);

	const qrUrl = liveQrUrl || fallbackQrUrl || "https://printhub.app";
	const isPreviewQr = !liveQrUrl && !fallbackQrUrl;
	const upiAvailable = standeeUpiAvailable(settings);
	const services = useMemo(() => topStandeeServices(settings), [settings]);

	useEffect(() => {
		if (!open) return;
		let active = true;
		void loadLogo(settings.shopLogoDataUrl).then((img) => {
			if (active) setLogo(img);
		});
		return () => {
			active = false;
		};
	}, [open, settings.shopLogoDataUrl]);

	const opts = useMemo<DrawOpts>(
		() => ({
			format,
			style,
			showUpi,
			showServices,
			logo,
			content: {
				shopName: settings.shopName,
				logoDataUrl: settings.shopLogoDataUrl,
				qrUrl,
				services,
				upiAvailable,
			},
		}),
		[format, style, showUpi, showServices, logo, settings.shopName, settings.shopLogoDataUrl, qrUrl, services, upiAvailable],
	);

	useEffect(() => {
		if (!open) return;
		const canvas = canvasRef.current;
		if (!canvas) return;
		let cancelled = false;
		const draw = () => {
			if (cancelled || !canvasRef.current) return;
			const cssW = canvasRef.current.clientWidth || 300;
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			drawPoster(canvasRef.current, (cssW * dpr) / PAGE_MM[format].w, opts);
		};
		void document.fonts?.ready.then(draw);
		draw();
		const ro = new ResizeObserver(draw);
		ro.observe(canvas);
		return () => {
			cancelled = true;
			ro.disconnect();
		};
	}, [open, opts, format]);

	const fileName = `${(settings.shopName.trim() || "shop").replace(/[^\w-]+/g, "-").toLowerCase()}-standee-${format}.pdf`;

	const run = async (fn: (b: Uint8Array) => Promise<void> | void) => {
		setBusy(true);
		try {
			await document.fonts?.ready;
			await fn(await posterPdf(opts));
		} catch (e) {
			fail(e);
		} finally {
			setBusy(false);
		}
	};

	return (
		<Modal
			open={open}
			wide
			title="Print Standee Poster"
			onClose={onClose}
			footer={
				<>
					<button type="button" className="btn secondary" onClick={onClose}>
						Close
					</button>
					<button
						type="button"
						className="btn secondary"
						disabled={busy}
						onClick={() => void run((b) => browserPrintPdf(b))}
					>
						<Printer size={16} aria-hidden /> Print Standee
					</button>
					<button
						type="button"
						className="btn"
						disabled={busy}
						onClick={() =>
							void run((b) => onSavePdf(bytesToDataUrl(b), fileName))
						}
					>
						<Download size={16} aria-hidden /> Save PDF
					</button>
				</>
			}
		>
			<div className="stn-layout">
				<div className="stn-controls">
					<div className="idc-control">
						<span className="idc-control-label">Format</span>
						<div className="seg idc-seg" role="group" aria-label="Format">
							{(
								[
									["a4", "A4 Poster"],
									["a5", "A5 Counter Standee"],
								] as [StandeeFormat, string][]
							).map(([v, label]) => (
								<button
									key={v}
									type="button"
									className={"stn-format-btn" + (format === v ? " on" : "")}
									aria-pressed={format === v}
									onClick={() => setFormat(v)}
								>
									<span>{label}</span>
									<span className="stn-format-dim">
										{v === "a4" ? "210 × 297 mm" : "148 × 210 mm"}
									</span>
								</button>
							))}
						</div>
					</div>
					<div className="idc-control">
						<span className="idc-control-label">Style</span>
						<div className="seg idc-seg" role="group" aria-label="Style">
							{(
								[
									["blue", "PrintHub Blue"],
									["minimal", "Minimal White"],
								] as [StandeeStyle, string][]
							).map(([v, label]) => (
								<button
									key={v}
									type="button"
									className={style === v ? "on" : ""}
									aria-pressed={style === v}
									onClick={() => setStyle(v)}
								>
									{label}
								</button>
							))}
						</div>
					</div>

					<div className="stn-includes">
						<span className="idc-control-label">Include on poster</span>
						<label className="idc-toggle">
							<input
								type="checkbox"
								checked={showServices && services.length > 0}
								disabled={!services.length}
								onChange={(e) => setShowServices(e.target.checked)}
							/>
							<span>
								<strong>Top services</strong>
								<span className="idc-toggle-hint">
									{services.length
										? services.join(" · ")
										: "No enabled services yet"}
								</span>
							</span>
						</label>
						<label className="idc-toggle">
							<input
								type="checkbox"
								checked={showUpi && upiAvailable}
								disabled={!upiAvailable}
								onChange={(e) => setShowUpi(e.target.checked)}
							/>
							<span>
								<strong>UPI Accepted badge</strong>
								<span className="idc-toggle-hint">
									{upiAvailable
										? "Shown with the official UPI mark"
										: "Turn on UPI collection in Billing to show this"}
								</span>
							</span>
						</label>
					</div>

					<div className="stn-link">
						<span className="idc-control-label">QR opens</span>
						<code className="stn-url">{qrUrl}</code>
						{isPreviewQr && (
							<p className="small muted">
								Preview QR — turn on Customer QR in the desktop app to print
								your permanent shop link.
							</p>
						)}
					</div>
				</div>
				<div className="stn-preview">
					<div className="idc-preview-head">
						<span className="idc-preview-title">Live preview</span>
						<span className="idc-preview-meta">
							{format === "a4" ? "A4 · 210 × 297 mm" : "A5 · 148 × 210 mm"}
						</span>
					</div>
					<div className="stn-stage">
						<canvas
							ref={canvasRef}
							className={`stn-canvas ${format}`}
							role="img"
							aria-label="Counter standee preview"
						/>
					</div>
				</div>
			</div>
		</Modal>
	);
}

export default StandeeGeneratorModal;
