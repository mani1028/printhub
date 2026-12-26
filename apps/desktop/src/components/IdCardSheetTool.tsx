import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
	ArrowLeftRight,
	CreditCard,
	Download,
	Printer,
	RotateCw,
	Trash2,
	Upload,
	ListPlus,
} from "lucide-react";
import { bytesToDataUrl } from "../lib/pdfTools";

/* ------------------------------------------------------------------ *
 * 1-Tap Aadhaar / PAN / ID Card 2-in-1 sheet.
 * Places front + back of an ID card at exact ISO CR80 size
 * (85.6 × 53.98 mm) on one A4 sheet. Preview and PDF share the same
 * millimetre layout so what the shopkeeper sees is what prints.
 * ------------------------------------------------------------------ */

export const CR80_W_MM = 85.6;
export const CR80_H_MM = 53.98;
const A4_W_MM = 210;
const A4_H_MM = 297;
const MM_TO_PT = 72 / 25.4;
/** Gap between front and back of the same pair. */
const INNER_GAP_MM = 8;
/** Gap between different pairs. */
const PAIR_GAP_MM = 14;
const EXPORT_DPI = 300;

export type IdLayout = "side" | "stacked";
export type IdCopies = 1 | 2 | 4;
export type IdFit = "cover" | "contain";

type Rect = { x: number; y: number; w: number; h: number };
export type CardSlot = Rect & { side: "front" | "back" };

/** Card rectangles (mm, origin top-left of A4) for each pair. */
export function idSheetSlots(
	layout: IdLayout,
	copies: IdCopies,
): CardSlot[] {
	const pairW =
		layout === "side" ? CR80_W_MM * 2 + INNER_GAP_MM : CR80_W_MM;
	const pairH =
		layout === "side" ? CR80_H_MM : CR80_H_MM * 2 + INNER_GAP_MM;
	// Side-by-side pairs are wide → stack pairs vertically.
	// Stacked pairs are narrow → place pairs in columns.
	let cols = 1;
	let rows = 1;
	if (layout === "side") rows = copies;
	else if (copies === 2) cols = 2;
	else if (copies === 4) {
		cols = 2;
		rows = 2;
	}
	const gridW = cols * pairW + (cols - 1) * PAIR_GAP_MM;
	const gridH = rows * pairH + (rows - 1) * PAIR_GAP_MM;
	const ox = (A4_W_MM - gridW) / 2;
	const oy = (A4_H_MM - gridH) / 2;
	const out: CardSlot[] = [];
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++) {
			const px = ox + c * (pairW + PAIR_GAP_MM);
			const py = oy + r * (pairH + PAIR_GAP_MM);
			if (layout === "side") {
				out.push({ x: px, y: py, w: CR80_W_MM, h: CR80_H_MM, side: "front" });
				out.push({
					x: px + CR80_W_MM + INNER_GAP_MM,
					y: py,
					w: CR80_W_MM,
					h: CR80_H_MM,
					side: "back",
				});
			} else {
				out.push({ x: px, y: py, w: CR80_W_MM, h: CR80_H_MM, side: "front" });
				out.push({
					x: px,
					y: py + CR80_H_MM + INNER_GAP_MM,
					w: CR80_W_MM,
					h: CR80_H_MM,
					side: "back",
				});
			}
		}
	return out;
}

type SideImage = {
	/** Upright source bitmap. */
	bitmap: HTMLCanvasElement;
	name: string;
	rotation: 0 | 90 | 180 | 270;
	note?: string;
};

const loadImageEl = (url: string) =>
	new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error("This image could not be read."));
		img.src = url;
	});

const MAX_SOURCE_PX = 2400;

async function fileToBitmap(
	file: File,
): Promise<{ bitmap: HTMLCanvasElement; note?: string }> {
	const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
	const isImage =
		/^image\/(png|jpe?g|webp)$/i.test(file.type) ||
		/\.(png|jpe?g|webp)$/i.test(file.name);
	if (!isPdf && !isImage)
		throw new Error(`"${file.name}" is not supported. Use JPG, PNG, WebP, or a PDF.`);
	if (isPdf) {
		const { getDocument } = await import("../lib/pdfRenderer");
		const data = new Uint8Array(await file.arrayBuffer());
		const task = getDocument({ data });
		try {
			const doc = await task.promise;
			const page = await doc.getPage(1);
			const base = page.getViewport({ scale: 1 });
			// ~600 DPI across a card width keeps text crisp when printed.
			const scale = Math.min(8, 2000 / Math.max(base.width, base.height));
			const vp = page.getViewport({ scale: Math.max(scale, 1) });
			const canvas = document.createElement("canvas");
			canvas.width = Math.ceil(vp.width);
			canvas.height = Math.ceil(vp.height);
			const ctx = canvas.getContext("2d");
			if (!ctx) throw new Error("Canvas is not available.");
			ctx.fillStyle = "#ffffff";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
			return {
				bitmap: canvas,
				note:
					doc.numPages > 1
						? "Only the first page of this PDF is used."
						: undefined,
			};
		} catch (e) {
			if (e instanceof Error && /supported|Canvas/.test(e.message)) throw e;
			throw new Error("This PDF is corrupted or password-protected.");
		} finally {
			void task.destroy().catch(() => {});
		}
	}
	const url = URL.createObjectURL(file);
	try {
		const img = await loadImageEl(url);
		const s = Math.min(
			1,
			MAX_SOURCE_PX / Math.max(img.naturalWidth, img.naturalHeight),
		);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
		canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("Canvas is not available.");
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
		return { bitmap: canvas };
	} finally {
		URL.revokeObjectURL(url);
	}
}

function drawSide(
	ctx: CanvasRenderingContext2D,
	img: SideImage,
	r: Rect,
	fit: IdFit,
) {
	const rot = img.rotation;
	const sideways = rot % 180 !== 0;
	const iw = sideways ? img.bitmap.height : img.bitmap.width;
	const ih = sideways ? img.bitmap.width : img.bitmap.height;
	const scale =
		fit === "cover"
			? Math.max(r.w / iw, r.h / ih)
			: Math.min(r.w / iw, r.h / ih);
	ctx.save();
	ctx.beginPath();
	ctx.rect(r.x, r.y, r.w, r.h);
	ctx.clip();
	if (fit === "contain") {
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(r.x, r.y, r.w, r.h);
	}
	ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
	ctx.rotate((rot * Math.PI) / 180);
	const dw = img.bitmap.width * scale;
	const dh = img.bitmap.height * scale;
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(img.bitmap, -dw / 2, -dh / 2, dw, dh);
	ctx.restore();
}

type SheetOpts = {
	layout: IdLayout;
	copies: IdCopies;
	guides: boolean;
	fit: IdFit;
	front: SideImage | null;
	back: SideImage | null;
};

/** Draws the A4 sheet; `pxPerMm` sets the resolution. */
function drawSheet(
	canvas: HTMLCanvasElement,
	pxPerMm: number,
	o: SheetOpts,
	placeholders: boolean,
) {
	canvas.width = Math.round(A4_W_MM * pxPerMm);
	canvas.height = Math.round(A4_H_MM * pxPerMm);
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	ctx.setTransform(pxPerMm, 0, 0, pxPerMm, 0, 0);
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, A4_W_MM, A4_H_MM);
	for (const slot of idSheetSlots(o.layout, o.copies)) {
		const img = slot.side === "front" ? o.front : o.back;
		if (img) drawSide(ctx, img, slot, o.fit);
		else if (placeholders) {
			ctx.fillStyle = "#f6f8fb";
			ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
			ctx.fillStyle = "#94a3b8";
			ctx.font = "500 4px Inter, system-ui, sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(
				slot.side === "front" ? "Front of card" : "Back of card",
				slot.x + slot.w / 2,
				slot.y + slot.h / 2,
			);
		}
		if (o.guides || (!img && placeholders)) {
			ctx.save();
			ctx.strokeStyle = img ? "#b8c2cf" : "#cbd5e1";
			ctx.lineWidth = 0.25;
			ctx.setLineDash([1.6, 1.2]);
			ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
			ctx.restore();
		}
	}
}

async function sheetToPdf(o: SheetOpts): Promise<Uint8Array> {
	const canvas = document.createElement("canvas");
	drawSheet(canvas, EXPORT_DPI / 25.4, o, false);
	const blob = await new Promise<Blob | null>((res) =>
		canvas.toBlob(res, "image/png"),
	);
	if (!blob) throw new Error("Could not render the ID card sheet.");
	const png = new Uint8Array(await blob.arrayBuffer());
	const doc = await PDFDocument.create();
	const img = await doc.embedPng(png);
	const page = doc.addPage([A4_W_MM * MM_TO_PT, A4_H_MM * MM_TO_PT]);
	page.drawImage(img, {
		x: 0,
		y: 0,
		width: A4_W_MM * MM_TO_PT,
		height: A4_H_MM * MM_TO_PT,
	});
	doc.setTitle("ID card sheet (A4)");
	doc.setCreator("PrintHub");
	return doc.save();
}

/** Opens the browser print dialog for a PDF (preview / browser mode). */
export function browserPrintPdf(bytes: Uint8Array) {
	const url = URL.createObjectURL(
		new Blob([bytes as BlobPart], { type: "application/pdf" }),
	);
	const frame = document.createElement("iframe");
	frame.setAttribute("aria-hidden", "true");
	frame.style.cssText =
		"position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
	frame.src = url;
	frame.onload = () => {
		try {
			frame.contentWindow?.focus();
			frame.contentWindow?.print();
		} catch {
			window.open(url, "_blank");
		}
		window.setTimeout(() => {
			frame.remove();
			URL.revokeObjectURL(url);
		}, 60_000);
	};
	document.body.appendChild(frame);
}

export type IdCardSheetToolProps = {
	/** Save the generated PDF (native save dialog in the desktop app). */
	onSavePdf: (dataUrl: string, name: string) => Promise<void> | void;
	/** Add the generated PDF to Print requests as a new waiting job. */
	onAddToQueue: (bytes: Uint8Array, name: string) => Promise<void>;
	/** Desktop app: add to queue and open the existing print dialog. */
	onPrintInApp?: (bytes: Uint8Array, name: string) => Promise<void>;
	inDesktopApp: boolean;
	fail: (e: unknown) => void;
};

function SideSlot({
	label,
	side,
	disabled,
	onPick,
	onRotate,
	onClear,
}: {
	label: string;
	side: SideImage | null;
	disabled: boolean;
	onPick: (file: File) => void;
	onRotate: () => void;
	onClear: () => void;
}) {
	const input = useRef<HTMLInputElement>(null);
	const [drag, setDrag] = useState(false);
	return (
		<div className="idc-slot-wrap">
			<div className="idc-slot-head">
				<span className="idc-slot-label">{label}</span>
				{side && (
					<span className="idc-slot-actions">
						<button
							type="button"
							className="idc-icon-btn"
							title="Rotate 90°"
							aria-label={`Rotate ${label} 90 degrees`}
							disabled={disabled}
							onClick={onRotate}
						>
							<RotateCw size={15} aria-hidden />
						</button>
						<button
							type="button"
							className="idc-icon-btn danger"
							title="Remove"
							aria-label={`Remove ${label}`}
							disabled={disabled}
							onClick={onClear}
						>
							<Trash2 size={15} aria-hidden />
						</button>
					</span>
				)}
			</div>
			<button
				type="button"
				className={
					"idc-slot" + (side ? " filled" : "") + (drag ? " drag" : "")
				}
				disabled={disabled}
				aria-label={side ? `Replace ${label}` : `Upload ${label}`}
				onClick={() => input.current?.click()}
				onDragOver={(e) => {
					e.preventDefault();
					setDrag(true);
				}}
				onDragLeave={() => setDrag(false)}
				onDrop={(e) => {
					e.preventDefault();
					setDrag(false);
					const f = e.dataTransfer.files?.[0];
					if (f) onPick(f);
				}}
			>
				{side ? (
					<img
						className="idc-thumb"
						src={side.bitmap.toDataURL("image/png")}
						alt={`${label} preview`}
						style={{ transform: `rotate(${side.rotation}deg)` }}
					/>
				) : (
					<span className="idc-slot-empty">
						<Upload size={22} aria-hidden />
						<span className="idc-slot-empty-title">Drop or click to upload</span>
						<span className="idc-slot-empty-hint">JPG, PNG, WebP or PDF</span>
					</span>
				)}
			</button>
			{side && (
				<p className="idc-slot-name" title={side.name}>
					{side.name}
					{side.note ? ` · ${side.note}` : ""}
				</p>
			)}
			<input
				ref={input}
				type="file"
				hidden
				accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
				onChange={(e) => {
					const f = e.currentTarget.files?.[0];
					e.currentTarget.value = "";
					if (f) onPick(f);
				}}
			/>
		</div>
	);
}

function Seg<T extends string | number>({
	label,
	value,
	options,
	onChange,
	disabled,
}: {
	label: string;
	value: T;
	options: { value: T; label: string }[];
	onChange: (v: T) => void;
	disabled?: boolean;
}) {
	return (
		<div className="idc-control">
			<span className="idc-control-label">{label}</span>
			<div className="seg idc-seg" role="group" aria-label={label}>
				{options.map((o) => (
					<button
						key={String(o.value)}
						type="button"
						className={o.value === value ? "on" : ""}
						aria-pressed={o.value === value}
						disabled={disabled}
						onClick={() => onChange(o.value)}
					>
						{o.label}
					</button>
				))}
			</div>
		</div>
	);
}

export function IdCardSheetTool({
	onSavePdf,
	onAddToQueue,
	onPrintInApp,
	inDesktopApp,
	fail,
}: IdCardSheetToolProps) {
	const [front, setFront] = useState<SideImage | null>(null);
	const [back, setBack] = useState<SideImage | null>(null);
	const [layout, setLayout] = useState<IdLayout>("side");
	const [copies, setCopies] = useState<IdCopies>(1);
	const [guides, setGuides] = useState(true);
	const [fit, setFit] = useState<IdFit>("cover");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const previewRef = useRef<HTMLCanvasElement>(null);

	const pick = (which: "front" | "back") => async (file: File) => {
		setError("");
		try {
			const { bitmap, note } = await fileToBitmap(file);
			const next: SideImage = { bitmap, name: file.name, rotation: 0, note };
			if (which === "front") setFront(next);
			else setBack(next);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not read this file.");
		}
	};
	const rotate = (which: "front" | "back") => () => {
		const upd = (s: SideImage | null) =>
			s
				? { ...s, rotation: ((s.rotation + 90) % 360) as SideImage["rotation"] }
				: s;
		if (which === "front") setFront(upd);
		else setBack(upd);
	};

	const opts = useMemo<SheetOpts>(
		() => ({ layout, copies, guides, fit, front, back }),
		[layout, copies, guides, fit, front, back],
	);

	useEffect(() => {
		const canvas = previewRef.current;
		if (!canvas) return;
		const draw = () => {
			const cssW = canvas.clientWidth || 320;
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			drawSheet(canvas, (cssW * dpr) / A4_W_MM, opts, true);
		};
		draw();
		const ro = new ResizeObserver(draw);
		ro.observe(canvas);
		return () => ro.disconnect();
	}, [opts]);

	const ready = Boolean(front || back);
	const fileName = "id-card-sheet-a4.pdf";

	const run = useCallback(
		async (fn: (bytes: Uint8Array) => Promise<void> | void) => {
			if (!front && !back) return;
			setBusy(true);
			setError("");
			try {
				await fn(await sheetToPdf(opts));
			} catch (e) {
				fail(e);
			} finally {
				setBusy(false);
			}
		},
		[front, back, opts, fail],
	);

	return (
		<section className="idc-tool" aria-label="ID Card 2-in-1 sheet">
			<div className="idc-controls card">
				<div className="idc-controls-scroll">
				<div className="idc-title-row">
					<span className="idc-title-icon" aria-hidden>
						<CreditCard size={18} />
					</span>
					<div>
						<h2 className="idc-title">ID Card 2-in-1</h2>
						<p className="idc-sub">
							Front + back at real card size (85.6 × 53.98 mm) on A4.
						</p>
					</div>
				</div>

				<div className="idc-slots">
					<SideSlot
						label="Front of card"
						side={front}
						disabled={busy}
						onPick={(f) => void pick("front")(f)}
						onRotate={rotate("front")}
						onClear={() => setFront(null)}
					/>
					<SideSlot
						label="Back of card"
						side={back}
						disabled={busy}
						onPick={(f) => void pick("back")(f)}
						onRotate={rotate("back")}
						onClear={() => setBack(null)}
					/>
				</div>
				<div className="idc-swap-row">
					<button
						type="button"
						className="btn secondary small"
						disabled={busy || (!front && !back)}
						onClick={() => {
							setFront(back);
							setBack(front);
						}}
					>
						<ArrowLeftRight size={15} aria-hidden /> Swap front / back
					</button>
				</div>
				{error && (
					<p className="idc-error" role="alert">
						{error}
					</p>
				)}

				<Seg
					label="Layout"
					value={layout}
					disabled={busy}
					onChange={setLayout}
					options={[
						{ value: "side", label: "Side-by-side" },
						{ value: "stacked", label: "Stacked" },
					]}
				/>
				<Seg
					label="Copies on A4"
					value={copies}
					disabled={busy}
					onChange={setCopies}
					options={[
						{ value: 1, label: "1 pair" },
						{ value: 2, label: "2 pairs" },
						{ value: 4, label: "4 pairs" },
					]}
				/>
				<Seg
					label="Fit mode"
					value={fit}
					disabled={busy}
					onChange={setFit}
					options={[
						{ value: "cover", label: "Fill card (cover)" },
						{ value: "contain", label: "Fit inside (contain)" },
					]}
				/>
				<label className="idc-toggle">
					<input
						type="checkbox"
						checked={guides}
						disabled={busy}
						onChange={(e) => setGuides(e.target.checked)}
					/>
					<span>
						<strong>Light crop marks</strong>
						<span className="idc-toggle-hint">
							Subtle dashed cut border around each card
						</span>
					</span>
				</label>

				</div>
				<div className="idc-actions">
					<button
						type="button"
						className="btn"
						disabled={!ready || busy}
						onClick={() =>
							void run((b) => onSavePdf(bytesToDataUrl(b), fileName))
						}
					>
						<Download size={16} aria-hidden /> Save A4 PDF
					</button>
					<button
						type="button"
						className="btn secondary"
						disabled={!ready || busy}
						onClick={() => void run((b) => onAddToQueue(b, fileName))}
					>
						<ListPlus size={16} aria-hidden /> Add to print queue
					</button>
					<button
						type="button"
						className="btn secondary"
						disabled={!ready || busy}
						onClick={() =>
							void run((b) =>
								inDesktopApp && onPrintInApp
									? onPrintInApp(b, fileName)
									: browserPrintPdf(b),
							)
						}
					>
						<Printer size={16} aria-hidden /> Print
					</button>
				</div>
				{!ready && (
					<p className="small muted idc-hint">
						Upload the front or back of the card to start.
					</p>
				)}
			</div>

			<div className="idc-preview card">
				<div className="idc-preview-head">
					<span className="idc-preview-title">Live A4 preview</span>
					<span className="idc-preview-meta">
						A4 · 210 × 297 mm · {copies} {copies === 1 ? "pair" : "pairs"} ·{" "}
						{layout === "side" ? "Side-by-side" : "Stacked"}
					</span>
				</div>
				<div className="idc-sheet-stage">
					<canvas
						ref={previewRef}
						className="idc-sheet"
						role="img"
						aria-label="A4 sheet preview with ID card front and back"
					/>
				</div>
			</div>
		</section>
	);
}

export default IdCardSheetTool;
