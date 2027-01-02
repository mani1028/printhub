import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { I18nProvider } from "./i18n";
import "./styles.css";

function LaunchComplete() {
	React.useEffect(() => {
		const launch = document.getElementById("launch");
		if (!launch) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			launch.remove();
			return;
		}
		launch.classList.add("leaving");
		const timer = window.setTimeout(() => launch.remove(), 160);
		return () => clearTimeout(timer);
	}, []);
	return null;
}

createRoot(document.getElementById("root")!).render(
	<React.StrictMode>
		<ErrorBoundary>
			<I18nProvider>
				<App />
			</I18nProvider>
		</ErrorBoundary>
		<LaunchComplete />
	</React.StrictMode>,
);
