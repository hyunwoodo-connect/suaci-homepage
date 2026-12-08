import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import Photo from "@/components/store/Photo";
import PlayMid from "@/components/store/PlayMid";
import { playPhotos } from "@/components/store/scenes";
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

/** 놀이 — 미니 게임이 설 자리. 지금은 한 줄 안내와 위아래로 쌓은 사진 */
export default function PlayPage() {
  const tPhotos = useTranslations("store.photos");
  const photos = playPhotos(tPhotos);
  return (
    <StoreView view="play" mid={<PlayMid />}>
      {photos.map((photo) => (
        <figure key={photo.src} data-dot="" className="relative m-0">
          <Photo photo={photo} sizes="" isFill={false} className="block h-auto w-full" />
        </figure>
      ))}
    </StoreView>
  );
}
