# Atlas — Yazarın Evren Atlası

Kitabının evrenini düzenli tutmak için tasarlanmış, hızlı ve sade bir not & yazım uygulaması.
Obsidian'ın gücünü, modern bir arayüzde sunar — ama yapı önceden hazır: karakterler, mekanlar, olaylar,
sistemler ve bölümler için tek başına bir şablon yok, her tür kendi alanlarını bilir.

## Neler var

- **Pano**: kelime sayacı, hedef ilerlemesi, yazma serisi (streak), son düzenlenenler.
- **Karakterler / Mekanlar / Olaylar / Sistemler / Bölümler / Notlar**: her birinin kendine özel alanları.
- **Bölüm yazım modu**: distraction-free, kelime sayacı, kelime hedefi.
- **Bağlantılar**: `[[karakter adı]]` yazınca otomatik bağlantı, "burayı işaret edenler" panelinde görünür.
- **Zaman çizelgesi**: olaylar kronolojik düzende.
- **Global arama** & **komut paleti**: `Ctrl + K` ile her yere git, her şeyi bul.
- **Etiketler**, sabitleme (pin), arşivleme.
- **Yedek al / yükle**: tek dosya JSON ile cihazlar arası taşıma.
- **PWA**: telefondan da PC'den de "uygulama gibi" kurulabilir.
- **Yerel öncelikli**: bütün veri tarayıcının içindeki güvenli IndexedDB'de — internet gerekmez.
- **Karanlık / Aydınlık tema**.

## Çalıştırmak

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # üretim için derle
npm start            # üretim sunucusu
```

## Klavye kısayolları

| Kısayol | İş |
|---------|-----|
| `Ctrl + K` | Komut paleti / arama |
| `Ctrl + N` | Yeni öğe ekle |
| `Ctrl + B` | Kalın (yazarken) |
| `Ctrl + I` | İtalik (yazarken) |
| `Ctrl + P` | Yaz / Önizle arası geçiş |
| `[[` | Bağlantı oluştur |

## Mimari

- **Next.js 16 (App Router) + React 19 + TypeScript**
- **Tailwind v4** (CSS-first `@theme`, design tokenlar `oklch` renk uzayında)
- **Dexie 4** + `dexie-react-hooks` (IndexedDB üzerinde reactive query)
- **Radix UI** primitive'ler üzerine sıfırdan yazılmış shadcn-tarzı `components/ui/*`
- **next-themes** (karanlık/aydınlık)
- **sonner** (toast)
- **cmdk** (komut paleti)
- **lucide-react** (ikonlar)
- **Inter** (gövde) + **Fraunces** (başlık/yazım) + **JetBrains Mono** (kod)

### Klasör yapısı

```
src/
  app/
    layout.tsx           # root layout, fontlar, metadata, PWA
    page.tsx             # Pano (Dashboard)
    [type]/page.tsx      # Liste sayfası (her tür için)
    [type]/[id]/page.tsx # Detay/düzenleme sayfası
    library/page.tsx     # Tüm evren
    timeline/page.tsx    # Zaman çizelgesi
    settings/page.tsx    # Ayarlar & yedek
  components/
    ui/                  # shadcn-tarzı yapı taşları
    app-shell.tsx        # sidebar + main + komut paleti orkestrası
    app-sidebar.tsx      # sol menü
    mobile-nav.tsx       # mobil menü
    command-palette.tsx  # Ctrl+K
    create-entity-dialog.tsx
    entity-list.tsx      # liste sayfası komponenti
    entity-detail.tsx    # detay/düzenleme komponenti
    markdown-editor.tsx  # markdown editör
    related-panel.tsx    # bağlantılar paneli
  lib/
    types.ts             # tip tanımları
    db.ts                # Dexie veritabanı, CRUD, yedek
    entity-config.tsx    # her tür için alan/şablon tanımı
    markdown.tsx         # bağımsız markdown render
    utils.ts
public/
  manifest.webmanifest   # PWA
  icon.svg
```

### Yeni bir tür eklemek

`src/lib/types.ts` içinde `EntityType` union'ına ekle, `src/lib/entity-config.tsx`
içine yapılandırmasını koy. Liste ve detay sayfaları otomatik çalışır.

## Veri taşıma

- **Yedek**: `Ayarlar → Yedeği indir` → bir `.json` dosyası iner, istediğin yere koy.
- **Yükle**: `Ayarlar → Yedek yükle` → birleştir veya sıfırdan yükle.
- **Cihaz değiştirme**: yedeği telefondan masaüstüne (veya tersine) taşı.

## Lisans

Şahsi kullanım. Bir ihtiyacın olursa söyle.
