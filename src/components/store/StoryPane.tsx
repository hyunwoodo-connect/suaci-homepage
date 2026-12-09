import { useTranslations } from "next-intl";

import Photo from "./Photo";
import StoreLink from "./StoreLink";
import Reveal from "./Reveal";
import { storyPhotos } from "./scenes";

/**
 * 스토리의 오른쪽 — 사진과 글이 엇갈리는 세 줄, 마지막에 슬로건. 큰 첫 문장은 왼쪽(`StoryMid`)에 붙어 있다.
 * 사진은 `scenes` 가 정한다(미리 보기는 시안의 참고용 사진, 운영은 제품 사진).
 */
export default function StoryPane() {
  const t = useTranslations("store.story");
  const tStore = useTranslations("store");
  const tPhotos = useTranslations("store.photos");
  const photos = storyPhotos(tPhotos);
  const rows = [t("body1"), t("body2"), t("body3")];

  return (
    <article className="px-[20px] pb-[10vh] pt-[7vh] md:px-[32px]">
      {rows.map((body, i) => {
        const photo = photos[i];
        const isReversed = i % 2 === 1;
        return (
          <Reveal
            key={body}
            className={`mb-[10vh] flex flex-col items-start gap-[5vw] md:items-end ${isReversed ? "md:flex-row-reverse" : "md:flex-row"}`}
          >
            {photo && (
              <figure
                data-dot=""
                className={`relative m-0 w-[82%] flex-none md:w-[44%] ${isReversed ? "max-md:self-end" : ""}`}
              >
                <Photo photo={photo} sizes="" isFill={false} className="block h-auto w-full" />
              </figure>
            )}
            <p className="m-0 max-w-[22ch] text-[clamp(19px,1.9vw,28px)] leading-[1.25]">{body}</p>
          </Reveal>
        );
      })}
      <p className="m-0 ml-auto mt-[4vh] text-right text-[clamp(38px,4.6vw,76px)] font-medium leading-[0.94] tracking-[-0.045em]">
        <span className="font-normal">{t("aBreak")}</span>
        <br />
        {t("suaci")}
      </p>
      {/* 글의 끝에서 제품으로 가는 길 */}
      <p className="m-0 mt-[3vh] text-right">
        <StoreLink
          href="/take-01"
          className="inline-flex min-h-[44px] items-center text-[17px] underline decoration-2 underline-offset-[5px]"
        >
          {tStore("take")}
        </StoreLink>
      </p>
    </article>
  );
}
