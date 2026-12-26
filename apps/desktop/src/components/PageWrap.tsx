import type { ReactNode } from "react";

export function PageWrap({
	title,
	sub,
	actions,
	children,
	fullWidth,
}: {
	title: string;
	sub?: string;
	actions?: ReactNode;
	children: ReactNode;
	fullWidth?: boolean;
}) {
	return (
		<div className={"page-container" + (fullWidth ? " wide" : "")}>
			<header className="page-header app-page-header">
				<div className="page-header-text">
					<h1 className="app-page-title">{title}</h1>
					{sub && <p className="page-sub">{sub}</p>}
				</div>
				{actions && <div className="page-actions">{actions}</div>}
			</header>
			<div className="page-body">{children}</div>
		</div>
	);
}

export function EmptyState({
	title,
	hint,
	action,
}: {
	title: string;
	hint?: string;
	action?: ReactNode;
}) {
	return (
		<div className="empty-state">
			<strong>{title}</strong>
			{hint && <p className="muted small">{hint}</p>}
			{action}
		</div>
	);
}
