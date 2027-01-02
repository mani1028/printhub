// Devanagari / Telugu shaping and font subsetting for template PDFs.
// HarfBuzz (MIT) and the Noto fonts (OFL) are served from /template-fonts and loaded only
// when a Hindi or Telugu template PDF is made or previewed.

export type IndicScript = "deva" | "telugu";
export type ShapedGlyph = { gid: number; xa: number; xo: number; yo: number; cluster: number };

const BASE = "/template-fonts/";

type Hb = {
  Blob: new (data: Uint8Array) => unknown;
  Face: new (blob: unknown, index: number) => unknown;
  Font: new (face: unknown) => unknown;
  Buffer: new () => { addText(t: string): void; guessSegmentProperties(): void; getGlyphInfosAndPositions(): { codepoint: number; cluster: number; xAdvance?: number; xOffset?: number; yOffset?: number }[] };
  shape(font: unknown, buffer: unknown): void;
};

let hbPromise: Promise<Hb> | null = null;
const fontBytes: Partial<Record<string, Promise<Uint8Array>>> = {};

async function loadHb(): Promise<Hb> {
  if (!hbPromise) {
    hbPromise = import(/* @vite-ignore */ BASE + "harfbuzz-index.mjs").then((m) => m as Hb);
  }
  return hbPromise;
}

export function loadFontBytes(script: IndicScript, bold: boolean): Promise<Uint8Array> {
  const key = script + (bold ? "-700" : "-400");
  if (!fontBytes[key]) {
    fontBytes[key] = fetch(BASE + key + ".ttf").then(async (r) => {
      if (!r.ok) throw new Error("Could not load the " + script + " font");
      return new Uint8Array(await r.arrayBuffer());
    });
  }
  return fontBytes[key]!;
}

/** Load the browser fonts used by the preview. */
export async function loadPreviewFonts(script: IndicScript) {
  if (typeof FontFace === "undefined") return;
  const fam = script === "deva" ? "PH Noto Devanagari" : "PH Noto Telugu";
  await Promise.all([false, true].map(async (bold) => {
    const bytes = await loadFontBytes(script, bold);
    const face = new FontFace(fam, bytes.slice().buffer as ArrayBuffer, { weight: bold ? "700" : "400" });
    await face.load();
    document.fonts.add(face);
  }));
}

export function previewFamily(script: IndicScript) {
  return script === "deva" ? "'PH Noto Devanagari'" : "'PH Noto Telugu'";
}

export const INDIC_RE = /[\u0900-\u097F\u0C00-\u0C7F\u200C\u200D]/;

type Shaper = { shape(text: string): ShapedGlyph[]; destroy(): void };

async function makeShaper(bytes: Uint8Array): Promise<Shaper> {
  const hb = await loadHb();
  const blob = new hb.Blob(bytes);
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  return {
    shape(text: string) {
      const buf = new hb.Buffer();
      buf.addText(text);
      buf.guessSegmentProperties();
      hb.shape(font, buf);
      return buf.getGlyphInfosAndPositions().map((g) => ({ gid: g.codepoint, xa: g.xAdvance ?? 0, xo: g.xOffset ?? 0, yo: g.yOffset ?? 0, cluster: g.cluster }));
    },
    destroy() { /* harfbuzzjs objects are garbage collected */ },
  };
}

// ---- subsetting with hb-subset ----
type Wasm = Record<string, (...a: number[]) => number> & { memory: WebAssembly.Memory };
let subsetPromise: Promise<Wasm> | null = null;
async function loadSubset(): Promise<Wasm> {
  if (!subsetPromise) {
    subsetPromise = (async () => {
      const res = await fetch(BASE + "harfbuzz-subset.wasm");
      const mod = await WebAssembly.instantiate(await res.arrayBuffer(), {});
      const ex = mod.instance.exports as unknown as Wasm;
      (ex._initialize as unknown as () => void)();
      return ex;
    })();
  }
  return subsetPromise;
}

const HB_MEMORY_MODE_WRITABLE = 2;
const HB_SUBSET_SETS_LAYOUT_FEATURE_TAG = 6;

export async function subsetFont(original: Uint8Array, gids: number[]): Promise<Uint8Array> {
  const hb = await loadSubset();
  const heap = () => new Uint8Array(hb.memory.buffer);
  const input = hb.hb_subset_input_create_or_fail();
  if (!input) throw new Error("subset init failed");
  const ptr = hb.malloc(original.byteLength);
  heap().set(original, ptr);
  const blob = hb.hb_blob_create(ptr, original.byteLength, HB_MEMORY_MODE_WRITABLE, 0, 0);
  const face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);
  const feats = hb.hb_subset_input_set(input, HB_SUBSET_SETS_LAYOUT_FEATURE_TAG);
  hb.hb_set_clear(feats);
  // Keep glyph ids unchanged so shaped glyph ids still point at the right outlines.
  const flags = hb.hb_subset_input_get_flags(input);
  hb.hb_subset_input_set_flags(input, flags | 0x00000002 /* RETAIN_GIDS */ | 0x00000001 /* NO_HINTING */);
  const glyphSet = hb.hb_subset_input_glyph_set(input);
  hb.hb_set_add(glyphSet, 0);
  for (const g of gids) hb.hb_set_add(glyphSet, g);
  // Drop the unicode set so only the requested glyphs are kept.
  const unicodes = hb.hb_subset_input_unicode_set(input);
  hb.hb_set_clear(unicodes);
  let subset = 0;
  try {
    subset = hb.hb_subset_or_fail(face, input);
  } finally {
    hb.hb_subset_input_destroy(input);
  }
  if (!subset) {
    hb.hb_face_destroy(face);
    hb.free(ptr);
    throw new Error("subset failed");
  }
  const result = hb.hb_face_reference_blob(subset);
  const off = hb.hb_blob_get_data(result, 0);
  const len = hb.hb_blob_get_length(result);
  const out = heap().slice(off, off + len);
  hb.hb_blob_destroy(result);
  hb.hb_face_destroy(subset);
  hb.hb_face_destroy(face);
  hb.free(ptr);
  return out;
}

export type IndicFont = {
  bytes: Uint8Array;
  shape(text: string): ShapedGlyph[];
  used: Set<number>;
  ascent: number;
  descent: number;
  name: string;
};

export type IndicEngine = {
  script: IndicScript;
  regular: IndicFont;
  bold: IndicFont;
};

function metrics(bytes: Uint8Array) {
  // Read hhea ascender/descender and name.
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint16(4);
  let ascent = 800, descent = -200;
  for (let i = 0; i < n; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(bytes[rec], bytes[rec + 1], bytes[rec + 2], bytes[rec + 3]);
    if (tag === "hhea") {
      const off = dv.getUint32(rec + 8);
      ascent = dv.getInt16(off + 4);
      descent = dv.getInt16(off + 6);
    }
  }
  return { ascent, descent };
}

export async function prepareIndic(script: IndicScript): Promise<IndicEngine> {
  const mk = async (bold: boolean): Promise<IndicFont> => {
    const bytes = await loadFontBytes(script, bold);
    const shaper = await makeShaper(bytes);
    const m = metrics(bytes);
    return { bytes, shape: (t) => shaper.shape(t), used: new Set<number>(), ascent: m.ascent, descent: m.descent, name: (script === "deva" ? "NotoSansDevanagari" : "NotoSansTelugu") + (bold ? "-Bold" : "-Regular") };
  };
  const [regular, bold] = await Promise.all([mk(false), mk(true)]);
  return { script, regular, bold };
}
