import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  detail?: string;
}

type Resolver = (ok: boolean) => void;

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside ConfirmProvider");
  return ctx;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<Resolver | null>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOptions(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && createPortal(
        <div
          className="modal confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          onMouseDown={(e) => e.target === e.currentTarget && close(false)}
        >
          <div className="modal__card confirm__card">
            <div className={`confirm__icon ${options.destructive ? "is-danger" : ""}`}>
              <AlertTriangle size={18} />
            </div>
            <h2 id="confirm-title">{options.title}</h2>
            {options.body && <p className="confirm__body">{options.body}</p>}
            {options.detail && <p className="confirm__detail">{options.detail}</p>}
            <div className="confirm__actions">
              <button type="button" className="btn btn--ghost" onClick={() => close(false)} autoFocus>
                {options.cancelLabel ?? "Cancel"}
              </button>
              <button
                type="button"
                className={`btn ${options.destructive ? "btn--danger" : "btn--primary"}`}
                onClick={() => close(true)}
              >
                {options.confirmLabel ?? "Confirm"}
              </button>
            </div>
            <button type="button" className="confirm__close" onClick={() => close(false)} aria-label="Close confirmation">
              <X size={16} />
            </button>
          </div>
        </div>,
        document.body,
      )}
    </ConfirmContext.Provider>
  );
}
