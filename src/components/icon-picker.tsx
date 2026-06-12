"use client";
import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { COLLECTION_PALETTE, ICON_NAMES, getIcon } from "@/lib/icon-set";

interface Props {
  iconName: string;
  color: string;
  onChange: (next: { iconName?: string; color?: string }) => void;
}

export function IconColorPicker({ iconName, color, onChange }: Props) {
  return (
    <div className="space-y-3">
      <div>
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground mb-1.5">
          Renk
        </div>
        <div className="flex flex-wrap gap-1.5">
          {COLLECTION_PALETTE.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.name}
              onClick={() => onChange({ color: c.value })}
              className={cn(
                "h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                color === c.value ? "border-foreground" : "border-transparent"
              )}
              style={{ background: c.value }}
            >
              {color === c.value && (
                <Check className="h-3.5 w-3.5 text-white drop-shadow mx-auto" />
              )}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground mb-1.5">
          İkon
        </div>
        <div className="grid grid-cols-8 gap-1.5">
          {ICON_NAMES.map((name) => {
            const Icon = getIcon(name);
            const active = name === iconName;
            return (
              <button
                key={name}
                type="button"
                title={name}
                onClick={() => onChange({ iconName: name })}
                className={cn(
                  "h-8 w-8 grid place-items-center rounded-md border transition-all",
                  active
                    ? "border-foreground/30 bg-accent shadow-sm"
                    : "border-transparent hover:bg-accent/60"
                )}
                style={active ? { color } : { color: "var(--muted-foreground)" }}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
