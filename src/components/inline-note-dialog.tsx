"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ExternalLink, Lightbulb, StickyNote, Trash2 } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Textarea } from "./ui/input";
import { db, deleteEntity, updateEntity } from "@/lib/db";
import { toast } from "sonner";

interface CreateModeProps {
  mode: "create";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context?: string;
  onSave: (text: string) => void | Promise<void>;
}

interface EditModeProps {
  mode: "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  noteId: string;
  /** Called after the note is removed (so the editor can clean up the marker). */
  onDeleted?: () => void;
}

type Props = CreateModeProps | EditModeProps;

export function InlineNoteDialog(props: Props) {
  if (props.mode === "edit") return <EditDialog {...props} />;
  return <CreateDialog {...props} />;
}

function CreateDialog({ open, onOpenChange, context, onSave }: CreateModeProps) {
  const [text, setText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) setText("");
  }, [open]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t) {
      onOpenChange(false);
      return;
    }
    setSubmitting(true);
    try {
      await onSave(t);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-warning" /> Buraya bir not iliştir
          </DialogTitle>
          <DialogDescription>
            Aklına gelen senaryo, alternatif sahne, hatırlatma ya da soru — buraya yaz.
          </DialogDescription>
        </DialogHeader>
        {context && (
          <div className="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground italic">
            "...{context}..."
          </div>
        )}
        <form onSubmit={submit} className="space-y-3">
          <Textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Notunu yaz... (Ctrl+Enter ile kaydet)"
            rows={5}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className="font-serif text-base"
          />
          <TipsBlock>
            <Tip>
              Not bölümün <strong>içinde küçük bir işaret</strong> olarak kalır. Üstüne tıklayınca yine açılır.
            </Tip>
            <Tip>
              Aynı not <strong>"Notlar"</strong> bölümünde de toplanır — 📎 işaretiyle hangi bölümden geldiğini söyler.
            </Tip>
            <Tip>
              Bu noktanın yerine başka bir <strong>karakter/mekan</strong> bağlamak istersen{" "}
              <kbd className="font-mono text-[10px] bg-background px-1 rounded">Ctrl+Shift+L</kbd> kullan.
            </Tip>
          </TipsBlock>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Ekleniyor..." : "Notu iliştir"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ open, onOpenChange, noteId, onDeleted }: EditModeProps) {
  const note = useLiveQuery(() => db.entities.get(noteId), [noteId]);
  const [text, setText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [loaded, setLoaded] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && note && note.id !== loaded) {
      setText(note.content || "");
      setLoaded(note.id);
    }
    if (!open) setLoaded(null);
  }, [open, note, loaded]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!note) return;
    const t = text.trim();
    setSubmitting(true);
    try {
      const newTitle = t.split("\n")[0].slice(0, 60) || "Not";
      await updateEntity(note.id, { content: t, title: newTitle });
      toast.success("Not güncellendi");
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async () => {
    if (!note) return;
    if (!confirm("Bu notu sil? (Metindeki işaret de silinecek)")) return;
    await deleteEntity(note.id);
    toast.success("Not silindi");
    onOpenChange(false);
    onDeleted?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-warning" /> Notu düzenle
          </DialogTitle>
          <DialogDescription>
            Bu not metnin içinde küçük bir işaret olarak duruyor.
          </DialogDescription>
        </DialogHeader>
        {note ? (
          <form onSubmit={submit} className="space-y-3">
            <Textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              className="font-serif text-base"
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
            />
            <Link
              href={`/note/${note.id}`}
              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
            >
              Tam not sayfasını aç <ExternalLink className="h-3 w-3" />
            </Link>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onDelete} className="mr-auto text-destructive hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" /> Notu sil
              </Button>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Vazgeç
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="text-sm text-muted-foreground py-4">Yükleniyor veya not silinmiş...</div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TipsBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">
        <Lightbulb className="h-3 w-3" /> Nasıl çalışıyor?
      </div>
      <ul className="space-y-1 text-[11px] text-muted-foreground leading-relaxed">{children}</ul>
    </div>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-1.5">
      <span className="text-warning mt-0.5">•</span>
      <span>{children}</span>
    </li>
  );
}
