export type BuiltInEntityType =
  | "character"
  | "location"
  | "chapter"
  | "event"
  | "system"
  | "note";

/**
 * Entity type. For built-in categories this is one of BuiltInEntityType.
 * For user-defined collections this is "custom" and `collectionId` carries
 * the actual collection id.
 */
export type EntityType = BuiltInEntityType | "custom";

export interface BaseEntity {
  id: string;
  type: EntityType;
  /** Set when this entity belongs to a user-defined collection. */
  collectionId?: string;
  title: string;
  subtitle?: string;
  /** Single-character or short emoji that overrides the type icon visually. */
  emoji?: string;
  color?: string;
  /** Markdown body. Always present. */
  content: string;
  /** Type-specific structured fields. */
  fields: Record<string, string | string[] | number | undefined>;
  tags: string[];
  /** Project / book / universe id. For now everything goes into "default". */
  projectId: string;
  /** Soft delete */
  archived?: boolean;
  /** Pin to top of lists */
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A user-defined category that lives next to the built-in entity types. */
export interface Collection {
  id: string;
  name: string;
  pluralName?: string;
  description?: string;
  /** Lucide icon name, see lib/icon-set.ts */
  icon: string;
  /** OKLCH-style CSS color used as the accent. */
  color: string;
  emoji?: string;
  order: number;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * A short side-note attached to a specific position in another entity (chapter).
 * Stored as a normal Note entity but with these auxiliary fields.
 */
export interface InlineNoteFields {
  /** id of the entity (chapter) this note is anchored in */
  anchorEntityId: string;
  /** small surrounding context for display */
  anchorContext?: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  emoji?: string;
  /** Word goal for the whole work */
  wordGoal?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Link {
  id: string;
  fromId: string;
  toId: string;
  /** Optional relationship label, e.g. "kardeşi", "burada yaşıyor" */
  label?: string;
  createdAt: number;
}

export interface DailyStat {
  /** YYYY-MM-DD */
  date: string;
  words: number;
}

export interface AppSettings {
  id: "singleton";
  themeMode: "light" | "dark" | "system";
  accentHue?: number;
  defaultProjectId: string;
  onboardingDone?: boolean;
  fontScale?: number;

  // ── Görünüm ──────────────────────────────────────────────────────────────
  /** Font used inside the markdown editor */
  editorFont?: "sans" | "serif" | "mono";
  /** Max width of the writing column */
  editorWidth?: "narrow" | "medium" | "wide";
  /** Line spacing inside the editor */
  lineSpacing?: "compact" | "normal" | "relaxed";
  /** Custom accent color (hex). Overrides default primary. */
  accentColor?: string;

  // ── Editör davranışı ─────────────────────────────────────────────────────
  /** Editor font size in px (14–24) */
  fontSize?: number;
  /** Add text-indent on paragraph first lines */
  firstLineIndent?: boolean;
  /** Extra space between paragraphs */
  paragraphSpacing?: "tight" | "normal" | "loose";
  /** Browser spell-check in the editor */
  spellCheck?: boolean;
  /** Keep the cursor vertically centered (typewriter scroll) */
  typewriterMode?: boolean;

  // ── Yazarlık ─────────────────────────────────────────────────────────────
  /** Daily writing goal in words */
  dailyWordGoal?: number;
  /** Auto-save debounce in ms (default 500) */
  autoSaveMs?: number;
  /** Show archived items in lists */
  showArchived?: boolean;
}

export interface SearchHit {
  entity: BaseEntity;
  field: string;
  snippet: string;
  score: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Family Tree
// ─────────────────────────────────────────────────────────────────────────────

/** A single person / entity in a family tree canvas. */
export interface TreeNode {
  id: string;
  name: string;
  /** Optional link to an existing BaseEntity (character, custom item, etc.) */
  entityId?: string;
  /** Canvas X position in pixels. */
  x: number;
  /** Canvas Y position in pixels. */
  y: number;
  emoji?: string;
  /** Short role / title label shown below the name. */
  subtitle?: string;
  /** Free-form description / notes shown inside the card. */
  description?: string;
}

/** A directed relationship edge between two TreeNodes. */
export interface TreeEdge {
  id: string;
  fromId: string;
  toId: string;
  /** Structural kind — drives layout direction: "çocuk", "ebeveyn", "eş", "kardeş", etc. */
  kind: string;
  /** Optional display label shown on the edge. Falls back to kind if absent. */
  label?: string;
}

/** A standalone, named family tree that lives outside the entity system. */
export interface FamilyTree {
  id: string;
  title: string;
  description?: string;
  nodes: TreeNode[];
  edges: TreeEdge[];
  projectId: string;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
  /** Monotonic client save generation — prevents stale graph writes. */
  graphSaveGen?: number;
}
