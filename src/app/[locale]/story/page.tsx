import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import StoreView from "@/components/store/StoreView";
import StoryMid from "@/components/store/StoryMid";
import StoryPane from "@/components/store/StoryPane";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store.story" });
  return {
    title: `${t("title")} — suaci`,
    description: t("headline"),
    alternates: pageAddress(locale, "/story"),
  };
}

/** 스토리 — 왼쪽에 큰 첫 문장, 오른쪽에 내려 읽는 브랜드 이야기 */
export default function StoryPage() {
  return (
    <StoreView mid={<StoryMid />}>
      <StoryPane />
    </StoreView>
  );
}
