export function ToastStack({
	message,
	error,
	onDismiss,
	action,
}: {
	message: string;
	error: string;
	onDismiss: () => void;
	action?: { label: string; run: () => void } | null;
}) {
	if (!message && !error) return null;
	return (
		<section className="toast-stack" aria-live="polite">
			{message && (
				<div className="toast-item success" role="status">
					<span className="toast-icon" aria-hidden>
						✓
					</span>
					<span className="toast-text">{message}</span>
					{action && (
						<button
							type="button"
							className="toast-action"
							onClick={() => {
								action.run();
								onDismiss();
							}}
						>
							{action.label}
						</button>
					)}
					<button
						type="button"
						className="toast-close"
						aria-label="Dismiss"
						onClick={onDismiss}
					>
						×
					</button>
				</div>
			)}
			{error && (
				<div className="toast-item error" role="alert">
					<span className="toast-icon" aria-hidden>
						!
					</span>
					<span className="toast-text">{error}</span>
					<button
						type="button"
						className="toast-close"
						aria-label="Dismiss"
						onClick={onDismiss}
					>
						×
					</button>
				</div>
			)}
		</section>
	);
}
