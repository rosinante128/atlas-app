"use client";
import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
}

export function TagInput({ value, onChange, placeholder, className }: Props) {
  const [draft, setDraft] = React.useState("");

  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, "");
    if (!t) return;
    if (value.includes(t)) {
      setDraft("");
      return;
    }
    onChange([...value, t]);
    setDraft("");
  };

  const removeTag = (t: string) => onChange(value.filter((x) => x !== t));

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-wrap gap-1.5 items-center rounded-md border border-input bg-background px-2 py-1.5 min-h-[36px]",
        "focus-within:ring-2 focus-within:ring-ring focus-within:border-transparent",
        className
      )}
      onClick={() => {
        const input = document.activeElement;
        if (!(input instanceof HTMLInputElement)) {
          (document.querySelector<HTMLInputElement>(`[data-tag-input]`))?.focus();
        }
      }}
    >
      {value.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs"
        >
          #{t}
          <button
            type="button"
            onClick={() => removeTag(t)}
            className="text-muted-foreground hover:text-foreground"
            aria-label={`${t} etiketini sil`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        data-tag-input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => addTag(draft)}
        placeholder={value.length === 0 ? placeholder ?? "Etiket ekle (Enter)" : ""}
        className="flex-1 min-w-[100px] bg-transparent outline-none text-sm py-0.5"
      />
    </div>
  );
}
