/**
 * Startup splash + muted intro video with WKWebView/Tauri Blob-URL playback
 * and smooth CSS landing animation fallback so it never freezes on a static logo.
 */
export function initLaunchSplash(): void {
	const launch = document.getElementById("launch");
	if (!launch) return;
	const video = launch.querySelector("video");
	if (!video) return;

	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (reducedMotion) {
		launch.remove();
		return;
	}

	const events = new AbortController();
	const options = { signal: events.signal };
	let blobUrl: string | undefined;
	let dismissed = false;
	let videoPlaying = false;
	let fallbackTimer: number | undefined;
	let hardCapTimer: number | undefined;

	const cleanup = () => {
		events.abort();
		if (fallbackTimer) clearTimeout(fallbackTimer);
		if (hardCapTimer) clearTimeout(hardCapTimer);
		if (blobUrl) {
			URL.revokeObjectURL(blobUrl);
			blobUrl = undefined;
		}
	};

	const dismiss = (immediate = false) => {
		if (dismissed) return;
		dismissed = true;
		cleanup();
		video.pause();
		if (immediate) {
			launch.remove();
			return;
		}
		launch.classList.add("leaving");
		window.setTimeout(() => launch.remove(), 280);
	};

	// If video does not start playing quickly (e.g. WKWebView codec/protocol quirk),
	// let the built-in CSS landing animation finish cleanly in ~2s instead of stalling 15s.
	fallbackTimer = window.setTimeout(() => {
		if (!videoPlaying) dismiss();
	}, 2000);

	// Hard upper bound even if video stalls mid-playback.
	hardCapTimer = window.setTimeout(() => dismiss(), 4500);

	// Progress bar (~1.9s CSS) is the visible “done” signal — do not wait on a stuck video.
	launch
		.querySelector(".launch-bar span")
		?.addEventListener("animationend", () => dismiss(), { once: true, ...options });

	video.addEventListener(
		"playing",
		() => {
			videoPlaying = true;
			if (fallbackTimer) {
				clearTimeout(fallbackTimer);
				fallbackTimer = undefined;
			}
			video.classList.add("playing");
		},
		options,
	);
	video.addEventListener("ended", () => dismiss(), options);
	video.addEventListener(
		"error",
		() => {
			video.classList.remove("playing");
			dismiss();
		},
		options,
	);
	launch.querySelector("button")?.addEventListener("click", () => dismiss(true), options);
	window.addEventListener("keydown", () => dismiss(true), options);

	video.muted = true;
	video.playsInline = true;

	// Load via Blob URL first so Tauri custom protocol (tauri://) in macOS WKWebView
	// can stream/decode startup.mp4 without needing HTTP 206 Range support.
	void fetch("/startup.mp4")
		.then((res) => (res.ok ? res.blob() : Promise.reject(new Error("missing"))))
		.then((blob) => {
			if (dismissed) return;
			blobUrl = URL.createObjectURL(blob);
			video.src = blobUrl;
			return video.play();
		})
		.catch(() => {
			if (dismissed) return;
			// Fallback to direct URL if fetch fails; CSS animation handles visual polish regardless.
			if (!video.src) video.src = "/startup.mp4";
			void video.play().catch(() => {
				video.classList.remove("playing");
				if (!videoPlaying) dismiss();
			});
		});
}
