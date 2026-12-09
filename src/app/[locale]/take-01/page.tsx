import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PhotoTurnProvider } from "@/components/store/photo-turn";
import Reel from "@/components/store/Reel";
import { productPhotos } from "@/components/store/scenes";
import StoreView from "@/components/store/StoreView";
import TakeDetails from "@/components/store/TakeDetails";
import TakeMid from "@/components/store/TakeMid";
import Thumbs from "@/components/store/Thumbs";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store" });
  return { title: `${t("take")} — ${t("productName")}` };
}

/**
 * 제품(take 01) — 왼쪽에 이름·가격·buy 가 붙어 있고, 오른쪽에 큰 사진과 그 아래 긴 내용(전성분·배송 안내·고시)이 스크롤된다.
 * 왼쪽의 작은 사진을 누르면 오른쪽 사진이 넘어간다. 폰은 다른 모양이다 — 사진을 옆으로 넘기고, 작은 사진 줄이 사진 바로 아래에 붙는다.
 */
export default function TakePage() {
  const t = useTranslations("store");
  const tPhotos = useTranslations("store.photos");
  const photos = productPhotos(tPhotos);
  return (
    <PhotoTurnProvider>
      <StoreView mid={<TakeMid />}>
        <Reel
          photos={photos}
          isSwipeOnPhone
          sizes="(max-width: 767px) 100vw, 50vw"
          className="h-[125vw] md:h-[calc(100dvh-var(--store-bar))]"
        />
        {/* 폰: 고르는 곳을 보는 곳 바로 아래에 붙인다(넓은 화면의 작은 사진은 왼쪽 글 안에 있다) */}
        <Thumbs photos={photos} label={t("photosLabel")} variant="rail" />
        <TakeDetails />
      </StoreView>
    </PhotoTurnProvider>
  );
}
