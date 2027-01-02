import type { Block, DocSpec, Run } from "./pdf";

export const A4_PX = { w: 794, h: 1123 }; // A4 at 96 dpi
const PT = 96 / 72;

const W: Record<string, number[]> = {
  serif: [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541],
  "serif-b": [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520],
  sans: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  "sans-b": [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584],
};

const REPL: Record<string, string> = { "\u20b9": "Rs. ", "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00a0": " ", "\u2022": "-", "\t": "  " };
let INDIC: "deva" | "telugu" | null = null;
let measureCtx: CanvasRenderingContext2D | null | undefined;
function indicFontCss(b: boolean | undefined, size: number) {
  return (b ? "700 " : "400 ") + px(size).toFixed(2) + "px " + (INDIC === "deva" ? "'PH Noto Devanagari'" : "'PH Noto Telugu'") + ", sans-serif";
}
function safe(s: string) {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    if (REPL[ch] !== undefined) { out += REPL[ch]; continue; }
    const c = ch.charCodeAt(0);
    if (c === 10 || (c >= 32 && c <= 126) || (c >= 160 && c <= 255)) out += ch;
    else if (INDIC && ((c >= 0x0900 && c <= 0x097f) || (c >= 0x0c00 && c <= 0x0c7f) || c === 0x200c || c === 0x200d)) out += ch;
  }
  return out;
}
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type Fam = "serif" | "sans";
type Tok = { text: string; b?: boolean; i?: boolean; space?: boolean; w: number };
type Line = { toks: Tok[]; width: number; last: boolean };

function cw(fam: Fam, b: boolean | undefined, ch: string, size: number) {
  const arr = W[b ? fam + "-b" : fam];
  const c = ch.charCodeAt(0);
  return ((c >= 32 && c <= 126 ? arr[c - 32] : 556) * size) / 1000;
}
function twCore(text: string, fam: Fam, b: boolean | undefined, size: number) {
  let w = 0;
  for (const ch of text) w += cw(fam, b, ch, size);
  return w;
}
const isIndic = (ch: string) => { const c = ch.charCodeAt(0); return (c >= 0x0900 && c <= 0x097f) || (c >= 0x0c00 && c <= 0x0c7f) || c === 0x200c || c === 0x200d; };
function tw(text: string, fam: Fam, b: boolean | undefined, size: number) {
  if (INDIC && [...text].some(isIndic)) {
    if (measureCtx === undefined) measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
    if (measureCtx) {
      // measure Indic runs with the Noto font and Latin runs with the core font, as the PDF does
      let w = 0;
      let run = "";
      let runIndic: boolean | null = null;
      const flush = () => {
        if (!run) return;
        if (runIndic) { measureCtx!.font = indicFontCss(b, size); w += measureCtx!.measureText(run).width / PT; }
        else w += twCore(run, fam, b, size);
        run = "";
      };
      for (const ch of text) {
        const c = ch.charCodeAt(0);
        let ind = isIndic(ch);
        if (!ind && runIndic && !(c >= 65 && c <= 90) && !(c >= 97 && c <= 122) && c < 0x0900) ind = true;
        if (runIndic !== null && ind !== runIndic) flush();
        runIndic = ind;
        run += ch;
      }
      flush();
      return w;
    }
  }
  let w = 0;
  for (const ch of text) w += cw(fam, b, ch, size);
  return w;
}

function wrap(runs: Run[], fam: Fam, size: number, maxW: number): Line[] {
  const paras: Tok[][] = [[]];
  for (const r of runs) {
    safe(r.text).split("\n").forEach((part, pi) => {
      if (pi > 0) paras.push([]);
      for (const piece of part.split(/(\s+)/)) {
        if (!piece) continue;
        const space = /^\s+$/.test(piece);
        paras[paras.length - 1].push({ text: space ? " " : piece, b: r.b, i: r.i, space, w: tw(space ? " " : piece, fam, r.b, size) });
      }
    });
  }
  const lines: Line[] = [];
  for (const para of paras) {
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
        let piece = "";
        let pw = 0;
        for (const ch of tk.text) {
          const c = cw(fam, tk.b, ch, size);
          if (w + c > maxW && piece) { cur.push({ ...tk, text: piece, w: pw }); flush(false); piece = ""; pw = 0; }
          piece += ch; pw += c; w += c;
        }
        if (piece) cur.push({ ...tk, text: piece, w: pw });
        continue;
      }
      cur.push(tk); w += tk.w;
    }
    flush(true);
  }
  return lines;
}

type Item = { html: string; h: number };
const px = (pt: number) => pt * PT;

function lineHtml(ln: Line, x: number, top: number, w: number, size: number, align: string, color: string, lh: number, fam: Fam) {
  let cx = x;
  let extra = 0;
  if (align === "center") cx = x + (w - ln.width) / 2;
  else if (align === "right") cx = x + w - ln.width;
  else if (align === "justify" && !ln.last) {
    const spaces = ln.toks.filter((t) => t.space).length;
    if (spaces) extra = Math.min((w - ln.width) / spaces, size * 1.2);
  }
  const base = top + lh * 0.8;
  let html = "";
  let buf = ""; let cur: Tok | null = null; let bx = cx;
  const flush = () => {
    if (cur && buf) {
      const style = "font-family:" + (INDIC ? (INDIC === "deva" ? "'PH Noto Devanagari','Times New Roman',Times,serif" : "'PH Noto Telugu','Times New Roman',Times,serif") : fam === "serif" ? (noto() + "'Times New Roman',Times,serif") : (noto() + "Arial,Helvetica,sans-serif")) + ";font-size:" + px(size).toFixed(2) + "px;" + (cur.b ? "font-weight:700;" : "") + (cur.i ? "font-style:italic;" : "") + "color:" + color + ";";
      html += '<span style="position:absolute;left:' + px(bx).toFixed(2) + "px;top:" + px(base).toFixed(2) + "px;line-height:1;white-space:pre;" + style + '">' + esc(buf) + "</span>";
    }
    buf = "";
  };
  for (const tk of ln.toks) {
    if (!cur || cur.b !== tk.b || cur.i !== tk.i) { flush(); cur = tk; bx = cx; }
    buf += tk.text;
    cx += tk.w + (tk.space ? extra : 0);
  }
  flush();
  return html;
}

function abs(html: string, x: number, top: number, extra = "") {
  return '<div style="position:absolute;left:' + px(x).toFixed(2) + "px;top:" + px(top).toFixed(2) + "px;" + extra + '">' + html + "</div>";
}

/** Lay out a document into absolutely positioned HTML pages that mirror the PDF. */
export function layoutHtml(spec: DocSpec): string[] {
  INDIC = spec.indic ?? null;
  try { return layoutHtmlInner(spec); } finally { INDIC = null; }
}

const noto = () => (INDIC === "deva" ? "'PH Noto Devanagari'," : INDIC === "telugu" ? "'PH Noto Telugu'," : "");
const serifCss = () => noto() + ("'Times New Roman',Times,serif");
const sansCss = () => noto() + ("Arial,Helvetica,sans-serif");

function layoutHtmlInner(spec: DocSpec): string[] {
  const fam: Fam = spec.font ?? "serif";
  const M = spec.margin ?? 56;
  const PW = spec.page?.w ?? 595.28;
  const PH = spec.page?.h ?? 841.89;
  const pages: string[][] = [[]];
  const top0 = M;
  const bottom = PH - M - 10;
  let y = top0 + (spec.topSpace?.[0] ?? 0);
  const L = M;
  const R = PW - M;
  const CW = R - L;
  const newPage = () => { pages.push([]); y = top0 + (spec.topSpace?.[1] ?? 0); };
  const need = (h: number) => { if (y + h > bottom) newPage(); };
  const put = (html: string) => pages[pages.length - 1].push(html);

  const drawLines = (ls: Line[], x: number, w: number, size: number, align: string, color: string, lh: number, f = fam) => {
    for (const ln of ls) {
      need(lh);
      put(lineHtml(ln, x, y, w, size, align, color, lh, f));
      y += lh;
    }
  };

  for (const b of spec.blocks as Block[]) {
    switch (b.t) {
      case "band": {
        const h = 34 + b.lines.length * 15 + 18;
        need(h + 10);
        const extend = pages.length === 1 && y === top0 ? M : 0;
        put('<div style="position:absolute;left:0;right:0;top:' + px(y - extend).toFixed(2) + "px;height:" + px(h + extend).toFixed(2) + "px;background:" + (b.color ?? "#1d4ed8") + '"></div>');
        let ty = y + 34 - 26 - 4 - 20; // baseline at y-34+22 -> top
        const tSize = 26;
        const title = safe(b.title);
        const tTop = y + 34 - 4 - tSize * 0.8;
        put(abs(esc(title), (PW - tw(title, "sans", true, tSize)) / 2, tTop, "font:700 " + px(tSize).toFixed(2) + "px Arial,Helvetica,sans-serif;color:#fff;line-height:1;white-space:pre;"));
        ty = y + 34 + 4;
        for (const ln of b.lines) {
          const s = safe(ln);
          put(abs(esc(s), (PW - tw(s, "sans", false, 10.5)) / 2, ty + 10.5 * 0.25, "font:" + px(10.5).toFixed(2) + "px Arial,Helvetica,sans-serif;color:#e8efff;line-height:1;white-space:pre;"));
          ty += 15;
        }
        y += h + 18;
        break;
      }
      case "h1": {
        const size = b.size ?? 20;
        const f = b.font ?? fam;
        const text = safe(b.caps ? b.text.toUpperCase() : b.text);
        const ls = wrap([{ text, b: true }], f, size, CW);
        const lh = size * 1.25;
        need(ls.length * lh + 6);
        y += 4;
        for (const ln of ls) {
          const s = ln.toks.map((t) => t.text).join("");
          const sp = b.spacing ?? 0;
          const wpx = tw(s, f, true, size) + sp * Math.max(0, s.length - 1);
          const align = b.align ?? "center";
          const x = align === "center" ? L + (CW - wpx) / 2 : align === "right" ? R - wpx : L;
          put(abs(esc(s), x, y + lh * 0.8 - size * 0.8, "font:700 " + px(size).toFixed(2) + "px " + (f === "serif" ? (noto() + "'Times New Roman',Times,serif") : (noto() + "Arial,Helvetica,sans-serif")) + ";color:" + (b.color ?? "#111827") + ";line-height:1;white-space:pre;" + (sp ? "letter-spacing:" + px(sp).toFixed(2) + "px;" : "")));
          y += lh;
        }
        y += 6;
        break;
      }
      case "sub": {
        const size = b.size ?? 11;
        drawLines(wrap([{ text: b.text }], fam, size, CW), L, CW, size, b.align ?? "center", b.color ?? "#374151", size * 1.35);
        y += 4;
        break;
      }
      case "h2": {
        const size = 12;
        need(size * 3.2);
        y += 10;
        const s = safe(b.text);
        if (b.style === "bar") {
          put('<div style="position:absolute;left:' + px(L).toFixed(2) + "px;top:" + px(y).toFixed(2) + "px;width:" + px(CW).toFixed(2) + "px;height:" + px(19).toFixed(2) + 'px;background:#eef3fd"></div>');
          put(abs(esc(s.toUpperCase()), L + 8, y + 13.5 - 10.5 * 0.8, "font:700 " + px(10.5).toFixed(2) + "px Arial,Helvetica,sans-serif;letter-spacing:" + px(0.6).toFixed(2) + "px;color:" + (b.color ?? "#1d4ed8") + ";line-height:1;white-space:pre;"));
          y += 25;
        } else {
          const label = b.style === "plain" ? s : s.toUpperCase();
          put(abs(esc(label), L, y + size * 1.2 - size * 0.8, "font:700 " + px(size).toFixed(2) + "px " + (fam === "serif" ? (noto() + "'Times New Roman',Times,serif") : (noto() + "Arial,Helvetica,sans-serif")) + ";letter-spacing:" + px(0.4).toFixed(2) + "px;color:" + (b.color ?? "#111827") + ";line-height:1;white-space:pre;"));
          y += size * 1.2;
          if (b.style !== "plain") put('<div style="position:absolute;left:' + px(L).toFixed(2) + "px;top:" + px(y + 4).toFixed(2) + "px;width:" + px(CW).toFixed(2) + 'px;border-top:' + Math.max(1, px(0.6)).toFixed(2) + 'px solid #9ca3af"></div>');
          y += 9;
        }
        break;
      }
      case "p": {
        const size = b.size ?? 11;
        const ind = b.indent ?? 0;
        drawLines(wrap(b.runs, fam, size, CW - ind), L + ind, CW - ind, size, b.align ?? "justify", "#111827", size * 1.42);
        y += b.gap ?? 5;
        break;
      }
      case "ul": {
        const size = b.size ?? 11;
        for (const it of b.items) {
          const ls = wrap([{ text: it }], fam, size, CW - 16);
          const before = pages.length;
          need(size * 1.42);
          if (pages.length === before) put(abs("", L + 5, y + size * 1.42 - size * 0.32 - size * 0.11, "width:" + px(size * 0.22).toFixed(2) + "px;height:" + px(size * 0.22).toFixed(2) + "px;border-radius:50%;background:#111827;"));
          drawLines(ls, L + 16, CW - 16, size, "left", "#111827", size * 1.42);
          y += 2;
        }
        y += 4;
        break;
      }
      case "kv": {
        const size = b.size ?? 11;
        const lw = b.labelWidth ?? 170;
        for (const [k, val] of b.rows) {
          const kl = wrap([{ text: k }], fam, size, lw - 14);
          const vl = wrap([{ text: val || " " }], fam, size, CW - lw - 10);
          const n = Math.max(kl.length, vl.length);
          need(n * size * 1.4 + 2);
          const y0 = y;
          drawLines(kl, L, lw - 14, size, "left", "#111827", size * 1.4);
          y = y0;
          put(abs(":", L + lw - 10, y0 + size * 1.4 * 0.8, "font:" + px(size).toFixed(2) + "px " + (fam === "serif" ? (noto() + "'Times New Roman',Times,serif") : "Arial") + ";line-height:1;"));
          drawLines(vl, L + lw, CW - lw, size, "left", "#111827", size * 1.4);
          y += 1.5;
        }
        y += 5;
        break;
      }
      case "table": {
        const size = b.size ?? 10;
        const total = b.widths.reduce((a, c) => a + c, 0);
        const ws = b.widths.map((w) => (w / total) * CW);
        const pad = 5;
        const lh = size * 1.35;
        const drawRow = (cells: string[], bold: boolean, fill?: string) => {
          const wrapped = cells.map((c, i) => wrap([{ text: c, b: bold }], fam, size, ws[i] - pad * 2));
          const n = Math.max(1, ...wrapped.map((c) => c.length));
          const rh = n * lh + pad * 1.6;
          if (y + rh > bottom) newPage();
          let x = L;
          for (let i = 0; i < ws.length; i++) {
            put('<div style="position:absolute;box-sizing:border-box;left:' + px(x).toFixed(2) + "px;top:" + px(y).toFixed(2) + "px;width:" + px(ws[i]).toFixed(2) + "px;height:" + px(rh).toFixed(2) + "px;" + (b.noBorderCols?.includes(i) ? "" : "border:1px solid #9ca3af;") + (fill ? "background:" + fill + ";" : "") + '"></div>');
            const al = bold && b.head ? "center" : b.align?.[i] ?? "left";
            let ty = y + pad * 0.8;
            for (const ln of wrapped[i] ?? []) {
              const s = ln.toks.map((t) => t.text).join("");
              const wpx = tw(s, fam, bold, size);
              const tx = al === "right" ? x + ws[i] - pad - wpx : al === "center" ? x + (ws[i] - wpx) / 2 : x + pad;
              put(abs(esc(s), tx, ty + lh * 0.22 + lh * 0.8 - size * 0.8, "font:" + (bold ? "700 " : "") + px(size).toFixed(2) + "px " + (fam === "serif" ? (noto() + "'Times New Roman',Times,serif") : (noto() + "Arial,Helvetica,sans-serif")) + ";line-height:1;white-space:pre;color:#111827;"));
              ty += lh;
            }
            x += ws[i];
          }
          y += rh;
        };
        need(lh * 4);
        if (b.head) drawRow(b.head, true, "#eef3fd");
        b.rows.forEach((r, idx) => {
          const last = Boolean(b.total && idx === b.rows.length - 1);
          drawRow(r, last, last ? "#f8fafc" : undefined);
        });
        y += 8;
        break;
      }
      case "sign": {
        const gap = b.gap ?? 46;
        const size = 11;
        const ll = b.left ?? [];
        const rr = b.right ?? [];
        const n = Math.max(ll.length, rr.length);
        need(gap + n * size * 1.4 + 6);
        y += gap;
        const y0 = y;
        const f = fam === "serif" ? serifCss() : sansCss();
        ll.forEach((s, i) => put(abs(esc(safe(s)), L, y0 + i * size * 1.4 + size * 0.25, "font:" + (i === 0 ? "700 " : "") + px(size).toFixed(2) + "px " + f + ";line-height:1;white-space:pre;")));
        rr.forEach((s, i) => {
          const t = safe(s);
          const x = R - Math.max(150, tw(t, fam, i === 0, size));
          put(abs(esc(t), x, y0 + i * size * 1.4 + size * 0.25, "font:" + (i === 0 ? "700 " : "") + px(size).toFixed(2) + "px " + f + ";line-height:1;white-space:pre;"));
        });
        y = y0 + n * size * 1.4 + 4;
        break;
      }
      case "rule": {
        need(10);
        y += 6;
        put('<div style="position:absolute;left:' + px(L).toFixed(2) + "px;top:" + px(y).toFixed(2) + "px;width:" + px(CW).toFixed(2) + "px;border-top:" + Math.max(1, px(b.weight ?? 0.8)).toFixed(2) + "px solid " + (b.color ?? "#111827") + '"></div>');
        y += 6;
        break;
      }
      case "image": {
        const h = b.h;
        if (!b.overlay) need(h + 4);
        const x = b.align === "right" ? R - b.w : b.align === "center" ? L + (CW - b.w) / 2 : L;
        put('<img alt="" src="' + b.src + '" style="position:absolute;object-fit:cover;left:' + px(x).toFixed(2) + "px;top:" + px(y).toFixed(2) + "px;width:" + px(b.w).toFixed(2) + "px;height:" + px(h).toFixed(2) + "px;" + (b.border !== false ? "border:1px solid #9ca3af;box-sizing:border-box;" : "") + '">');
        if (!b.overlay) y += h + (b.gap ?? 6);
        break;
      }
      case "sigimg": {
        const h = b.h;
        need(h + 2);
        const x = b.align === "left" ? L : R - Math.max(150, b.w);
        put('<img alt="" src="' + b.src + '" style="position:absolute;object-fit:contain;left:' + px(x).toFixed(2) + "px;top:" + px(y).toFixed(2) + "px;width:" + px(b.w).toFixed(2) + "px;height:" + px(h).toFixed(2) + 'px;">');
        y += h;
        break;
      }
      case "space": {
        y += b.h;
        break;
      }
    }
  }

  if (spec.footer) {
    pages.forEach((pg, i) => {
      const s = safe(spec.footer!.replace("{page}", String(i + 1)).replace("{pages}", String(pages.length)));
      pg.push(abs(esc(s), (PW - tw(s, "sans", false, 8)) / 2, PH - 30 - 8 * 0.8, "font:" + px(8).toFixed(2) + "px Arial,Helvetica,sans-serif;color:#9ca3af;line-height:1;white-space:pre;"));
    });
  }
  return pages.map((pg) => pg.join(""));
}
