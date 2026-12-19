import { useEffect, useRef } from "react";
import { placeDots, stepDot, type FieldDot } from "./fieldDots";

export function HeroField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.closest(".hero-landing");
    if (!canvas || !(host instanceof HTMLElement)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dots: FieldDot[] = [];
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let running = true;
    let visible = true;

    const size = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = placeDots(rect.width, rect.height);
    };

    const draw = (time: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);
      if (!reduce.matches) {
        for (const dot of dots) stepDot(dot, time, pointer);
      }
      if (pointer && !reduce.matches) {
        const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 180);
        glow.addColorStop(0, "rgba(11, 107, 255, 0.16)");
        glow.addColorStop(1, "rgba(11, 107, 255, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        for (let j = i + 1; j < dots.length; j++) {
          const a = dots[i];
          const b = dots[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist > 118) continue;
          ctx.strokeStyle = `rgba(70, 130, 210, ${0.18 * (1 - dist / 118)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      for (const dot of dots) {
        ctx.fillStyle = "rgba(11, 107, 255, 0.38)";
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (time: number) => {
      if (!running) return;
      if (visible && !document.hidden) draw(time);
      if (!reduce.matches) frame = requestAnimationFrame(loop);
    };

    const onMove = (event: PointerEvent) => {
      if (reduce.matches) return;
      const rect = host.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onLeave = () => { pointer = null; };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    const resize = new ResizeObserver(() => {
      size();
      if (reduce.matches) draw(0);
    });

    size();
    observer.observe(host);
    resize.observe(host);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    const onReduce = () => {
      pointer = null;
      cancelAnimationFrame(frame);
      size();
      if (reduce.matches) draw(0);
      else frame = requestAnimationFrame(loop);
    };
    reduce.addEventListener("change", onReduce);
    if (reduce.matches) draw(0);
    else frame = requestAnimationFrame(loop);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      reduce.removeEventListener("change", onReduce);
    };
  }, []);

  return (
    <div className="hero-field" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
