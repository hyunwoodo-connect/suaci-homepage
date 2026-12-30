"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import RankingBoard from "./RankingBoard";

interface RankingsProps {
  /** 줄 세우는 게임들(주소와 이름) — 목록의 차례대로 */
  games: readonly { slug: string; title: string }[];
}

/** 이번 주 랭킹 한 칸: 위에서 게임을 고르면 그 게임의 랭킹만 받아 보인다(게임마다 판을 늘어놓으면 화면도 요청도 게임 수만큼 는다) */
export default function Rankings({ games }: RankingsProps) {
  const t = useTranslations("refresh.ranking");
  const [picked, setPicked] = useState(games[0]?.slug);
  if (picked === undefined) return null;
  return (
    <section className="play-panel flex flex-col gap-[16px] px-[16px] py-[22px] md:px-[32px] md:py-[30px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[16px] gap-y-[4px]">
        <h2 className="m-0 text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em]">
          {t("title")}
        </h2>
        <p className="m-0 text-[13px] text-grey">{t("resets")}</p>
      </div>
      <select
        aria-label={t("pick")}
        value={picked}
        onChange={(e) => setPicked(e.target.value)}
        className="h-[52px] w-full cursor-pointer rounded-[16px] border-[3px] border-ink bg-[#e8f8ff] px-[12px] text-[16px] font-bold text-ink"
      >
        {games.map(({ slug, title }) => (
          <option key={slug} value={slug}>
            {title}
          </option>
        ))}
      </select>
      {/* key: 게임을 바꾸면 앞 게임의 줄이 남아 보이지 않게 새로 받는다 */}
      <RankingBoard key={picked} slug={picked} />
    </section>
  );
}
