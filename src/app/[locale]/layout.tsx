/**
 * 언어별 사이트의 <html> — 메타데이터(제목·OG·hreflang)와 번역·로그인 컨텍스트, 그리고 모든 화면의 공통 틀(`StoreFrame`·띠).
 * 이벤트 페이지(/refresh)는 [locale] 밖이라 자기 레이아웃을 쓴다.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import Analytics from "@/components/analytics/Analytics";
import PointerDot from "@/components/store/PointerDot";
import StoreFoot from "@/components/store/StoreFoot";
import StoreFrame from "@/components/store/StoreFrame";
import StoreNav from "@/components/store/StoreNav";
import Ticker from "@/components/store/Ticker";
import { routing } from "@/i18n/routing";
import { SITE } from "@/constants/site";
import { AuthProvider } from "@/lib/auth/auth-context";
import { PRETENDARD_CSS, PRETENDARD_JP_CSS } from "@/constants/fonts";
import { GEIST } from "@/lib/fonts";

import "../globals.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site" });
  const canonicalPath = locale === routing.defaultLocale ? "" : `/${locale}`;

  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("title"),
      description: t("description"),
      siteName: SITE.name,
      locale,
      type: "website",
      // 여기서 openGraph를 새로 정의하면 루트 `app/opengraph-image.png`가 이어지지 않아 직접 건다
      images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: SITE.wordmark }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
    },
    alternates: {
      canonical: canonicalPath || "/",
      languages: Object.fromEntries(
        routing.locales.map((l) => [l, l === routing.defaultLocale ? "/" : `/${l}`]),
      ),
    },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return (
    <html lang={locale} className={GEIST.variable} data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href={PRETENDARD_CSS} crossOrigin="anonymous" />
        {locale === "ja" && (
          <link rel="stylesheet" href={PRETENDARD_JP_CSS} crossOrigin="anonymous" />
        )}
      </head>
      <body className="antialiased">
        {/* 동의 배너가 화면 맨 위에 뜨므로 읽는 순서도 맨 앞 */}
        <Analytics locale={locale} />
        <NextIntlClientProvider>
          <AuthProvider>
            {/* 사이트의 모든 화면이 같은 틀 안에 선다 — 띠·워드마크·메뉴는 화면을 옮겨도 그대로 서 있고, 화면은 두 조각만 꽂는다 */}
            <StoreFrame ticker={<Ticker />} nav={<StoreNav />} foot={<StoreFoot />}>
              {children}
            </StoreFrame>
            <PointerDot />
          </AuthProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
