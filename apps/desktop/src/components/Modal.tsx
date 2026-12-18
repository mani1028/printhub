import { X } from "lucide-react";
import type { ReactNode } from "react";

export function Modal({
  open, title, onClose, children, wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop">
        <button type="button" className="dismiss-layer" aria-label="Dismiss" onClick={onClose} />
      <div
        className={"modal" + (wide ? " modal-wide" : "")}
        role="dialog"
        aria-modal
        aria-labelledby="modal-title"

      >
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}><X aria-hidden size={20} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}