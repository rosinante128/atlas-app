import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Telefon / LAN'dan `http://192.168.x.x:3000` ile dev'e girince Origin host'u bilgisayar IP'sidir.
   * `--hostname 0.0.0.0` iken varsayılan izinlerde bu host yok; Next.js `/_next/` ve iç dev kaynaklarına
   * 403 verebilir → sayfa görünür ama JS yüklenmez, hiçbir öğeye dokunulmuyor gibi görünür.
   * Üretimde kullanılmaz; sadece development.
   */
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "127.*.*.*"],
  /* Static export Capacitor için ideal ama dinamik [id]/[type] rotalar var.
     Şimdilik server.url ile çalışıyoruz (capacitor.config.ts).
     Statik APK'ya geçince burayı açacağız:

     output: "export",
     trailingSlash: true,
     images: { unoptimized: true },
  */
};

export default nextConfig;
