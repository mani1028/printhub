import type {
	PDFDocumentLoadingTask,
	PDFDocumentProxy,
	RenderTask,
} from "pdfjs-dist";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { dataUrlToBytes } from "../lib/pdfTools";

export function usePdfDocument(dataUrl?: string) {
	const [result, setResult] = useState<{
		dataUrl: string;
		pdf?: PDFDocumentProxy;
		failed?: boolean;
	}>();
	useEffect(() => {
		if (!dataUrl) return;
		let active = true;
		let task: PDFDocumentLoadingTask | undefined;
		void import("../lib/pdfRenderer")
			.then(({ getDocument }) => {
				if (!active) return;
				task = getDocument({ data: dataUrlToBytes(dataUrl) });
				return task.promise.then((pdf) => {
					if (active) setResult({ dataUrl, pdf });
				});
			})
			.catch(() => {
				if (active) setResult({ dataUrl, failed: true });
			});
		return () => {
			active = false;
			void task?.destroy().catch(() => {});
		};
	}, [dataUrl]);
	// Undo can return to the same bytes after their previous worker was destroyed.
	return result?.dataUrl === dataUrl && !result?.pdf?.loadingTask.destroyed
		? result
		: undefined;
}

export function PdfPagePreview({
	pdf,
	loadFailed,
	name,
	page,
	zoom,
	fallback,
}: {
	pdf?: PDFDocumentProxy;
	loadFailed?: boolean;
	name: string;
	page: number;
	zoom: number;
	fallback: ReactNode;
}) {
	const viewportRef = useRef<HTMLDivElement>(null);
	const sheetRef = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState({ width: 0, height: 0 });
	const [renderState, setRenderState] = useState<
		"loading" | "ready" | "failed"
	>("loading");

	useEffect(() => {
		const viewport = viewportRef.current!;
		const observer = new ResizeObserver(() =>
			setSize({ width: viewport.clientWidth, height: viewport.clientHeight }),
		);
		observer.observe(viewport);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (!pdf || size.width <= 24 || size.height <= 24) return;
		let active = true;
		let render: RenderTask | undefined;
		setRenderState("loading");
		void pdf
			.getPage(Math.min(page, pdf.numPages))
			.then(async (pdfPage) => {
				if (!active) return;
				const natural = pdfPage.getViewport({ scale: 1 });
				const fit = Math.min(
					(size.width - 24) / natural.width,
					(size.height - 24) / natural.height,
				);
				const viewport = pdfPage.getViewport({ scale: (fit * zoom) / 100 });
				const pixels = Math.min(
					window.devicePixelRatio || 1,
					2,
					4096 / Math.max(viewport.width, viewport.height),
				);
				const canvas = document.createElement("canvas");
				canvas.width = Math.ceil(viewport.width * pixels);
				canvas.height = Math.ceil(viewport.height * pixels);
				canvas.style.width = `${viewport.width}px`;
				canvas.style.height = `${viewport.height}px`;
				canvas.setAttribute("role", "img");
				canvas.setAttribute(
					"aria-label",
					`Page ${pdfPage.pageNumber} of ${name}`,
				);
				render = pdfPage.render({
					canvas,
					viewport,
					transform: [pixels, 0, 0, pixels, 0, 0],
				});
				await render.promise;
				if (!active) return;
				sheetRef.current?.replaceChildren(canvas);
				setRenderState("ready");
			})
			.catch(() => {
				if (active) setRenderState("failed");
			});
		return () => {
			active = false;
			render?.cancel();
		};
	}, [pdf, page, name, zoom, size]);

	const failed = loadFailed || renderState === "failed";
	return (
		<div className="pdf-page-viewport" ref={viewportRef}>
			<div className="pdf-page-surface" ref={sheetRef} hidden={failed} />
			{failed ? (
				<>
					<p className="small muted pdf-preview-status" role="status">
						Page zoom is unavailable for this PDF.
					</p>
					{fallback}
				</>
			) : (
				renderState === "loading" && (
					<p className="small muted pdf-preview-status" role="status">
						Rendering page…
					</p>
				)
			)}
		</div>
	);
}
