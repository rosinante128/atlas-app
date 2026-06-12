import {
  BookOpen,
  Calendar,
  Compass,
  FileText,
  Sparkles,
  User,
  type LucideIcon,
} from "lucide-react";
import type { BuiltInEntityType, Collection, EntityType } from "./types";
import { getIcon } from "./icon-set";

export interface EntityField {
  key: string;
  label: string;
  placeholder?: string;
  type: "text" | "textarea" | "select" | "tags" | "number" | "date" | "longtext";
  options?: string[];
  /** When true, shown in the side metadata panel; else inside main form. */
  meta?: boolean;
  hint?: string;
}

export interface EntityTypeConfig {
  type: EntityType;
  label: string;
  pluralLabel: string;
  description: string;
  icon: LucideIcon;
  /** Tailwind text color class for accents (uses our custom color tokens). */
  colorClass: string;
  /** CSS var name for inline styles. */
  colorVar: string;
  /** "Yeni karakter ekle" label */
  addLabel: string;
  /** Empty-state title shown when no entries exist yet. */
  emptyTitle: string;
  /** Empty-state body */
  emptyBody: string;
  /** Suggested first items for onboarding. */
  starters?: string[];
  fields: EntityField[];
}

export const ENTITY_CONFIG: Record<BuiltInEntityType, EntityTypeConfig> = {
  character: {
    type: "character",
    label: "Karakter",
    pluralLabel: "Karakterler",
    description: "Evrenindeki kişiler — kahramanlar, kötüler, yan karakterler.",
    icon: User,
    colorClass: "text-character",
    colorVar: "var(--c-character)",
    addLabel: "Yeni karakter",
    emptyTitle: "Henüz hiç karakter yok",
    emptyBody: "Bir karakterle başla — adı, yaşı, neyi istediği. Gerisi sonra gelir.",
    starters: ["Baş kahraman", "Karşıt güç", "Bilge yardımcı"],
    fields: [
      { key: "role", label: "Rolü", type: "select", options: ["Baş karakter", "Karşıt", "Yardımcı", "Yan", "Figüran"], meta: true },
      { key: "age", label: "Yaş", type: "text", placeholder: "Örn: 27 / 'genç' / 'yüzyıllık'", meta: true },
      { key: "gender", label: "Cinsiyet / Tür", type: "text", placeholder: "Örn: kadın, elf, yapay zeka", meta: true },
      { key: "occupation", label: "Mesleği / İşi", type: "text", meta: true },
      { key: "appearance", label: "Görünüş", type: "textarea", placeholder: "Saç, göz, boy, dikkat çeken özellikler...", meta: true },
      { key: "personality", label: "Karakter & huy", type: "textarea", placeholder: "Nasıl konuşur, neye sinirlenir, nasıl güler...", meta: true },
      { key: "motivation", label: "Ne istiyor? (Motivasyon)", type: "textarea", hint: "Bu karakter sahneye çıkarken ne arıyor?", meta: true },
      { key: "fear", label: "Neden korkuyor?", type: "textarea", hint: "İyi karakterlerin gizli korkuları olur.", meta: true },
      { key: "background", label: "Geçmişi / hikâyesi", type: "longtext", meta: true },
    ],
  },
  location: {
    type: "location",
    label: "Mekan",
    pluralLabel: "Mekanlar",
    description: "Şehirler, krallıklar, dükkanlar, gezegenler — evrenin coğrafyası.",
    icon: Compass,
    colorClass: "text-location",
    colorVar: "var(--c-location)",
    addLabel: "Yeni mekan",
    emptyTitle: "Mekanlar boş",
    emptyBody: "Bir şehir, bir oda ya da koca bir gezegen — fark etmez. İlk yerini ekle.",
    starters: ["Başkent", "Kahramanın evi", "Gizli sığınak"],
    fields: [
      { key: "kind", label: "Tür", type: "select", options: ["Şehir", "Köy", "Bina", "Bölge", "Krallık", "Gezegen", "Diğer"], meta: true },
      { key: "climate", label: "İklim / atmosfer", type: "text", meta: true },
      { key: "population", label: "Nüfus / sakinler", type: "text", meta: true },
      { key: "ruler", label: "Yöneten / lider", type: "text", meta: true },
      { key: "summary", label: "Kısa açıklama", type: "textarea", placeholder: "Bir cümleyle: burası nedir?", meta: true },
      { key: "geography", label: "Coğrafya & manzara", type: "textarea", meta: true },
      { key: "culture", label: "Kültür & gelenekler", type: "textarea", meta: true },
      { key: "history", label: "Tarihi", type: "longtext", meta: true },
    ],
  },
  chapter: {
    type: "chapter",
    label: "Bölüm",
    pluralLabel: "Bölümler",
    description: "Kitabının bölümleri ve sahneleri — asıl yazdığın yer.",
    icon: BookOpen,
    colorClass: "text-chapter",
    colorVar: "var(--c-chapter)",
    addLabel: "Yeni bölüm",
    emptyTitle: "İlk bölümünü yazmaya hazır mısın?",
    emptyBody: "Boş bir sayfa korkutucu. Sadece tek bir cümleyle başla.",
    starters: ["Prolog", "Bölüm 1"],
    fields: [
      { key: "status", label: "Durum", type: "select", options: ["Taslak", "İlk geçiş", "Düzenleniyor", "Bitti"], meta: true },
      { key: "pov", label: "Anlatıcı (POV)", type: "text", placeholder: "Hangi karakterin gözünden?", meta: true },
      { key: "wordGoal", label: "Kelime hedefi", type: "number", meta: true, hint: "Bu bölüm için." },
    ],
  },
  event: {
    type: "event",
    label: "Olay",
    pluralLabel: "Olaylar",
    description: "Zaman çizelgendeki kilit anlar — savaşlar, doğumlar, kararlar.",
    icon: Calendar,
    colorClass: "text-event",
    colorVar: "var(--c-event)",
    addLabel: "Yeni olay",
    emptyTitle: "Zaman çizelgen boş",
    emptyBody: "Evrenindeki ilk olayı ekle — bir savaş, bir doğum, bir devrim.",
    starters: ["Kuruluş", "Büyük savaş"],
    fields: [
      { key: "when", label: "Ne zaman?", type: "text", placeholder: "Örn: 'M.Ö. 300' / 'Bahar Ayı'", meta: true },
      { key: "where", label: "Nerede?", type: "text", placeholder: "Mekan adı", meta: true },
      { key: "importance", label: "Önemi", type: "select", options: ["Düşük", "Orta", "Yüksek", "Dönüm noktası"], meta: true },
      { key: "summary", label: "Kısa özet", type: "textarea", meta: true },
      { key: "consequences", label: "Sonuçları", type: "textarea", hint: "Bu olay neyi değiştirdi?", meta: true },
    ],
  },
  system: {
    type: "system",
    label: "Sistem",
    pluralLabel: "Sistemler",
    description: "Büyü kuralları, teknoloji, dinler, politika — evreninin nasıl çalıştığı.",
    icon: Sparkles,
    colorClass: "text-system",
    colorVar: "var(--c-system)",
    addLabel: "Yeni sistem",
    emptyTitle: "Sistemler boş",
    emptyBody: "Büyü mü, teknoloji mi, din mi? Evreninin kurallarını yaz.",
    starters: ["Büyü sistemi", "Politika"],
    fields: [
      { key: "domain", label: "Tür", type: "select", options: ["Büyü", "Teknoloji", "Din", "Politika", "Ekonomi", "Dil", "Diğer"], meta: true },
      { key: "summary", label: "Özet", type: "textarea", meta: true },
      { key: "rules", label: "Kuralları", type: "longtext", hint: "Bu sistem nasıl çalışır? Sınırları neler?", meta: true },
      { key: "cost", label: "Bedeli / sınırı", type: "textarea", hint: "Sınırsız güç sıkıcıdır. Bedeli ne?", meta: true },
    ],
  },
  note: {
    type: "note",
    label: "Not",
    pluralLabel: "Notlar",
    description: "Aklına geldiği gibi yazdığın serbest notlar — sonra yerine koyarsın.",
    icon: FileText,
    colorClass: "text-note",
    colorVar: "var(--c-note)",
    addLabel: "Yeni not",
    emptyTitle: "Boş not defteri",
    emptyBody: "Aklına bir şey geldi mi? Hızlıca buraya yaz, sonra yerine koyarsın.",
    fields: [],
  },
};

export const ENTITY_ORDER: BuiltInEntityType[] = [
  "chapter",
  "character",
  "location",
  "event",
  "system",
  "note",
];

export function isBuiltInType(type: string): type is BuiltInEntityType {
  return type in ENTITY_CONFIG;
}

export function getEntityConfig(type: BuiltInEntityType): EntityTypeConfig {
  return ENTITY_CONFIG[type];
}

/**
 * Build an EntityTypeConfig for a user-defined collection so that the same
 * EntityList / EntityDetail components can render it.
 */
export function configForCollection(c: Collection): EntityTypeConfig {
  const Icon = getIcon(c.icon);
  return {
    type: "custom" as EntityType,
    label: c.name,
    pluralLabel: c.pluralName ?? c.name,
    description:
      c.description ??
      `${c.name} koleksiyonun. Buraya bu kategoriyle ilgili her şeyi ekleyebilirsin.`,
    icon: Icon,
    colorClass: "",
    colorVar: c.color,
    addLabel: `Yeni ${c.name.toLowerCase()}`,
    emptyTitle: `Henüz hiç ${c.name.toLowerCase()} yok`,
    emptyBody: c.description ?? `İlk ${c.name.toLowerCase()}'ni ekleyerek başla.`,
    fields: [
      {
        key: "summary",
        label: "Kısa açıklama",
        type: "textarea",
        placeholder: "Bir cümleyle…",
        /** Bölümlerdeki gibi ana gövdede kutu açmak yerine üstteki “Öğe detayları” içinde */
        meta: true,
      },
    ],
  };
}
