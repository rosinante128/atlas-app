"use client";
import * as React from "react";
import { Capacitor } from "@capacitor/core";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Cog,
  GitMerge,
  LayoutDashboard,
  Library,
  Menu,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ENTITY_CONFIG, ENTITY_ORDER } from "@/lib/entity-config";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { getIcon } from "@/lib/icon-set";
import type { CreateTarget } from "./create-entity-dialog";
import { CollectionDialog } from "./collection-dialog";

const MOBILE_TOP_SAFE = "env(safe-area-inset-top, 0px)";
export const HEADER_H = `calc(${MOBILE_TOP_SAFE} + 3.5rem)`;

/** Diğer fixed katmanların (dialog ~210, ağaç ~200) ÜZERİ ama makul */
const Z_BAR = 400;
const Z_SCRIM = 410;
const Z_DRAWER = 420;

export function MobileNav({
  onOpenCommand,
  onCreate,
}: {
  onOpenCommand: () => void;
  onCreate: (target: CreateTarget) => void;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [collOpen, setCollOpen] = React.useState(false);

  const closeMenu = React.useCallback(() => setMenuOpen(false), []);
  const requestNewCategory = React.useCallback(() => {
    setMenuOpen(false);
    queueMicrotask(() => setCollOpen(true));
  }, []);

  const menuBtnRef = React.useRef<HTMLButtonElement>(null);
  /* Android WebView: bazen synth click gelmez; passive:false + preventDefault ile güvenilir touchend */
  React.useEffect(() => {
    const el = menuBtnRef.current;
    if (!el) return;
    const onTE = (ev: TouchEvent) => {
      ev.preventDefault();
      if (process.env.NODE_ENV !== "production" || Capacitor.isNativePlatform()) {
        console.log("[MobileNav] hamburger TOUCHEND");
      }
      setMenuOpen(true);
    };
    el.addEventListener("touchend", onTE, { passive: false });
    return () => el.removeEventListener("touchend", onTE);
  }, []);

  React.useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <>
      {/* fixed header için layout placeholder */}
      <div className="md:hidden shrink-0" style={{ height: HEADER_H }} aria-hidden />

      <header
        className="md:hidden fixed top-0 left-0 right-0 flex h-14 items-center gap-2 border-b border-border bg-background px-3 shadow-sm"
        style={{ paddingTop: MOBILE_TOP_SAFE, height: HEADER_H, zIndex: Z_BAR }}
      >
        <button
          ref={menuBtnRef}
          type="button"
          aria-label="Menüyü aç"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer-panel"
          className="relative z-10 inline-flex h-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer touch-manipulation select-none items-center justify-center rounded-xl text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/40"
          onClick={() => {
            if (process.env.NODE_ENV !== "production" || Capacitor.isNativePlatform()) {
              console.log("[MobileNav] hamburger CLICK");
            }
            setMenuOpen(true);
          }}
        >
          <Menu className="pointer-events-none h-6 w-6" aria-hidden strokeWidth={2} />
        </button>

        <Link
          href="/"
          prefetch
          className="touch-manipulation flex min-h-[44px] min-w-0 flex-1 items-center gap-2"
        >
          <div className="pointer-events-none grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg">
            <img src="/icon.png" alt="" width={32} height={32} className="h-8 w-8 object-cover" />
          </div>
          <span className="truncate font-display text-base font-semibold tracking-tight">Notekon</span>
        </Link>

        <button
          type="button"
          aria-label="Ara"
          className="relative z-10 inline-flex h-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer touch-manipulation select-none items-center justify-center rounded-xl text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/40"
          onClick={() => {
            if (process.env.NODE_ENV !== "production") console.log("[MobileNav] search CLICK");
            onOpenCommand();
          }}
        >
          <Search className="pointer-events-none h-6 w-6" aria-hidden strokeWidth={2} />
        </button>
      </header>

      {menuOpen && (
        <MobileNavDrawer
          pathname={pathname}
          onDismiss={closeMenu}
          onCreate={onCreate}
          onRequestNewCategory={requestNewCategory}
        />
      )}

      <CollectionDialog open={collOpen} onOpenChange={setCollOpen} />
    </>
  );
}

/** Drawer document.body'ye portal: hiçbir parent stacking onu arkada bırakmasın. */
function MobileNavDrawer(props: {
  pathname: string;
  onDismiss: () => void;
  onCreate: (target: CreateTarget) => void;
  onRequestNewCategory: () => void;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(<MobileNavDrawerBody {...props} />, document.body);
}

function MobileNavDrawerBody({
  pathname,
  onDismiss,
  onCreate,
  onRequestNewCategory,
}: {
  pathname: string;
  onDismiss: () => void;
  onCreate: (target: CreateTarget) => void;
  onRequestNewCategory: () => void;
}) {
  return (
    <div className="md:hidden">
      <div
        role="button"
        tabIndex={-1}
        aria-label="Menüyü kapat"
        className="fixed inset-0 cursor-default touch-manipulation bg-black/55"
        style={{ zIndex: Z_SCRIM }}
        onClick={onDismiss}
      />

      <div
        id="mobile-nav-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-nav-drawer-title"
        tabIndex={-1}
        className={cn(
          "fixed top-0 left-0 bottom-0 flex max-w-[100vw] touch-manipulation flex-col overflow-hidden border-r border-border bg-card shadow-xl outline-none",
          "w-[min(21rem,calc(100vw-40px))]"
        )}
        style={{
          zIndex: Z_DRAWER,
          paddingTop: `calc(${MOBILE_TOP_SAFE} + 0.75rem)`,
          paddingInline: "1rem",
          paddingBottom: "1rem",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <h2 id="mobile-nav-drawer-title" className="sr-only">
          Gezinme menüsü
        </h2>
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <p className="font-display text-base font-semibold">Notekon</p>
            <p className="text-xs text-muted-foreground">Evrende gezin</p>
          </div>
          <button
            type="button"
            aria-label="Menüyü kapat"
            className="inline-flex h-11 min-h-[44px] min-w-[44px] touch-manipulation items-center justify-center rounded-lg hover:bg-accent"
            onClick={onDismiss}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-1 pb-16">
          <div className="space-y-1">
            <MobileLink href="/" icon={<LayoutDashboard />} active={pathname === "/"} onClose={onDismiss}>
              Pano
            </MobileLink>
            <MobileLink
              href="/timeline"
              icon={<Sparkles />}
              active={pathname === "/timeline"}
              onClose={onDismiss}
            >
              Zaman çizelgesi
            </MobileLink>
            <MobileLink href="/library" icon={<Library />} active={pathname === "/library"} onClose={onDismiss}>
              Tüm evren
            </MobileLink>
            <MobileLink
              href="/trees"
              icon={<GitMerge style={{ color: "var(--c-chapter)" }} />}
              active={pathname === "/trees" || pathname.startsWith("/trees/")}
              onClose={onDismiss}
            >
              Soy Ağaçları
            </MobileLink>
            <div className="my-4 h-px bg-border" />
            {ENTITY_ORDER.map((type) => {
              const cfg = ENTITY_CONFIG[type];
              const Icon = cfg.icon;
              const isActive = pathname.startsWith("/" + type);
              return (
                <div key={type} className="flex items-center gap-1">
                  <Link
                    href={`/${type}`}
                    prefetch
                    onClick={onDismiss}
                    className={cn(
                      "touch-manipulation flex min-h-[44px] flex-1 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-all",
                      isActive ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-accent/60"
                    )}
                  >
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md" style={{ color: cfg.colorVar }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{cfg.pluralLabel}</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="h-11 min-h-[44px] min-w-[44px] shrink-0 touch-manipulation"
                    onClick={() => {
                      onDismiss();
                      onCreate({ kind: "type", type });
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}

            <MobileNavCollectionsBlock pathname={pathname} onDismiss={onDismiss} onCreate={onCreate} />

            <button
              type="button"
              className={cn(
                "mt-1 flex min-h-[44px] w-full touch-manipulation items-center gap-2.5 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm transition-all text-muted-foreground hover:bg-accent/60"
              )}
              onClick={onRequestNewCategory}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted-foreground">
                <Plus className="h-4 w-4" />
              </span>
              <span className="flex-1 text-left font-normal">Yeni kategori</span>
            </button>

            <div className="my-3 h-px bg-border" />
            <MobileLink href="/settings" icon={<Cog />} onClose={onDismiss}>
              Ayarlar & Yedek
            </MobileLink>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Sadece menü açıkken mount olur → useLiveQuery üst bardaki ilk tıklamayı bloke etmez */
function MobileNavCollectionsBlock({
  pathname,
  onDismiss,
  onCreate,
}: {
  pathname: string;
  onDismiss: () => void;
  onCreate: (target: CreateTarget) => void;
}) {
  const collections =
    useLiveQuery(
      async () => (await db.collections.filter((c) => !c.archived).toArray()).sort((a, b) => a.order - b.order),
      []
    ) ?? [];

  return (
    <>
      <div className="my-4 h-px bg-border" />
      <div className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
        Senin kategorilerin
      </div>
      {collections.map((c) => {
        const Icon = getIcon(c.icon);
        const isActive = pathname.startsWith(`/c/${c.id}`);
        const label = c.pluralName ?? c.name;
        return (
          <div key={c.id} className="flex items-center gap-1">
            <Link
              href={`/c/${c.id}`}
              prefetch
              onClick={onDismiss}
              className={cn(
                "touch-manipulation flex min-h-[44px] flex-1 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-all",
                isActive ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-accent/60"
              )}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md" style={c.emoji ? undefined : { color: c.color }}>
                {c.emoji ? (
                  <span className="text-[14px] leading-none select-none" aria-hidden>
                    {c.emoji}
                  </span>
                ) : (
                  <Icon className="h-4 w-4" />
                )}
              </span>
              <span className="flex-1">{label}</span>
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-11 min-h-[44px] min-w-[44px] shrink-0 touch-manipulation"
              onClick={() => {
                onDismiss();
                onCreate({ kind: "collection", collectionId: c.id });
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        );
      })}
      {collections.length === 0 && (
        <p className="px-3 pb-2 text-sm leading-snug text-muted-foreground">
          Örn. güç sistemi, tarikatlar… İlk kategorini alttan ekleyebilirsin.
        </p>
      )}
    </>
  );
}

function MobileLink({
  href,
  icon,
  children,
  active,
  onClose,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  active?: boolean;
  onClose: () => void;
}) {
  return (
    <Link
      href={href}
      prefetch
      onClick={onClose}
      className={cn(
        "touch-manipulation flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm",
        active ? "bg-accent text-accent-foreground" : "text-foreground/85 hover:bg-accent/60"
      )}
    >
      <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      {children}
    </Link>
  );
}
