"use client";
import * as React from "react";
import { X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

const EMOJI_SETS: { label: string; items: string[] }[] = [
  {
    label: "Karakterler",
    items: [
      "👤", "🧙", "🧙‍♂️", "🧙‍♀️", "🧝", "🧝‍♂️", "🧝‍♀️", "🧛", "🧛‍♂️", "🧛‍♀️",
      "🧞", "🧞‍♂️", "🧞‍♀️", "🧚", "🧚‍♂️", "🧚‍♀️", "🦸", "🦹", "👸", "🤴",
      "👹", "👺", "👻", "💀", "🤖", "👽", "🐲", "🐺",
    ],
  },
  {
    label: "Mekanlar",
    items: [
      "🏰", "🏯", "🏛️", "⛪", "🕌", "🛕", "⛩️", "🏚️", "🏠", "🏡",
      "🌳", "🌲", "🌴", "🌵", "🏔️", "⛰️", "🌋", "🏝️", "🏖️", "🏜️",
      "🌊", "🌌", "🌍", "🌎", "🌏", "🗺️", "🛣️", "🌃",
    ],
  },
  {
    label: "Olaylar / sembol",
    items: [
      "⚔️", "🗡️", "🛡️", "🏹", "💥", "🔥", "⚡", "🌪️", "🌟", "✨",
      "👑", "💎", "🪄", "🔮", "🗝️", "🔑", "📜", "📖", "🪶", "🕯️",
      "💀", "🦴", "🩸", "🌹", "🥀", "🦋",
    ],
  },
  {
    label: "Notlar",
    items: ["📝", "💭", "💡", "❓", "❗", "⭐", "🔖", "📌", "📎", "🔗"],
  },
];

interface Props {
  value?: string;
  onChange: (emoji: string | undefined) => void;
  /** Render as small chip button. */
  size?: "sm" | "md";
  /** Fallback content when no emoji set. */
  fallback?: React.ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
}

export function EmojiPicker({ value, onChange, size = "md", fallback, className, align = "start" }: Props) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");

  const dim = size === "sm" ? "h-7 w-7 text-base" : "h-10 w-10 text-2xl";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "grid place-items-center rounded-lg border border-border bg-background hover:bg-accent transition-colors shrink-0",
            dim,
            className
          )}
          aria-label="Emoji seç"
        >
          {value ? <span>{value}</span> : fallback}
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-80 p-3 max-h-[420px] overflow-auto scrollbar-thin">
        <div className="flex items-center gap-2 mb-3">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 4))}
            placeholder="Kendi emojin... (yapıştır)"
            className="text-base h-8"
          />
          <Button
            size="sm"
            onClick={() => {
              if (draft.trim()) {
                onChange(draft.trim());
                setDraft("");
                setOpen(false);
              }
            }}
          >
            Uygula
          </Button>
          {value && (
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              aria-label="Kaldır"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        <div className="space-y-3">
          {EMOJI_SETS.map((set) => (
            <div key={set.label}>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">
                {set.label}
              </div>
              <div className="grid grid-cols-8 gap-1">
                {set.items.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      onChange(e);
                      setOpen(false);
                    }}
                    className={cn(
                      "h-8 w-8 grid place-items-center rounded-md text-lg hover:bg-accent transition-colors",
                      value === e && "bg-accent ring-2 ring-ring"
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
