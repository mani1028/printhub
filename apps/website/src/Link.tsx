import type { MouseEvent, ReactNode } from "react";
import { navigate } from "./route";

export function Link({
  to, className, children, onClick, "aria-current": ariaCurrent,
}: {
  to: string;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  "aria-current"?: "page";
}) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onClick?.();
    navigate(to);
  };
  return (
    <a href={to} className={className} onClick={go} aria-current={ariaCurrent}>
      {children}
    </a>
  );
}
