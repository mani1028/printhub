import { type ReactNode, useEffect, useRef } from "react";

export function Modal({
	open,
	title,
	onClose,
	children,
	wide,
	footer,
	headerActions,
	closeDisabled,
}: {
	open: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
	wide?: boolean;
	footer?: ReactNode;
	headerActions?: ReactNode;
	closeDisabled?: boolean;
}) {
	const dialogRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!open || !dialog) return;
		const previous = document.activeElement;
		const controls = () =>
			[
				...dialog.querySelectorAll<HTMLElement>(
					"button, input, select, textarea, a[href], iframe",
				),
			].filter(
				(el) =>
					!el.matches(":disabled") &&
					el.getClientRects().length > 0 &&
					el.tabIndex >= 0,
			);
		controls()[0]?.focus();
		const keepFocus = (e: KeyboardEvent) => {
			if (e.key !== "Tab") return;
			const items = controls();
			const first = items[0];
			const last = items[items.length - 1];
			if (
				!first ||
				(e.shiftKey
					? document.activeElement !== first
					: document.activeElement !== last)
			)
				return;
			e.preventDefault();
			(e.shiftKey ? last : first).focus();
		};
		dialog.addEventListener("keydown", keepFocus);
		return () => {
			dialog.removeEventListener("keydown", keepFocus);
			if (previous instanceof HTMLElement && previous.isConnected)
				previous.focus();
		};
	}, [open]);
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) =>
			e.key === "Escape" && !closeDisabled && onClose();
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onClose, closeDisabled]);
	if (!open) return null;
	return (
		<div className="modal-backdrop">
			<button
				type="button"
				className="modal-dismiss"
				aria-label="Close"
				disabled={closeDisabled}
				onClick={onClose}
			/>
			<div
				ref={dialogRef}
				className={"modal" + (wide ? " modal-wide" : "")}
				role="dialog"
				aria-modal
				aria-labelledby="modal-title"
			>
				<div className="modal-head">
					<h2 id="modal-title">{title}</h2>
					<div className="modal-head-actions">
						{headerActions}
						<button
							type="button"
							className="modal-close"
							aria-label="Close"
							onClick={onClose}
							disabled={closeDisabled}
						>
							×
						</button>
					</div>
				</div>
				<div className="modal-body">{children}</div>
				{footer && <div className="modal-foot">{footer}</div>}
			</div>
		</div>
	);
}
