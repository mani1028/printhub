import { PDFDocument, degrees } from "pdf-lib";
import { parseRange } from "./types";

export const dataUrlToBytes = (dataUrl: string): Uint8Array => {
  const b64 = dataUrl.split(",")[1] ?? "";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
export const bytesToDataUrl = (bytes: Uint8Array, mime = "application/pdf"): string => {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:${mime};base64,${btoa(bin)}`;
};
export async function pdfPageCount(dataUrl: string): Promise<number> {
  try { return (await PDFDocument.load(dataUrlToBytes(dataUrl), { ignoreEncryption: true })).getPageCount(); }
  catch { return 1; }
}
export async function rotatePdf(dataUrl: string, range: string, angle = 90): Promise<Uint8Array> {
  const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
  for (const p of parseRange(range, doc.getPageCount())) {
    const page = doc.getPage(p - 1);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  return doc.save();
}
export async function deletePages(dataUrl: string, range: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
  const drop = new Set(parseRange(range, doc.getPageCount()));
  if (drop.size >= doc.getPageCount()) throw new Error("Cannot delete every page.");
  for (const p of [...drop].sort((a, b) => b - a)) doc.removePage(p - 1);
  return doc.save();
}
export async function extractPages(dataUrl: string, range: string): Promise<Uint8Array> {
  const src = await PDFDocument.load(dataUrlToBytes(dataUrl));
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, parseRange(range, src.getPageCount()).map((p) => p - 1));
  for (const p of pages) out.addPage(p);
  return out.save();
}
export async function mergePdfs(dataUrls: string[]): Promise<Uint8Array> {
  if (dataUrls.length < 2) throw new Error("Select at least 2 PDF documents to merge.");
  const out = await PDFDocument.create();
  for (const u of dataUrls) {
    const src = await PDFDocument.load(dataUrlToBytes(u));
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  }
  return out.save();
}
async function embedImage(doc: PDFDocument, dataUrl: string) {
  const bytes = dataUrlToBytes(dataUrl);
  return dataUrl.startsWith("data:image/png") ? doc.embedPng(bytes) : doc.embedJpg(bytes);
}
export async function imageToPdf(dataUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const img = await embedImage(doc, dataUrl);
  const page = doc.addPage([595, 842]); // A4
  const scale = Math.min(555 / img.width, 802 / img.height, 1);
  page.drawImage(img, { x: (595 - img.width * scale) / 2, y: (842 - img.height * scale) / 2, width: img.width * scale, height: img.height * scale });
  return doc.save();
}
/** Basic passport layout: 8 copies (35x45mm) on one A4 sheet. */
export async function passportSheet(dataUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const img = await embedImage(doc, dataUrl);
  const page = doc.addPage([595, 842]);
  const w = 99, h = 128; // ~35x45mm in points
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++)
    if (r * 4 + c < 8) page.drawImage(img, { x: 40 + c * (w + 18), y: 842 - 60 - (r + 1) * (h + 14), width: w, height: h });
  return doc.save();
}
/** Basic ID layout: same image front/back side by side on A4 (replace back later). */
export async function idCardSheet(dataUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const img = await embedImage(doc, dataUrl);
  const page = doc.addPage([595, 842]);
  const w = 242, h = 153; // ~85x54mm
  page.drawImage(img, { x: 36, y: 620, width: w, height: h });
  page.drawImage(img, { x: 36 + w + 24, y: 620, width: w, height: h });
  return doc.save();
}
/** Basic compression: re-save with object streams. Large image PDFs need native tools. */
export async function compressPdf(dataUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
  return doc.save({ useObjectStreams: true });
}
export function download(dataUrl: string, name: string) {
  const a = document.createElement("a");
  a.href = dataUrl; a.download = name; a.click();
}
