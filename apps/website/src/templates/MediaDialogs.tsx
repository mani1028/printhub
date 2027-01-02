import { useEffect, useRef, useState } from "react";
import { cropPhoto, cleanSignature, readFileAsImage, type StoredImage } from "./media";

/** Crop dialog: drag to move, slider to zoom, output matches the box ratio. */
export function CropDialog({ file, ratio, onDone, onCancel }: { file: File; ratio: number; onDone: (img: StoredImage) => void; onCancel: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ x: 0.5, y: 0.5 });
  const [err, setErr] = useState("");
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let ok = true;
    readFileAsImage(file).then((i) => { if (ok) setImg(i); }).catch(() => setErr("Could not read this image. Please choose a JPG or PNG photo."));
    return () => { ok = false; };
  }, [file]);
  const boxW = 260, boxH = Math.round(260 / ratio);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    c.width = boxW; c.height = boxH;
    const ctx = c.getContext("2d")!;
    const cropped = cropPhoto(img, ratio, zoom, center.x, center.y);
    const im = new Image();
    im.onload = () => ctx.drawImage(im, 0, 0, boxW, boxH);
    im.src = cropped.data;
  }, [img, zoom, center, ratio, boxH]);
  const move = (dx: number, dy: number, start: { cx: number; cy: number }) => {
    if (!img) return;
    // convert display pixels to fractions of the image, accounting for the crop size
    const iw = img.naturalWidth, ih = img.naturalHeight;
    let cw = iw, ch = iw / ratio;
    if (ch > ih) { ch = ih; cw = ih * ratio; }
    cw /= zoom; ch /= zoom;
    setCenter({
      x: Math.min(1, Math.max(0, start.cx - (dx / boxW) * (cw / iw))),
      y: Math.min(1, Math.max(0, start.cy - (dy / boxH) * (ch / ih))),
    });
  };
  return (
    <div className="tpl-modal" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="tpl-modal-box">
        <h3>Crop photo</h3>
        <p>Drag the photo to position it, and use zoom to fit the face in the box.</p>
        {err && <p className="tpl-msg">{err}</p>}
        <canvas
          ref={canvasRef}
          className="tpl-crop"
          style={{ width: boxW, height: boxH, touchAction: "none" }}
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, cx: center.x, cy: center.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (drag.current) move(e.clientX - drag.current.x, e.clientY - drag.current.y, { cx: drag.current.cx, cy: drag.current.cy }); }}
          onPointerUp={() => { drag.current = null; }}
        />
        <label className="tpl-zoom">Zoom <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
        <div className="tpl-modal-actions">
          <button type="button" className="mk-btn mk-btn-secondary tpl-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="mk-btn mk-btn-primary tpl-btn" disabled={!img} onClick={() => { if (img) onDone(cropPhoto(img, ratio, zoom, center.x, center.y)); }}>Use photo</button>
        </div>
      </div>
    </div>
  );
}

/** Signature dialog: draw with finger/mouse, or upload a photo of a signature on paper. */
export function SignatureDialog({ onDone, onCancel }: { onDone: (img: StoredImage) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 600; c.height = 220;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }, []);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const clear = () => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    setDirty(false);
  };
  const upload = async (file: File) => {
    try {
      const img = await readFileAsImage(file);
      const out = cleanSignature(img);
      if (!out) { setErr("No signature was found in this image. Try a clearer photo on white paper."); return; }
      onDone(out);
    } catch { setErr("Could not read this image. Please choose a JPG or PNG photo."); }
  };
  return (
    <div className="tpl-modal" role="dialog" aria-modal="true" aria-label="Add signature">
      <div className="tpl-modal-box">
        <h3>Add signature</h3>
        <p>Draw your signature in the box, or upload a photo of your signature on white paper. The paper background is cleaned automatically.</p>
        {err && <p className="tpl-msg">{err}</p>}
        <canvas
          ref={ref}
          className="tpl-sigpad"
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            drawing.current = true;
            const ctx = ref.current!.getContext("2d")!;
            const p = pos(e);
            ctx.strokeStyle = "#111"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.1, p.y + 0.1); ctx.stroke();
            setDirty(true);
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const ctx = ref.current!.getContext("2d")!;
            const p = pos(e);
            ctx.lineTo(p.x, p.y); ctx.stroke();
          }}
          onPointerUp={() => { drawing.current = false; }}
        />
        <div className="tpl-modal-actions">
          <button type="button" className="tpl-reset" onClick={clear}>Clear drawing</button>
          <label className="mk-btn mk-btn-secondary tpl-btn tpl-file-btn">
            Upload signature photo
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
          </label>
        </div>
        <div className="tpl-modal-actions">
          <button type="button" className="mk-btn mk-btn-secondary tpl-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="mk-btn mk-btn-primary tpl-btn" disabled={!dirty} onClick={() => {
            const out = ref.current ? cleanSignature(ref.current) : null;
            if (out) onDone(out); else setErr("Please draw your signature first.");
          }}>Use signature</button>
        </div>
      </div>
    </div>
  );
}
