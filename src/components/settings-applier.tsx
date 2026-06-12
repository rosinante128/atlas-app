"use client";
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";

const FONT_MAP = {
  sans:  "var(--font-inter, ui-sans-serif, system-ui, sans-serif)",
  serif: "var(--font-fraunces, Georgia, serif)",
  mono:  "var(--font-jetbrains, ui-monospace, monospace)",
};
const WIDTH_MAP   = { narrow: "620px", medium: "840px", wide: "1120px" };
const SPACING_MAP = { compact: "1.5",  normal: "1.75",  relaxed: "2.1" };
const PARA_MAP    = { tight: "0.4rem", normal: "0.6rem", loose: "1rem" };

/** Convert hex color (#rrggbb) → rough oklch string for --primary override */
function hexToOklch(hex: string): string | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  // rough sRGB → lightness
  const L = Math.cbrt(0.2126 * r + 0.7152 * g + 0.0722 * b) * 100;
  // hue via atan2 of red-green vs blue-yellow
  const hue = (Math.atan2(0.2126 * (r - g), 0.0722 * b) * 180) / Math.PI;
  const C = Math.sqrt((r - g) ** 2 + (r - b) ** 2) * 0.3;
  return `oklch(${(L * 0.38).toFixed(2)} ${C.toFixed(3)} ${((hue + 360) % 360).toFixed(1)})`;
}

export function SettingsApplier() {
  const settings = useLiveQuery(() => db.settings.get("singleton"), []);

  useEffect(() => {
    const root = document.documentElement;

    // Font family
    root.style.setProperty("--editor-font-family", FONT_MAP[settings?.editorFont ?? "serif"]);
    // Column width
    root.style.setProperty("--editor-max-width",   WIDTH_MAP[settings?.editorWidth ?? "medium"]);
    // Line height
    root.style.setProperty("--editor-line-height", SPACING_MAP[settings?.lineSpacing ?? "normal"]);
    // Font size
    root.style.setProperty("--editor-font-size",   `${settings?.fontSize ?? 17}px`);
    // Paragraph spacing
    root.style.setProperty("--editor-para-spacing", PARA_MAP[settings?.paragraphSpacing ?? "normal"]);
    // First-line indent
    root.style.setProperty("--editor-text-indent", settings?.firstLineIndent ? "1.5em" : "0");
    // Accent color override
    if (settings?.accentColor) {
      const ok = hexToOklch(settings.accentColor);
      if (ok) root.style.setProperty("--primary", ok);
    }
    // Typewriter mode class on body
    document.body.classList.toggle("typewriter-mode", settings?.typewriterMode ?? false);
  }, [settings]);

  return null;
}

