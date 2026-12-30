import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import LookbookGrid from "@/components/store/LookbookGrid";
import { lookbookTakes } from "@/components/store/scenes";
import StoreView from "@/components/store/StoreView";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store.lookbook" });
  return {
    title: `${t("title")} — suaci`,
    description: t("body"),
    alternates: pageAddress(locale, "/lookbook"),
  };
}

/**
 * 룩북 — 오른쪽에 컷들의 격자. 사진을 불러올 곳이 없으면(운영 — 참고용 사진은 내보내지 않는다) 없는 화면이다.
 */
export default function LookbookPage() {
  const takes = lookbookTakes();
  if (takes.length === 0) notFound();
  return (
    <StoreView mid={<LookbookMid />}>
      <LookbookGrid takes={takes} />
    </StoreView>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

function LookbookMid() {
  const t = useTranslations("store.lookbook");
  return (
    <>
      <h1 className="store-title">{t("title")}</h1>
      <p className="store-lead">{t("body")}</p>
    </>
  );
}
