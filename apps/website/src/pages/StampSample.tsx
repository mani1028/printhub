import { useId } from "react";

/** Generic on-screen illustration only. Never included in PDF, Print now or Send to shop. */
export function StampSample({ width, height, faint = false }: { width: number; height: number; faint?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const w = width;
  const h = height;
  const cx = w / 2;
  const r = Math.max(4, Math.min(h * 0.31, w * 0.13));
  const cy = h * 0.40;
  const ink = "#5f7d78";
  const waves: string[] = [];
  const count = Math.max(8, Math.ceil(h / 14));
  for (let band = 0; band < 2; band++) {
    for (let i = 0; i <= count; i++) {
      const base = (i / count) * h;
      let d = "";
      for (let x = 0; x <= w + 12; x += 12) {
        const y = base + 7 * Math.sin(x / 38 + (band ? 1.6 : 0)) + 5 * Math.sin(x / 91 + i * 0.35 + band * Math.PI);
        d += (x === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
      }
      waves.push(d);
    }
  }
  let rosette = "";
  for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI * 2;
    const rr = r * (1.02 + 0.045 * Math.cos(a * 18));
    rosette += (i === 0 ? "M" : "L") + (cx + Math.cos(a) * rr).toFixed(1) + " " + (cy + Math.sin(a) * rr).toFixed(1);
  }
  rosette += "Z";
  const valueY = Math.min(h * 0.83, cy + r * 1.3 + h * 0.04);
  const fs = Math.max(6, Math.min(22, h * 0.075));

  return (
    <svg width="100%" height="100%" viewBox={"0 0 " + w + " " + h} preserveAspectRatio="none" aria-hidden focusable="false" style={{ display: "block" }}>
      <defs>
        <linearGradient id={uid + "-bg"} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#eef7f0" />
          <stop offset="100%" stopColor="#f3eefa" />
        </linearGradient>
        <clipPath id={uid + "-clip"}><rect x="0" y="0" width={w} height={h} /></clipPath>
        <path id={uid + "-arc"} d={"M " + (cx - r * 0.70) + " " + cy + " A " + r * 0.70 + " " + r * 0.70 + " 0 0 1 " + (cx + r * 0.70) + " " + cy} />
      </defs>
      <g clipPath={"url(#" + uid + "-clip)"}>
        {!faint && <rect x="0" y="0" width={w} height={h} fill={"url(#" + uid + "-bg)"} />}
        {!faint && <g fill="none" stroke="#a8bdb5" strokeWidth="0.8" opacity="0.38">{waves.map((d, i) => <path key={i} d={d} />)}</g>}
        <rect x="5" y="5" width={Math.max(0, w - 10)} height={Math.max(0, h - 10)} rx="5" fill="none" stroke={ink} strokeWidth="1.6" opacity={faint ? 0.7 : 0.75} />
        <rect x="11" y="11" width={Math.max(0, w - 22)} height={Math.max(0, h - 22)} rx="3" fill="none" stroke={ink} strokeWidth="0.8" opacity="0.7" />
        <g fill="none" stroke={ink}>
          <path d={rosette} fill={faint ? "none" : "rgba(255,255,255,0.72)"} strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={r * 0.90} strokeWidth="1" />
          <circle cx={cx} cy={cy} r={r * 0.52} strokeWidth="0.8" strokeDasharray="2 3" />
          <path d={"M " + (cx - r * 1.25) + " " + cy + " H " + (cx - r * 2.2) + " M " + (cx + r * 1.25) + " " + cy + " H " + (cx + r * 2.2)} strokeWidth="0.8" opacity="0.6" />
          <path d={"M " + (cx - r * 1.35) + " " + cy + " l " + (-r * 0.12) + " " + (-r * 0.10) + " l " + (-r * 0.12) + " " + r * 0.10 + " l " + r * 0.12 + " " + r * 0.10 + " Z"} fill={faint ? "none" : ink} strokeWidth="0.8" />
          <path d={"M " + (cx + r * 1.35) + " " + cy + " l " + r * 0.12 + " " + (-r * 0.10) + " l " + r * 0.12 + " " + r * 0.10 + " l " + (-r * 0.12) + " " + r * 0.10 + " Z"} fill={faint ? "none" : ink} strokeWidth="0.8" />
        </g>
        {!faint && (
          <>
            <text fill="#45635e" fontFamily="Times New Roman, Times, serif" fontWeight="700" fontSize={r * 0.19} letterSpacing={r * 0.012}>
              <textPath href={"#" + uid + "-arc"} startOffset="50%" textAnchor="middle">STAMP PAPER</textPath>
            </text>
            <text x={cx} y={cy + r * 0.14} fill="#45635e" textAnchor="middle" fontFamily="Times New Roman, Times, serif" fontSize={r * 0.43}>✦</text>
            <path d={"M " + (cx - r * 0.35) + " " + (cy + r * 0.67) + " Q " + cx + " " + (cy + r * 0.82) + " " + (cx + r * 0.35) + " " + (cy + r * 0.67)} fill="none" stroke={ink} strokeWidth="1" />
            <text x={cx} y={valueY} fill="#3f5c57" textAnchor="middle" fontFamily="Times New Roman, Times, serif" fontSize={fs}>₹ ______</text>
          </>
        )}
        <text x={w - 20} y={Math.min(h - 16, 20 + Math.max(9, Math.min(13, h * 0.045)))} textAnchor="end" fill="#526b67" fontFamily="Arial, sans-serif" fontSize={Math.max(9, Math.min(13, h * 0.045))}>Sample – not printed</text>
      </g>
    </svg>
  );
}
