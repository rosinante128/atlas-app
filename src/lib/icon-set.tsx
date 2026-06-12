import {
  BookMarked,
  Bot,
  Brain,
  Castle,
  Church,
  Coins,
  Compass,
  Crown,
  Drama,
  Droplets,
  Feather,
  Flame,
  Flower2,
  Gem,
  Ghost,
  Globe2,
  Hammer,
  Heart,
  Languages,
  Library,
  Map,
  Mountain,
  Music,
  Package,
  Palette,
  Scale,
  Scroll,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Sword,
  Tent,
  TreePine,
  Trees,
  Users,
  Wand2,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** Curated icon set for user-defined collections + suggestions. */
export const ICON_SET: Record<string, LucideIcon> = {
  Sparkles, Wand2, Zap, Flame, Star, Sun, Gem,
  Sword, Shield, Crown, Skull, Ghost, Bot,
  Castle, Tent, Mountain, Map, Compass, Globe2,
  TreePine, Trees, Flower2, Droplets,
  Church, Scroll, BookMarked, Library, Languages, Music,
  Brain, Heart, Drama, Palette, Feather,
  Coins, Scale, Hammer, Package, Users,
};

export const ICON_NAMES = Object.keys(ICON_SET);

export function getIcon(name: string | undefined | null): LucideIcon {
  if (name && ICON_SET[name]) return ICON_SET[name];
  return Sparkles;
}

/** Suggest icon name from a Turkish/English keyword in `name`. */
export function suggestIcon(name: string): string {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/(b[üu]y[üu]|magic|sihir|tılsım|spell)/, "Wand2"],
    [/(g[üu][çc]|power|enerji|kuvvet|force)/, "Zap"],
    [/(ate[şs]|fire|flame|alev)/, "Flame"],
    [/(silah|weapon|kıl[ıi][çc]|sword)/, "Sword"],
    [/(kalkan|shield|koruma|defense)/, "Shield"],
    [/(taht|crown|tac|imparator|kral)/, "Crown"],
    [/(\b[öo]l[üu]|skull|kemik|death|cesed)/, "Skull"],
    [/(hayalet|ghost|ruh|spirit|cin)/, "Ghost"],
    [/(robot|teknoloji|tech|ai|yapay)/, "Bot"],
    [/(kale|castle|saray|palace)/, "Castle"],
    [/(da[ğg]|mountain|tepe)/, "Mountain"],
    [/(harita|map|coğrafya|geo)/, "Map"],
    [/(orman|forest|a[ğg]a[çc]|tree)/, "TreePine"],
    [/(\bdin\b|religion|iman|tanrı|tapınak|mabet|kilise)/, "Church"],
    [/(yazıt|kanun|kural|law|scroll|kanon|kitap|book)/, "Scroll"],
    [/(k[üu]t[üu]phane|library|arşiv)/, "Library"],
    [/(dil|language|alfabe|alphabet|lehçe)/, "Languages"],
    [/(m[üu]zik|music|şarkı|song|melodi)/, "Music"],
    [/(akıl|brain|zeka|mind|psikoloji)/, "Brain"],
    [/(a[şs]k|love|kalp|heart|romantik)/, "Heart"],
    [/(tiyatro|drama|sahne|maske|mask)/, "Drama"],
    [/(sanat|art|resim|paint|tablo)/, "Palette"],
    [/(yazı|tüy|feather|ink)/, "Feather"],
    [/(para|coin|altın|gold|servet|finance|ekonomi|economy)/, "Coins"],
    [/(adalet|justice|hukuk|terazi|scale)/, "Scale"],
    [/(zanaat|craft|demirci|smith|hammer|alet|tool)/, "Hammer"],
    [/(eşya|item|envanter|inventory|paket)/, "Package"],
    [/(grup|team|topluluk|halk|people|millet|nation)/, "Users"],
    [/(c[üu]van|gem|kristal|crystal|elmas|diamond)/, "Gem"],
    [/(g[üu]ne[şs]|sun|day|gün)/, "Sun"],
    [/(çiçek|flower|bahar|spring)/, "Flower2"],
    [/(su|water|deniz|sea|nehir|river|göl|lake)/, "Droplets"],
  ];
  for (const [re, ic] of rules) if (re.test(n)) return ic;
  return "Sparkles";
}

/** A curated palette in OKLCH for collection accents. */
export const COLLECTION_PALETTE: { name: string; value: string }[] = [
  { name: "Mor", value: "oklch(0.62 0.18 285)" },
  { name: "Mavi", value: "oklch(0.62 0.16 230)" },
  { name: "Camgöbeği", value: "oklch(0.65 0.13 195)" },
  { name: "Yeşil", value: "oklch(0.62 0.16 155)" },
  { name: "Lime", value: "oklch(0.72 0.18 130)" },
  { name: "Sarı", value: "oklch(0.78 0.16 90)" },
  { name: "Turuncu", value: "oklch(0.7 0.18 50)" },
  { name: "Kırmızı", value: "oklch(0.6 0.22 25)" },
  { name: "Pembe", value: "oklch(0.7 0.18 0)" },
  { name: "Magenta", value: "oklch(0.62 0.18 320)" },
  { name: "Gri", value: "oklch(0.55 0.02 270)" },
  { name: "Altın", value: "oklch(0.7 0.13 80)" },
];

export function suggestColor(name: string): string {
  const sum = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  return COLLECTION_PALETTE[sum % COLLECTION_PALETTE.length].value;
}
