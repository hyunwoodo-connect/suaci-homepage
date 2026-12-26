import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { getActivity } from "@/activities";
import CardStatus from "@/components/events/CardStatus";
import ClearMark from "@/components/events/ClearMark";
import PhaseTag from "@/components/events/PhaseTag";
import { REFRESH_PATH } from "@/constants/site";
import { formatDateKST } from "@/lib/format";
import type { EventSummary } from "@/types";

interface EventCardProps {
  event: EventSummary;
}

/**
 * refresh 의 게임 한 칸 — 넓은 화면에서는 오른쪽 칸 높이의 절반을 차지하는 띠다. 글은 왼쪽(위에 언제 열려 있는지, 아래에 큰 이름과 한 줄·하루 첫 판에 받는 것),
 * 그림은 오른쪽에 두 색으로 찍어 건다. 폰은 그림이 위, 글이 아래. 끝난 게임은 받는 것을 적지 않는다(더 받을 수 없다)
 */
export default function EventCard({ event }: EventCardProps) {
  const { card, slug, phase, eventId, activityId } = event;
  const t = useTranslations("refresh");
  const thumbnail = getActivity(activityId)?.thumbnail;
  // 끝이 없는 게임: 열려 있으면 늘 열려 있다고, 아직이면 언제 여는지를 적는다
  const openEndedLabel =
    phase === "upcoming" ? t("from", { date: formatDateKST(event.startAt) }) : t("always");
  const reward = phase === "ended" ? null : rewardLine(event.play, t);
  const when = periodLabel(event.startAt, event.endAt) ?? openEndedLabel;
  // 게임 페이지는 [locale] 밖이라 언어 접두사가 붙으면 안 되므로 next/link를 쓴다(AGENTS.md 예외)
  return (
    <Link
      href={`${REFRESH_PATH}/${slug}`}
      className="store-event group flex flex-col transition-colors duration-300 hover:bg-ink/[0.06] md:min-h-[calc((100dvh-var(--store-bar))/2)] md:flex-row"
    >
      {thumbnail ? (
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-studio md:order-2 md:aspect-auto md:w-[44%]">
          <Image
            src={thumbnail}
            alt=""
            fill
            sizes="(min-width: 768px) 22vw, 100vw"
            className={`game-duo object-cover ${phase === "ended" ? "opacity-50" : ""}`}
          />
          <span className="absolute top-[12px] right-[12px]">
            <ClearMark eventId={eventId} />
          </span>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-[28px] px-[20px] py-[20px] md:px-[32px] md:py-[28px]">
        <div className="flex items-center gap-[12px]">
          {phase === "live" ? null : <PhaseTag phase={phase} />}
          <span className="num text-[13px] font-normal text-grey">{when}</span>
        </div>
        <div className="flex items-end justify-between gap-[20px]">
          <div className="min-w-0">
            <h2 className="m-0 text-[clamp(44px,5vw,84px)] leading-[0.94] font-medium tracking-[-0.04em] decoration-[3px] underline-offset-[8px] group-hover:underline group-focus-visible:underline">
              {card.title}
            </h2>
            {card.summary ? <p className="store-lead">{card.summary}</p> : null}
            <CardStatus eventId={eventId} reward={reward} />
          </div>
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            className="mb-[4px] size-[28px] shrink-0 transition-transform duration-300 ease-rise group-hover:translate-x-[6px]"
          >
            <path d="M3 14h21M16 6l8 8-8 8" />
          </svg>
        </div>
      </div>
    </Link>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 하루 첫 판에 받는 것 한 줄(포인트·박스). 주는 것이 없으면 null */
function rewardLine(
  play: EventSummary["play"],
  t: (key: string, values: Record<string, number>) => string,
): string | null {
  if (!play) return null;
  const { points, boxCount: count } = play;
  if (points > 0 && count > 0) return t("reward", { points, count });
  if (points > 0) return t("rewardPoints", { points });
  return count > 0 ? t("boxes", { count }) : null;
}

/** 기간이 있는 놀거리의 "시작 – 끝". 끝이 없으면(늘 열려 있는 게임) null */
function periodLabel(startAt: number, endAt: number | undefined): string | null {
  if (endAt === undefined) return null;
  return `${formatDateKST(startAt)} – ${formatDateKST(endAt)}`;
}
