/** Obsidian tarzı ön ayarlı metin renkleri */
export const EDITOR_TEXT_COLORS = [
  { id: "default", hex: "", label: "Varsayılan" },
  { id: "red", hex: "#E5534B", label: "Kırmızı" },
  { id: "orange", hex: "#E8A849", label: "Turuncu" },
  { id: "yellow", hex: "#D4B84A", label: "Sarı" },
  { id: "green", hex: "#5FB87A", label: "Yeşil" },
  { id: "cyan", hex: "#4BB8C4", label: "Camgöbeği" },
  { id: "blue", hex: "#5B9FD4", label: "Mavi" },
  { id: "purple", hex: "#A78BFA", label: "Mor" },
  { id: "pink", hex: "#E879A8", label: "Pembe" },
] as const;

export type EditorColorId = (typeof EDITOR_TEXT_COLORS)[number]["id"];

export function colorIdFromHex(hex: string): EditorColorId {
  const hit = EDITOR_TEXT_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  return hit?.id ?? "red";
}

export function hexFromColorId(id: string): string {
  return EDITOR_TEXT_COLORS.find((c) => c.id === id)?.hex ?? "";
}
