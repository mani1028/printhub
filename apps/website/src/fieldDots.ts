export type FieldDot = {
  x: number;
  y: number;
  ox: number;
  oy: number;
  phase: number;
};

export function fieldCount(width: number, height: number): number {
  return Math.min(68, Math.max(28, Math.round((width * height) / 18000)));
}

export function placeDots(width: number, height: number, count = fieldCount(width, height)): FieldDot[] {
  const cols = Math.max(1, Math.ceil(Math.sqrt(count * (width / Math.max(height, 1)))));
  const rows = Math.max(1, Math.ceil(count / cols));
  const dots: FieldDot[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = ((col + 0.5) / cols) * width;
    const oy = ((row + 0.5) / rows) * height;
    dots.push({ x: ox, y: oy, ox, oy, phase: i * 0.7 });
  }
  return dots;
}

/** One step of the field. Pointer pulls nearby dots; otherwise they drift back to rest. */
export function stepDot(
  dot: FieldDot,
  time: number,
  pointer: { x: number; y: number } | null,
  radius = 150,
): void {
  const driftX = Math.sin(time * 0.0007 + dot.phase) * 7;
  const driftY = Math.cos(time * 0.0006 + dot.phase) * 6;
  let tx = dot.ox + driftX;
  let ty = dot.oy + driftY;
  if (pointer) {
    const dx = pointer.x - dot.ox;
    const dy = pointer.y - dot.oy;
    const dist = Math.hypot(dx, dy);
    if (dist < radius && dist > 0.001) {
      const pull = (1 - dist / radius) * 28;
      tx += (dx / dist) * pull;
      ty += (dy / dist) * pull;
    }
  }
  dot.x += (tx - dot.x) * 0.12;
  dot.y += (ty - dot.y) * 0.12;
}
