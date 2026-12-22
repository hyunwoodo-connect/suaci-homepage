import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE } from "@/constants/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // 스토어 화면 — refresh(/refresh)는 공개된 게임이 생기면 넣는다
  const routes = ["", "/take-01", "/story"];

  return routes.flatMap((route) =>
    routing.locales.map((locale) => ({
      url: `${SITE.url}${locale === routing.defaultLocale ? "" : `/${locale}`}${route}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: route === "" ? 1 : 0.8,
    })),
  );
}
