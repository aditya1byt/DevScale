"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Dialog({
  title,
  close,
  children,
  variant = "",
  actions,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  variant?: string;
  actions?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const first = dialog.querySelector<HTMLElement>(
      "input:not(:disabled),textarea:not(:disabled)",
    );
    first?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${variant}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-content">
        <header>
          <h2>{title}</h2>
          <div className="actions">
            {actions}
            <button
              type="button"
              className="icon-button"
              aria-label="Close dialog"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
        </header>
        {children}
      </div>
    </dialog>
  );
}
