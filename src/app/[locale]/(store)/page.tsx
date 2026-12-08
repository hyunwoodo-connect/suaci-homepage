import { useTranslations } from "next-intl";

import HomeMid from "@/components/store/HomeMid";
import Intro from "@/components/store/Intro";
import { reelPhotos } from "@/components/store/product-photos";
import Reel from "@/components/store/Reel";
import StoreView from "@/components/store/StoreView";

/**
 * 홈 — 왼쪽에 'take 01'·가격·buy, 오른쪽에 제품 사진이 아래에서 밀고 올라오며 돈다. 처음 열면 인트로가 한 번 덮는다.
 * 단일 SKU(라임바질 페이셜 세럼 미스트 · take 01)라 들어오자마자 살 수 있다.
 */
export default function Home() {
  const tPhotos = useTranslations("store.photos");
  const photos = reelPhotos(tPhotos, ["hero", "spray", "stack"]);
  return (
    <>
      <StoreView view="home" mid={<HomeMid />}>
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
