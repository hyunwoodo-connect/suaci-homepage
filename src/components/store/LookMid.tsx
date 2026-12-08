import { useTranslations } from "next-intl";

import type { LookbookTake } from "./scenes";
import StoreLink from "./StoreLink";

interface LookMidProps {
  takes: readonly LookbookTake[];
  /** 지금 컷의 차례(0부터) */
  index: number;
}

/** 룩북 컷 화면의 왼쪽 — 몇 번째 컷인지, 큰 'take 03 / reset', 한 줄 문구, 그리고 앞·뒤 컷과 전체로 가는 길 */
export default function LookMid({ takes, index }: LookMidProps) {
  const t = useTranslations("store.lookbook");
  const take = takes[index];
  if (!take) return null;
  const total = String(takes.length).padStart(2, "0");
  const previous = takes[(index + takes.length - 1) % takes.length];
  const next = takes[(index + 1) % takes.length];

  return (
    <>
      <p className="m-0 mb-[10px] text-[15px]">{t("position", { no: take.no, total })}</p>
      <h1 className="m-0 text-[clamp(44px,min(7vw,11vh),104px)] font-medium leading-[0.9] tracking-[-0.04em]">
        {t("take", { no: take.no })}
        <br />
        {t(`takes.${take.key}.name`)}
      </h1>
      <p className="m-0 mt-[14px] max-w-[440px] text-[17px] leading-[1.4]">
        {t(`takes.${take.key}.line`)}
      </p>
      <nav aria-label={t("title")} className="mt-[22px] flex flex-wrap gap-x-[26px] text-[17px]">
        {previous && (
          <StoreLink href={`/lookbook/${previous.no}`} className={LOOK_LINK}>
            {t("prev")}
          </StoreLink>
        )}
        {next && (
          <StoreLink href={`/lookbook/${next.no}`} className={LOOK_LINK}>
            {t("next")}
          </StoreLink>
        )}
        <StoreLink href="/lookbook" className={LOOK_LINK}>
          {t("all")}
        </StoreLink>
      </nav>
    </>
  );
}

const LOOK_LINK = "flex min-h-[44px] items-center lowercase md:min-h-0";
