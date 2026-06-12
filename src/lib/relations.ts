/**
 * Relation types for the family-tree / character-relations system.
 *
 * Relations are stored as `entity.fields.relations: Relation[]` so they can
 * carry rich metadata without touching the DB schema. The data is fetched and
 * queried both directions in the UI (own relations + incoming from others).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Kind catalogue
// ─────────────────────────────────────────────────────────────────────────────

export const RELATION_KIND_CONFIG = {
  ebeveyn:  { label: "Ebeveyn",   group: "family" as const,  color: "oklch(0.62 0.19 262)",  icon: "↑" },
  çocuk:    { label: "Çocuk",     group: "family" as const,  color: "oklch(0.62 0.19 262)",  icon: "↓" },
  kardeş:   { label: "Kardeş",    group: "family" as const,  color: "oklch(0.60 0.17 262)",  icon: "↔" },
  eş:       { label: "Eş",        group: "family" as const,  color: "oklch(0.60 0.22 350)",  icon: "♥" },
  partner:  { label: "Partner",   group: "family" as const,  color: "oklch(0.60 0.22 350)",  icon: "♥" },
  akraba:   { label: "Akraba",    group: "family" as const,  color: "oklch(0.58 0.14 262)",  icon: "~" },
  mentor:   { label: "Mentor",    group: "social" as const,  color: "var(--c-system)",       icon: "▲" },
  öğrenci:  { label: "Öğrenci",   group: "social" as const,  color: "var(--c-system)",       icon: "▽" },
  dost:     { label: "Dost",      group: "social" as const,  color: "var(--c-location)",     icon: "●" },
  müttefik: { label: "Müttefik",  group: "social" as const,  color: "var(--c-chapter)",      icon: "◆" },
  rakip:    { label: "Rakip",     group: "social" as const,  color: "var(--c-event)",        icon: "⚡" },
  düşman:   { label: "Düşman",    group: "social" as const,  color: "oklch(0.57 0.22 25)",   icon: "✖" },
  diğer:    { label: "Diğer",     group: "social" as const,  color: "var(--muted-foreground)", icon: "·" },
} as const;

export type RelationKind = keyof typeof RELATION_KIND_CONFIG;

export const FAMILY_KINDS: RelationKind[] = ["ebeveyn", "çocuk", "kardeş", "eş", "partner", "akraba"];
export const SOCIAL_KINDS: RelationKind[] = ["mentor", "öğrenci", "dost", "müttefik", "rakip", "düşman", "diğer"];
export const ALL_KINDS = [...FAMILY_KINDS, ...SOCIAL_KINDS] as RelationKind[];

// ─────────────────────────────────────────────────────────────────────────────
// Data model
// ─────────────────────────────────────────────────────────────────────────────

export interface Relation {
  /** Unique ID for this individual relation record. */
  id: string;
  targetId: string;
  /** Denormalized title — displayed even if target entity is loading. */
  targetTitle: string;
  kind: RelationKind;
  /** Optional short note about the relationship. */
  note?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Extract the relations array from entity.fields safely. */
export function getRelations(fields: Record<string, unknown>): Relation[] {
  return Array.isArray(fields.relations) ? (fields.relations as Relation[]) : [];
}

/**
 * Build a full "relation context" for a given entity:
 * - own: relations the entity has declared (outgoing)
 * - incoming: relations OTHER entities have pointing to this entity
 *
 * Both sets are deduplicated and merged for display.
 */
export interface RelationContext {
  parents:  { entity: RelationTarget; relation: Relation }[];
  children: { entity: RelationTarget; relation: Relation }[];
  siblings: { entity: RelationTarget; relation: Relation }[];
  spouses:  { entity: RelationTarget; relation: Relation }[];
  social:   { entity: RelationTarget; relation: Relation }[];
}

export interface RelationTarget {
  id: string;
  title: string;
  type: string;
  collectionId?: string;
  emoji?: string;
}

type AllEntity = {
  id: string;
  title: string;
  type: string;
  collectionId?: string;
  emoji?: string;
  fields: Record<string, unknown>;
};

export function buildRelationContext(
  selfId: string,
  allEntities: AllEntity[]
): RelationContext {
  const entityMap = new Map(allEntities.map((e) => [e.id, e]));
  const self = entityMap.get(selfId);
  if (!self) return { parents: [], children: [], siblings: [], spouses: [], social: [] };

  // Own (outgoing) relations
  const ownRelations = getRelations(self.fields);

  // Incoming relations from other entities pointing to self
  const incomingRelations: { sourceEntity: AllEntity; relation: Relation }[] = [];
  for (const e of allEntities) {
    if (e.id === selfId) continue;
    for (const r of getRelations(e.fields)) {
      if (r.targetId === selfId) {
        incomingRelations.push({ sourceEntity: e, relation: r });
      }
    }
  }

  // Helper to make a RelationTarget
  const toTarget = (e: AllEntity): RelationTarget => ({
    id: e.id, title: e.title, type: e.type, collectionId: e.collectionId, emoji: e.emoji,
  });

  // Merge both directions — avoid duplicates (same entity + same kind)
  const seen = new Set<string>(); // `${entityId}:${kind}`
  const results: RelationContext = { parents: [], children: [], siblings: [], spouses: [], social: [] };

  const push = (r: Relation, entity: AllEntity) => {
    const key = `${entity.id}:${r.kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    const entry = { entity: toTarget(entity), relation: r };
    if (r.kind === "ebeveyn") results.parents.push(entry);
    else if (r.kind === "çocuk") results.children.push(entry);
    else if (r.kind === "kardeş" || r.kind === "akraba") results.siblings.push(entry);
    else if (r.kind === "eş" || r.kind === "partner") results.spouses.push(entry);
    else results.social.push(entry);
  };

  // Own relations
  for (const r of ownRelations) {
    const target = entityMap.get(r.targetId);
    if (target) push(r, target);
  }

  // Incoming relations — infer the reverse kind for display
  for (const { sourceEntity, relation } of incomingRelations) {
    const reverseKind = inferReverseKind(relation.kind);
    const syntheticRelation: Relation = {
      id: `incoming:${relation.id}`,
      targetId: sourceEntity.id,
      targetTitle: sourceEntity.title,
      kind: reverseKind,
      note: relation.note,
    };
    push(syntheticRelation, sourceEntity);
  }

  return results;
}

/** Infer the logical reverse of a relation kind for display purposes. */
function inferReverseKind(kind: RelationKind): RelationKind {
  const map: Partial<Record<RelationKind, RelationKind>> = {
    ebeveyn:  "çocuk",
    çocuk:    "ebeveyn",
    mentor:   "öğrenci",
    öğrenci:  "mentor",
  };
  return map[kind] ?? kind;
}
