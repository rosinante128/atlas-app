"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useTheme } from "next-themes";
import { Cog, Download, Monitor, Moon, Sun, Trash2, Upload } from "lucide-react";
import { db, exportAll, importAll, clearAll } from "@/lib/db";
import { downloadFile } from "@/lib/utils";
import type { AppSettings } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

async function patchSettings(patch: Partial<AppSettings>) {
  const cur = await db.settings.get("singleton");
  if (cur) await db.settings.put({ ...cur, ...patch });
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const appSettings = useLiveQuery(() => db.settings.get("singleton"), []);

  const onExport = async () => {
    const bundle = await exportAll();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`notekon-yedek-${stamp}.json`, JSON.stringify(bundle, null, 2));
    toast.success("Yedek indirildi");
  };

  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const onImport = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const mode = confirm("Mevcut verilerle BİRLEŞTİR mi?\n\n• Tamam = birleştir (eskisini koru, yenileri ekle)\n• İptal = SIFIRDAN yükle (her şey silinir, sadece bu yedek kalır)") ? "merge" : "replace";
      await importAll(json, mode);
      toast.success("Yedek yüklendi");
    } catch (e) {
      console.error(e);
      toast.error("Yüklenemedi", { description: "Bu bir Notekon yedek dosyası mı?" });
    }
  };

  const onWipe = async () => {
    if (!confirm("Tüm verilerin silinecek. Bu geri alınamaz. Emin misin?")) return;
    if (!confirm("Gerçekten emin misin? Önce yedek almalısın.")) return;
    await clearAll();
    toast.success("Her şey silindi. Yeni evrenin hazır.");
    setTimeout(() => location.reload(), 600);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-8">
      <PageHeader
        eyebrow={<><Cog className="h-3.5 w-3.5" /> Ayarlar</>}
        title="Ayarlar"
        description="Görünüm, editör davranışı ve veri yönetimi."
      />

      {/* ── Görünüm ── */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Görünüm
        </h2>

        {/* Tema */}
        <SettingRow
          label="Tema"
          description="Arayüz renk şeması"
        >
          <SegmentControl
            value={theme ?? "system"}
            onChange={setTheme}
            options={[
              { value: "light",  label: "Aydınlık", icon: <Sun className="h-3.5 w-3.5" /> },
              { value: "dark",   label: "Karanlık",  icon: <Moon className="h-3.5 w-3.5" /> },
              { value: "system", label: "Sistem",    icon: <Monitor className="h-3.5 w-3.5" /> },
            ]}
          />
        </SettingRow>

        {/* Editör yazı tipi */}
        <SettingRow
          label="Editör yazı tipi"
          description="Yazarken kullandığın yazı tipi"
        >
          <SegmentControl
            value={appSettings?.editorFont ?? "serif"}
            onChange={(v) => patchSettings({ editorFont: v as AppSettings["editorFont"] })}
            options={[
              { value: "serif", label: "Serif",  hint: "Fraunces" },
              { value: "sans",  label: "Sans",   hint: "Inter" },
              { value: "mono",  label: "Mono",   hint: "JetBrains" },
            ]}
          />
        </SettingRow>

        {/* Satır aralığı */}
        <SettingRow
          label="Satır aralığı"
          description="Editördeki metin yoğunluğu"
        >
          <SegmentControl
            value={appSettings?.lineSpacing ?? "normal"}
            onChange={(v) => patchSettings({ lineSpacing: v as AppSettings["lineSpacing"] })}
            options={[
              { value: "compact",  label: "Sıkışık" },
              { value: "normal",   label: "Normal" },
              { value: "relaxed",  label: "Rahat" },
            ]}
          />
        </SettingRow>

        {/* Editör genişliği */}
        <SettingRow
          label="Editör genişliği"
          description="Yazı sütununun maksimum genişliği"
        >
          <SegmentControl
            value={appSettings?.editorWidth ?? "medium"}
            onChange={(v) => patchSettings({ editorWidth: v as AppSettings["editorWidth"] })}
            options={[
              { value: "narrow", label: "Dar",   hint: "620px" },
              { value: "medium", label: "Orta",  hint: "840px" },
              { value: "wide",   label: "Geniş", hint: "1120px" },
            ]}
          />
        </SettingRow>

        {/* Vurgu rengi */}
        <SettingRow
          label="Vurgu rengi"
          description="Butonlar, bağlantılar ve odak rengi"
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={appSettings?.accentColor ?? "#81007F"}
              onChange={(e) => patchSettings({ accentColor: e.target.value })}
              className="h-8 w-14 rounded-md border border-border cursor-pointer bg-transparent"
            />
            <button
              type="button"
              onClick={() => patchSettings({ accentColor: undefined })}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              Sıfırla
            </button>
          </div>
        </SettingRow>
      </section>

      {/* ── Editör ── */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Editör
        </h2>

        {/* Yazı boyutu */}
        <SettingRow
          label="Yazı boyutu"
          description={`Editör metin boyutu — şu an: ${appSettings?.fontSize ?? 17}px`}
        >
          <div className="flex items-center gap-3 w-48">
            <span className="text-xs text-muted-foreground w-6 text-right">A</span>
            <input
              type="range" min={13} max={24} step={1}
              value={appSettings?.fontSize ?? 17}
              onChange={(e) => patchSettings({ fontSize: Number(e.target.value) })}
              className="flex-1 accent-primary h-1.5"
            />
            <span className="text-base text-muted-foreground w-4">A</span>
          </div>
        </SettingRow>

        {/* Paragraf aralığı */}
        <SettingRow
          label="Paragraf aralığı"
          description="Paragraflar arası dikey boşluk"
        >
          <SegmentControl
            value={appSettings?.paragraphSpacing ?? "normal"}
            onChange={(v) => patchSettings({ paragraphSpacing: v as AppSettings["paragraphSpacing"] })}
            options={[
              { value: "tight",  label: "Sıkışık" },
              { value: "normal", label: "Normal" },
              { value: "loose",  label: "Ferah" },
            ]}
          />
        </SettingRow>

        {/* İlk satır girintisi */}
        <SettingRow
          label="İlk satır girintisi"
          description="Her paragrafın ilk satırı girintili başlar"
        >
          <ToggleSwitch
            value={appSettings?.firstLineIndent ?? false}
            onChange={(v) => patchSettings({ firstLineIndent: v })}
          />
        </SettingRow>

        {/* Yazım denetimi */}
        <SettingRow
          label="Yazım denetimi"
          description="Tarayıcının kırmızı alt çizgi denetimi (kurgusal isimler için kapatılabilir)"
        >
          <ToggleSwitch
            value={appSettings?.spellCheck ?? false}
            onChange={(v) => patchSettings({ spellCheck: v })}
          />
        </SettingRow>

        {/* Daktilo modu */}
        <SettingRow
          label="Daktilo modu"
          description="İmleç her zaman ekranın ortasında sabit durur, sayfa yukarı kayar"
        >
          <ToggleSwitch
            value={appSettings?.typewriterMode ?? false}
            onChange={(v) => patchSettings({ typewriterMode: v })}
          />
        </SettingRow>
      </section>

      {/* ── Yazarlık ── */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Yazarlık
        </h2>

        {/* Günlük kelime hedefi */}
        <SettingRow
          label="Günlük kelime hedefi"
          description="Her gün yazmayı hedeflediğin kelime sayısı"
        >
          <div className="flex items-center gap-2">
            <input
              type="number" min={0} max={50000} step={100}
              value={appSettings?.dailyWordGoal ?? ""}
              placeholder="500"
              onChange={(e) => patchSettings({ dailyWordGoal: e.target.value ? Number(e.target.value) : undefined })}
              className="w-24 rounded-lg border border-border bg-muted/60 px-2.5 py-1.5 text-sm text-center outline-none focus:border-primary transition-colors"
            />
            <span className="text-xs text-muted-foreground">kelime / gün</span>
          </div>
        </SettingRow>

        {/* Otomatik kaydetme */}
        <SettingRow
          label="Otomatik kaydetme hızı"
          description="Yazmayı bıraktıktan kaç ms sonra kaydedilsin"
        >
          <SegmentControl
            value={String(appSettings?.autoSaveMs ?? 500)}
            onChange={(v) => patchSettings({ autoSaveMs: Number(v) })}
            options={[
              { value: "300",  label: "Hızlı",  hint: "0.3s" },
              { value: "500",  label: "Normal", hint: "0.5s" },
              { value: "1500", label: "Yavaş",  hint: "1.5s" },
            ]}
          />
        </SettingRow>

        {/* Arşivlenmiş öğeleri göster */}
        <SettingRow
          label="Arşivlenmiş öğeleri göster"
          description="Listelerde arşive kaldırılan öğeler de görünsün"
        >
          <ToggleSwitch
            value={appSettings?.showArchived ?? false}
            onChange={(v) => patchSettings({ showArchived: v })}
          />
        </SettingRow>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Yedek & Aktarım
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Notların bu cihazda saklanıyor. Düzenli yedek almanı tavsiye ederim. Yedek dosyasını başka bir cihazda
            yükleyince notların oraya da gelir.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onExport}>
            <Download /> Yedeği indir (JSON)
          </Button>
          <Button
            variant="outline"
            onClick={() => fileRef.current?.click()}
          >
            <Upload /> Yedek yükle
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = "";
            }}
          />
        </div>
      </section>

      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-destructive">
          Tehlikeli bölge
        </h2>
        <p className="text-xs text-muted-foreground">
          Tüm evren verilerini silmek geri alınamaz. Önce mutlaka yedek al.
        </p>
        <Button variant="destructive" onClick={onWipe}>
          <Trash2 /> Tüm verileri sil
        </Button>
      </section>

      <section className="text-center text-xs text-muted-foreground py-4" suppressHydrationWarning>
        <p>Notekon — yerel-öncelikli, tek-kullanıcılık. Verilerin tarayıcının içindeki güvenli depoda.</p>
        <p className="mt-1 opacity-70">
          Klavye: <kbd className="font-mono">Ctrl K</kbd> arama · <kbd className="font-mono">Ctrl N</kbd> yeni öğe · <kbd className="font-mono">Ctrl B/I/P</kbd> yazarken
        </p>
        <p className="mt-2">
          <a href="/privacy" className="underline underline-offset-2 hover:text-foreground transition-colors">
            Gizlilik Politikası
          </a>
        </p>
      </section>
    </div>
  );
}

/* ── Shared UI helpers ── */

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {description && (
          <div className="text-[11px] text-muted-foreground mt-0.5">{description}</div>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200",
        value ? "bg-primary" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200",
          value ? "translate-x-4" : "translate-x-0",
        )}
      />
    </button>
  );
}

function SegmentControl({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; hint?: string; icon?: React.ReactNode }[];
}) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-muted p-0.5 gap-0.5">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
            value === opt.value
              ? "bg-background shadow-sm text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.icon}
          {opt.label}
          {opt.hint && (
            <span className="text-[10px] opacity-50 font-normal">{opt.hint}</span>
          )}
        </button>
      ))}
    </div>
  );
}
