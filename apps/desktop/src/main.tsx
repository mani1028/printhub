import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

function LaunchComplete() {
  React.useEffect(() => {
    const launch = document.getElementById("launch");
    if (!launch) return;
    const video = launch.querySelector("video");
    if (!video || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      launch.remove();
      return;
    }

    const events = new AbortController();
    const options = { signal: events.signal };
    const dismiss = () => {
      events.abort();
      clearTimeout(timeout);
      video.pause();
      launch.remove();
    };
    // Keep the static printer visible if the webview cannot play the local MP4.
    const timeout = window.setTimeout(dismiss, 2400);
    video.addEventListener("playing", () => video.classList.add("playing"), options);
    video.addEventListener("ended", dismiss, options);
    launch.querySelector("button")?.addEventListener("click", dismiss, options);
    window.addEventListener("keydown", dismiss, options);
    video.muted = true;
    video.src = "/startup.mp4";
    void video.play().catch(() => video.classList.remove("playing"));
    return () => {
      events.abort();
      clearTimeout(timeout);
      video.pause();
    };
  }, []);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /><LaunchComplete /></React.StrictMode>,
);
