# Smart Ink Saver (optional)

Status: v1 frontend implementation in `apps/desktop/src/lib/inkSaver.ts`,
exposed as a small collapsed **"Ink saver (optional)"** section in the Editor.
Nothing is mandatory: the default mode is **Standard** (original document
prints unchanged) and no flow is blocked by this feature.

## Modes
| Mode | Behaviour |
|---|---|
| Standard (default) | Original document, no modifications, vector PDF untouched |
| Smart Saver | Preserve text; lighten coloured backgrounds, fills, table shading |
| Economy | Stronger background/colour reduction; photo-like areas grayscale + reduced density |
| Text Only | Keep dark text, whiten decorative images/backgrounds — explicit user approval checkbox required |
| Protected | Exact original. For official documents, QR codes, barcodes, signatures, stamps |
| Custom | Strength slider 5–100% |

## Safe optimization rules
| Element | Treatment |
|---|---|
| Black / small text | Dark pixels (luminance < 90) and grey text edges preserved exactly |
| White backgrounds | Unchanged |
| Coloured backgrounds / table shading | Lightened toward white |
| Saturated fills | Desaturated + lightened |
| Photographs / mid-tones | Reduced density; optional grayscale (Economy: grayscale) |
| Charts | Dark labels/lines preserved; light fills lightened |
| QR codes / barcodes | Dark modules preserved by the dark-pixel rule — heuristic only |
| Signatures / stamps | Dark strokes preserved; coloured stamp fills may lighten — use Protected |
| Official documents | Standard/Protected by default; user must opt in |

Never a blind whole-page opacity fade.

## Algorithm (v1, honest limits)
1. Render each PDF page with pdf.js (~200 dpi, capped 50 pages / 2480 px).
2. Classify pixels by luminance/saturation and apply the rules above.
3. Embed processed page images (JPEG) into a new PDF with pdf-lib
   (`name-inksaver.pdf`); the original file is never changed.

Limits: output is **rasterised** (text is no longer selectable/vector, file
may grow, fine detail depends on render DPI). Element detection is
pixel-heuristic, not vector/object analysis — a light-grey QR or pale stamp
could be lightened, which is why Protected mode exists. A future native
engine (PDFium/lopdf object-level editing) can preserve vectors.

## Ink index (illustrative estimate only)
Per pixel: `ink = ((255-r)+(255-g)+(255-b)) / (3*255)`, averaged over the
page. Original is normalised to 100; optimized index = 100 × after/before.
This is a coverage estimate, **not measured ink/toner consumption**. Actual
savings depend on printer, driver settings, ink/toner, paper and document.
No savings percentage is guaranteed or advertised.

## Physical test protocol (before any savings claim)
1. Pick 5 representative documents (text-heavy, colour background, photo,
   chart/table, QR/barcode/official).
2. Print each in Standard, Smart Saver and Economy on at least one laser
   and one inkjet printer, same paper/driver settings.
3. Check readability (small text, chart labels), QR/barcode scan success,
   signature/stamp appearance.
4. Measure consumption where possible (page counts per cartridge over a
   pilot period, or printer counters) — do not advertise a percentage until
   measured across both printer types.
