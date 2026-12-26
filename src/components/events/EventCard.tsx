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
 * refresh 의 게임 한 칸 — 그림(두 색으로 찍는다) 아래에 이름·한 줄·내 상태. 게임이 여럿이라 작은 칸으로 늘어놓고 골라 들어간다.
 * 하루 첫 판에 받는 것은 모든 게임이 같아서 칸마다 적지 않고 목록 머리에 한 번만 적는다(refresh/page)
 */
export default function EventCard({ event }: EventCardProps) {
  const { card, slug, phase, eventId, activityId } = event;
  const t = useTranslations("refresh");
  const thumbnail = getActivity(activityId)?.thumbnail;
  const startDate = formatDateKST(event.startAt);
  // 늘 열려 있는 게임은 적을 것이 없다. 기간이 있거나 아직 열리지 않았을 때만 날짜를 적는다
  const openLabel = phase === "upcoming" ? t("from", { date: startDate }) : null;
  const when = periodLabel(event.startAt, event.endAt) ?? openLabel;
  // 게임 페이지는 [locale] 밖이라 언어 접두사가 붙으면 안 되므로 next/link를 쓴다(AGENTS.md 예외)
  return (
    <Link
      href={`${REFRESH_PATH}/${slug}`}
      className="store-event group flex h-full flex-col transition-colors duration-300 hover:bg-ink/[0.06]"
    >
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-studio">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt=""
            fill
            sizes="(min-width: 1024px) 17vw, (min-width: 768px) 25vw, 50vw"
            className={`game-duo object-cover ${phase === "ended" ? "opacity-50" : ""}`}
          />
        ) : null}
        <span className="absolute top-[8px] right-[8px]">
          <ClearMark eventId={eventId} />
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[6px] px-[14px] pt-[12px] pb-[18px]">
        {phase === "live" ? null : (
          <span>
            <PhaseTag phase={phase} />
          </span>
        )}
        <h3 className="m-0 text-[20px] leading-[1.15] font-medium tracking-[-0.03em] break-keep decoration-[2px] underline-offset-[4px] group-hover:underline group-focus-visible:underline">
          {card.title}
        </h3>
        {card.summary ? (
          <p className="m-0 text-[14px] leading-[1.35] break-keep">{card.summary}</p>
        ) : null}
        {when ? <p className="num m-0 text-[13px] text-grey">{when}</p> : null}
        <CardStatus eventId={eventId} />
      </div>
    </Link>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 기간이 있는 놀거리의 "시작 – 끝". 끝이 없으면(늘 열려 있는 게임) null */
function periodLabel(startAt: number, endAt: number | undefined): string | null {
  if (endAt === undefined) return null;
  return `${formatDateKST(startAt)} – ${formatDateKST(endAt)}`;
}
