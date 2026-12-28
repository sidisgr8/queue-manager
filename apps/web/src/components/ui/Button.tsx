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
    "inline-flex items-center justify-center gap-1.5 font-medium rounded-md border transition-colors duration-[110ms] ease-out cursor-pointer select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas disabled:opacity-45 disabled:cursor-not-allowed";

  const sizes: Record<ButtonSize, string> = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-[13px]",
    lg: "px-5 py-2.5 text-sm",
  };

  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent border-accent text-accent-ink font-semibold hover:bg-accent-hover hover:border-accent-hover",
    dark: "bg-mint border-mint text-[#04261B] font-semibold hover:bg-[#4ade80] hover:border-[#4ade80]",
    secondary: "bg-subtle border-line text-ink hover:border-accent hover:bg-elevated",
    danger: "bg-subtle border-line text-danger hover:border-danger hover:bg-danger-soft",
    ghost: "bg-transparent border-transparent text-ink-muted hover:bg-elevated hover:text-ink",
    link: "bg-transparent border-transparent text-sky hover:underline p-0 h-auto",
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
