"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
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
import { Input, Textarea } from "./ui/input";
import { Label } from "./ui/label";
import { IconColorPicker } from "./icon-picker";
import { EmojiPicker } from "./emoji-picker";
import { suggestColor, suggestIcon, getIcon } from "@/lib/icon-set";
import { createCollection, updateCollection, deleteCollection } from "@/lib/db";
import type { Collection } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided, edit mode. Otherwise create mode. */
  collection?: Collection | null;
}

export function CollectionDialog({ open, onOpenChange, collection }: Props) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [pluralName, setPluralName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [emoji, setEmoji] = React.useState<string | undefined>(undefined);
  const [iconName, setIconName] = React.useState<string>("Sparkles");
  const [color, setColor] = React.useState<string>("oklch(0.62 0.18 285)");
  const [submitting, setSubmitting] = React.useState(false);
  const [autoIcon, setAutoIcon] = React.useState(true);
  const [autoColor, setAutoColor] = React.useState(true);

  React.useEffect(() => {
    if (open) {
      if (collection) {
        setName(collection.name);
        setPluralName(collection.pluralName ?? "");
        setDescription(collection.description ?? "");
        setEmoji(collection.emoji);
        setIconName(collection.icon);
        setColor(collection.color);
        setAutoIcon(false);
        setAutoColor(false);
      } else {
        setName("");
        setPluralName("");
        setDescription("");
        setEmoji(undefined);
        setIconName("Sparkles");
        setColor("oklch(0.62 0.18 285)");
        setAutoIcon(true);
        setAutoColor(true);
      }
    }
  }, [open, collection]);

  React.useEffect(() => {
    if (autoIcon && name.trim()) setIconName(suggestIcon(name));
  }, [name, autoIcon]);
  React.useEffect(() => {
    if (autoColor && name.trim()) setColor(suggestColor(name));
  }, [name, autoColor]);

  const Preview = getIcon(iconName);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      toast.error("Bir ad ver");
      return;
    }
    setSubmitting(true);
    try {
      if (collection) {
        await updateCollection(collection.id, {
          name: name.trim(),
          pluralName: pluralName.trim() || undefined,
          description: description.trim() || undefined,
          emoji,
          icon: iconName,
          color,
        });
        toast.success("Kategori güncellendi");
        onOpenChange(false);
      } else {
        const c = await createCollection({
          name: name.trim(),
          pluralName: pluralName.trim() || undefined,
          description: description.trim() || undefined,
          icon: iconName,
          color,
          emoji,
        });
        toast.success(`"${c.name}" kategorisi oluşturuldu`);
        onOpenChange(false);
        router.push(`/c/${c.id}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Kaydedilemedi");
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async () => {
    if (!collection) return;
    const mode = confirm(
      "Bu kategorideki öğeler de silinsin mi?\n\n• Tamam = öğeler de silinsin\n• İptal = sadece kategori silinsin (öğeler 'kategorisiz' olarak kalır)"
    )
      ? "withItems"
      : "keepItems";
    await deleteCollection(collection.id, mode);
    toast.success("Kategori silindi");
    onOpenChange(false);
    router.push("/");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>
            {collection ? "Kategoriyi düzenle" : "Yeni kategori ekle"}
          </DialogTitle>
          <DialogDescription>
            Evrenine kendi başlığını ekle. Örn: "Güç Sistemi", "Diller", "Yemekler", "Tarikatlar"...
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-end gap-3">
            <div className="space-y-1.5">
              <Label>Emoji</Label>
              <EmojiPicker
                value={emoji}
                onChange={setEmoji}
                fallback={
                  <span style={{ color }}>
                    <Preview className="h-5 w-5" />
                  </span>
                }
              />
            </div>
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="c-name">Ad (tekil)</Label>
              <Input
                id="c-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Güç Sistemi"
              />
            </div>
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="c-plural">Çoğul (opsiyonel)</Label>
              <Input
                id="c-plural"
                value={pluralName}
                onChange={(e) => setPluralName(e.target.value)}
                placeholder="Güç Sistemleri"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-desc">Açıklama (opsiyonel)</Label>
            <Textarea
              id="c-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bu kategoride neler tutacağını kısaca yaz..."
            />
          </div>

          <div className="rounded-xl border border-border p-3 bg-card/50">
            <div className="flex items-center justify-between mb-3">
              <Label>Görünüş</Label>
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  className={
                    "rounded-md border px-2 py-0.5 " +
                    (autoIcon
                      ? "bg-accent border-foreground/30"
                      : "bg-background border-border text-muted-foreground")
                  }
                  onClick={() => setAutoIcon((v) => !v)}
                >
                  Oto ikon {autoIcon && "✓"}
                </button>
                <button
                  type="button"
                  className={
                    "rounded-md border px-2 py-0.5 " +
                    (autoColor
                      ? "bg-accent border-foreground/30"
                      : "bg-background border-border text-muted-foreground")
                  }
                  onClick={() => setAutoColor((v) => !v)}
                >
                  Oto renk {autoColor && "✓"}
                </button>
              </div>
            </div>
            <IconColorPicker
              iconName={iconName}
              color={color}
              onChange={(p) => {
                if (p.iconName) {
                  setIconName(p.iconName);
                  setAutoIcon(false);
                }
                if (p.color) {
                  setColor(p.color);
                  setAutoColor(false);
                }
              }}
            />
          </div>

          <DialogFooter>
            {collection && (
              <Button type="button" variant="ghost" onClick={onDelete} className="mr-auto text-destructive hover:text-destructive">
                Sil
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Kaydediliyor..." : collection ? "Kaydet" : "Oluştur ve aç"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
