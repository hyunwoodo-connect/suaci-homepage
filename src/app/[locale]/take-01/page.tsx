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
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store" });
  return {
    title: `${t("take")} — ${t("productName")}`,
    alternates: pageAddress(locale, "/take-01"),
  };
}

/**
 * 제품(take 01) — 왼쪽에 이름·가격·buy 가 붙어 있고, 오른쪽에 큰 사진과 그 아래 긴 내용(소개·전성분·배송 안내·고시)이 스크롤된다.
 * 작은 사진은 큰 사진에 붙어 있다 — 넓은 화면은 사진 위 왼쪽 아래의 작은 판, 폰은 사진 바로 아래 한 줄(폰은 사진을 옆으로도 넘긴다).
 */
export default function TakePage() {
  const t = useTranslations("store");
  const tPhotos = useTranslations("store.photos");
  const photos = productPhotos(tPhotos);
  return (
    <PhotoTurnProvider>
      <StoreView mid={<TakeMid />}>
        {/* 사진과 고르는 곳을 한 덩이로 — 폰은 사진 바로 아래 한 줄, 넓은 화면은 사진 위 왼쪽 아래 */}
        <div className="store-shots relative">
          <Reel
            photos={photos}
            isSwipeOnPhone
            sizes="(max-width: 767px) 100vw, 50vw"
            className="h-[125vw] md:h-[calc(100dvh-var(--store-bar))]"
          />
          <Thumbs photos={photos} label={t("photosLabel")} />
        </div>
        <TakeDetails />
      </StoreView>
    </PhotoTurnProvider>
  );
}
