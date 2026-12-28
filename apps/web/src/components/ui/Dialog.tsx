import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const SIZES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: keyof typeof SIZES;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-lowest/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`animate-qs-dialog-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-lg border border-accent/60 bg-surface shadow-[var(--shadow-elevated)] ${SIZES[size]}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex shrink-0 items-start justify-between gap-4 border-b border-dashed border-line bg-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-ink leading-snug">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-elevated hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X className="h-4 w-4" />
          </button>
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -left-1.5 h-3 w-3 rounded-full border border-accent/60 bg-lowest" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -right-1.5 h-3 w-3 rounded-full border border-accent/60 bg-lowest" />
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-lowest/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
