"use client";
import * as React from "react";
import { AppSidebar } from "./app-sidebar";
import { MobileNav } from "./mobile-nav";
import { CommandPalette } from "./command-palette";
import { CreateEntityDialog, type CreateTarget } from "./create-entity-dialog";
import { useEditorImmersive } from "./editor-immersive-context";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { immersive } = useEditorImmersive();
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createTarget, setCreateTarget] = React.useState<CreateTarget | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if (isMeta && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
      if (isMeta && e.key.toLowerCase() === "n" && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && !target?.isContentEditable) {
          e.preventDefault();
          setCreateTarget(null);
          setCreateOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleCreate = React.useCallback((t: CreateTarget) => {
    setCreateTarget(t);
    setCreateOpen(true);
  }, []);

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {!immersive && <AppSidebar onOpenCommand={() => setCmdOpen(true)} onCreate={handleCreate} />}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!immersive && <MobileNav onOpenCommand={() => setCmdOpen(true)} onCreate={handleCreate} />}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
      </div>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} onCreate={handleCreate} />
      <CreateEntityDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialTarget={createTarget}
      />
    </div>
  );
}
