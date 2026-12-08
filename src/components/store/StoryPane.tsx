import Image from "next/image";
import { useTranslations } from "next-intl";

import { reelPhotos } from "./product-photos";
import Reveal from "./Reveal";

/** 큰 글 — 화면 폭을 따라 커진다 */
const HEADLINE =
  "m-0 max-w-[15ch] text-[clamp(40px,7.4vw,118px)] font-medium leading-[0.94] tracking-[-0.045em] [text-wrap:balance]";

/**
 * 스토리 — 좌우를 없애고 화면 가득 읽는 글. 큰 첫 문장, 사진과 글이 엇갈리는 세 줄, 마지막에 슬로건.
 * 사진은 제품 사진만 쓴다(시안의 생활 사진은 참고용이라 올리지 않는다).
 */
export default function StoryPane() {
  const t = useTranslations("store.story");
  const tPhotos = useTranslations("store.photos");
  const photos = reelPhotos(tPhotos, ["spray", "duo", "stack"]);
  const rows = [t("body1"), t("body2"), t("body3")];

  return (
    <article className="px-[20px] pb-[12vh] pt-[9vh]">
      <h1 className={`${HEADLINE} mb-[12vh]`}>{t("headline")}</h1>
      {rows.map((body, i) => {
        const photo = photos[i];
        const isReversed = i % 2 === 1;
        return (
          <Reveal
            key={body}
            className={`mb-[12vh] flex flex-col items-start gap-[5vw] md:items-end ${isReversed ? "md:flex-row-reverse" : "md:flex-row"}`}
          >
            {photo && (
              <figure
                data-dot=""
                className={`relative m-0 aspect-[4/5] w-[82%] flex-none md:w-[44%] ${isReversed ? "max-md:self-end" : ""}`}
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(max-width: 767px) 82vw, 44vw"
                  className="object-cover"
                />
              </figure>
            )}
            <p className="m-0 max-w-[22ch] text-[clamp(20px,2.3vw,34px)] leading-[1.2]">{body}</p>
          </Reveal>
        );
      })}
      <p className={`${HEADLINE} ml-auto mt-[4vh] text-right`}>
        <span className="font-normal">{t("aBreak")}</span>
        <br />
        {t("suaci")}
      </p>
    </article>
  );
}
