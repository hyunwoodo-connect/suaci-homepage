import type { Metadata } from "next";
import { useTranslations } from "next-intl";

import HomeMid from "@/components/store/HomeMid";
import Intro from "@/components/store/Intro";
import Reel from "@/components/store/Reel";
import { homePhotos } from "@/components/store/scenes";
import StoreView from "@/components/store/StoreView";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: pageAddress(locale, "/") };
}

/**
 * 홈 — 왼쪽에 'take 01'·가격·buy, 오른쪽에 사진이 아래에서 밀고 올라오며 돈다. 처음 열면 인트로가 한 번 덮는다.
 * 단일 SKU(테이크 01 페이셜 릴리프 세럼 미스트)라 들어오자마자 살 수 있다.
 */
export default function Home() {
  const tPhotos = useTranslations("store.photos");
  const photos = homePhotos(tPhotos);
  return (
    <>
      <StoreView mid={<HomeMid />}>
        <Reel
          photos={photos}
          isAuto
          sizes="(max-width: 767px) 100vw, 50vw"
          className="max-md:absolute max-md:inset-0 md:h-[calc(100dvh-var(--store-bar))]"
        />
      </StoreView>
      <Intro />
    </>
  );
}
