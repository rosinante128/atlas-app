"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  BookOpen,
  Flame,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import { db } from "@/lib/db";
import { ENTITY_CONFIG, ENTITY_ORDER } from "@/lib/entity-config";
import type { BaseEntity, BuiltInEntityType } from "@/lib/types";
import { countWords, formatRelative, pluralize } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/page-header";
import { CreateEntityDialog } from "@/components/create-entity-dialog";

export default function DashboardPage() {
  const project = useLiveQuery(() => db.projects.get("default"), []);
  const entities = useLiveQuery(
    async () => db.entities.filter((e) => !e.archived).toArray(),
    []
  ) ?? [];
  const stats = useLiveQuery(() => db.stats.toArray(), []) ?? [];

  const [open, setOpen] = React.useState(false);

  const counts = React.useMemo(() => {
    const m: Record<BuiltInEntityType, number> = {
      character: 0, location: 0, chapter: 0, event: 0, system: 0, note: 0,
    };
    for (const e of entities) {
      if (e.type !== "custom") m[e.type]++;
    }
    return m;
  }, [entities]);

  const totalWords = React.useMemo(
    () => entities.filter((e) => e.type === "chapter").reduce((s, c) => s + countWords(c.content), 0),
    [entities]
  );

  const recent = React.useMemo(
    () => [...entities].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6),
    [entities]
  );

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayWords = stats.find((s) => s.date === todayKey)?.words ?? 0;
  const streak = computeStreak(stats.map((s) => s.date));

  const wordGoal = project?.wordGoal ?? 80000;
  const wordPct = Math.min(100, Math.round((totalWords / wordGoal) * 100));

  const isEmpty = entities.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-8 lg:py-12 space-y-10">
      <PageHeader
        eyebrow={<><Sparkles className="h-3 w-3" /> Hoş geldin</>}
        title={
          <>
            <span className="text-muted-foreground/70">Bugün ne ekleyeceksin,</span>{" "}
            <span>yazar?</span>
          </>
        }
        description={
          project?.description ??
          "Bu, kitabının evren atlası. Soldan ya da Ctrl+K ile gez, sağdan yeni bir şey ekle."
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/library">
                Tüm evren <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus /> Ekle
            </Button>
          </>
        }
      />

      {isEmpty ? (
        <OnboardingCard onStart={() => setOpen(true)} />
      ) : (
        <>
          {/* Stat tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatTile
              icon={<BookOpen className="h-4 w-4" />}
              label="Toplam kelime"
              value={totalWords.toLocaleString("tr-TR")}
              hint={`${wordGoal.toLocaleString("tr-TR")} kelime hedefi`}
              accent="var(--c-chapter)"
            >
              <Progress value={wordPct} indicatorClassName="bg-[var(--c-chapter)]" />
              <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                %{wordPct} tamam
              </div>
            </StatTile>
            <StatTile
              icon={<Target className="h-4 w-4" />}
              label="Bugün yazdığın"
              value={todayWords.toLocaleString("tr-TR")}
              hint="kelime"
              accent="var(--c-event)"
            />
            <StatTile
              icon={<Flame className="h-4 w-4" />}
              label="Yazma serisi"
              value={streak}
              hint={pluralize(streak, "gün üst üste", "gün üst üste")}
              accent="var(--c-character)"
            />
            <StatTile
              icon={<Sparkles className="h-4 w-4" />}
              label="Toplam kayıt"
              value={entities.length}
              hint="evrendeki öğe"
              accent="var(--c-system)"
            />
          </div>

          {/* Categories */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Evrenin
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {ENTITY_ORDER.map((type) => {
                const cfg = ENTITY_CONFIG[type];
                const Icon = cfg.icon;
                return (
                  <Link key={type} href={`/${type}`} className="group">
                    <div
                      className="relative h-full rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md hover:-translate-y-0.5 overflow-hidden"
                    >
                      <div
                        className="absolute -top-10 -right-10 w-28 h-28 rounded-full opacity-10 blur-2xl"
                        style={{ background: cfg.colorVar }}
                      />
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div
                            className="grid place-items-center w-9 h-9 rounded-lg"
                            style={{
                              background: `color-mix(in oklch, ${cfg.colorVar} 18%, transparent)`,
                              color: cfg.colorVar,
                            }}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-medium">{cfg.pluralLabel}</div>
                            <div className="text-xs text-muted-foreground">
                              {cfg.description}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-display font-semibold tabular-nums">
                            {counts[type]}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Recent */}
          <section className="space-y-3">
            <div className="flex items-end justify-between">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Son düzenlenenler
              </h2>
              <Link
                href="/library"
                className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                Tümünü gör <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recent.map((e) => (
                <RecentRow key={e.id} entity={e} />
              ))}
            </div>
          </section>
        </>
      )}

      <CreateEntityDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  hint,
  accent,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  hint?: string;
  accent?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="relative overflow-hidden">
      {accent && (
        <div
          className="absolute -top-12 -right-12 w-28 h-28 rounded-full opacity-15 blur-3xl"
          style={{ background: accent }}
        />
      )}
      <CardContent className="p-5">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
          <span style={{ color: accent }}>{icon}</span> {label}
        </div>
        <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{value}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
        {children && <div className="mt-3">{children}</div>}
      </CardContent>
    </Card>
  );
}

function RecentRow({ entity }: { entity: BaseEntity }) {
  const isCustom = entity.type === "custom";
  const cfg = isCustom ? null : ENTITY_CONFIG[entity.type as BuiltInEntityType];
  const Icon = cfg?.icon;
  const accentColor = cfg?.colorVar ?? "var(--muted-foreground)";
  const label = cfg?.label ?? "Özel";
  const href = isCustom ? `/c/${entity.collectionId}/${entity.id}` : `/${entity.type}/${entity.id}`;
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 transition-all hover:shadow-sm hover:border-foreground/20"
    >
      <div
        className="grid place-items-center w-9 h-9 rounded-lg shrink-0 text-lg"
        style={{
          background: `color-mix(in oklch, ${accentColor} 18%, transparent)`,
          color: accentColor,
        }}
      >
        {entity.emoji ? entity.emoji : Icon ? <Icon className="h-4 w-4" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{entity.title || "Adsız"}</span>
          <Badge variant="muted" className="shrink-0">
            {label}
          </Badge>
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {firstLineOf(entity.content) || formatRelative(entity.updatedAt)}
        </div>
      </div>
      <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
    </Link>
  );
}

function OnboardingCard({ onStart }: { onStart: () => void }) {
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" />
      <CardContent className="relative p-8 lg:p-12 text-center max-w-2xl mx-auto">
        <div className="grid place-items-center w-14 h-14 rounded-2xl bg-primary/15 text-primary mx-auto">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="mt-5 text-2xl font-display font-semibold text-balance">
          Evrenin boş bir tuval. Hadi ilk fırça darbesini sen at.
        </h2>
        <p className="mt-2 text-sm text-muted-foreground text-pretty">
          Bir karakterle, bir mekanla, ya da yazmaya başlayacağın ilk bölümle başla.
          Her şey birbirine bağlanacak — sen sadece yaz.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={onStart}>
            <Plus /> İlk öğeyi ekle
          </Button>
          <Button variant="outline" asChild>
            <Link href="/library">Yapıyı gez</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function firstLineOf(text: string): string {
  const t = text.trim();
  if (!t) return "";
  const line = t.split("\n").find((l) => l.trim().length > 0) || "";
  return line.replace(/^#+\s*/, "").slice(0, 110);
}

function computeStreak(dateKeys: string[]): number {
  if (dateKeys.length === 0) return 0;
  const set = new Set(dateKeys);
  let streak = 0;
  const d = new Date();
  for (;;) {
    const k = d.toISOString().slice(0, 10);
    if (set.has(k)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      if (streak === 0) {
        d.setDate(d.getDate() - 1);
        const k2 = d.toISOString().slice(0, 10);
        if (set.has(k2)) {
          streak++;
          d.setDate(d.getDate() - 1);
          continue;
        }
      }
      break;
    }
  }
  return streak;
}
