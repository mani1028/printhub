/* Thumbnail sizing and supersampling adapted from Mozilla PDF.js:
 * https://github.com/mozilla/pdf.js/blob/v6.5.438/web/pdf_thumbnail_view.js
 * Copyright 2012 Mozilla Foundation
 * SPDX-License-Identifier: Apache-2.0
 */

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useRef } from "react";

function Thumbnail({ pdf, page }: { pdf: PDFDocumentProxy; page: number }) {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		let active = true;
		let task: RenderTask | undefined;
		void pdf
			.getPage(page)
			.then(async (pdfPage) => {
				if (!active) return;
				const { width, height } = pdfPage.getViewport({ scale: 1 });
				const scale = Math.min(64 / width, 64 / height);
				const viewport = pdfPage.getViewport({ scale: 2 * scale });
				const draft = document.createElement("canvas");
				draft.width = Math.max(1, Math.ceil(viewport.width));
				draft.height = Math.max(1, Math.ceil(viewport.height));
				task = pdfPage.render({ canvas: draft, viewport });
				await task.promise;
				const canvas = ref.current;
				if (!active || !canvas) return;
				canvas.width = Math.max(1, Math.round(viewport.width / 2));
				canvas.height = Math.max(1, Math.round(viewport.height / 2));
				canvas
					.getContext("2d")
					?.drawImage(draft, 0, 0, canvas.width, canvas.height);
			})
			.catch(() => {
				/* Keep the numbered page usable if only its thumbnail fails. */
			});
		return () => {
			active = false;
			task?.cancel();
		};
	}, [pdf, page]);
	return <canvas ref={ref} width={0} height={0} />;
}

export function PdfPageStrip({
	pdf,
	pages,
	page,
	selected,
	busy,
	onSelect,
	onMove,
}: {
	pdf?: PDFDocumentProxy;
	pages: number;
	page: number;
	selected: ReadonlySet<number>;
	busy: boolean;
	onSelect: (page: number) => void;
	onMove: (from: number, to: number) => void;
}) {
	const dragged = useRef<number>();
	const strip = useRef<HTMLFieldSetElement>(null);
	// Keep the number of canvases bounded even for long customer PDFs.
	const start = Math.floor((page - 1) / 8) * 8 + 1;
	const end = Math.min(start + 7, pages);
	useEffect(() => {
		void page;
		const list = strip.current;
		const current = list?.querySelector('[aria-current="page"]');
		if (!list || !current) return;
		const viewport = list.getBoundingClientRect();
		const tile = current.getBoundingClientRect();
		if (tile.left < viewport.left)
			list.scrollLeft += tile.left - viewport.left - 4;
		if (tile.right > viewport.right)
			list.scrollLeft += tile.right - viewport.right + 4;
	}, [page]);
	return (
		<div className="pdf-page-organizer">
			<fieldset
				ref={strip}
				className="pdf-page-strip"
				aria-label="Page thumbnails"
			>
				{Array.from({ length: end - start + 1 }, (_, i) => {
					const number = start + i;
					return (
						<button
							key={number}
							type="button"
							className="pdf-page-tile"
							disabled={busy}
							aria-label={`Select page ${number}`}
							aria-pressed={selected.has(number)}
							aria-current={page === number ? "page" : undefined}
							draggable={!busy}
							onClick={() => onSelect(number)}
							onDragStart={(e) => {
								dragged.current = number;
								e.dataTransfer.effectAllowed = "move";
								e.dataTransfer.setData("text/plain", String(number));
							}}
							onDragEnd={() => {
								dragged.current = undefined;
							}}
							onDragOver={(e) => {
								if (!busy && dragged.current !== undefined) {
									e.preventDefault();
									e.dataTransfer.dropEffect = "move";
								}
							}}
							onDrop={(e) => {
								const from = dragged.current;
								if (busy || from === undefined) return;
								e.preventDefault();
								dragged.current = undefined;
								if (from !== number) onMove(from, number);
							}}
						>
							<span className="pdf-page-tile-image">
								{pdf && number <= pdf.numPages && (
									<Thumbnail pdf={pdf} page={number} />
								)}
							</span>
							<span>{number}</span>
						</button>
					);
				})}
			</fieldset>
			<fieldset className="row pdf-page-move" aria-label="Move previewed page">
				<button
					type="button"
					className="btn small secondary"
					aria-disabled={busy || page <= 1}
					aria-label="Move page earlier"
					onClick={() => !busy && page > 1 && onMove(page, page - 1)}
				>
					Move earlier
				</button>
				<button
					type="button"
					className="btn small secondary"
					aria-disabled={busy || page >= pages}
					aria-label="Move page later"
					onClick={() => !busy && page < pages && onMove(page, page + 1)}
				>
					Move later
				</button>
			</fieldset>
		</div>
	);
}
