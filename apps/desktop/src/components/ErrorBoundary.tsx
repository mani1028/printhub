import { Component, type ErrorInfo, type ReactNode } from "react";
import { restartApp, uiHeartbeat } from "../lib/tauri";

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Catches render errors anywhere below it and shows a calm recovery card
 * instead of a blank window, so the shop can get back to work in one click.
 */
export class ErrorBoundary extends Component<Props, State> {
	state: State = { error: null };
	private restarting = false;
	private beatTimer: number | undefined;

	componentDidUpdate(_prev: Props, prevState: State) {
		// The recovery screen is responsive, so keep telling the watchdog the UI is alive.
		if (this.state.error && !prevState.error) {
			void uiHeartbeat().catch(() => {});
			this.beatTimer = window.setInterval(() => void uiHeartbeat().catch(() => {}), 10_000);
		}
	}

	componentWillUnmount() {
		if (this.beatTimer !== undefined) window.clearInterval(this.beatTimer);
	}

	static getDerivedStateFromError(error: Error): State {
		return { error };
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error(
			"[PrintHub] Interface crashed:",
			error?.message ?? error,
			"\n",
			error?.stack ?? "",
			"\nComponent stack:",
			info?.componentStack ?? "",
		);
	}

	private reload = () => {
		window.location.reload();
	};

	private restart = async () => {
		if (this.restarting) return;
		this.restarting = true;
		try {
			await restartApp();
		} catch {
			window.location.reload();
		} finally {
			this.restarting = false;
		}
	};

	render() {
		if (!this.state.error) return this.props.children;
		return (
			<div className="ph-recovery" role="alert" aria-live="assertive">
				<div className="ph-recovery-card">
					<div className="ph-recovery-mark" aria-hidden="true">
						<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
							<path d="M3 12a9 9 0 1 0 3-6.7" />
							<path d="M3 4v5h5" />
						</svg>
					</div>
					<h1 className="ph-recovery-title">PrintHub needs a quick refresh</h1>
					<p className="ph-recovery-text">
						Something on this screen stopped working. Your jobs, bills, settings and
						documents are saved on this computer. Reload the interface, or restart
						PrintHub if it keeps happening.
					</p>
					<div className="ph-recovery-actions">
						<button type="button" className="btn primary" onClick={this.reload} autoFocus>
							Reload interface
						</button>
						<button type="button" className="btn secondary" onClick={this.restart}>
							Restart PrintHub
						</button>
					</div>
					{this.state.error?.message && (
						<details className="ph-recovery-details">
							<summary>Technical details</summary>
							<pre>{String(this.state.error.message)}</pre>
						</details>
					)}
				</div>
			</div>
		);
	}
}
