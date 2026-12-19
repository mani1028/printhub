import { useEffect, useState } from "react";

const listeners = new Set<() => void>();

export function normalizePath(path: string) {
  const clean = path.replace(/\/+$/, "") || "/";
  if (clean === "/downloads") return "/download";
  return clean;
}

export function navigate(to: string, replace = false) {
  const url = new URL(to, window.location.origin);
  const next = url.pathname + url.search + url.hash;
  if (next !== window.location.pathname + window.location.search + window.location.hash) {
    if (replace) window.history.replaceState({}, "", next);
    else window.history.pushState({}, "", next);
  }
  for (const fn of listeners) fn();
  if (url.hash) {
    const id = decodeURIComponent(url.hash.slice(1));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
    return;
  }
  window.scrollTo(0, 0);
}

export function usePath() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  useEffect(() => {
    const sync = () => setPath(normalizePath(window.location.pathname));
    if (window.location.pathname.replace(/\/+$/, "") === "/downloads") {
      window.history.replaceState({}, "", `/download${window.location.search}${window.location.hash}`);
    }
    listeners.add(sync);
    window.addEventListener("popstate", sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  return path;
}
