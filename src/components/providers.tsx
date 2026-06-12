"use client";
import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "./ui/tooltip";
import { ensureSeed } from "@/lib/db";
import { SettingsApplier } from "./settings-applier";
import { EditorImmersiveProvider } from "./editor-immersive-context";

export function Providers({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    ensureSeed().catch((e) => console.error("Seed error", e));
  }, []);

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange={false}
    >
      <TooltipProvider delayDuration={250}>
        <SettingsApplier />
        <EditorImmersiveProvider>{children}</EditorImmersiveProvider>
        <Toaster
          richColors
          closeButton
          position="bottom-right"
          theme="system"
          toastOptions={{
            classNames: {
              toast:
                "group toast border border-border bg-card text-card-foreground shadow-xl rounded-xl",
            },
          }}
        />
      </TooltipProvider>
    </NextThemesProvider>
  );
}
