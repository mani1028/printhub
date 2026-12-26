import { useEffect, useState } from "react";

export type PaginationProps = {
	total: number;
	page: number;
	pageSize: number;
	onPageChange: (page: number) => void;
	itemLabel?: string;
};

/** Page numbers to show, with "…" gaps. Always short (<= 7 slots) so it never overflows. */
export function pageWindow(page: number, totalPages: number): (number | "…")[] {
	if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
	const out: (number | "…")[] = [1];
	let from = Math.max(2, page - 1);
	let to = Math.min(totalPages - 1, page + 1);
	if (page <= 4) { from = 2; to = 5; }
	if (page >= totalPages - 3) { from = totalPages - 4; to = totalPages - 1; }
	if (from > 2) out.push("…");
	for (let p = from; p <= to; p++) out.push(p);
	if (to < totalPages - 1) out.push("…");
	out.push(totalPages);
	return out;
}

export default function Pagination({ total, page, pageSize, onPageChange, itemLabel = "items" }: PaginationProps) {
	if (total <= pageSize) return null;
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const current = Math.min(Math.max(1, page), totalPages);
	const start = (current - 1) * pageSize + 1;
	const end = Math.min(current * pageSize, total);
	return (
		<nav className="pagination-bar" aria-label={`${itemLabel} pages`}>
			<p className="pagination-info" aria-live="polite">
				Showing {start}–{end} of {total} {itemLabel}
			</p>
			<div className="pagination-controls">
				<button type="button" className="pagination-btn pagination-nav" disabled={current <= 1} onClick={() => onPageChange(current - 1)}>
					Prev
				</button>
				{pageWindow(current, totalPages).map((p, i) =>
					p === "…" ? (
						<span key={`gap-${i}`} className="pagination-gap" aria-hidden="true">…</span>
					) : (
						<button
							key={p}
							type="button"
							className={"pagination-btn" + (p === current ? " active" : "")}
							aria-current={p === current ? "page" : undefined}
							aria-label={`Page ${p}`}
							onClick={() => onPageChange(p)}
						>
							{p}
						</button>
					),
				)}
				<button type="button" className="pagination-btn pagination-nav" disabled={current >= totalPages} onClick={() => onPageChange(current + 1)}>
					Next
				</button>
			</div>
		</nav>
	);
}

/**
 * Page state for a list. Clamps the page into 1..totalPages when the list shrinks,
 * and goes back to page 1 whenever `resetKey` (search text, filter tab…) changes.
 */
export function usePagination<T>(items: T[], pageSize: number, resetKey?: string) {
	const [page, setPage] = useState(1);
	const total = items.length;
	const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
	useEffect(() => {
		setPage(1);
	}, [resetKey]);
	const safePage = Math.min(Math.max(1, page), totalPages);
	useEffect(() => {
		if (page !== safePage) setPage(safePage);
	}, [page, safePage]);
	const start = (safePage - 1) * pageSize;
	const pageItems = items.slice(start, start + pageSize);
	return { page: safePage, setPage, pageItems, totalPages, total };
}
