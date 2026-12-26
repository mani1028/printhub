import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles.css";

function LaunchComplete() {
	React.useEffect(() => {
		const launch = document.getElementById("launch");
		if (!launch) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			launch.remove();
			return;
		}
		// Immediately make the app interactive (pointer-events: none via .leaving)
		// and remove the splash node after a brief 150ms fade-out.
		launch.classList.add("leaving");
		const timer = window.setTimeout(() => launch.remove(), 160);
		return () => clearTimeout(timer);
	}, []);
	return null;
}

createRoot(document.getElementById("root")!).render(
	<React.StrictMode>
		<ErrorBoundary>
			<App />
		</ErrorBoundary>
		<LaunchComplete />
	</React.StrictMode>,
);
