import Dexie, { type EntityTable } from "dexie";
import { nanoid } from "nanoid";
import type {
  AppSettings,
  BaseEntity,
  Collection,
  DailyStat,
  EntityType,
  FamilyTree,
  Link,
  Project,
} from "./types";
import { countWords } from "./utils";
import { MARKER_CHAR } from "./inline-notes";
import { WIKI_MARKER_CHAR } from "./inline-links";

const DEFAULT_PROJECT_ID = "default";

class AtlasDB extends Dexie {
  entities!: EntityTable<BaseEntity, "id">;
  projects!: EntityTable<Project, "id">;
  links!: EntityTable<Link, "id">;
  stats!: EntityTable<DailyStat, "date">;
  settings!: EntityTable<AppSettings, "id">;
  collections!: EntityTable<Collection, "id">;
  familyTrees!: EntityTable<FamilyTree, "id">;

  constructor() {
    super("atlas-db");
    this.version(1).stores({
      entities: "id, type, projectId, updatedAt, createdAt, pinned, archived, *tags",
      projects: "id, updatedAt",
      links: "id, fromId, toId, [fromId+toId]",
      stats: "date",
      settings: "id",
    });
    this.version(2).stores({
      entities:
        "id, type, collectionId, projectId, updatedAt, createdAt, pinned, archived, *tags",
      projects: "id, updatedAt",
      links: "id, fromId, toId, [fromId+toId]",
      stats: "date",
      settings: "id",
      collections: "id, order, archived, createdAt",
    });
    this.version(3).stores({
      entities:
        "id, type, collectionId, projectId, updatedAt, createdAt, pinned, archived, *tags",
      projects: "id, updatedAt",
      links: "id, fromId, toId, [fromId+toId]",
      stats: "date",
      settings: "id",
      collections: "id, order, archived, createdAt",
      familyTrees: "id, projectId, archived, createdAt, updatedAt",
    });
  }
}

export const db = new AtlasDB();

export async function ensureSeed(): Promise<void> {
  const existing = await db.projects.get(DEFAULT_PROJECT_ID);
  if (!existing) {
    const now = Date.now();
    await db.projects.put({
      id: DEFAULT_PROJECT_ID,
      name: "Evrenim",
      description: "İlk kitap evrenin. Sağ üstten adını değiştirebilirsin.",
      emoji: "🌌",
      wordGoal: 80000,
      createdAt: now,
      updatedAt: now,
    });
  }
  const settings = await db.settings.get("singleton");
  if (!settings) {
    await db.settings.put({
      id: "singleton",
      themeMode: "dark",
      defaultProjectId: DEFAULT_PROJECT_ID,
      onboardingDone: false,
      fontScale: 1,
    });
  }
}

export function newEntity(type: EntityType, partial: Partial<BaseEntity> = {}): BaseEntity {
  const now = Date.now();
  return {
    id: nanoid(12),
    type,
    /** Required for `type: "custom"` — links the row to a user collection. */
    collectionId: partial.collectionId,
    title: partial.title ?? "Adsız",
    subtitle: partial.subtitle,
    emoji: partial.emoji,
    color: partial.color,
    content: partial.content ?? "",
    fields: partial.fields ?? {},
    tags: partial.tags ?? [],
    projectId: partial.projectId ?? DEFAULT_PROJECT_ID,
    pinned: partial.pinned ?? false,
    archived: partial.archived ?? false,
    createdAt: partial.createdAt ?? now,
    updatedAt: now,
  };
}

export async function createEntity(type: EntityType, partial: Partial<BaseEntity> = {}): Promise<BaseEntity> {
  const entity = newEntity(type, partial);
  await db.entities.put(entity);
  return entity;
}

export async function updateEntity(
  id: string,
  patch: Partial<Omit<BaseEntity, "id" | "createdAt">>
): Promise<void> {
  const existing = await db.entities.get(id);
  if (!existing) return;
  const next: BaseEntity = {
    ...existing,
    ...patch,
    fields: patch.fields ? { ...existing.fields, ...patch.fields } : existing.fields,
    updatedAt: Date.now(),
  };
  await db.entities.put(next);

  if (existing.type === "chapter" || patch.content !== undefined) {
    await recordWordsToday(countWords(next.content));
  }
}

export async function deleteEntity(id: string): Promise<void> {
  await db.entities.delete(id);
  await db.links.where("fromId").equals(id).delete();
  await db.links.where("toId").equals(id).delete();
}

export async function archiveEntity(id: string, archived: boolean): Promise<void> {
  await updateEntity(id, { archived });
}

export async function togglePinned(id: string): Promise<void> {
  const e = await db.entities.get(id);
  if (!e) return;
  await updateEntity(id, { pinned: !e.pinned });
}

export async function listByType(
  type: EntityType,
  projectId: string = DEFAULT_PROJECT_ID
): Promise<BaseEntity[]> {
  const items = await db.entities
    .where("type")
    .equals(type)
    .filter((e) => e.projectId === projectId && !e.archived)
    .toArray();
  return sortEntities(items);
}

export async function listByCollection(
  collectionId: string,
  projectId: string = DEFAULT_PROJECT_ID
): Promise<BaseEntity[]> {
  const items = await db.entities
    .where("collectionId")
    .equals(collectionId)
    .filter((e) => e.projectId === projectId && !e.archived)
    .toArray();
  return sortEntities(items);
}

function sortEntities(items: BaseEntity[]): BaseEntity[] {
  return items.sort((a, b) => {
    if ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) !== 0) {
      return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    }
    return b.updatedAt - a.updatedAt;
  });
}

export async function getEntity(id: string): Promise<BaseEntity | undefined> {
  return db.entities.get(id);
}

export async function searchEntities(
  query: string,
  projectId: string = DEFAULT_PROJECT_ID
): Promise<BaseEntity[]> {
  if (!query || query.trim().length < 1) return [];
  const q = query.toLowerCase().trim();
  const all = await db.entities
    .filter((e) => e.projectId === projectId && !e.archived)
    .toArray();
  return all
    .map((e) => {
      let score = 0;
      if (e.title.toLowerCase().includes(q)) score += 10;
      if (e.subtitle?.toLowerCase().includes(q)) score += 5;
      if (e.tags.some((t) => t.toLowerCase().includes(q))) score += 4;
      if (e.content.toLowerCase().includes(q)) score += 2;
      for (const v of Object.values(e.fields)) {
        if (typeof v === "string" && v.toLowerCase().includes(q)) score += 1;
      }
      return { e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.e);
}

/* Linking */

export async function createLink(fromId: string, toId: string, label?: string): Promise<void> {
  if (fromId === toId) return;
  const existing = await db.links.where({ fromId, toId }).first();
  if (existing) return;
  await db.links.put({
    id: nanoid(12),
    fromId,
    toId,
    label,
    createdAt: Date.now(),
  });
}

export async function deleteLink(id: string): Promise<void> {
  await db.links.delete(id);
}

export async function getLinksFor(entityId: string): Promise<{ outgoing: Link[]; incoming: Link[] }> {
  const [outgoing, incoming] = await Promise.all([
    db.links.where("fromId").equals(entityId).toArray(),
    db.links.where("toId").equals(entityId).toArray(),
  ]);
  return { outgoing, incoming };
}

/* Stats */

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recordWordsToday(totalWords: number): Promise<void> {
  if (!Number.isFinite(totalWords) || totalWords < 0) return;
  const key = todayKey();
  const existing = await db.stats.get(key);
  if (!existing || totalWords > existing.words) {
    await db.stats.put({ date: key, words: totalWords });
  }
}

export async function getRecentStats(days = 30): Promise<DailyStat[]> {
  const all = await db.stats.toArray();
  return all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, days);
}

/* Aggregates */

export async function totalsByType(
  projectId: string = DEFAULT_PROJECT_ID
): Promise<Record<EntityType, number>> {
  const all = await db.entities
    .filter((e) => e.projectId === projectId && !e.archived)
    .toArray();
  const out: Record<EntityType, number> = {
    chapter: 0,
    character: 0,
    location: 0,
    event: 0,
    system: 0,
    note: 0,
    custom: 0,
  };
  for (const e of all) out[e.type]++;
  return out;
}

export async function totalWordsInChapters(
  projectId: string = DEFAULT_PROJECT_ID
): Promise<number> {
  const all = await db.entities
    .where("type")
    .equals("chapter")
    .filter((e) => e.projectId === projectId && !e.archived)
    .toArray();
  return all.reduce((sum, c) => sum + countWords(c.content), 0);
}

/* Backup / Restore */

export interface BackupBundle {
  app: "atlas";
  version: 2;
  exportedAt: number;
  projects: Project[];
  entities: BaseEntity[];
  links: Link[];
  stats: DailyStat[];
  collections: Collection[];
}

export async function exportAll(): Promise<BackupBundle> {
  const [projects, entities, links, stats, collections] = await Promise.all([
    db.projects.toArray(),
    db.entities.toArray(),
    db.links.toArray(),
    db.stats.toArray(),
    db.collections.toArray(),
  ]);
  return {
    app: "atlas",
    version: 2,
    exportedAt: Date.now(),
    projects,
    entities,
    links,
    stats,
    collections,
  };
}

export async function importAll(
  bundle: BackupBundle | (Omit<BackupBundle, "collections" | "version"> & { version: 1 }),
  mode: "merge" | "replace" = "merge"
): Promise<void> {
  if (bundle.app !== "atlas") throw new Error("Bu dosya bir Notekon yedeği değil.");
  const collections = "collections" in bundle && Array.isArray(bundle.collections) ? bundle.collections : [];
  await db.transaction(
    "rw",
    [db.projects, db.entities, db.links, db.stats, db.collections],
    async () => {
      if (mode === "replace") {
        await Promise.all([
          db.projects.clear(),
          db.entities.clear(),
          db.links.clear(),
          db.stats.clear(),
          db.collections.clear(),
        ]);
      }
      await db.projects.bulkPut(bundle.projects);
      await db.entities.bulkPut(bundle.entities);
      await db.links.bulkPut(bundle.links);
      await db.stats.bulkPut(bundle.stats);
      if (collections.length > 0) await db.collections.bulkPut(collections);
    }
  );
}

/* Collections (user-defined categories) */

export async function listCollections(): Promise<Collection[]> {
  const all = await db.collections.filter((c) => !c.archived).toArray();
  return all.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
}

export async function createCollection(input: {
  name: string;
  pluralName?: string;
  description?: string;
  icon: string;
  color: string;
  emoji?: string;
}): Promise<Collection> {
  const existing = await db.collections.toArray();
  const order = existing.reduce((m, c) => Math.max(m, c.order), -1) + 1;
  const now = Date.now();
  const collection: Collection = {
    id: nanoid(10),
    name: input.name.trim() || "Adsız",
    pluralName: input.pluralName?.trim() || undefined,
    description: input.description?.trim() || undefined,
    icon: input.icon || "Sparkles",
    color: input.color,
    emoji: input.emoji,
    order,
    createdAt: now,
    updatedAt: now,
  };
  await db.collections.put(collection);
  return collection;
}

export async function updateCollection(
  id: string,
  patch: Partial<Omit<Collection, "id" | "createdAt">>
): Promise<void> {
  const existing = await db.collections.get(id);
  if (!existing) return;
  await db.collections.put({ ...existing, ...patch, updatedAt: Date.now() });
}

export async function deleteCollection(id: string, mode: "withItems" | "keepItems" = "keepItems"): Promise<void> {
  if (mode === "withItems") {
    const items = await db.entities.where("collectionId").equals(id).toArray();
    await Promise.all(items.map((e) => deleteEntity(e.id)));
  } else {
    // Keep items but unlink them — they become orphaned in the special "uncategorized" pool.
    const items = await db.entities.where("collectionId").equals(id).toArray();
    await Promise.all(
      items.map((e) =>
        db.entities.put({ ...e, collectionId: undefined, updatedAt: Date.now() })
      )
    );
  }
  await db.collections.delete(id);
}

export async function getCollection(id: string): Promise<Collection | undefined> {
  return db.collections.get(id);
}

/* Inline notes — Note entities anchored to a chapter via fields.anchorEntityId.
 *
 * Each chapter carries an ORDERED sidecar `fields.inlineNoteOrder: string[]`
 * that lists the note ids in the same order their EM-SPACE markers appear
 * in `chapter.content`. The marker character itself (`MARKER_CHAR`) is the
 * same for every note, so the sidecar is the only way to map "the N-th
 * marker in the text" → "this specific note entity".
 */

export interface CreatedInlineNote {
  note: BaseEntity;
  /** The single-codepoint marker char to splice into the chapter text. */
  marker: string;
}

/**
 * Create a Note entity anchored to a chapter and register it in the
 * chapter's `inlineNoteOrder` sidecar at the given `position` (0-indexed
 * marker-position where the new marker will live in the chapter text).
 */
export async function createInlineNote(
  anchorEntityId: string,
  text: string,
  context: string | undefined,
  position: number
): Promise<CreatedInlineNote> {
  const trimmed = text.trim();
  const title = trimmed.split("\n")[0].slice(0, 60) || "Not";

  let id = nanoid(8);
  for (let attempt = 0; attempt < 5; attempt++) {
    const exists = await db.entities.get(id);
    if (!exists) break;
    id = nanoid(8);
  }
  const now = Date.now();
  const note: BaseEntity = {
    id,
    type: "note",
    title,
    subtitle: undefined,
    emoji: undefined,
    color: undefined,
    content: trimmed,
    fields: {
      anchorEntityId,
      anchorContext: (context ?? "").slice(0, 140),
    },
    tags: [],
    projectId: DEFAULT_PROJECT_ID,
    pinned: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction("rw", db.entities, async () => {
    await db.entities.put(note);
    const chapter = await db.entities.get(anchorEntityId);
    if (chapter) {
      const current = Array.isArray(chapter.fields.inlineNoteOrder)
        ? [...(chapter.fields.inlineNoteOrder as string[])]
        : [];
      const safePos = Math.max(0, Math.min(position, current.length));
      current.splice(safePos, 0, id);
      await db.entities.put({
        ...chapter,
        fields: { ...chapter.fields, inlineNoteOrder: current },
        updatedAt: now,
      });
    }
  });

  return { note, marker: MARKER_CHAR };
}

/** Remove `noteId` from a chapter's `inlineNoteOrder` sidecar (no-op if not present). */
export async function detachInlineNote(
  anchorEntityId: string,
  noteId: string
): Promise<void> {
  const chapter = await db.entities.get(anchorEntityId);
  if (!chapter) return;
  const order = Array.isArray(chapter.fields.inlineNoteOrder)
    ? (chapter.fields.inlineNoteOrder as string[])
    : [];
  const idx = order.indexOf(noteId);
  if (idx === -1) return;
  const next = order.slice();
  next.splice(idx, 1);
  await db.entities.put({
    ...chapter,
    fields: { ...chapter.fields, inlineNoteOrder: next },
    updatedAt: Date.now(),
  });
}

/** Replace the chapter's entire inline-note order array (used by migrations). */
export async function setInlineNoteOrder(
  anchorEntityId: string,
  ids: string[]
): Promise<void> {
  const chapter = await db.entities.get(anchorEntityId);
  if (!chapter) return;
  await db.entities.put({
    ...chapter,
    fields: { ...chapter.fields, inlineNoteOrder: ids },
    updatedAt: Date.now(),
  });
}

export async function listAnchoredNotes(anchorEntityId: string): Promise<BaseEntity[]> {
  const all = await db.entities.where("type").equals("note").toArray();
  return all
    .filter((e) => !e.archived && e.fields.anchorEntityId === anchorEntityId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getNotesByIds(ids: string[]): Promise<BaseEntity[]> {
  if (ids.length === 0) return [];
  const items = await db.entities.bulkGet(ids);
  return items.filter((x): x is BaseEntity => !!x && !x.archived);
}

/* Inline wiki-links — entity title sidecar anchored to the same entity as inline notes.
 *
 * Each entity that uses inline wiki links carries:
 *   `fields.inlineWikiOrder: string[]`
 * The N-th entry is the display title that the N-th U+2001 marker in the
 * entity's content resolves to. Mirrors the inlineNoteOrder system exactly.
 */

/**
 * Register a new wiki-link marker in the entity's sidecar at `position`.
 * Returns the single marker character to splice into the textarea.
 */
export async function insertInlineWiki(
  anchorEntityId: string,
  title: string,
  position: number
): Promise<string> {
  const now = Date.now();
  await db.transaction("rw", db.entities, async () => {
    const entity = await db.entities.get(anchorEntityId);
    if (!entity) return;
    const current = Array.isArray(entity.fields.inlineWikiOrder)
      ? [...(entity.fields.inlineWikiOrder as string[])]
      : [];
    const safePos = Math.max(0, Math.min(position, current.length));
    current.splice(safePos, 0, title);
    await db.entities.put({
      ...entity,
      fields: { ...entity.fields, inlineWikiOrder: current },
      updatedAt: now,
    });
  });
  return WIKI_MARKER_CHAR;
}

/** Remove the wiki marker at `ordinal` from the entity's sidecar. */
export async function detachInlineWiki(
  anchorEntityId: string,
  ordinal: number
): Promise<void> {
  const entity = await db.entities.get(anchorEntityId);
  if (!entity) return;
  const order = Array.isArray(entity.fields.inlineWikiOrder)
    ? (entity.fields.inlineWikiOrder as string[])
    : [];
  if (ordinal < 0 || ordinal >= order.length) return;
  const next = order.slice();
  next.splice(ordinal, 1);
  await db.entities.put({
    ...entity,
    fields: { ...entity.fields, inlineWikiOrder: next },
    updatedAt: Date.now(),
  });
}

/** Replace the entity's entire wiki-order array (used by migrations). */
export async function setInlineWikiOrder(
  anchorEntityId: string,
  titles: string[]
): Promise<void> {
  const entity = await db.entities.get(anchorEntityId);
  if (!entity) return;
  await db.entities.put({
    ...entity,
    fields: { ...entity.fields, inlineWikiOrder: titles },
    updatedAt: Date.now(),
  });
}

/* Inline text color — U+2004…U+2005 aralığı, sidecar: fields.inlineColorOrder */

export async function insertInlineColor(
  anchorEntityId: string,
  colorId: string,
  position: number
): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.entities, async () => {
    const entity = await db.entities.get(anchorEntityId);
    if (!entity) return;
    const current = Array.isArray(entity.fields.inlineColorOrder)
      ? [...(entity.fields.inlineColorOrder as string[])]
      : [];
    const safePos = Math.max(0, Math.min(position, current.length));
    current.splice(safePos, 0, colorId);
    await db.entities.put({
      ...entity,
      fields: { ...entity.fields, inlineColorOrder: current },
      updatedAt: now,
    });
  });
}

export async function detachInlineColor(
  anchorEntityId: string,
  ordinal: number
): Promise<void> {
  const entity = await db.entities.get(anchorEntityId);
  if (!entity) return;
  const order = Array.isArray(entity.fields.inlineColorOrder)
    ? (entity.fields.inlineColorOrder as string[])
    : [];
  if (ordinal < 0 || ordinal >= order.length) return;
  const next = order.slice();
  next.splice(ordinal, 1);
  await db.entities.put({
    ...entity,
    fields: { ...entity.fields, inlineColorOrder: next },
    updatedAt: Date.now(),
  });
}

export async function setInlineColorOrder(
  anchorEntityId: string,
  colorIds: string[]
): Promise<void> {
  const entity = await db.entities.get(anchorEntityId);
  if (!entity) return;
  await db.entities.put({
    ...entity,
    fields: { ...entity.fields, inlineColorOrder: colorIds },
    updatedAt: Date.now(),
  });
}

export async function clearAll(): Promise<void> {
  await db.transaction(
    "rw",
    [db.projects, db.entities, db.links, db.stats, db.settings, db.collections],
    async () => {
      await Promise.all([
        db.projects.clear(),
        db.entities.clear(),
        db.links.clear(),
        db.stats.clear(),
        db.settings.clear(),
        db.collections.clear(),
      ]);
    }
  );
  await ensureSeed();
}

export const DEFAULT_PROJECT = DEFAULT_PROJECT_ID;

// ─────────────────────────────────────────────────────────────────────────────
// Family Tree CRUD
// ─────────────────────────────────────────────────────────────────────────────

export async function createFamilyTree(
  title: string,
  description?: string
): Promise<FamilyTree> {
  const now = Date.now();
  const tree: FamilyTree = {
    id: nanoid(),
    title,
    description,
    nodes: [],
    edges: [],
    projectId: DEFAULT_PROJECT_ID,
    createdAt: now,
    updatedAt: now,
  };
  await db.familyTrees.put(tree);
  return tree;
}

export async function updateFamilyTree(
  id: string,
  patch: Partial<Omit<FamilyTree, "id" | "createdAt" | "projectId">>
): Promise<void> {
  await db.transaction("rw", db.familyTrees, async () => {
    const existing = await db.familyTrees.get(id);
    if (!existing) return;

    if (
      patch.nodes &&
      patch.edges &&
      typeof patch.graphSaveGen === "number" &&
      (existing.graphSaveGen ?? 0) >= patch.graphSaveGen
    ) {
      return;
    }

    await db.familyTrees.put({ ...existing, ...patch, updatedAt: Date.now() });
  });
}

export async function deleteFamilyTree(id: string): Promise<void> {
  await db.familyTrees.delete(id);
}

// ─────────────────────────────────────────────────────────────────────────────
// Relation helpers — store typed character relations in entity.fields.relations
// ─────────────────────────────────────────────────────────────────────────────

import type { Relation } from "@/lib/relations";
import { getRelations } from "@/lib/relations";

type FieldsMap = BaseEntity["fields"];

/** Add a new relation to an entity's fields.relations array. */
export async function addRelation(
  entityId: string,
  relation: Omit<Relation, "id">
): Promise<void> {
  const entity = await db.entities.get(entityId);
  if (!entity) throw new Error("Entity not found");
  const existing = getRelations(entity.fields as Record<string, unknown>);
  const newRelation: Relation = { ...relation, id: nanoid() };
  await updateEntity(entityId, {
    fields: {
      ...entity.fields,
      relations: [...existing, newRelation],
    } as unknown as FieldsMap,
  });
}

/** Remove a relation by its id from an entity's fields.relations. */
export async function removeRelation(
  entityId: string,
  relationId: string
): Promise<void> {
  const entity = await db.entities.get(entityId);
  if (!entity) return;
  const existing = getRelations(entity.fields as Record<string, unknown>);
  await updateEntity(entityId, {
    fields: {
      ...entity.fields,
      relations: existing.filter((r) => r.id !== relationId),
    } as unknown as FieldsMap,
  });
}
