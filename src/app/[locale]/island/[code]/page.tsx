import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import FriendIsland from "@/components/refresh/FriendIsland";
import StoreView from "@/components/store/StoreView";

interface IslandPageProps {
  params: Promise<{ locale: string; code: string }>;
}

export async function generateMetadata({ params }: IslandPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  // 링크를 받은 사람만 오는 곳이라 검색에는 올리지 않는다
  return { title: `${t("refresh.title")} — suaci`, robots: { index: false } };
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
