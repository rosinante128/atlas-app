"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { ENTITY_CONFIG, ENTITY_ORDER, configForCollection } from "@/lib/entity-config";
import type { BuiltInEntityType } from "@/lib/types";
import { createEntity, db } from "@/lib/db";
import { getIcon } from "@/lib/icon-set";
import { cn } from "@/lib/utils";

export type CreateTarget =
  | { kind: "type"; type: BuiltInEntityType }
  | { kind: "collection"; collectionId: string };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTarget?: CreateTarget | null;
}

export function CreateEntityDialog({ open, onOpenChange, initialTarget }: Props) {
  const router = useRouter();
  const [target, setTarget] = React.useState<CreateTarget>(
    initialTarget ?? { kind: "type", type: "character" }
  );
  const [title, setTitle] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const collections = useLiveQuery(
    async () =>
      (await db.collections.filter((c) => !c.archived).toArray()).sort(
        (a, b) => a.order - b.order
      ),
    []
  ) ?? [];

  React.useEffect(() => {
    if (open) {
      setTarget(initialTarget ?? { kind: "type", type: "character" });
      setTitle("");
    }
  }, [open, initialTarget]);

  const cfg = React.useMemo(() => {
    if (target.kind === "type") return ENTITY_CONFIG[target.type];
    const c = collections.find((x) => x.id === target.collectionId);
    if (!c) return ENTITY_CONFIG.note;
    return configForCollection(c);
  }, [target, collections]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) {
      toast.error("Bir başlık ver, sonra istediğin gibi düzeltirsin.");
      return;
    }
    setSubmitting(true);
    try {
      let entity;
      if (target.kind === "type") {
        entity = await createEntity(target.type, { title: title.trim() });
        onOpenChange(false);
        toast.success(`${cfg.label} oluşturuldu`, { description: entity.title });
        router.push(`/${target.type}/${entity.id}`);
      } else {
        entity = await createEntity("custom", {
          title: title.trim(),
          collectionId: target.collectionId,
        });
        onOpenChange(false);
        toast.success(`${cfg.label} oluşturuldu`, { description: entity.title });
        router.push(`/c/${target.collectionId}/${entity.id}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Oluşturulamadı");
    } finally {
      setSubmitting(false);
    }
  };

  const isCustom = (t: CreateTarget) =>
    t.kind === "collection" &&
    target.kind === "collection" &&
    t.collectionId === target.collectionId;

  const isBuiltIn = (t: CreateTarget) =>
    t.kind === "type" && target.kind === "type" && t.type === target.type;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Yeni bir şey ekle</DialogTitle>
          <DialogDescription>Önce ne olduğunu seç, sonra bir isim ver.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="mb-2 block">Tür</Label>
            <div className="grid grid-cols-3 gap-2 max-h-64 overflow-auto scrollbar-thin pr-1">
              {ENTITY_ORDER.map((t) => {
                const c = ENTITY_CONFIG[t];
                const Icon = c.icon;
                const t2: CreateTarget = { kind: "type", type: t };
                const active = isBuiltIn(t2);
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setTarget(t2)}
                    className={cn(
                      "group flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-xs transition-all",
                      active
                        ? "border-foreground/40 bg-accent shadow-sm"
                        : "border-border hover:bg-accent/60"
                    )}
                  >
                    <Icon
                      className="h-5 w-5 transition-transform group-hover:scale-110"
                      style={{ color: c.colorVar }}
                    />
                    <span className="font-medium">{c.label}</span>
                  </button>
                );
              })}

              {collections.map((c) => {
                const Icon = getIcon(c.icon);
                const t2: CreateTarget = { kind: "collection", collectionId: c.id };
                const active = isCustom(t2);
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setTarget(t2)}
                    className={cn(
                      "group flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-xs transition-all",
                      active
                        ? "border-foreground/40 bg-accent shadow-sm"
                        : "border-border hover:bg-accent/60"
                    )}
                  >
                    {c.emoji ? (
                      <span className="text-lg leading-none">{c.emoji}</span>
                    ) : (
                      <Icon className="h-5 w-5" style={{ color: c.color }} />
                    )}
                    <span className="font-medium truncate max-w-full">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="mb-2 block" htmlFor="new-title">
              {cfg.label} adı
            </Label>
            <Input
              id="new-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={cfg.starters?.[0] ?? `Yeni ${cfg.label.toLowerCase()}`}
            />
            {cfg.starters && cfg.starters.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {cfg.starters.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setTitle(s)}
                    className="text-[11px] rounded-md border border-border bg-background px-2 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Oluşturuluyor..." : "Oluştur ve aç"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
