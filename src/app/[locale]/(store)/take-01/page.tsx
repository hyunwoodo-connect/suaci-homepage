import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PhotoTurnProvider } from "@/components/store/photo-turn";
import { reelPhotos } from "@/components/store/product-photos";
import Reel from "@/components/store/Reel";
import StoreView from "@/components/store/StoreView";
import TakeMid from "@/components/store/TakeMid";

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
 * 제품(take 01) — 오른쪽에 큰 사진 한 장을 세워 두고, 왼쪽 글(가격·buy·고시·전성분·배송 안내)이 스크롤된다.
 * 왼쪽의 작은 사진을 누르면 오른쪽 사진이 넘어간다.
 */
export default function TakePage() {
  const tPhotos = useTranslations("store.photos");
  const photos = reelPhotos(tPhotos);
  return (
    <PhotoTurnProvider>
      <StoreView view="take" mid={<TakeMid />}>
        <Reel
          photos={photos}
          sizes="(max-width: 767px) 100vw, 50vw"
          className="h-[118vw] md:h-[calc(100dvh-var(--store-bar))]"
        />
      </StoreView>
    </PhotoTurnProvider>
  );
}
