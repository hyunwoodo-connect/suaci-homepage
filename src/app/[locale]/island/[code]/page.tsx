import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import FriendIsland from "@/components/refresh/FriendIsland";
import StoreView from "@/components/store/StoreView";
import { ISLAND_PATH } from "@/constants/site";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { refreshApi } from "@/lib/api/refresh";

interface IslandPageProps {
  params: Promise<{ locale: string; code: string }>;
}

export async function generateMetadata({ params }: IslandPageProps): Promise<Metadata> {
  const { locale, code } = await params;
  const t = await getTranslations({ locale, namespace: "refresh.lucky" });
  const isle = await refreshApi.island(code).catch(() => null);
  const title = `${isle?.name ?? "MY ISLAND"} — suaci refresh`;
  const description = t("invite");
  // 틀(layout)의 미리보기 그림을 그대로 쓴다 — openGraph 를 새로 적으면 이어지지 않는다
  const images = [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "suaci" }];
  const path = getPathname({ href: `${ISLAND_PATH}/${code}`, locale: locale as Locale });
  // 링크를 받은 사람만 오는 곳이라 검색에는 올리지 않는다
  return {
    title,
    description,
    openGraph: { title, description, images, siteName: "suaci", locale, type: "website" },
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: path },
    robots: { index: false },
  };
}

/** 친구의 섬 — 공유 링크로 온다. 친구의 아바타와 기록을 보고, 보물을 한 번 판다 */
export default async function IslandPage({ params }: IslandPageProps) {
  const { code } = await params;
  return (
    <StoreView mid={null}>
      <FriendIsland code={code} />
    </StoreView>
  );
}
