import { useEffect, useRef, useState } from "react";

export type GamSlot = {
	enabled?: boolean;
	network?: string;
	gam_path?: string;
	gam_size?: string;
};

const SIZES: Record<string, [number, number]> = {
	"300x250": [300, 250],
	"320x50": [320, 50],
	"468x60": [468, 60],
	"728x90": [728, 90],
};

const PATH_RE = /^\/\d{4,20}(?:\/[A-Za-z0-9_\-\.]+){1,4}$/;

export function gamSize(slot: GamSlot | undefined, fallback = "300x250"): [number, number] {
	const key = String(slot?.gam_size || fallback);
	return SIZES[key] || SIZES[fallback] || SIZES["300x250"];
}

export function gamPathValid(path: string): boolean {
	return path === "test-local" || PATH_RE.test(path);
}

function esc(v: string) {
	return v.replace(/[^A-Za-z0-9_\-\./]/g, "");
}

/**
 * Google Ad Manager (GPT) banner inside a sandboxed srcdoc iframe.
 * Reports "empty" when GPT fails to load, errors, or returns no fill, so the caller can collapse it.
 * The sandbox has no allow-same-origin: a srcdoc frame with allow-scripts + allow-same-origin
 * could reach the app page and remove its own sandbox. GPT still runs scripts and opens clicks
 * as popups, which the desktop app sends to the system browser.
 */
export function GamBanner({
	slot,
	fallbackSize = "300x250",
	onEmpty,
	onFilled,
}: {
	slot: GamSlot;
	fallbackSize?: string;
	onEmpty?: () => void;
	onFilled?: () => void;
}) {
	const path = String(slot.gam_path || "").trim();
	const [w, h] = gamSize(slot, fallbackSize);
	const valid = gamPathValid(path);
	const test = path === "test-local";
	const [state, setState] = useState<"loading" | "filled" | "empty">("loading");
	const frameRef = useRef<HTMLIFrameElement>(null);
	const wrapRef = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(1);

	useEffect(() => {
		setState("loading");
		if (!valid) {
			setState("empty");
			return;
		}
		let done = false;
		const finish = (next: "filled" | "empty") => {
			if (done) return;
			done = true;
			setState(next);
			if (next === "empty") onEmpty?.();
			else onFilled?.();
		};
		const onMsg = (ev: MessageEvent) => {
			if (ev.source !== frameRef.current?.contentWindow) return;
			const data = ev.data as { phGam?: string } | null;
			if (!data || typeof data.phGam !== "string") return;
			if (data.phGam === "filled") finish("filled");
			if (data.phGam === "empty") finish("empty");
		};
		window.addEventListener("message", onMsg);
		const timer = window.setTimeout(() => finish("empty"), 9000);
		return () => {
			window.removeEventListener("message", onMsg);
			window.clearTimeout(timer);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [path, valid, w, h]);

	useEffect(() => {
		const el = wrapRef.current;
		if (!el) return;
		const fit = () => {
			const avail = el.clientWidth;
			setScale(avail > 0 && avail < w ? avail / w : 1);
		};
		fit();
		const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
		ro?.observe(el);
		return () => ro?.disconnect();
	}, [w, state]);

	if (!valid || state === "empty") return null;

	const srcdoc = test
		? '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;font-family:Inter,system-ui,sans-serif}a{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;box-sizing:border-box;border:2px dashed #94a3b8;background:#f8fafc;color:#334155;text-decoration:none;text-align:center;padding:6px}b{font-size:14px}span{font-size:11px;color:#64748b}</style></head><body><a href="https://example.com/" target="_blank" rel="noopener"><b>TEST GAM BANNER ' +
			w +
			"x" +
			h +
			'</b><span>Local test frame - not a real Google ad</span></a><script>parent.postMessage({phGam:"filled"},"*");<\/script></body></html>'
		: '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' https://securepubads.g.doubleclick.net https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com; frame-src https:; img-src https: data:; connect-src https:; style-src \'unsafe-inline\' https:; font-src https: data:;"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body><div id="ph-gam"></div><script>window.googletag=window.googletag||{cmd:[]};function phDone(ok){parent.postMessage({phGam:ok?"filled":"empty"},"*");}googletag.cmd.push(function(){try{googletag.setConfig({safeFrame:{forceSafeFrame:true}});var s=googletag.defineSlot("' +
			esc(path) +
			'",[' +
			w +
			"," +
			h +
			'],"ph-gam");if(!s){phDone(false);return;}s.addService(googletag.pubads());googletag.pubads().addEventListener("slotRenderEnded",function(e){phDone(!e.isEmpty);});googletag.enableServices();googletag.display("ph-gam");}catch(err){phDone(false);}});<\/script><script async src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" onerror="parent.postMessage({phGam:\'empty\'},\'*\')"><\/script></body></html>';

	return (
		<div
			ref={wrapRef}
			className="gam-banner"
			data-ad-network="gam"
			data-gam-state={state}
			style={{
				width: "100%",
				maxWidth: w,
				height: state === "filled" ? Math.round(h * scale) : 0,
				overflow: "hidden",
				visibility: state === "filled" ? "visible" : "hidden",
			}}
		>
			<iframe
				ref={frameRef}
				title="Advertisement"
				srcDoc={srcdoc}
				sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
				referrerPolicy="no-referrer-when-downgrade"
				width={w}
				height={h}
				style={{ width: w, height: h, border: 0, display: "block", transform: "scale(" + scale + ")", transformOrigin: "top left" }}
			/>
		</div>
	);
}
