import * as React from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  accentColor?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  accentColor,
}: PageHeaderProps) {
  return (
    <div className={cn("relative", className)}>
      {accentColor && (
        <div
          className="absolute -top-12 -right-12 w-72 h-72 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: accentColor }}
        />
      )}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5 min-w-0">
          {eyebrow && (
            <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground flex items-center gap-1.5">
              {eyebrow}
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-display font-semibold tracking-tight text-balance">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-muted-foreground max-w-2xl text-pretty">{description}</p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
