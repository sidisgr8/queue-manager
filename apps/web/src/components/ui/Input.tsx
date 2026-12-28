import type { ReactNode } from "react";

export function Label({
  children,
  className = "",
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={`font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted ${className}`} {...props}>
      {children}
    </label>
  );
}

export function Input({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-md border border-line bg-lowest px-3 py-2 text-sm text-ink placeholder:text-ink-muted/75 transition-colors duration-[110ms] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 disabled:opacity-50 ${className}`}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-md border border-line bg-lowest px-3 py-2 text-sm text-ink placeholder:text-ink-muted/75 transition-colors duration-[110ms] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 disabled:opacity-50 ${className}`}
    />
  );
}

export function Select({ className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-md border border-line bg-lowest px-3 py-2 text-sm text-ink transition-colors duration-[110ms] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 disabled:opacity-50 ${className}`}
    />
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}
