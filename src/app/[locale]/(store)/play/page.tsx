import type { Metadata } from "next";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import PlayMid from "@/components/store/PlayMid";
import { reelPhotos } from "@/components/store/product-photos";
import StoreView from "@/components/store/StoreView";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "store.play" });
  return { title: `${t("title")} — suaci`, description: t("body") };
}

/** 놀이 — 미니 게임이 설 자리. 지금은 한 줄 안내와 사진 한 장 */
export default function PlayPage() {
  const tPhotos = useTranslations("store.photos");
  const [photo] = reelPhotos(tPhotos, ["stack"]);
  return (
    <StoreView view="play" mid={<PlayMid />}>
      {photo && (
        <figure data-dot="" className="relative m-0 h-[118vw] md:h-[calc(100dvh-var(--store-bar))]">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(max-width: 767px) 100vw, 50vw"
            className="object-cover"
          />
        </figure>
      )}
    </StoreView>
  );
}
