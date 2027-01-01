import type { Metadata } from "next";
import { headers } from "next/headers";

import { getActivity } from "@/activities";
import { SITE_HOST } from "@/constants/site";
import { togetherApi } from "@/lib/api/together";
import { validChallengeCode } from "@/lib/challenge";
import { valueText } from "@/lib/game-labels";
import { gameTitle } from "@/lib/game-titles";

import EventWaiting from "./EventWaiting";
import { entranceUrl } from "./eventUrl";
import { gameLocale } from "./gameLocale";
import { loadEvent } from "./loadEvent";

interface EventPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string; vs?: string | string[] }>;
}

/** 도전장 링크의 미리보기: 누가 얼마로 겨루자는지와 그 게임의 화면. 보통 링크는 틀(layout)의 것을 쓴다 */
export async function generateMetadata({
  params,
  searchParams,
}: EventPageProps): Promise<Metadata> {
  const { vs } = await searchParams;
  const code = validChallengeCode(vs);
  if (!code) return {};
  const { slug } = await params;
  const challenge = await togetherApi.challenge(code).catch(() => null);
  if (!challenge || challenge.slug !== slug) return {};
  const locale = await gameLocale();
  const { event } = await loadEvent(slug, undefined);
  const record = valueText(challenge.kind, challenge.value, locale);
  const title = `${gameTitle(event.activityId, event.card.title, locale)} · VS ${challenge.name} ${record}`;
  const thumbnail = getActivity(event.activityId)?.thumbnail;
  const images = thumbnail ? [thumbnail] : undefined;
  return {
    title,
    metadataBase: new URL(`https://${SITE_HOST}`),
    openGraph: { title, images, siteName: "suaci", type: "website" },
    // 한 사람에게 보낸 링크다 — 검색에 걸리지 않게
    robots: { index: false },
  };
}

/** 이벤트 페이지 — 놀이 모듈이 있으면 그 입구, 없으면 이벤트 레코드(card, copy) 문구로 그린 기본 화면. */
export default async function EventPage({ params, searchParams }: EventPageProps) {
  const { slug } = await params;
  const { preview, vs } = await searchParams;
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
        challengeCode={validChallengeCode(vs)}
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
