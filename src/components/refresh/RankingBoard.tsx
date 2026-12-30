"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { closetLabels } from "@/lib/avatar/closet-labels";
import { RARITY_BACKDROP, rarityOf, showpieces } from "@/lib/avatar/rarity";
import { usePrizePicture } from "@/components/game/usePrizePicture";
import { gapBetween } from "@/lib/compete";
import type { MyRank, Ranking } from "@/types";

import { formatRankValue } from "./rank-format";

/** 화면에 보이는 줄 수 — 가볍게 위쪽만 */
const TOP = 5;
/** 등수의 메달 색: 금·은·동 */
const MEDALS: Readonly<Record<number, string>> = { 1: "#ffd23f", 2: "#d5dde6", 3: "#e9a36b" };
/** 이름 옆에 거는 자랑할 옷의 수 */
const SHOWN_PIECES = 3;

interface RankingBoardProps {
  /** 놀거리 주소 */
  slug: string;
}

/**
 * 한 놀거리의 이번 주 랭킹 줄(제목과 게임 고르기는 Rankings 가 그린다): 위에서 다섯 줄과 내 기록 한 줄(다섯 줄 안에 내가 있으면 그 줄을, 내 기록 줄은 늘 뒤집은 색으로 도드라지게). 월요일마다 새로 시작한다.
 * 랭킹에는 로그인한 사람만 오른다 — 손님에게는 그 한 줄을 대신 보인다. 받지 못하면 다시 받는 단추를 보인다
 */
export default function RankingBoard({ slug }: RankingBoardProps) {
  const t = useTranslations("refresh.ranking");
  const { status } = useAuth();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [round, setRound] = useState(0);
  // undefined = 아직 묻는 중(그동안 "기록 없음"이라고 말하지 않는다)
  const [mine, setMine] = useState<MyRank | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    refreshApi
      .ranking({ slug })
      .then((got) => {
        if (!cancelled) setRanking(got);
      })
      .catch(() => {
        if (!cancelled) setHasFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, round]);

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

  if (hasFailed && !ranking) {
    const retry = () => {
      setHasFailed(false);
      setRound((n) => n + 1);
    };
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-[12px]">
        <span className="text-[15px] font-semibold">{t("failed")}</span>
        <button type="button" data-size="sm" data-tone="white" className="play-btn" onClick={retry}>
          {t("retry")}
        </button>
      </div>
    );
  }
  if (!ranking || ranking.kind === "none") return null;
  const rows = ranking.rows.slice(0, TOP);
  const isMember = status === "authenticated";
  const myRank = isMember && mine && !mine.isHidden ? mine.rank : undefined;
  const hasMine = isMember && !!mine && mine.value !== undefined && !mine.isHidden;
  return (
    <>
      {rows.length === 0 ? (
        <p className="m-0 text-[15px] leading-[1.4] text-grey">{t("empty")}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((row) => (
            <li
              key={row.rank}
              className={`grid grid-cols-[36px_1fr_auto] items-center gap-[10px] border-t border-line px-[12px] py-[12px] first:border-t-0 ${row.rank === myRank ? "bg-ink text-paper" : ""}`}
            >
              {/* 1·2·3등은 금·은·동 메달 */}
              <span
                className="num flex size-[32px] items-center justify-center rounded-full border-2 border-ink text-[16px] leading-none font-extrabold text-ink"
                style={{ background: MEDALS[row.rank] ?? "#fff" }}
              >
                {row.rank}
              </span>
              <span
                className={`flex min-w-0 flex-wrap items-center gap-x-[8px] gap-y-[4px] ${row.rank === 1 ? "text-[19px] font-medium" : "text-[16px]"}`}
              >
                <span className="max-w-full min-w-0 truncate">{row.name}</span>
                {row.rank === myRank ? (
                  <span className="shrink-0 text-[13px]">{t("me")}</span>
                ) : null}
                {showpieces(row.look ?? {})
                  .slice(0, SHOWN_PIECES)
                  .map((item) => (
                    <Piece key={item} item={item} />
                  ))}
              </span>
              <span className="num text-[16px] font-medium">
                {formatRankValue(ranking.kind, row.value)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {/* 내 기록 한 줄은 뒤집은 띠로 — 기록이 없거나 손님이면 조용한 한 줄 */}
      <p
        className={`num m-0 min-h-[20px] text-[14px] leading-[1.4] break-keep ${hasMine ? "rounded-[14px] bg-ink px-[14px] py-[12px] text-paper" : "text-grey"}`}
      >
        {isMember ? myLine(mine, ranking.kind, t) : t("guest")}
      </p>
    </>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

/** 이름 옆의 자랑할 옷 하나: 등급 색 바탕에 옷 그림. 읽는 이름은 "전설 천사 날개" */
function Piece({ item }: { item: string }) {
  const locale = useLocale();
  const labels = closetLabels(locale);
  const picture = usePrizePicture({ kind: "item", item });
  const rarity = rarityOf(item);
  const name = `${labels.rarity[rarity]} ${labels.options[item] ?? item}`;
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className="inline-flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border-2 border-ink"
      style={{ background: RARITY_BACKDROP[rarity] }}
    >
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- 옷장 칸 그림은 아바타 에셋 CDN(버전마다 주소가 바뀐다)이라 next/image 최적화를 못 탄다
        <img
          src={picture}
          alt=""
          className="size-[84%] rounded-[5px] object-contain mix-blend-multiply"
        />
      ) : null}
    </span>
  );
}

/* ─── 내부 ─────────────────────────── */

// 내 기록 한 줄: 기록이 없으면 그렇다고, 있으면 값과 등수(서버가 세는 1,000위 밖이면 그렇게), 바로 위 사람이 있으면 그 사람까지의 차이
function myLine(
  mine: MyRank | null | undefined,
  kind: Ranking["kind"],
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (mine === undefined) return "";
  if (!mine || mine.value === undefined || mine.isHidden) return t("mineNone");
  const value = formatRankValue(kind, mine.value);
  if (mine.rank === undefined) return t("mineBeyond", { value });
  const line = t("mine", { value, rank: mine.rank });
  // 바로 위 사람이 있으면 그 사람까지 남은 차이를 붙인다(서버가 준 이름·기록)
  if (!mine.above || kind === "none") return line;
  const gap = gapBetween(kind, mine.value, mine.above.value);
  const chaseKey = kind === "seconds" ? "chaseSeconds" : "chaseScore";
  const chase = t(chaseKey, { name: mine.above.name, gap });
  return `${line} · ${chase}`;
}
