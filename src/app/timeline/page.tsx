"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Calendar, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { ENTITY_CONFIG } from "@/lib/entity-config";
import { formatRelative } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { CreateEntityDialog } from "@/components/create-entity-dialog";

export default function TimelinePage() {
  const events = useLiveQuery(
    async () =>
      (await db.entities.where("type").equals("event").toArray()).filter((e) => !e.archived),
    []
  ) ?? [];
  const [open, setOpen] = React.useState(false);

  const sorted = React.useMemo(() => {
    return [...events].sort((a, b) => {
      const aw = String(a.fields.when ?? "");
      const bw = String(b.fields.when ?? "");
      // Try numeric extraction
      const an = parseFloat(aw.replace(/[^\d.-]/g, ""));
      const bn = parseFloat(bw.replace(/[^\d.-]/g, ""));
      if (!isNaN(an) && !isNaN(bn) && an !== bn) return an - bn;
      return aw.localeCompare(bw, "tr");
    });
  }, [events]);

  const cfg = ENTITY_CONFIG.event;
  const Icon = cfg.icon;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <Calendar className="h-3.5 w-3.5" /> {events.length} olay
          </>
        }
        title="Zaman çizelgesi"
        description="Evrenindeki kilit olaylar — kronolojik olarak. Bir olay ekleyince burada otomatik belirir."
        accentColor="var(--c-event)"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> Yeni olay
          </Button>
        }
      />

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6 text-event" />}
          title="Zaman çizelgen boş"
          description="İlk olayı ekle: bir savaş, bir doğum, bir keşif. Tarih alanını doldurursan kronolojik sıraya girer."
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus /> İlk olayı ekle
            </Button>
          }
        />
      ) : (
        <div className="relative pl-8">
          <div className="absolute left-3 top-2 bottom-2 w-px bg-border" />
          <ol className="space-y-4">
            {sorted.map((e) => (
              <li key={e.id} className="relative">
                <span
                  className="absolute -left-[26px] top-3 w-3 h-3 rounded-full border-2 border-background"
                  style={{ background: "var(--c-event)" }}
                />
                <Link
                  href={`/event/${e.id}`}
                  className="block rounded-xl border border-border bg-card p-4 hover:shadow-sm hover:border-foreground/20 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {String(e.fields.when ?? "Tarih yok")}
                      </div>
                      <div className="font-display font-semibold text-base mt-0.5">
                        {e.title || "Adsız olay"}
                      </div>
                      {e.fields.summary && typeof e.fields.summary === "string" && (
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                          {e.fields.summary}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        {typeof e.fields.where === "string" && e.fields.where && (
                          <Badge variant="outline">📍 {e.fields.where}</Badge>
                        )}
                        {typeof e.fields.importance === "string" && e.fields.importance && (
                          <Badge
                            variant={
                              e.fields.importance === "Dönüm noktası"
                                ? "warning"
                                : e.fields.importance === "Yüksek"
                                ? "default"
                                : "muted"
                            }
                          >
                            {e.fields.importance}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <Icon className="h-4 w-4 text-event shrink-0" />
                  </div>
                  <div className="mt-2 text-[11px] text-muted-foreground">
                    {formatRelative(e.updatedAt)}
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}

      <CreateEntityDialog
        open={open}
        onOpenChange={setOpen}
        initialTarget={{ kind: "type", type: "event" }}
      />
    </div>
  );
}
