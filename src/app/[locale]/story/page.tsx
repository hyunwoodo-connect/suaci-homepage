import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import StoreView from "@/components/store/StoreView";
import StoryPane from "@/components/store/StoryPane";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store.story" });
  return { title: `${t("title")} — suaci`, description: t("headline") };
}

/** 스토리 — 좌우를 없애고 화면 가득 읽는 브랜드 이야기 */
export default function StoryPage() {
  return (
    <StoreView view="story">
      <StoryPane />
    </StoreView>
  );
}
