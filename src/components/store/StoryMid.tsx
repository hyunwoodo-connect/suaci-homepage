import { useTranslations } from "next-intl";

/** 스토리 왼쪽 — 큰 첫 문장. 오른쪽의 사진과 글을 내려 읽는 동안 제자리에 붙어 있다 */
export default function StoryMid() {
  const t = useTranslations("store.story");
  return (
    <h1 className="m-0 max-w-[13em] text-[clamp(28px,min(3.6vw,6.2vh),54px)] max-md:text-[clamp(30px,8.4vw,40px)] font-medium leading-[1.04] tracking-[-0.04em] [text-wrap:balance]">
      {t("headline")}
    </h1>
  );
}
