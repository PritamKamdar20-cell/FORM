import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, Minus, Plus } from "lucide-react";

export function Ring({
  value,
  max,
  size = 96,
  stroke = 9,
  color = "var(--orange)",
  track = "rgba(16,35,26,.10)",
  children,
  label,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(value)} of ${Math.round(max)}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * ratio} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray .6s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="ring__body">{children}</div>
    </div>
  );
}

export function Meter({
  value,
  max,
  tone = "orange",
  height = 8,
  label,
}: {
  value: number;
  max: number;
  tone?: "orange" | "pine" | "water" | "lime";
  height?: number;
  label?: string;
}) {
  const ratio = max > 0 ? Math.min(1.06, Math.max(0, value / max)) : 0;
  return (
    <div
      className={`meter meter--${tone}`}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-label={label}
    >
      <span style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}

export function MacroRow({
  label,
  value,
  target,
  unit = "g",
  tone,
}: {
  label: string;
  value: number;
  target: number;
  unit?: string;
  tone: "orange" | "pine" | "water" | "lime";
}) {
  return (
    <div className="macro-row">
      <div className="macro-row__top">
        <span className="macro-row__label">{label}</span>
        <span className="macro-row__value">
          <strong>{Math.round(value)}</strong>
          <span>
            / {Math.round(target)} {unit}
          </span>
        </span>
      </div>
      <Meter value={value} max={target} tone={tone} height={6} label={`${label}: ${Math.round(value)} of ${Math.round(target)} ${unit}`} />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("no-scroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("no-scroll");
    };
  }, [open, onClose]);

  if (!open) return null;
  // Portal to <body>: an animated/transformed ancestor would otherwise trap
  // position: fixed and make the dialog invisible or unclickable.
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal__card ${wide ? "modal__card--wide" : ""}`}>
        <div className="modal__head">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`chip ${active ? "is-active" : ""}`} onClick={onClick} aria-pressed={active}>
      {children}
    </button>
  );
}

export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  suffix,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  label: string;
}) {
  const round = (n: number) => Math.round(n * 100) / 100;
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, round(value - step)))} aria-label={`Decrease ${label}`} disabled={value <= min}>
        <Minus size={16} />
      </button>
      <span className="stepper__value">
        {value}
        {suffix && <small>{suffix}</small>}
      </span>
      <button type="button" onClick={() => onChange(Math.min(max, round(value + step)))} aria-label={`Increase ${label}`} disabled={value >= max}>
        <Plus size={16} />
      </button>
    </div>
  );
}

export function MiniBars({
  data,
  target,
  tone = "orange",
  unit = "",
  height = 130,
  highlight,
}: {
  data: { label: string; value: number }[];
  target?: number;
  tone?: "orange" | "water" | "pine";
  unit?: string;
  height?: number;
  highlight?: string;
}) {
  const top = Math.max(target ?? 0, ...data.map((d) => d.value), 1);
  return (
    <div className="mini-bars">
      <div className="mini-bars__plot" style={{ height }}>
        {target ? <div className="mini-bars__target" style={{ bottom: `${(target / top) * 100}%` }} title={`Target ${target}${unit}`} /> : null}
        {data.map((d) => {
          const h = Math.max(d.value > 0 ? 4 : 1, (d.value / top) * 100);
          return (
            <div className={`mini-bars__col ${highlight === d.label ? "is-now" : ""}`} key={d.label}>
              <span className={`bar bar--${tone}`} style={{ height: `${h}%` }} title={`${d.value}${unit}`}>
                {d.value > 0 && <i>{Math.round(d.value)}</i>}
              </span>
              <small>{d.label}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Toast({ message, tone = "good" }: { message: string; tone?: "good" | "warn" }) {
  return (
    <div className={`toast toast--${tone}`} role="status">
      {message}
    </div>
  );
}

export function SectionHead({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {hint && <p>{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty__dot" aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
      {action}
    </div>
  );
}
