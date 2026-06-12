import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Gizlilik Politikası",
  description: "Notekon uygulamasının gizlilik politikası.",
};

const LAST_UPDATED = "17 Mayıs 2026";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 space-y-8">
      <div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Ayarlara dön
        </Link>

        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-semibold">Gizlilik Politikası</h1>
            <p className="text-xs text-muted-foreground">Son güncelleme: {LAST_UPDATED}</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <p className="font-semibold text-primary mb-1">Tek cümlelik özet:</p>
        <p className="text-foreground/80">
          Notekon hiçbir verinizi toplamaz, saklamaz veya üçüncü taraflarla paylaşmaz.
          Her şey yalnızca senin cihazında durur.
        </p>
      </div>

      <Section title="1. Toplanan Veriler">
        <p>
          Notekon, <strong>hiçbir kişisel veri toplamaz.</strong> Uygulama tamamen çevrimdışı
          (offline) çalışır ve herhangi bir sunucuya bağlantı kurmaz.
        </p>
        <p className="mt-3">
          Yazdığın notlar, karakterler, bölümler, soy ağaçları ve tüm içerikler
          <strong> yalnızca senin cihazının yerel depolama alanında</strong> (IndexedDB /
          Dexie.js) saklanır.
        </p>
      </Section>

      <Section title="2. İnternet Bağlantısı">
        <p>
          Notekon internet bağlantısı <strong>gerektirmez ve kullanmaz.</strong>
          Uygulama tamamen çevrimdışı çalışabilir. Hiçbir analitik, izleme veya reklam
          servisi entegre edilmemiştir.
        </p>
      </Section>

      <Section title="3. Üçüncü Taraf Paylaşımı">
        <p>
          Verilerini hiçbir üçüncü tarafla — reklam şirketi, analitik servisi veya başka
          herhangi bir kuruluşla — <strong>paylaşmıyoruz, çünkü verilerine hiç erişimimiz yok.</strong>
        </p>
      </Section>

      <Section title="4. Yedekleme ve Veri Taşıma">
        <p>
          Ayarlar sayfasından <strong>Dışa Aktar</strong> seçeneğiyle tüm verilerini
          kendi cihazına JSON formatında indirebilirsin. Bu yedek dosyası yalnızca sende
          bulunur; bize ulaşmaz.
        </p>
        <p className="mt-3">
          <strong>İçe Aktar</strong> seçeneğiyle bu yedeği başka bir cihaza taşıyabilirsin.
          Bu işlem de yalnızca cihazlar arasında gerçekleşir, bulut kullanılmaz.
        </p>
      </Section>

      <Section title="5. Çerezler ve İzleme">
        <p>
          Notekon çerez (cookie) veya benzeri izleme teknolojileri <strong>kullanmaz.</strong>
        </p>
      </Section>

      <Section title="6. Çocukların Gizliliği">
        <p>
          Uygulama kişisel veri toplamadığı için çocukların kullanımına yönelik
          özel bir risk taşımaz. Herhangi bir yaş sınırlaması yoktur.
        </p>
      </Section>

      <Section title="7. Değişiklikler">
        <p>
          Bu politika yalnızca uygulamanın veri işleme davranışı değişirse güncellenecektir.
          Mevcut politika — veri toplamama ilkesi — uygulamanın temel tasarım kararıdır
          ve değiştirilmesi planlanmamaktadır.
        </p>
      </Section>

      <Section title="8. İletişim">
        <p>
          Gizlilik politikasıyla ilgili sorularını GitHub üzerinden veya uygulama
          mağazasındaki geliştirici iletişim adresinden iletebilirsin.
        </p>
      </Section>

      <div className="border-t border-border pt-6 text-xs text-muted-foreground text-center space-y-1">
        <p>Notekon — Yerel öncelikli. Sunucu yok. Hesap yok. Veri toplama yok.</p>
        <p className="opacity-60">Verilerinin sahibi sensin.</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="text-sm text-muted-foreground leading-relaxed">{children}</div>
    </section>
  );
}
