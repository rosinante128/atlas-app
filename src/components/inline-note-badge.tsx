"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { ExternalLink, StickyNote } from "lucide-react";
import { db } from "@/lib/db";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

interface Props {
  noteId: string;
}

/**
 * Renders a small clickable badge in markdown preview / chapter editor
 * for an inline note `[^id]`. Clicking opens a popover with the note text.
 */
export function InlineNoteBadge({ noteId }: Props) {
  const note = useLiveQuery(() => db.entities.get(noteId), [noteId]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-grid place-items-center align-middle rounded-full bg-warning/20 hover:bg-warning/30 text-warning h-5 w-5 mx-0.5 -translate-y-px ring-1 ring-warning/40 transition-colors"
          aria-label="Satır içi not"
          title="İliştirilmiş notu aç"
        >
          <StickyNote className="h-3 w-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        {note ? (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-warning font-semibold">
              <StickyNote className="h-3 w-3" /> İliştirilmiş not
            </div>
            <div className="font-display text-sm font-semibold leading-tight">
              {note.title || "Adsız not"}
            </div>
            {note.content && (
              <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed font-serif">
                {note.content}
              </p>
            )}
            <div className="flex items-center gap-3 pt-1 border-t border-border/50">
              <Link
                href={`/note/${note.id}`}
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                Tam notu aç <ExternalLink className="h-3 w-3" />
              </Link>
              <span className="text-[10px] text-muted-foreground ml-auto italic">
                Yazma modunda işarete tıkla → düzenle
              </span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-muted-foreground">Bu not silinmiş veya bulunamadı.</div>
        )}
      </PopoverContent>
    </Popover>
  );
}
