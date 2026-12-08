import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import LookbookGrid from "@/components/store/LookbookGrid";
import { lookbookTakes } from "@/components/store/scenes";
import StoreView from "@/components/store/StoreView";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store.lookbook" });
  return { title: `${t("title")} — suaci`, description: t("body") };
}

/**
 * 룩북 — 왼쪽은 좁게, 오른쪽은 넓게 컷들의 격자. 사진을 불러올 곳이 없으면(운영 — 참고용 사진은 내보내지 않는다) 없는 화면이다.
 */
export default function LookbookPage() {
  const takes = lookbookTakes();
  if (takes.length === 0) notFound();
  return (
    <StoreView view="lookbook" mid={<LookbookMid />}>
      <LookbookGrid takes={takes} />
    </StoreView>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

function LookbookMid() {
  const t = useTranslations("store.lookbook");
  return (
    <>
      <h1 className="m-0 text-[clamp(44px,5vw,72px)] font-medium leading-[0.9] tracking-[-0.04em]">
        {t("title")}
      </h1>
      <p className="m-0 mt-[14px] max-w-[440px] text-[17px] leading-[1.4]">{t("body")}</p>
    </>
  );
}
