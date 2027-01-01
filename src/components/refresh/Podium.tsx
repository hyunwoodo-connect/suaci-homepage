"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

import Lineup from "@/components/avatar/Lineup";
import type { LineupSpot, LineupView } from "@/lib/avatar/lineup";
import type { Ranking, Today } from "@/types";

import PlayIcon from "./PlayIcon";
import { formatRankValue } from "./rank-format";

/** 단의 높이(m)와 색(금·은·동). 왼쪽부터 선 차례 */
const STEPS = [
  { rank: 2, height: 0.94, color: "#c3d0dc", place: "2ND" },
  { rank: 1, height: 1.1, color: "#ffd84a", place: "1ST" },
  { rank: 3, height: 0.82, color: "#e6a065", place: "3RD" },
] as const;
/** 읽는 차례는 1등부터 */
const BY_RANK = [STEPS[1], STEPS[0], STEPS[2]] as const;
/** 한 사람이 서는 폭(m)과 그림 전체의 폭 */
const SEAT = 1.6,
  WIDTH = SEAT * STEPS.length;
/** 그림의 높이(m): 사람이 있을 때와, 아무도 없어 단만 설 때 */
const TALL = 3.16,
  TALL_EMPTY = 2.2;
const VIEW: LineupView = { width: WIDTH, bottom: 0 };
/** 아무도 없는 화면에서도 같은 배열을 든다(3D 를 다시 세우지 않게) */
const NO_SPOTS: readonly LineupSpot[] = [];

interface PodiumProps {
  rows: Today["rows"];
  /** 무엇으로 겨루나(기록을 적는 법) */
  kind: Ranking["kind"];
}

/**
 * 오늘의 시상대. 단마다 등수·이름·기록이 적혀 있고 그 위에 그 사람의 아바타가 선다 — 단과 글자는 HTML, 사람만 3D 다.
 * 1등 자리 위에는 내일 쓸 왕관이 떠 있다. 아무도 없는 단은 "?"
 */
export default function Podium({ rows, kind }: PodiumProps) {
  const t = useTranslations("refresh.match");
  const isEmpty = rows.length === 0;
  const tall = isEmpty ? TALL_EMPTY : TALL;
  const people = STEPS.map(({ rank }) => rows.find((row) => row.rank === rank));
  // 새로 받아도 선 사람이 그대로면 3D 를 다시 세우지 않는다. 차림을 안 남긴 사람은 처음 차림으로 선다
  const looks = people.map((row) => (row ? (row.look ?? {}) : null));
  const standKey = JSON.stringify(looks);
  const spots = useMemo(() => spotsOf(standKey), [standKey]);
  return (
    <div className="play-podium" style={{ aspectRatio: `${WIDTH} / ${tall}` }}>
      {isEmpty ? null : <Lineup spots={spots} view={VIEW} className="absolute inset-0" />}
      <ol className="absolute inset-0 m-0 grid list-none grid-cols-3 p-0">
        {BY_RANK.map(({ rank, height, color, place }) => {
          const row = rows.find((one) => one.rank === rank);
          const column = STEPS.findIndex((step) => step.rank === rank) + 1;
          const ratio = height / tall;
          return (
            <li
              key={rank}
              className="relative flex h-full min-w-0 flex-col justify-end"
              style={{ gridColumn: column, gridRow: 1 }}
            >
              {rank === 1 && isEmpty ? (
                <span className="play-title mb-[2.4cqw] self-center text-[6.4cqw] leading-none whitespace-nowrap">
                  {t("empty")}
                </span>
              ) : null}
              <span className="play-step" style={{ height: `${ratio * 100}%`, background: color }}>
                <span className="text-[4.7cqw] leading-none font-black">{place}</span>
                {row ? (
                  <>
                    <span className="w-full shrink-0 truncate text-[3.7cqw] leading-[1.15] font-extrabold tracking-[-0.03em]">
                      {row.name}
                    </span>
                    <span className="text-[3.7cqw] leading-none font-bold">
                      {formatRankValue(kind, row.value)}
                    </span>
                  </>
                ) : (
                  <span className="text-[7cqw] leading-none font-black">
                    <span aria-hidden="true">?</span>
                    <span className="sr-only">{t("vacant")}</span>
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="pointer-events-none absolute inset-x-0 top-[2cqw] m-0 flex items-center justify-center gap-[1.4cqw] text-[3.5cqw] leading-none font-extrabold">
        <span className="[&_path]:fill-[#ffd84a]">
          <PlayIcon name="crown" size={26} />
        </span>
        {t("crown")}
      </p>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

// 선 사람들의 차림(빈 단은 null) → 3D 의 자리. 빈 단에는 아무것도 세우지 않는다
function spotsOf(standKey: string): readonly LineupSpot[] {
  const looks = JSON.parse(standKey) as (object | null)[];
  if (looks.every((look) => look === null)) return NO_SPOTS;
  return STEPS.flatMap(({ rank, height, color }, index) => {
    const look = looks[index];
    if (!look) return [];
    const middle = (STEPS.length - 1) / 2;
    const mood = rank === 1 ? "cheer" : "dance";
    return [{ x: (index - middle) * SEAT, mood, podium: { rank, height, color }, look }];
  });
}
