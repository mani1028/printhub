import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument, rgb } from "pdf-lib";
import {
	ArrowDown,
	ArrowUp,
	Download,
	FileText,
	Image as ImageIcon,
	Layers,
	ListPlus,
	Plus,
	Printer,
	Trash2,
	Upload,
} from "lucide-react";
import { bytesToDataUrl } from "../lib/pdfTools";
import { browserPrintPdf } from "./IdCardSheetTool";

/* ------------------------------------------------------------------ *
 * Multi-File Merge & 2-Up / 4-Up Student Mode.
 * Combines multiple PDFs and images into one print job, tiling 1, 2,
 * or 4 pages per A4 sheet while keeping PDF content 100% crisp vector
 * via pdf-lib embedPage().
 * ------------------------------------------------------------------ */

export const A4_PORTRAIT_W_PT = 595.28;
export const A4_PORTRAIT_H_PT = 841.89;
const OUTER_MARGIN_PT = 18;
const GUTTER_PT = 12;

export type NUpMode = 1 | 2 | 4;
export type SheetOrientationChoice = "auto" | "portrait" | "landscape";
export type ResolvedOrientation = "portrait" | "landscape";

type QueueItem =
	| {
			id: string;
			kind: "pdf";
			name: string;
			bytes: Uint8Array;
			pageCount: number;
			firstAspect: number;
	  }
	| {
			id: string;
			kind: "image";
			name: string;
			mime: string;
			bytes: Uint8Array;
			pageCount: 1;
			width: number;
			height: number;
			thumb: HTMLImageElement;
	  };

type FlatSlot =
	| {
			kind: "pdf";
			fileName: string;
			pageNumber: number;
			totalInFile: number;
			aspect: number;
	  }
	| {
			kind: "image";
			fileName: string;
			thumb: HTMLImageElement;
			aspect: number;
	  };

export function resolveOrientation(
	choice: SheetOrientationChoice,
	nUp: NUpMode,
): ResolvedOrientation {
	if (choice === "portrait" || choice === "landscape") return choice;
	return nUp === 2 ? "landscape" : "portrait";
}

export function gridForNUp(
	nUp: NUpMode,
	orientation: ResolvedOrientation,
): { cols: number; rows: number } {
	if (nUp === 1) return { cols: 1, rows: 1 };
	if (nUp === 2) return orientation === "landscape" ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
	return { cols: 2, rows: 2 };
}

const loadImageFromBytes = (bytes: Uint8Array, mime: string) =>
	new Promise<HTMLImageElement>((resolve, reject) => {
		const blob = new Blob([bytes as BlobPart], { type: mime || "image/png" });
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error("Could not decode image file."));
		};
		img.src = url;
	});

async function imageToPngBytes(img: HTMLImageElement): Promise<Uint8Array> {
	const w = img.naturalWidth || img.width;
	const h = img.naturalHeight || img.height;
	const c = document.createElement("canvas");
	c.width = w;
	c.height = h;
	const ctx = c.getContext("2d")!;
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, w, h);
	ctx.drawImage(img, 0, 0, w, h);
	const blob = await new Promise<Blob>((resolve, reject) =>
		c.toBlob(
			(b) => (b ? resolve(b) : reject(new Error("Could not convert image to PNG."))),
			"image/png",
		),
	);
	return new Uint8Array(await blob.arrayBuffer());
}

async function parseUploadedFile(file: File): Promise<QueueItem> {
	const lower = file.name.toLowerCase();
	const bytes = new Uint8Array(await file.arrayBuffer());
	const id = `mn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

	if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
		const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
		const pageCount = doc.getPageCount();
		if (pageCount < 1) throw new Error(`${file.name} has no pages.`);
		const p0 = doc.getPage(0).getSize();
		const firstAspect = p0.height > 0 ? p0.width / p0.height : 210 / 297;
		return {
			id,
			kind: "pdf",
			name: file.name,
			bytes,
			pageCount,
			firstAspect,
		};
	}

	if (
		file.type.startsWith("image/") ||
		/\.(png|jpe?g|webp)$/i.test(lower)
	) {
		const mime =
			file.type ||
			(lower.endsWith(".png")
				? "image/png"
				: lower.endsWith(".webp")
					? "image/webp"
					: "image/jpeg");
		const thumb = await loadImageFromBytes(bytes, mime);
		const width = thumb.naturalWidth || thumb.width;
		const height = thumb.naturalHeight || thumb.height;
		if (!width || !height) throw new Error(`${file.name} is empty.`);
		return {
			id,
			kind: "image",
			name: file.name,
			mime,
			bytes,
			pageCount: 1,
			width,
			height,
			thumb,
		};
	}

	throw new Error(`Unsupported file: ${file.name}. Use PDF, JPG, PNG, or WebP.`);
}

export async function buildMergedNUpPdf(
	items: QueueItem[],
	nUp: NUpMode,
	orientationChoice: SheetOrientationChoice,
	borders: boolean,
): Promise<Uint8Array> {
	const orientation = resolveOrientation(orientationChoice, nUp);
	const sheetW = orientation === "landscape" ? A4_PORTRAIT_H_PT : A4_PORTRAIT_W_PT;
	const sheetH = orientation === "landscape" ? A4_PORTRAIT_W_PT : A4_PORTRAIT_H_PT;
	const { cols, rows } = gridForNUp(nUp, orientation);

	const cellW = (sheetW - OUTER_MARGIN_PT * 2 - GUTTER_PT * (cols - 1)) / cols;
	const cellH = (sheetH - OUTER_MARGIN_PT * 2 - GUTTER_PT * (rows - 1)) / rows;

	const outPdf = await PDFDocument.create();

	type Drawable =
		| { kind: "pdfPage"; embedded: Awaited<ReturnType<PDFDocument["embedPage"]>> }
		| { kind: "image"; embedded: Awaited<ReturnType<PDFDocument["embedPng"]>> };

	const drawables: Drawable[] = [];

	for (const item of items) {
		if (item.kind === "pdf") {
			const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
			const srcPages = src.getPages();
			for (const srcPage of srcPages) {
				const embedded = await outPdf.embedPage(srcPage);
				drawables.push({ kind: "pdfPage", embedded });
			}
		} else {
			let embedded: Awaited<ReturnType<PDFDocument["embedPng"]>>;
			const isJpg =
				item.mime === "image/jpeg" || /\.jpe?g$/i.test(item.name);
			const isPng = item.mime === "image/png" || /\.png$/i.test(item.name);
			if (isJpg) {
				try {
					embedded = await outPdf.embedJpg(item.bytes);
				} catch {
					embedded = await outPdf.embedPng(await imageToPngBytes(item.thumb));
				}
			} else if (isPng) {
				try {
					embedded = await outPdf.embedPng(item.bytes);
				} catch {
					embedded = await outPdf.embedPng(await imageToPngBytes(item.thumb));
				}
			} else {
				embedded = await outPdf.embedPng(await imageToPngBytes(item.thumb));
			}
			drawables.push({ kind: "image", embedded });
		}
	}

	for (let i = 0; i < drawables.length; i += nUp) {
		const page = outPdf.addPage([sheetW, sheetH]);
		const chunk = drawables.slice(i, i + nUp);
		chunk.forEach((d, idx) => {
			const col = idx % cols;
			const row = Math.floor(idx / cols);
			// PDF origin is bottom-left; row 0 is at the top of the sheet.
			const cx = OUTER_MARGIN_PT + col * (cellW + GUTTER_PT);
			const cyTop = sheetH - OUTER_MARGIN_PT - row * (cellH + GUTTER_PT);
			const cy = cyTop - cellH;

			const sw = d.embedded.width || 1;
			const sh = d.embedded.height || 1;
			const scale = Math.min(cellW / sw, cellH / sh);
			const dw = sw * scale;
			const dh = sh * scale;
			const dx = cx + (cellW - dw) / 2;
			const dy = cy + (cellH - dh) / 2;

			if (d.kind === "pdfPage") {
				page.drawPage(d.embedded, { x: dx, y: dy, width: dw, height: dh });
			} else {
				page.drawImage(d.embedded, { x: dx, y: dy, width: dw, height: dh });
			}

			if (borders) {
				page.drawRectangle({
					x: cx,
					y: cy,
					width: cellW,
					height: cellH,
					borderColor: rgb(0.84, 0.87, 0.91),
					borderWidth: 0.75,
				});
			}
		});
	}

	return outPdf.save();
}

function drawNUpPreview(
	canvas: HTMLCanvasElement,
	slots: FlatSlot[],
	nUp: NUpMode,
	orientation: ResolvedOrientation,
	borders: boolean,
) {
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	const isLand = orientation === "landscape";
	const cssW = isLand ? 540 : 410;
	const cssH = Math.round(isLand ? (cssW * 210) / 297 : (cssW * 297) / 210);
	canvas.width = Math.round(cssW * dpr);
	canvas.height = Math.round(cssH * dpr);
	const ctx = canvas.getContext("2d")!;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

	// White A4 sheet
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, cssW, cssH);

	const sheetW = isLand ? A4_PORTRAIT_H_PT : A4_PORTRAIT_W_PT;
	const pxPerPt = cssW / sheetW;
	const margin = OUTER_MARGIN_PT * pxPerPt;
	const gutter = GUTTER_PT * pxPerPt;
	const { cols, rows } = gridForNUp(nUp, orientation);
	const cellW = (cssW - margin * 2 - gutter * (cols - 1)) / cols;
	const cellH = (cssH - margin * 2 - gutter * (rows - 1)) / rows;

	const firstSheet = slots.slice(0, nUp);

	for (let idx = 0; idx < nUp; idx++) {
		const col = idx % cols;
		const row = Math.floor(idx / cols);
		const cx = margin + col * (cellW + gutter);
		const cy = margin + row * (cellH + gutter);
		const slot = firstSheet[idx];

		if (!slot) {
			// Empty slot guide
			ctx.fillStyle = "#f8fafc";
			ctx.fillRect(cx, cy, cellW, cellH);
			ctx.strokeStyle = "#cbd5e1";
			ctx.lineWidth = 1;
			ctx.setLineDash([4, 4]);
			ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
			ctx.setLineDash([]);
			ctx.fillStyle = "#94a3b8";
			ctx.font = "600 11px system-ui, -apple-system, sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(
				slots.length === 0 ? `Page ${idx + 1}` : "Empty slot",
				cx + cellW / 2,
				cy + cellH / 2,
			);
			continue;
		}

		if (slot.kind === "image") {
			const iw = slot.thumb.naturalWidth || slot.thumb.width || 1;
			const ih = slot.thumb.naturalHeight || slot.thumb.height || 1;
			const scale = Math.min(cellW / iw, cellH / ih);
			const dw = iw * scale;
			const dh = ih * scale;
			const dx = cx + (cellW - dw) / 2;
			const dy = cy + (cellH - dh) / 2;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "high";
			ctx.drawImage(slot.thumb, dx, dy, dw, dh);
		} else {
			// Clean PDF vector page card mockup
			ctx.fillStyle = "#f8fafc";
			ctx.fillRect(cx, cy, cellW, cellH);

			// Subtle header accent + simulated text lines
			const pad = Math.max(10, Math.min(18, cellW * 0.08));
			ctx.fillStyle = "#e0ecff";
			ctx.fillRect(cx + pad, cy + pad, Math.min(54, cellW - pad * 2), 16);
			ctx.fillStyle = "#006fe6";
			ctx.font = "700 10px system-ui, -apple-system, sans-serif";
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(`PDF · P${slot.pageNumber}`, cx + pad + 6, cy + pad + 8.5);

			// Filename label
			const shortName =
				slot.fileName.length > 22
					? slot.fileName.slice(0, 19) + "…"
					: slot.fileName;
			ctx.fillStyle = "#0f172a";
			ctx.font = "600 11px system-ui, -apple-system, sans-serif";
			ctx.fillText(shortName, cx + pad, cy + pad + 30);

			// Decorative document lines
			const lineTop = cy + pad + 46;
			const lineW = cellW - pad * 2;
			const lineCount = Math.max(3, Math.min(7, Math.floor((cellH - pad * 2 - 52) / 14)));
			ctx.fillStyle = "#e2e8f0";
			for (let l = 0; l < lineCount; l++) {
				const wFrac = l === lineCount - 1 ? 0.58 : l % 3 === 1 ? 0.86 : 0.96;
				ctx.fillRect(cx + pad, lineTop + l * 13, Math.max(16, lineW * wFrac), 5);
			}
		}

		if (borders) {
			ctx.strokeStyle = "#cbd5e1";
			ctx.lineWidth = 1;
			ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
		}
	}
}

export type MergeNUpToolProps = {
	inDesktopApp: boolean;
	fail: (e: unknown) => void;
	onSavePdf: (dataUrl: string, fileName: string) => void | Promise<void>;
	onAddToQueue: (bytes: Uint8Array, fileName: string) => Promise<void>;
	onPrintInApp?: (bytes: Uint8Array, fileName: string) => Promise<void>;
};

function Seg<T extends string | number>({
	label,
	value,
	options,
	disabled,
	onChange,
}: {
	label: string;
	value: T;
	options: { value: T; label: string; sub?: string }[];
	disabled?: boolean;
	onChange: (v: T) => void;
}) {
	return (
		<div className="idc-control">
			<span className="idc-control-label">{label}</span>
			<div className="seg" role="radiogroup" aria-label={label}>
				{options.map((o) => (
					<button
						key={String(o.value)}
						type="button"
						role="radio"
						aria-checked={value === o.value}
						className={value === o.value ? "on" : ""}
						disabled={disabled}
						onClick={() => onChange(o.value)}
					>
						<span>{o.label}</span>
						{o.sub && <span className="idc-seg-sub">{o.sub}</span>}
					</button>
				))}
			</div>
		</div>
	);
}

export function MergeNUpTool({
	inDesktopApp,
	fail,
	onSavePdf,
	onAddToQueue,
	onPrintInApp,
}: MergeNUpToolProps) {
	const [items, setItems] = useState<QueueItem[]>([]);
	const [nUp, setNUp] = useState<NUpMode>(2);
	const [orientationChoice, setOrientationChoice] =
		useState<SheetOrientationChoice>("auto");
	const [borders, setBorders] = useState(true);
	const [drag, setDrag] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const previewRef = useRef<HTMLCanvasElement>(null);

	const resolvedOrientation = useMemo(
		() => resolveOrientation(orientationChoice, nUp),
		[orientationChoice, nUp],
	);

	const flatSlots = useMemo<FlatSlot[]>(() => {
		const out: FlatSlot[] = [];
		for (const it of items) {
			if (it.kind === "pdf") {
				for (let p = 1; p <= it.pageCount; p++) {
					out.push({
						kind: "pdf",
						fileName: it.name,
						pageNumber: p,
						totalInFile: it.pageCount,
						aspect: it.firstAspect,
					});
				}
			} else {
				out.push({
					kind: "image",
					fileName: it.name,
					thumb: it.thumb,
					aspect: it.width / Math.max(1, it.height),
				});
			}
		}
		return out;
	}, [items]);

	const totalPages = flatSlots.length;
	const totalSheets = totalPages > 0 ? Math.ceil(totalPages / nUp) : 0;
	const savedPct =
		totalPages > 0
			? Math.max(0, Math.round(((totalPages - totalSheets) / totalPages) * 100))
			: 0;

	const addFiles = useCallback(async (fileList: FileList | File[]) => {
		const files = Array.from(fileList);
		if (!files.length) return;
		setError("");
		setBusy(true);
		try {
			const parsed: QueueItem[] = [];
			for (const f of files) {
				parsed.push(await parseUploadedFile(f));
			}
			setItems((prev) => [...prev, ...parsed]);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	}, []);

	useEffect(() => {
		const el = previewRef.current;
		if (!el) return;
		drawNUpPreview(el, flatSlots, nUp, resolvedOrientation, borders);
	}, [flatSlots, nUp, resolvedOrientation, borders]);

	const moveItem = (idx: number, dir: -1 | 1) => {
		setItems((prev) => {
			const nextIdx = idx + dir;
			if (nextIdx < 0 || nextIdx >= prev.length) return prev;
			const copy = [...prev];
			const [moved] = copy.splice(idx, 1);
			copy.splice(nextIdx, 0, moved);
			return copy;
		});
	};

	const removeItem = (id: string) => {
		setItems((prev) => prev.filter((it) => it.id !== id));
	};

	const ready = items.length > 0;
	const fileName = `merged-${nUp}up-${totalSheets}sheets-a4.pdf`;

	const run = async (fn: (bytes: Uint8Array) => Promise<void> | void) => {
		if (!ready || busy) return;
		setBusy(true);
		setError("");
		try {
			const bytes = await buildMergedNUpPdf(
				items,
				nUp,
				orientationChoice,
				borders,
			);
			await fn(bytes);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			fail(e);
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="idc-tool mn-tool" aria-label="Multi-File Merge and N-Up Student Mode">
			<div className="idc-controls card">
				<div className="idc-controls-scroll">
					<div className="idc-title-row">
						<span className="idc-title-icon" aria-hidden>
							<Layers size={18} />
						</span>
						<div>
							<h3 className="idc-title">Merge &amp; N-up student mode</h3>
							<p className="idc-sub">
								Combine multiple PDFs or images and tile 2 or 4 pages per A4 sheet.
							</p>
						</div>
					</div>

					{!ready ? (
						<button
							type="button"
							className={"pp-drop pp-drop-empty mn-drop-empty" + (drag ? " drag" : "")}
							disabled={busy}
							aria-label="Add PDFs or images"
							onClick={() => inputRef.current?.click()}
							onDragOver={(e) => {
								e.preventDefault();
								setDrag(true);
							}}
							onDragLeave={() => setDrag(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDrag(false);
								if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
							}}
						>
							<span className="pp-drop-empty-icon" aria-hidden>
								<Upload size={20} />
							</span>
							<span className="pp-drop-empty-copy">
								<span className="idc-slot-empty-title">
									Drop or click to add PDFs or images
								</span>
								<span className="idc-slot-empty-hint">
									Combine multiple PDF, JPG, PNG or WebP files
								</span>
							</span>
						</button>
					) : (
						<div
							className={"mn-queue-wrap" + (drag ? " drag" : "")}
							onDragOver={(e) => {
								e.preventDefault();
								setDrag(true);
							}}
							onDragLeave={() => setDrag(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDrag(false);
								if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
							}}
						>
							<div className="mn-queue-head">
								<span className="idc-control-label">
									Files ({items.length}) · {totalPages} {totalPages === 1 ? "page" : "pages"}
								</span>
								<div className="mn-queue-head-btns">
									<button
										type="button"
										className="btn secondary small"
										disabled={busy}
										onClick={() => inputRef.current?.click()}
									>
										<Plus size={13} aria-hidden /> Add files
									</button>
									<button
										type="button"
										className="btn secondary small pp-clear"
										disabled={busy}
										onClick={() => setItems([])}
									>
										Clear
									</button>
								</div>
							</div>
							<ul className="mn-queue-list" aria-label="Files to merge">
								{items.map((it, idx) => (
									<li key={it.id} className="mn-queue-row">
										<span className="mn-file-ico" aria-hidden>
											{it.kind === "pdf" ? (
												<FileText size={14} />
											) : (
												<ImageIcon size={14} />
											)}
										</span>
										<div className="mn-file-meta">
											<span className="mn-file-name" title={it.name}>
												{it.name}
											</span>
											<span className="mn-file-pages">
												{it.kind === "pdf"
													? `${it.pageCount} ${it.pageCount === 1 ? "page" : "pages"}`
													: "1 image"}
											</span>
										</div>
										<div className="mn-row-actions">
											<button
												type="button"
												className="idc-icon-btn"
												aria-label={`Move ${it.name} up`}
												disabled={busy || idx === 0}
												onClick={() => moveItem(idx, -1)}
											>
												<ArrowUp size={13} />
											</button>
											<button
												type="button"
												className="idc-icon-btn"
												aria-label={`Move ${it.name} down`}
												disabled={busy || idx === items.length - 1}
												onClick={() => moveItem(idx, 1)}
											>
												<ArrowDown size={13} />
											</button>
											<button
												type="button"
												className="idc-icon-btn danger"
												aria-label={`Remove ${it.name}`}
												disabled={busy}
												onClick={() => removeItem(it.id)}
											>
												<Trash2 size={13} />
											</button>
										</div>
									</li>
								))}
							</ul>
						</div>
					)}

					<input
						ref={inputRef}
						type="file"
						multiple
						hidden
						accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
						onChange={(e) => {
							const files = e.currentTarget.files;
							if (files?.length) void addFiles(files);
							e.currentTarget.value = "";
						}}
					/>

					{error && (
						<p className="idc-error" role="alert">
							{error}
						</p>
					)}

					<Seg<NUpMode>
						label="Pages per A4 sheet"
						value={nUp}
						disabled={busy}
						options={[
							{ value: 1, label: "1 per sheet", sub: "Merge only" },
							{ value: 2, label: "2-Up", sub: "2 per sheet" },
							{ value: 4, label: "4-Up", sub: "4 per sheet" },
						]}
						onChange={setNUp}
					/>

					<Seg<SheetOrientationChoice>
						label="Sheet orientation"
						value={orientationChoice}
						disabled={busy}
						options={[
							{
								value: "auto",
								label: "Auto",
								sub: nUp === 2 ? "Landscape" : "Portrait",
							},
							{ value: "portrait", label: "Portrait" },
							{ value: "landscape", label: "Landscape" },
						]}
						onChange={setOrientationChoice}
					/>

					<label className="idc-toggle">
						<input
							type="checkbox"
							checked={borders}
							disabled={busy}
							onChange={(e) => setBorders(e.target.checked)}
						/>
						<span>
							<strong>Light page borders</strong>
							<span className="idc-toggle-hint">
								Subtle hairline border around each tiled page for easier reading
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
			</div>

			<div className="idc-preview card">
				<div className="idc-preview-head mn-preview-head">
					<div>
						<span className="idc-preview-title">Sheet 1 preview</span>
						<span className="idc-preview-meta cs-preview-sub">
							A4 {resolvedOrientation === "landscape" ? "Landscape" : "Portrait"} ·{" "}
							{nUp === 1 ? "1 page per sheet" : `${nUp} pages per sheet`}
						</span>
					</div>
					{ready ? (
						<span className="mn-savings-badge" data-sheets={totalSheets}>
							{totalPages} {totalPages === 1 ? "page" : "pages"} → {totalSheets} A4{" "}
							{totalSheets === 1 ? "sheet" : "sheets"}
							{savedPct > 0 ? ` · Saves ${savedPct}% paper` : ""}
						</span>
					) : (
						<span className="idc-preview-meta">Vector PDF merge</span>
					)}
				</div>
				<div className="idc-sheet-stage">
					<canvas
						ref={previewRef}
						className={
							"mn-sheet" +
							(resolvedOrientation === "landscape" ? " is-landscape" : " is-portrait")
						}
						data-nup={nUp}
						data-orientation={resolvedOrientation}
						data-sheets={totalSheets}
						role="img"
						aria-label="Sheet 1 N-Up preview"
					/>
				</div>
			</div>
		</section>
	);
}

export default MergeNUpTool;
