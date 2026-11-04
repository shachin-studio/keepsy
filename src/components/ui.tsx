import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Film } from "lucide-react";
import { useState } from "react";

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "h-8 px-3 text-[12.5px] rounded-lg gap-1.5",
    md: "h-10 px-4 text-[13.5px] rounded-xl gap-2",
    lg: "h-12 px-6 text-[15px] rounded-2xl gap-2.5",
  };
  const variants = {
    primary:
      "brand-gradient text-white font-semibold shadow-[0_8px_24px_-8px_rgb(139_92_246/0.6)] hover:brightness-110 active:brightness-95",
    secondary: "bg-raised text-fg border border-line hover:border-line-strong hover:bg-line-strong/40",
    ghost: "text-fg-2 hover:text-fg hover:bg-raised",
    danger: "text-bad hover:bg-bad/10",
  };
  return (
    <button
      className={`inline-flex items-center justify-center font-medium transition-all disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98] ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`h-8 w-8 grid place-items-center rounded-lg text-fg-2 hover:text-fg hover:bg-raised transition-colors ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: ReactNode }[];
}) {
  return (
    <div className="inline-flex p-1 rounded-xl bg-bg border border-line">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`h-8 px-3.5 rounded-lg text-[13px] font-medium inline-flex items-center gap-2 transition-all ${
            value === o.value ? "bg-raised text-fg shadow-sm" : "text-fg-3 hover:text-fg-2"
          }`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "brand-gradient" : "bg-line-strong"}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`}
      />
    </button>
  );
}

export function Thumb({ src, className = "", children }: { src?: string | null; className?: string; children?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-raised ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-fg-3">
          <Film size={22} strokeWidth={1.5} />
        </div>
      )}
      {children}
    </div>
  );
}

export function ProgressBar({ percent, indeterminate }: { percent?: number; indeterminate?: boolean }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-line overflow-hidden">
      {indeterminate ? (
        <div className="h-full w-full progress-indeterminate opacity-80" />
      ) : (
        <div
          className="h-full rounded-full brand-gradient transition-[width] duration-300 ease-out"
          style={{ width: `${Math.max(2, Math.min(100, percent ?? 0))}%` }}
        />
      )}
    </div>
  );
}
