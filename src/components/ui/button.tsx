import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  variant?: "default" | "ghost" | "outline";
};

export function Button({ className, active, variant = "default", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-cyan-300 text-slate-950 hover:bg-cyan-200",
        variant === "ghost" && "bg-transparent text-slate-300 hover:bg-white/10 hover:text-white",
        variant === "outline" && "border border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/10",
        active && "bg-cyan-300 text-slate-950 hover:bg-cyan-200",
        className,
      )}
      {...props}
    />
  );
}
