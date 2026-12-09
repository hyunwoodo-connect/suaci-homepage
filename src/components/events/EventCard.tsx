import Link from "next/link";

import PhaseTag from "@/components/events/PhaseTag";
import { formatDateKST } from "@/lib/format";
import type { EventSummary } from "@/types";

interface EventCardProps {
  event: EventSummary;
}

/**
 * 이벤트 탭의 한 칸 — 넓은 화면에서는 오른쪽 칸 높이의 절반을 차지하는 띠다.
 * 네 귀에 하나씩: 위에 진행 상태와 기간, 아래에 큰 제목(과 한 줄)과 들어가는 화살표.
 */
export default function EventCard({ event }: EventCardProps) {
  const { card, slug, phase } = event;
  const from = formatDateKST(event.startAt);
  const to = formatDateKST(event.endAt);
  // 이벤트 페이지는 [locale] 밖이라 언어 접두사가 붙으면 안 되므로 next/link를 쓴다(AGENTS.md 예외)
  return (
    <Link
      href={`/events/${slug}`}
      className="store-event group flex min-h-[56vw] flex-col justify-between gap-[32px] px-[20px] py-[20px] transition-colors duration-300 hover:bg-ink/[0.06] md:min-h-[calc((100dvh-var(--store-bar))/2)] md:px-[32px] md:py-[28px]"
    >
      <div className="flex items-center justify-between gap-[12px]">
        <PhaseTag phase={phase} />
        <span className="num text-[13px] font-normal text-grey">
          {from} – {to}
        </span>
      </div>
      <div className="flex items-end justify-between gap-[20px]">
        <div className="min-w-0">
          <h2 className="m-0 text-[clamp(38px,4.6vw,76px)] font-medium leading-[0.94] tracking-[-0.04em] decoration-[3px] underline-offset-[8px] group-hover:underline group-focus-visible:underline">
            {card.title}
          </h2>
          {card.summary ? <p className="store-lead">{card.summary}</p> : null}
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
    </Link>
  );
}
