import type { IndicEngine, IndicFont } from "./indic";
// Tiny client-side PDF writer for PrintHub free templates.
// Loaded only with the lazy template pages and only used when "Download PDF" is pressed.
// Uses the built-in PDF fonts (Times, Helvetica), so no font files are downloaded.

export type Run = { text: string; b?: boolean; i?: boolean };
export type Align = "left" | "center" | "right" | "justify";
export type Block =
  | { t: "h1"; text: string; align?: Align; size?: number; color?: string; font?: "serif" | "sans"; caps?: boolean; spacing?: number }
  | { t: "sub"; text: string; align?: Align; size?: number; color?: string }
  | { t: "p"; runs: Run[]; align?: Align; size?: number; gap?: number; indent?: number }
  | { t: "h2"; text: string; style?: "underline" | "bar" | "plain"; color?: string }
  | { t: "kv"; rows: [string, string][]; labelWidth?: number; size?: number }
  | { t: "table"; head?: string[]; rows: string[][]; widths: number[]; align?: ("left" | "right" | "center")[]; size?: number; total?: boolean; noBorderCols?: number[] }
  | { t: "ul"; items: string[]; size?: number }
  | { t: "sign"; left?: string[]; right?: string[]; gap?: number }
  | { t: "rule"; color?: string; weight?: number }
  | { t: "space"; h: number }
  | { t: "band"; title: string; lines: string[]; color?: string }
  /** JPEG image (data URL), w/h in points. */
  | { t: "image"; src: string; w: number; h: number; align?: "left" | "center" | "right"; border?: boolean; gap?: number; overlay?: boolean }
  /** Signature image (JPEG data URL) drawn above a signature line. */
  | { t: "sigimg"; src: string; w: number; h: number; align?: "left" | "right" };

export type DocSpec = {
  blocks: Block[];
  font?: "serif" | "sans";
  margin?: number; // points
  footer?: string;
  /** Set for Hindi (deva) / Telugu documents: text is shaped and drawn with embedded Noto fonts. */
  indic?: "deva" | "telugu";
  /** Page size in points (default A4). Used for stamp paper, e.g. Legal 612 x 1008. */
  page?: { w: number; h: number };
  /** Extra blank space at the top, in points: [page 1, later pages]. Used for stamp paper. */
  topSpace?: [number, number];
};

export const A4 = { w: 595.28, h: 841.89 };

// Adobe core font widths (per 1000 units) for codes 32..126.
const W: Record<string, number[]> = {
  Times: [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541],
  "Times-Bold": [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520],
  "Times-Italic": [250,333,420,500,500,833,778,214,333,333,500,675,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,675,675,675,500,920,611,611,667,722,611,611,722,722,333,444,667,556,833,667,722,611,722,611,500,556,722,611,833,611,556,556,389,278,389,422,500,333,500,500,444,500,444,278,500,500,278,278,444,278,722,500,500,500,500,389,389,278,500,444,667,444,444,389,400,275,400,541],
  "Times-BoldItalic": [250,389,555,500,500,833,778,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,832,667,667,667,722,667,667,722,778,389,500,667,611,889,722,722,611,722,667,556,611,722,722,889,722,611,611,333,278,333,570,500,333,500,500,444,500,444,333,500,556,278,278,500,278,778,556,500,500,500,389,389,278,556,444,667,500,444,389,348,220,348,570],
  Helvetica: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  "Helvetica-Bold": [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584],
};
W["Helvetica-Oblique"] = W.Helvetica;
W["Helvetica-BoldOblique"] = W["Helvetica-Bold"];

const REPL: Record<string, string> = {
  "\u20b9": "Rs. ", "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-",
  "\u2026": "...", "\u00a0": " ", "\u2022": "-", "\u2192": "->", "\u2713": "", "\t": "  ",
};
const WIN: Record<string, number> = { "\u00d7": 0xd7, "\u00f7": 0xf7 };

/** Normalise text to characters the core PDF fonts can draw. */
export function pdfSafe(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    if (REPL[ch] !== undefined) { out += REPL[ch]; continue; }
    const c = ch.charCodeAt(0);
    if (c === 10) { out += "\n"; continue; }
    if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) { out += ch; continue; }
    if (WIN[ch] !== undefined) { out += String.fromCharCode(WIN[ch]); continue; }
    // Indic scripts are kept only when an Indic engine is active (Hindi / Telugu documents).
    if (INDIC && ((c >= 0x0900 && c <= 0x097f) || (c >= 0x0c00 && c <= 0x0c7f) || c === 0x200c || c === 0x200d)) { out += ch; continue; }
    // Drop other scripts (e.g. Hindi) rather than draw broken boxes.
  }
  return out;
}

type FontName = keyof typeof W;
let INDIC: IndicEngine | null = null;
const isIndicChar = (ch: string) => { const c = ch.charCodeAt(0); return (c >= 0x0900 && c <= 0x097f) || (c >= 0x0c00 && c <= 0x0c7f) || c === 0x200c || c === 0x200d; };
function indicFont(bold?: boolean): IndicFont { return bold ? INDIC!.bold : INDIC!.regular; }
/** Split into runs of Indic-font text and plain core-font text. Latin stays in the core font. */
function scriptRuns(text: string): { text: string; indic: boolean }[] {
  const out: { text: string; indic: boolean }[] = [];
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    let ind = isIndicChar(ch);
    const last = out[out.length - 1];
    if (!ind && last && last.indic && !(c >= 65 && c <= 90) && !(c >= 97 && c <= 122) && c < 0x0900) ind = true;
    if (last && last.indic === ind) last.text += ch; else out.push({ text: ch, indic: ind });
  }
  return out;
}
function shapedWidth(text: string, bold: boolean | undefined, size: number) {
  let w = 0;
  for (const r of scriptRuns(text)) {
    if (r.indic) { for (const g of indicFont(bold).shape(r.text)) w += (g.xa * size) / 1000; }
    else w += textWidthCore(r.text, bold, size);
  }
  return w;
}
function fontName(family: "serif" | "sans", b?: boolean, i?: boolean): FontName {
  if (family === "serif") return b && i ? "Times-BoldItalic" : b ? "Times-Bold" : i ? "Times-Italic" : "Times";
  return b && i ? "Helvetica-BoldOblique" : b ? "Helvetica-Bold" : i ? "Helvetica-Oblique" : "Helvetica";
}
function charW(font: FontName, ch: string, size: number) {
  const c = ch.charCodeAt(0);
  const arr = W[font];
  const w = c >= 32 && c <= 126 ? arr[c - 32] : c === 0xa0 ? arr[0] : 556;
  return (w * size) / 1000;
}
function textWidthCore(text: string, bold: boolean | undefined, size: number) {
  const font = fontName("serif", bold);
  let w = 0;
  for (const ch of text) w += charW(font, ch, size);
  return w;
}
export function textWidth(text: string, font: FontName, size: number) {
  if (INDIC) return shapedWidth(text, /Bold/.test(font), size);
  let w = 0;
  for (const ch of text) w += charW(font, ch, size);
  return w;
}

type Tok = { text: string; b?: boolean; i?: boolean; space?: boolean; w: number };
function tokenize(runs: Run[], family: "serif" | "sans", size: number): Tok[][] {
  // returns paragraphs split on \n
  const paras: Tok[][] = [[]];
  for (const r of runs) {
    const parts = pdfSafe(r.text).split("\n");
    parts.forEach((part, pi) => {
      if (pi > 0) paras.push([]);
      for (const piece of part.split(/(\s+)/)) {
        if (!piece) continue;
        const space = /^\s+$/.test(piece);
        const f = fontName(family, r.b, r.i);
        paras[paras.length - 1].push({ text: space ? " " : piece, b: r.b, i: r.i, space, w: textWidth(space ? " " : piece, f, size) });
      }
    });
  }
  return paras;
}

type Line = { toks: Tok[]; width: number; last: boolean };
function wrap(runs: Run[], family: "serif" | "sans", size: number, maxW: number): Line[] {
  const lines: Line[] = [];
  for (const para of tokenize(runs, family, size)) {
    let cur: Tok[] = [];
    let w = 0;
    const flush = (last: boolean) => {
      while (cur.length && cur[cur.length - 1].space) { w -= cur[cur.length - 1].w; cur.pop(); }
      lines.push({ toks: cur, width: w, last });
      cur = []; w = 0;
    };
    for (const tk of para) {
      if (tk.space) { if (cur.length) { cur.push(tk); w += tk.w; } continue; }
      if (w + tk.w > maxW && cur.some((t) => !t.space)) {
        while (cur.length && cur[cur.length - 1].space) { w -= cur[cur.length - 1].w; cur.pop(); }
        flush(false);
      }
      if (tk.w > maxW) {
        // very long word: break by character
        let piece = "";
        for (const ch of tk.text) {
          const cw = charW(fontName(family, tk.b, tk.i), ch, size);
          if (w + cw > maxW && piece) { cur.push({ ...tk, text: piece, w }); flush(false); piece = ""; w = 0; }
          piece += ch; w += cw;
        }
        if (piece) cur.push({ ...tk, text: piece, w: textWidth(piece, fontName(family, tk.b, tk.i), size) });
        continue;
      }
      cur.push(tk); w += tk.w;
    }
    flush(true);
  }
  return lines;
}

function hex(color: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!m) return "0 0 0";
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(" ");
}
function esc(s: string) {
  let o = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (ch === "(" || ch === ")" || ch === "\\") o += "\\" + ch;
    else if (c > 126) o += "\\" + c.toString(8).padStart(3, "0");
    else o += ch;
  }
  return o;
}
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

type ImgRes = { name: string; bytes: Uint8Array; w: number; h: number };
const IMAGES: ImgRes[] = [];
const EMBED: { font: IndicFont; bold: boolean }[] = [];

function jpegInfo(dataUrl: string): ImgRes | null {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const bin = atob(m[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  let i = 2, w = 0, h = 0;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      h = (bytes[i + 5] << 8) | bytes[i + 6];
      w = (bytes[i + 7] << 8) | bytes[i + 8];
      break;
    }
    i += 2 + len;
  }
  if (!w || !h) return null;
  const existing = IMAGES.find((im) => im.bytes.length === bytes.length && im.bytes.every((b, k) => b === bytes[k]));
  if (existing) return existing;
  const res = { name: "Im" + (IMAGES.length + 1), bytes, w, h };
  IMAGES.push(res);
  return res;
}

class Page {
  ops: string[] = [];
  image(x: number, y: number, w: number, h: number, src: string) {
    const im = jpegInfo(src);
    if (!im) return;
    this.ops.push("q " + f2(w) + " 0 0 " + f2(h) + " " + f2(x) + " " + f2(y) + " cm /" + im.name + " Do Q");
  }
  indicText(x: number, y: number, s: string, bold: boolean, size: number, color: string) {
    let cx = x;
    for (const r of scriptRuns(s)) {
      if (!r.indic) {
        this.coreText(cx, y, r.text, fontName("serif", bold), size, color);
        cx += textWidthCore(r.text, bold, size);
        continue;
      }
      const f = indicFont(bold);
      if (!EMBED.some((e) => e.font === f)) EMBED.push({ font: f, bold });
      const tag = f === INDIC!.bold ? "IB" : "IR";
      for (const g of f.shape(r.text)) {
        f.used.add(g.gid);
        const gx = cx + (g.xo * size) / 1000;
        const gy = y + (g.yo * size) / 1000;
        this.ops.push("BT /" + tag + " " + f2(size) + " Tf " + hex(color) + " rg 1 0 0 1 " + f2(gx) + " " + f2(gy) + " Tm <" + g.gid.toString(16).padStart(4, "0") + "> Tj ET");
        cx += (g.xa * size) / 1000;
      }
    }
  }
  coreText(x: number, y: number, s: string, font: FontName, size: number, color = "#111827", spacing = 0) {
    if (!s) return;
    this.ops.push("BT /" + font + " " + f2(size) + " Tf " + hex(color) + " rg " + f2(spacing) + " Tc " + f2(x) + " " + f2(y) + " Td (" + esc(s) + ") Tj ET");
  }
  text(x: number, y: number, s: string, font: FontName, size: number, color = "#111827", spacing = 0) {
    if (!s) return;
    if (INDIC) {
      this.indicText(x, y, s, /Bold/.test(font), size, color);
      return;
    }
    this.ops.push("BT /" + font + " " + f2(size) + " Tf " + hex(color) + " rg " + f2(spacing) + " Tc " + f2(x) + " " + f2(y) + " Td (" + esc(s) + ") Tj ET");
  }
  line(x1: number, y1: number, x2: number, y2: number, color = "#111827", weight = 0.8) {
    this.ops.push(hex(color) + " RG " + f2(weight) + " w " + f2(x1) + " " + f2(y1) + " m " + f2(x2) + " " + f2(y2) + " l S");
  }
  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string, weight = 0.6) {
    let s = "";
    if (fill) s += hex(fill) + " rg ";
    if (stroke) s += hex(stroke) + " RG " + f2(weight) + " w ";
    s += f2(x) + " " + f2(y) + " " + f2(w) + " " + f2(h) + " re " + (fill && stroke ? "B" : fill ? "f" : "S");
    this.ops.push(s);
  }
}

export function buildPdf(spec: DocSpec, indic: IndicEngine | null = null): Uint8Array {
  INDIC = spec.indic && indic ? indic : null;
  IMAGES.length = 0;
  EMBED.length = 0;
  if (INDIC) { INDIC.regular.used.clear(); INDIC.bold.used.clear(); }
  try {
    return buildPdfInner(spec);
  } finally {
    INDIC = null;
  }
}

function buildPdfInner(spec: DocSpec): Uint8Array {
  const family = spec.font ?? "serif";
  const M = spec.margin ?? 56;
  const PW = spec.page?.w ?? A4.w;
  const PH = spec.page?.h ?? A4.h;
  const pages: Page[] = [];
  let page = new Page();
  pages.push(page);
  const top = PH - M;
  const bottom = M + 10;
  let y = top - (spec.topSpace?.[0] ?? 0);
  const L = M;
  const R = PW - M;
  const CW = R - L;
  const newPage = () => { page = new Page(); pages.push(page); y = top - (spec.topSpace?.[1] ?? 0); };
  const need = (h: number) => { if (y - h < bottom) newPage(); };

  const drawLines = (lines: Line[], x: number, w: number, size: number, align: Align, color: string, lh: number, fam = family) => {
    for (const ln of lines) {
      need(lh);
      y -= lh;
      let cx = x;
      let extra = 0;
      if (align === "center") cx = x + (w - ln.width) / 2;
      else if (align === "right") cx = x + w - ln.width;
      else if (align === "justify" && !ln.last) {
        const spaces = ln.toks.filter((t) => t.space).length;
        if (spaces) extra = Math.min((w - ln.width) / spaces, size * 1.2);
      }
      // merge adjacent tokens with same style
      let buf = ""; let cur: Tok | null = null; let bx = cx;
      const flushBuf = () => {
        if (cur && buf) page.text(bx, y, buf, fontName(fam, cur.b, cur.i), size, color);
        buf = "";
      };
      for (const tk of ln.toks) {
        if (!cur || cur.b !== tk.b || cur.i !== tk.i) { flushBuf(); cur = tk; bx = cx; }
        buf += tk.text;
        cx += tk.w + (tk.space ? extra : 0);
      }
      flushBuf();
    }
  };

  for (const b of spec.blocks) {
    switch (b.t) {
      case "band": {
        const h = 34 + b.lines.length * 15 + 18;
        need(h + 10);
        page.rect(0, y - h, PW, h + (pages.length === 1 && y === top ? M : 0), b.color ?? "#1d4ed8");
        let ty = y - 34;
        const tSize = 26;
        page.text((PW - textWidth(pdfSafe(b.title), "Helvetica-Bold", tSize)) / 2, ty - 4, pdfSafe(b.title), "Helvetica-Bold", tSize, "#ffffff");
        ty -= 26;
        for (const ln of b.lines) {
          const s = pdfSafe(ln);
          page.text((PW - textWidth(s, "Helvetica", 10.5)) / 2, ty, s, "Helvetica", 10.5, "#e8efff");
          ty -= 15;
        }
        y -= h + 18;
        break;
      }
      case "h1": {
        const size = b.size ?? 20;
        const fam = b.font ?? family;
        const text = b.caps ? b.text.toUpperCase() : b.text;
        const lines = wrap([{ text, b: true }], fam, size, CW);
        const lh = size * 1.25;
        need(lines.length * lh + 6);
        y -= 4;
        for (const ln of lines) {
          y -= lh;
          const s = ln.toks.map((t) => t.text).join("");
          const sp = b.spacing ?? 0;
          const wpx = textWidth(s, fontName(fam, true), size) + sp * Math.max(0, s.length - 1);
          const align = b.align ?? "center";
          const x = align === "center" ? L + (CW - wpx) / 2 : align === "right" ? R - wpx : L;
          page.text(x, y, s, fontName(fam, true), size, b.color ?? "#111827", sp);
        }
        y -= 6;
        break;
      }
      case "sub": {
        const size = b.size ?? 11;
        drawLines(wrap([{ text: b.text }], family, size, CW), L, CW, size, b.align ?? "center", b.color ?? "#374151", size * 1.35);
        y -= 4;
        break;
      }
      case "h2": {
        const size = 12;
        need(size * 3.2);
        y -= 10;
        const s = pdfSafe(b.text);
        if (b.style === "bar") {
          page.rect(L, y - 19, CW, 19, "#eef3fd");
          page.text(L + 8, y - 13.5, s.toUpperCase(), fontName("sans", true), 10.5, b.color ?? "#1d4ed8", 0.6);
          y -= 25;
        } else {
          y -= size * 1.2;
          page.text(L, y, b.style === "plain" ? s : s.toUpperCase(), fontName(family, true), size, b.color ?? "#111827", 0.4);
          if (b.style !== "plain") page.line(L, y - 4, R, y - 4, "#9ca3af", 0.6);
          y -= 9;
        }
        break;
      }
      case "p": {
        const size = b.size ?? 11;
        const ind = b.indent ?? 0;
        drawLines(wrap(b.runs, family, size, CW - ind), L + ind, CW - ind, size, b.align ?? "justify", "#111827", size * 1.42);
        y -= b.gap ?? 5;
        break;
      }
      case "ul": {
        const size = b.size ?? 11;
        for (const it of b.items) {
          const lines = wrap([{ text: it }], family, size, CW - 16);
          const before = pages.length;
          need(size * 1.42);
          if (pages.length === before) {
            const cx = L + 6, cy = y - size * 1.42 + size * 0.32, r = size * 0.11, k = r * 0.5523;
            page.ops.push(hex("#111827") + " rg " + [f2(cx + r) + " " + f2(cy) + " m",
              f2(cx + r) + " " + f2(cy + k) + " " + f2(cx + k) + " " + f2(cy + r) + " " + f2(cx) + " " + f2(cy + r) + " c",
              f2(cx - k) + " " + f2(cy + r) + " " + f2(cx - r) + " " + f2(cy + k) + " " + f2(cx - r) + " " + f2(cy) + " c",
              f2(cx - r) + " " + f2(cy - k) + " " + f2(cx - k) + " " + f2(cy - r) + " " + f2(cx) + " " + f2(cy - r) + " c",
              f2(cx + k) + " " + f2(cy - r) + " " + f2(cx + r) + " " + f2(cy - k) + " " + f2(cx + r) + " " + f2(cy) + " c", "f"].join(" "));
          }
          drawLines(lines, L + 16, CW - 16, size, "left", "#111827", size * 1.42);
          y -= 2;
        }
        y -= 4;
        break;
      }
      case "kv": {
        const size = b.size ?? 11;
        const lw = b.labelWidth ?? 170;
        for (const [k, v] of b.rows) {
          const kl = wrap([{ text: k }], family, size, lw - 14);
          const vl = wrap([{ text: v || " " }], family, size, CW - lw - 10);
          const n = Math.max(kl.length, vl.length);
          need(n * size * 1.4 + 2);
          const y0 = y;
          drawLines(kl, L, lw - 14, size, "left", "#111827", size * 1.4);
          y = y0;
          // colon
          page.text(L + lw - 10, y0 - size * 1.4, ":", fontName(family), size);
          drawLines(vl, L + lw, CW - lw, size, "left", "#111827", size * 1.4);
          y -= 1.5;
        }
        y -= 5;
        break;
      }
      case "table": {
        const size = b.size ?? 10;
        const total = b.widths.reduce((a, c) => a + c, 0);
        const ws = b.widths.map((w) => (w / total) * CW);
        const pad = 5;
        const lh = size * 1.35;
        const rowCells = (cells: string[], bold: boolean) =>
          cells.map((c, i) => wrap([{ text: c, b: bold }], family, size, ws[i] - pad * 2));
        const drawRow = (cells: string[], bold: boolean, fill?: string) => {
          const wrapped = rowCells(cells, bold);
          const n = Math.max(1, ...wrapped.map((c) => c.length));
          const rh = n * lh + pad * 1.6;
          if (y - rh < bottom) newPage();
          let x = L;
          for (let i = 0; i < ws.length; i++) {
            if (!b.noBorderCols?.includes(i)) page.rect(x, y - rh, ws[i], rh, fill, "#9ca3af", 0.6); else if (fill) page.rect(x, y - rh, ws[i], rh, fill);
            const al = bold && b.head ? "center" : b.align?.[i] ?? "left";
            const lines = wrapped[i] ?? [];
            let ty = y - pad * 0.8;
            for (const ln of lines) {
              ty -= lh;
              const s = ln.toks.map((t) => t.text).join("");
              const f = fontName(family, bold);
              const tw = textWidth(s, f, size);
              const tx = al === "right" ? x + ws[i] - pad - tw : al === "center" ? x + (ws[i] - tw) / 2 : x + pad;
              page.text(tx, ty + lh * 0.22, s, f, size);
            }
            x += ws[i];
          }
          y -= rh;
        };
        need(lh * 4);
        if (b.head) drawRow(b.head, true, "#eef3fd");
        b.rows.forEach((r, idx) => drawRow(r, Boolean(b.total && idx === b.rows.length - 1), b.total && idx === b.rows.length - 1 ? "#f8fafc" : undefined));
        y -= 8;
        break;
      }
      case "sign": {
        const gap = b.gap ?? 46;
        const size = 11;
        const linesL = b.left ?? [];
        const linesR = b.right ?? [];
        const n = Math.max(linesL.length, linesR.length);
        need(gap + n * size * 1.4 + 6);
        y -= gap;
        const y0 = y;
        linesL.forEach((s, i) => page.text(L, y0 - i * size * 1.4, pdfSafe(s), fontName(family, i === 0), size));
        linesR.forEach((s, i) => {
          const t = pdfSafe(s);
          page.text(R - Math.max(150, textWidth(t, fontName(family, i === 0), size)), y0 - i * size * 1.4, t, fontName(family, i === 0), size);
        });
        y = y0 - n * size * 1.4 - 4;
        break;
      }
      case "rule": {
        need(10);
        y -= 6;
        page.line(L, y, R, y, b.color ?? "#111827", b.weight ?? 0.8);
        y -= 6;
        break;
      }
      case "image": {
        const h = b.h;
        if (!b.overlay) need(h + 4);
        const x = b.align === "right" ? R - b.w : b.align === "center" ? L + (CW - b.w) / 2 : L;
        page.image(x, y - h, b.w, h, b.src);
        if (b.border !== false) page.rect(x, y - h, b.w, h, undefined, "#9ca3af", 0.6);
        if (!b.overlay) y -= h + (b.gap ?? 6);
        break;
      }
      case "sigimg": {
        const h = b.h;
        need(h + 2);
        const x = b.align === "left" ? L : R - Math.max(150, b.w);
        page.image(x, y - h, b.w, h, b.src);
        y -= h;
        break;
      }
      case "space": {
        y -= b.h;
        break;
      }
    }
  }

  if (spec.footer) {
    pages.forEach((p, i) => {
      const s = pdfSafe(spec.footer!.replace("{page}", String(i + 1)).replace("{pages}", String(pages.length)));
      p.text((PW - textWidth(s, "Helvetica", 8)) / 2, 30, s, "Helvetica", 8, "#9ca3af");
    });
  }

  // Serialise (binary-safe: streams may hold font or JPEG bytes)
  const te = new TextEncoder();
  const objs: (string | Uint8Array)[] = [];
  const fonts: FontName[] = ["Times", "Times-Bold", "Times-Italic", "Times-BoldItalic", "Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"];
  let next = 3 + pages.length * 2;
  const fontStart = next;
  next += fonts.length;
  const indicObjs = EMBED.map((e) => ({ tag: e.bold ? "IB" : "IR", font: e.font, subset: SUBSETS.get(e.font) ?? e.font.bytes }));
  const indicStart = next;
  next += indicObjs.length * 5;
  const imgStart = next;
  next += IMAGES.length;
  let fontRes = fonts.map((f, i) => "/" + f + " " + (fontStart + i) + " 0 R").join(" ");
  indicObjs.forEach((e, i) => { fontRes += " /" + e.tag + " " + (indicStart + i * 5) + " 0 R"; });
  const xobjRes = IMAGES.length ? " /XObject << " + IMAGES.map((im, i) => "/" + im.name + " " + (imgStart + i) + " 0 R").join(" ") + " >>" : "";
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = "<< /Type /Pages /Kids [" + pages.map((_, i) => (3 + i * 2) + " 0 R").join(" ") + "] /Count " + pages.length + " >>";
  pages.forEach((p, i) => {
    const pid = 3 + i * 2;
    const cid = pid + 1;
    objs[pid] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + f2(PW) + " " + f2(PH) + "] /Resources << /Font << " + fontRes + " >>" + xobjRes + " >> /Contents " + cid + " 0 R >>";
    const stream = p.ops.join("\n");
    objs[cid] = "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream";
  });
  fonts.forEach((f, i) => {
    objs[fontStart + i] = "<< /Type /Font /Subtype /Type1 /BaseFont /" + f + " /Encoding /WinAnsiEncoding >>";
  });
  const streamObj = (dict: string, data: Uint8Array) => {
    const head = te.encode(dict + "\nstream\n");
    const tail = te.encode("\nendstream");
    const all = new Uint8Array(head.length + data.length + tail.length);
    all.set(head, 0); all.set(data, head.length); all.set(tail, head.length + data.length);
    return all;
  };
  indicObjs.forEach((e, i) => {
    const base = indicStart + i * 5;
    const type0 = base, cid = base + 1, desc = base + 2, file = base + 3, tu = base + 4;
    objs[type0] = "<< /Type /Font /Subtype /Type0 /BaseFont /" + e.font.name + " /Encoding /Identity-H /DescendantFonts [" + cid + " 0 R] /ToUnicode " + tu + " 0 R >>";
    const used = [...e.font.used].sort((x, y) => x - y);
    const widths = used.map((g) => g + " [" + Math.round(glyphAdvance(e.font, g)) + "]").join(" ");
    objs[cid] = "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /" + e.font.name + " /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor " + desc + " 0 R /DW 1000 /W [" + widths + "] /CIDToGIDMap /Identity >>";
    objs[desc] = "<< /Type /FontDescriptor /FontName /" + e.font.name + " /Flags 4 /FontBBox [-1000 " + Math.round(e.font.descent) + " 2000 " + Math.round(e.font.ascent) + "] /ItalicAngle 0 /Ascent " + Math.round(e.font.ascent) + " /Descent " + Math.round(e.font.descent) + " /CapHeight 700 /StemV 80 /FontFile2 " + file + " 0 R >>";
    objs[file] = streamObj("<< /Length " + e.subset.length + " /Length1 " + e.subset.length + " >>", e.subset);
    const cmap = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n";
    objs[tu] = "<< /Length " + cmap.length + " >>\nstream\n" + cmap + "endstream";
  });
  IMAGES.forEach((im, i) => {
    objs[imgStart + i] = streamObj("<< /Type /XObject /Subtype /Image /Width " + im.w + " /Height " + im.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + im.bytes.length + " >>", im.bytes);
  });
  const infoId = next;
  objs[infoId] = "<< /Producer (PrintHub free templates) /Creator (PrintHub) >>";

  const parts: Uint8Array[] = [];
  let pos = 0;
  const push = (d: string | Uint8Array) => { const bb = typeof d === "string" ? te.encode(d) : d; parts.push(bb); pos += bb.length; };
  push("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = pos;
    push(i + " 0 obj\n");
    push(objs[i] ?? "");
    push("\nendobj\n");
  }
  const xref = pos;
  let x = "xref\n0 " + objs.length + "\n0000000000 65535 f \n";
  for (let i = 1; i < objs.length; i++) x += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  x += "trailer\n<< /Size " + objs.length + " /Root 1 0 R /Info " + infoId + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  push(x);
  const outBytes = new Uint8Array(pos);
  let o = 0;
  for (const pp of parts) { outBytes.set(pp, o); o += pp.length; }
  return outBytes;
}

const SUBSETS = new Map<IndicFont, Uint8Array>();
const ADV = new WeakMap<IndicFont, Map<number, number>>();
function glyphAdvance(f: IndicFont, gid: number) {
  let m = ADV.get(f);
  if (!m) { m = new Map(); ADV.set(f, m); }
  if (m.has(gid)) return m.get(gid)!;
  const bb = f.bytes;
  const dv = new DataView(bb.buffer, bb.byteOffset, bb.byteLength);
  const n = dv.getUint16(4);
  let hhea = 0, hmtx = 0;
  for (let i = 0; i < n; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(bb[rec], bb[rec + 1], bb[rec + 2], bb[rec + 3]);
    if (tag === "hhea") hhea = dv.getUint32(rec + 8);
    if (tag === "hmtx") hmtx = dv.getUint32(rec + 8);
  }
  const numHM = dv.getUint16(hhea + 34);
  const adv = dv.getUint16(hmtx + Math.min(gid, numHM - 1) * 4);
  m.set(gid, adv);
  return adv;
}

/** Build a PDF, loading and subsetting Indic fonts when the document needs them. */
export async function buildPdfAsync(spec: DocSpec): Promise<Uint8Array> {
  if (!spec.indic) return buildPdf(spec);
  const indic = await import("./indic");
  const engine = await indic.prepareIndic(spec.indic);
  buildPdf(spec, engine);
  SUBSETS.clear();
  for (const f of [engine.regular, engine.bold]) {
    if (f.used.size) SUBSETS.set(f, await indic.subsetFont(f.bytes, [...f.used]));
  }
  const out = buildPdf(spec, engine);
  SUBSETS.clear();
  return out;
}

export async function pdfBlob(spec: DocSpec): Promise<Blob> {
  return new Blob([(await buildPdfAsync(spec)) as BlobPart], { type: "application/pdf" });
}

export async function downloadPdf(spec: DocSpec, filename: string) {
  const blob = await pdfBlob(spec);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
