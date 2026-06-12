"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Bold,
  Code,
  Hash,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Palette,
  Quote,
  Strikethrough,
  StickyNote,
  Underline,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EDITOR_TEXT_COLORS } from "@/lib/editor-text-colors";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Klavye açıkken alt boşluk (visualViewport). Logseq / Obsidian mobil gibi settle sonrası göster. */
const KEYBOARD_TOOLBAR_DELAY_MS = 140;

export function useKeyboardInset() {
  const [rawInset, setRawInset] = React.useState(0);
  const [inset, setInset] = React.useState(0);

  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const gap = window.innerHeight - vv.height - vv.offsetTop;
      setRawInset(Math.max(0, Math.round(gap)));
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  React.useEffect(() => {
    if (rawInset <= 0) {
      setInset(0);
      return;
    }
    const t = window.setTimeout(() => setInset(rawInset), KEYBOARD_TOOLBAR_DELAY_MS);
    return () => clearTimeout(t);
  }, [rawInset]);

  return inset;
}

function BarButton({
  label,
  onPress,
  active,
  accent,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  accent?: "primary" | "warning";
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onPointerDown={(e) => e.preventDefault()}
      onClick={onPress}
      className={cn(
        "editor-format-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
        "border border-border/80 bg-card/95 text-muted-foreground",
        "active:scale-95 transition-colors touch-manipulation",
        disabled && "opacity-35 pointer-events-none",
        active && accent === "primary" && "border-primary/40 bg-primary/10 text-primary",
        active && accent === "warning" && "border-warning/40 bg-warning/10 text-warning",
        active && !accent && "border-primary/40 bg-primary/10 text-primary",
        !active &&
          !disabled &&
          accent === "primary" &&
          "text-primary/80 hover:bg-primary/10 hover:text-primary",
        !active &&
          !disabled &&
          accent === "warning" &&
          "text-warning/80 hover:bg-warning/10 hover:text-warning",
        !active && !disabled && !accent && "hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="editor-format-divider" aria-hidden />;
}

function ColorPickerButton({ onPick }: { onPick: (hex: string) => void }) {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Metin rengi"
          title="Metin rengi"
          onPointerDown={(e) => e.preventDefault()}
          className={cn(
            "editor-format-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
            "border border-border/80 bg-card/95 text-muted-foreground touch-manipulation",
            "active:scale-95 transition-colors hover:bg-accent hover:text-foreground"
          )}
        >
          <Palette className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        sideOffset={8}
        className="w-auto p-2"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <p className="mb-2 px-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Metin rengi
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {EDITOR_TEXT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              aria-label={c.label}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(c.hex);
                setOpen(false);
              }}
              className={cn(
                "h-8 w-8 rounded-lg border border-border/80 touch-manipulation transition-transform active:scale-90",
                c.hex === "" && "bg-card relative overflow-hidden"
              )}
              style={c.hex ? { backgroundColor: c.hex } : undefined}
            >
              {c.hex === "" && (
                <span
                  className="absolute inset-0 m-auto h-px w-[130%] rotate-[-42deg] bg-muted-foreground/55"
                  aria-hidden
                />
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Obsidian mobil: klavye üstü sabit araç çubuğu */
export function EditorFormatBar({
  visible,
  hasSelection,
  keyboardInset,
  showNote,
  smartLinkActive,
  onBold,
  onItalic,
  onStrike,
  onUnderline,
  onHighlight,
  onCode,
  onLink,
  onNote,
  onTag,
  onHeading,
  onHeading1,
  onQuote,
  onList,
  onOrderedList,
  onTextColor,
  onToggleSmartLink,
}: {
  visible: boolean;
  hasSelection: boolean;
  keyboardInset: number;
  showNote: boolean;
  smartLinkActive: boolean;
  onBold: () => void;
  onItalic: () => void;
  onStrike: () => void;
  onUnderline: () => void;
  onHighlight: () => void;
  onCode: () => void;
  onLink: () => void;
  onNote: () => void;
  onTag: () => void;
  onHeading: () => void;
  onHeading1: () => void;
  onQuote: () => void;
  onList: () => void;
  onOrderedList: () => void;
  onTextColor: (hex: string) => void;
  onToggleSmartLink: () => void;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!mounted || !visible) return null;

  const bar = (
    <div
      role="toolbar"
      aria-label="Yazma araçları"
      className={cn("editor-format-bar", hasSelection && "editor-format-bar--selection")}
      style={{
        bottom:
          keyboardInset > 0
            ? keyboardInset
            : "max(env(safe-area-inset-bottom, 0px), 0px)",
      }}
    >
      <div className="editor-format-bar-inner">
        <BarButton label="Kalın" onPress={onBold}>
          <Bold className="h-4 w-4" />
        </BarButton>
        <BarButton label="İtalik" onPress={onItalic}>
          <Italic className="h-4 w-4" />
        </BarButton>
        <BarButton label="Altı çizili" onPress={onUnderline}>
          <Underline className="h-4 w-4" />
        </BarButton>
        <BarButton label="Üstü çizili" onPress={onStrike}>
          <Strikethrough className="h-4 w-4" />
        </BarButton>
        <BarButton label="Vurgula" onPress={onHighlight}>
          <Highlighter className="h-4 w-4" />
        </BarButton>
        <BarButton label="Kod" onPress={onCode}>
          <Code className="h-4 w-4" />
        </BarButton>
        <ColorPickerButton onPick={onTextColor} />

        <Divider />

        <BarButton label="Bağla" onPress={onLink} accent="primary">
          <Link2 className="h-4 w-4" />
        </BarButton>
        {showNote && (
          <BarButton label="Not ekle" onPress={onNote} accent="warning">
            <StickyNote className="h-4 w-4" />
          </BarButton>
        )}
        <BarButton label="Etiket (#)" onPress={onTag}>
          <Hash className="h-4 w-4" />
        </BarButton>
        <BarButton
          label="Akıllı Bağlantı"
          onPress={onToggleSmartLink}
          accent="primary"
          active={smartLinkActive}
        >
          <Zap className="h-4 w-4" />
        </BarButton>

        <Divider />

        <BarButton label="Başlık 1" onPress={onHeading1}>
          <Heading1 className="h-4 w-4" />
        </BarButton>
        <BarButton label="Başlık 2" onPress={onHeading}>
          <Heading2 className="h-4 w-4" />
        </BarButton>
        <BarButton label="Alıntı" onPress={onQuote}>
          <Quote className="h-4 w-4" />
        </BarButton>
        <BarButton label="Liste" onPress={onList}>
          <List className="h-4 w-4" />
        </BarButton>
        <BarButton label="Numaralı liste" onPress={onOrderedList}>
          <ListOrdered className="h-4 w-4" />
        </BarButton>
      </div>
    </div>
  );

  return createPortal(bar, document.body);
}

/** @deprecated use EditorFormatBar */
export const SelectionFormatBar = EditorFormatBar;
