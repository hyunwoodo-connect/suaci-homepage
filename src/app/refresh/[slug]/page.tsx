import { headers } from "next/headers";

import { getActivity } from "@/activities";

import EventWaiting from "./EventWaiting";
import { entranceUrl } from "./eventUrl";
import { gameLocale } from "./gameLocale";
import { loadEvent } from "./loadEvent";

interface EventPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

/** 이벤트 페이지 — 놀이 모듈이 있으면 그 입구, 없으면 이벤트 레코드(card, copy) 문구로 그린 기본 화면. */
export default async function EventPage({ params, searchParams }: EventPageProps) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const { event, previewToken } = await loadEvent(slug, preview);

  const activity = getActivity(event.activityId);
  if (activity) {
    const h = await headers(),
      locale = await gameLocale();
    const url = entranceUrl(h, slug, previewToken);
    return (
      <activity.Entrance
        event={event}
        userAgent={h.get("user-agent") ?? ""}
        url={url}
        locale={locale}
      />
    );
  }

  const { phase, card, copy } = event;

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center gap-[16px] bg-paper px-[16px] py-[48px] text-center">
      {phase === "upcoming" ? (
        <EventWaiting title={card.title} startAt={event.startAt} message={copy.upcoming} />
      ) : (
        <section className="flex flex-col items-center gap-[12px]">
          <h1 className="m-0 text-[24px] text-ink">{card.title}</h1>
          {phase === "live" ? (
            <>
              {copy.live ? <p className="m-0 text-[14px] text-grey">{copy.live}</p> : null}
              <div className="mt-[16px] flex aspect-[3/4] w-full max-w-[320px] items-center justify-center bg-studio text-[14px] text-ink-soft">
                곧 열려요
              </div>
            </>
          ) : copy.ended ? (
            <p className="m-0 text-[14px] text-grey">{copy.ended}</p>
          ) : null}
        </section>
      )}
    </main>
  );
}
