import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { IS_EVENTS_MENU_VISIBLE } from "@/constants/site";

/** 놀이 왼쪽 — 미니 게임 자리. 이벤트를 열어 둔 동안에는 이벤트 목록으로 가는 길을 같이 보인다 */
export default function PlayMid() {
  const t = useTranslations("store.play");
  return (
    <>
      <h1 className="m-0 text-[clamp(44px,5vw,72px)] font-medium leading-[0.9] tracking-[-0.04em]">
        {t("title")}
      </h1>
      <p className="m-0 mt-[14px] max-w-[440px] text-[17px] leading-[1.4]">{t("body")}</p>
      {IS_EVENTS_MENU_VISIBLE && (
        <Link
          href="/events"
          className="mt-[22px] inline-flex min-h-[44px] items-center text-[17px] underline decoration-2 underline-offset-[5px]"
        >
          {t("events")}
        </Link>
      )}
    </>
  );
}
