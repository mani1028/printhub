// Adds an optional photo and/or signature image to a built template.
import type { Block, DocSpec } from "./pdf";
import type { StoredImage } from "./media";

export const PHOTO_TEMPLATES: Record<string, { ratio: number; label: string; defaultOn: boolean }> = {
  "biodata-for-marriage": { ratio: 3.5 / 4.5, label: "Photo (optional, passport size)", defaultOn: true },
  "resume-fresher": { ratio: 3.5 / 4.5, label: "Photo (optional, many employers prefer resumes without a photo)", defaultOn: false },
  "resume-experienced": { ratio: 3.5 / 4.5, label: "Photo (optional, many employers prefer resumes without a photo)", defaultOn: false },
  "passport-annexure-j-marriage": { ratio: 4 / 3, label: "Joint photo (optional; you can also paste a photo after printing)", defaultOn: false },
  "police-complaint-missing-person": { ratio: 3.5 / 4.5, label: "Photo of the missing person (optional; you can also paste a photo after printing)", defaultOn: false },
};

const NO_SIGNATURE = new Set([
  "resume-fresher", "resume-experienced", "biodata-for-marriage", "salary-slip", "invoice-simple",
  "passport-annexure-e", "passport-annexure-f", "passport-annexure-h", "passport-annexure-d-minor", "passport-annexure-j-marriage",
  "gazette-name-change-proforma",
]);

export function supportsSignature(slug: string) { return !NO_SIGNATURE.has(slug); }

const textOf = (b: Block) => (b.t === "p" ? b.runs.map((r) => r.text).join("") : "");

export function withImages(spec: DocSpec, slug: string, photo: StoredImage | null, signature: StoredImage | null): DocSpec {
  let blocks = spec.blocks.slice();
  if (photo && PHOTO_TEMPLATES[slug]) {
    const cfg = PHOTO_TEMPLATES[slug];
    const w = slug === "passport-annexure-j-marriage" ? 170 : 90;
    const h = w / cfg.ratio;
    const img: Block = { t: "image", src: photo.data, w, h, align: "right", gap: 6 };
    if (slug === "biodata-for-marriage") {
      const i = blocks.findIndex((b) => b.t === "table" && b.rows.some((r) => r.some((c) => /photograph/i.test(c))));
      // draw the photo in the top-right corner beside the details, so the bio-data stays on one page
      const ov: Block = { ...img, w: 84, h: 84 / cfg.ratio, overlay: true };
      if (i >= 0) blocks[i] = ov; else blocks.splice(Math.min(4, blocks.length), 0, ov);
    } else if (slug === "passport-annexure-j-marriage") {
      const i = blocks.findIndex((b) => b.t === "table" && b.rows.some((r) => r.some((c) => /photograph/i.test(c))));
      if (i >= 0) blocks[i] = { ...img, align: "center" }; else blocks.push(img);
    } else if (slug === "police-complaint-missing-person") {
      const i = blocks.findIndex((b) => b.t === "table" && b.rows.some((r) => r.some((c) => /photograph of the missing person/i.test(c))));
      // photo in the top-right corner beside the sender / addressee lines, so the complaint stays on one page
      const ph: Block = { ...img, w: 84, h: 84 / cfg.ratio, align: "right", overlay: true };
      if (i >= 0) blocks.splice(i, 1);
      // a photo is included, so the "will be provided on request" line is not needed
      blocks = blocks.filter((b) => !(b.t === "p" && b.runs.some((r) => r.text.startsWith("Photograph: will be provided"))));
      blocks.unshift(ph);
    } else if (slug.startsWith("resume")) {
      blocks.unshift(img);
    } else {
      // passport annexures: keep the official text, add the photo at the top right
      blocks.unshift(img);
    }
  }
  if (signature && supportsSignature(slug)) {
    const h = 42;
    const w = Math.min(150, Math.max(50, (signature.w / signature.h) * h));
    let idx = -1;
    for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].t === "sign") { idx = i; break; }
    // agreements: the last signature block is for witnesses; use the parties' block before it
    if (idx > 0) {
      let j = idx - 1;
      while (j >= 0 && blocks[j].t === "space") j--;
      if (j >= 0 && /^witnesses/i.test(textOf(blocks[j]))) {
        for (let k = j - 1; k >= 0; k--) if (blocks[k].t === "sign") { idx = k; break; }
      }
    }
    if (slug === "authority-letter") {
      // the giver of authority signs on the right
      idx = blocks.findIndex((b) => b.t === "sign");
    }
    if (idx >= 0) {
      const sb = blocks[idx] as Extract<Block, { t: "sign" }>;
      const align: "left" | "right" = sb.right && sb.right.length ? "right" : "left";
      const gap = sb.gap ?? 46;
      // keep enough room between the signature image and the first signature line
      const reduced = Math.max(16, gap - h);
      blocks[idx] = { ...sb, gap: reduced };
      blocks.splice(idx, 0, { t: "sigimg", src: signature.data, w, h, align });
    } else {
      blocks.push({ t: "sigimg", src: signature.data, w, h, align: "right" });
    }
  }
  void textOf;
  return { ...spec, blocks };
}
