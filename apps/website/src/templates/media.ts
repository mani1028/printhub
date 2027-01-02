// Photo and signature images for templates. Stored only in this browser (IndexedDB).

export type StoredImage = { data: string; w: number; h: number }; // JPEG data URL and pixel size

const DB = "printhub-template-images";
const STORE = "images";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadImage(key: string): Promise<StoredImage | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const r = tx.objectStore(STORE).get(key);
      r.onsuccess = () => resolve((r.result as StoredImage) ?? null);
      r.onerror = () => resolve(null);
    });
  } catch { return null; }
}

export async function saveImage(key: string, img: StoredImage | null): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      if (img) tx.objectStore(STORE).put(img, key); else tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* storage unavailable: image stays for this visit only */ }
}

export function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 10000); };
    img.onerror = () => { reject(new Error("Could not read this image")); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/** Crop a photo to the box ratio. zoom >= 1, cx/cy are the centre of the crop as fractions of the image. */
export function cropPhoto(img: HTMLImageElement, ratio: number, zoom: number, cx: number, cy: number): StoredImage {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  let cw = iw, ch = iw / ratio;
  if (ch > ih) { ch = ih; cw = ih * ratio; }
  cw /= zoom; ch /= zoom;
  const x = Math.min(Math.max(cx * iw - cw / 2, 0), iw - cw);
  const y = Math.min(Math.max(cy * ih - ch / 2, 0), ih - ch);
  const outW = Math.round(Math.min(700, cw));
  const outH = Math.round(outW / ratio);
  const c = document.createElement("canvas");
  c.width = outW; c.height = outH;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, x, y, cw, ch, 0, 0, outW, outH);
  return { data: c.toDataURL("image/jpeg", 0.88), w: outW, h: outH };
}

/** Make paper background white and ink dark, then trim empty edges. */
export function cleanSignature(source: HTMLImageElement | HTMLCanvasElement): StoredImage | null {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!sw || !sh) return null;
  const scale = Math.min(1, 1200 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = d[i * 4 + 3] / 255;
    const l = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) * a + 255 * (1 - a);
    lum[i] = l;
  }
  // Local background estimate: high percentile of luminance, so shadows on paper are removed.
  const sorted = Array.from(lum).sort((a, b) => a - b);
  const paper = sorted[Math.floor(sorted.length * 0.8)] || 255;
  const dark = sorted[Math.floor(sorted.length * 0.02)] || 0;
  const hi = Math.max(paper * 0.82, dark + 60);
  const lo = Math.max(dark + 10, hi - 70);
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let i = 0; i < w * h; i++) {
    const l = lum[i];
    let v: number;
    if (l >= hi) v = 255;
    else if (l <= lo) v = 20;
    else v = 20 + ((l - lo) / (hi - lo)) * 235;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
    if (v < 160) {
      const x = i % w, y = Math.floor(i / w);
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (maxX < 0) return null;
  const pad = 8;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const tw = maxX - minX + 1, th = maxY - minY + 1;
  const o = document.createElement("canvas");
  o.width = tw; o.height = th;
  const octx = o.getContext("2d")!;
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, tw, th);
  octx.drawImage(c, minX, minY, tw, th, 0, 0, tw, th);
  return { data: o.toDataURL("image/jpeg", 0.9), w: tw, h: th };
}
