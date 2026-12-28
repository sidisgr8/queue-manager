import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "dark" | "secondary" | "danger" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 font-medium rounded-md border transition-all duration-150 cursor-pointer select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]";

  const sizes: Record<ButtonSize, string> = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-sm",
    lg: "px-5 py-2.5 text-sm",
  };

  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent border-accent text-white shadow-[var(--shadow-hairline)] hover:bg-accent-hover hover:border-accent-hover",
    dark: "bg-ink border-ink text-white shadow-[var(--shadow-hairline)] hover:bg-[#232329] hover:border-[#232329]",
    secondary: "bg-surface border-line-strong text-ink shadow-[var(--shadow-hairline)] hover:bg-subtle",
    danger: "bg-surface border-red-200 text-red-700 hover:bg-red-50",
    ghost: "bg-transparent border-transparent text-ink-muted hover:bg-subtle hover:text-ink",
    link: "bg-transparent border-transparent text-accent hover:underline p-0 h-auto",
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variant === "link" ? "text-sm" : sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
