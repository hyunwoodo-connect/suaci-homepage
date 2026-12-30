import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import LookMid from "@/components/store/LookMid";
import LookScroller from "@/components/store/LookScroller";
import { lookbookTakes, lookPhotos } from "@/components/store/scenes";
import StoreView from "@/components/store/StoreView";
import { pageAddress } from "@/lib/page-address";

interface LookPageProps {
  params: Promise<{ locale: string; take: string }>;
}

export async function generateMetadata({ params }: LookPageProps): Promise<Metadata> {
  const { locale, take } = await params;
  const t = await getTranslations({ locale, namespace: "store.lookbook" });
  return {
    title: `${t("take", { no: take })} — ${t("title")}`,
    alternates: pageAddress(locale, `/lookbook/${take}`),
  };
}

/** 룩북의 한 컷 — 왼쪽에 컷 이름과 문구, 오른쪽에 가로로 넘겨 보는 사진들. 없는 번호면 없는 화면 */
export default async function LookPage({ params }: LookPageProps) {
  const { take } = await params;
  const takes = lookbookTakes();
  const index = takes.findIndex((item) => item.no === take);
  if (index < 0) notFound();
  const photos = lookPhotos(takes, index);
  return (
    <StoreView mid={<LookMid takes={takes} index={index} />}>
      <LookScroller photos={photos} />
    </StoreView>
  );
}
