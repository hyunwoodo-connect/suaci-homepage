"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import type { MyRank, Ranking } from "@/types";

import { formatRankValue } from "./rank-format";

/** 화면에 보이는 줄 수 — 가볍게 위쪽만 */
const TOP = 5;

interface RankingBoardProps {
  /** 놀거리 주소와 이름 */
  slug: string;
  title: string;
}

/**
 * 한 놀거리의 이번 주 랭킹: 위에서 다섯 줄과 내 기록 한 줄. 월요일마다 새로 시작한다.
 * 랭킹에는 로그인한 사람만 오른다 — 손님에게는 그 한 줄을 대신 보인다. 받지 못하면 칸을 그리지 않는다(게임 목록을 가리지 않는다)
 */
export default function RankingBoard({ slug, title }: RankingBoardProps) {
  const t = useTranslations("refresh.ranking");
  const { status } = useAuth();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  // undefined = 아직 묻는 중(그동안 "기록 없음"이라고 말하지 않는다)
  const [mine, setMine] = useState<MyRank | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    refreshApi
      .ranking({ slug })
      .then((got) => {
        if (!cancelled) setRanking(got);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    refreshApi
      .myRank({ slug })
      .then((got) => {
        if (!cancelled) setMine(got);
      })
      .catch(() => {
        if (!cancelled) setMine(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, status]);

  if (!ranking || ranking.kind === "none") return null;
  const rows = ranking.rows.slice(0, TOP);
  const isMember = status === "authenticated";
  return (
    <section className="flex flex-col gap-[16px] border-b border-line px-[20px] py-[24px] last:border-b-0 md:px-[32px] md:py-[28px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[16px] gap-y-[4px]">
        <h2 className="m-0 text-[22px] leading-[1.1] font-medium tracking-[-0.03em]">
          {t("title", { game: title })}
        </h2>
        <p className="m-0 text-[13px] text-grey">{t("resets")}</p>
      </div>
      {rows.length === 0 ? (
        <p className="m-0 text-[15px] leading-[1.4] text-grey">{t("empty")}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((row) => (
            <li
              key={row.rank}
              className="grid grid-cols-[28px_1fr_auto] items-baseline gap-[12px] border-t border-line py-[10px] first:border-t-0 first:pt-0"
            >
              <span className="num text-[14px] text-grey">{row.rank}</span>
              <span className="min-w-0 truncate text-[16px]">{row.name}</span>
              <span className="num text-[16px] font-medium">
                {formatRankValue(ranking.kind, row.value)}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="num m-0 min-h-[20px] text-[14px] leading-[1.4] text-grey">
        {isMember ? myLine(mine, ranking.kind, t) : t("guest")}
      </p>
    </section>
  );
}

/* ─── 내부 ─────────────────────────── */

// 내 기록 한 줄: 기록이 없으면 그렇다고, 있으면 값과 등수(서버가 세는 1,000위 밖이면 그렇게)
function myLine(
  mine: MyRank | null | undefined,
  kind: Ranking["kind"],
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (mine === undefined) return "";
  if (!mine || mine.value === undefined || mine.isHidden) return t("mineNone");
  const value = formatRankValue(kind, mine.value);
  if (mine.rank === undefined) return t("mineBeyond", { value });
  return t("mine", { value, rank: mine.rank });
}
