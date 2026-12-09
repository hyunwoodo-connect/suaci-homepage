import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import EventCard from "@/components/events/EventCard";
import StoreView from "@/components/store/StoreView";
import { eventsApi } from "@/lib/api";
import type { EventSummary } from "@/types";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return { title: `${t("events.title")} — suaci`, description: t("store.event.body") };
}

/**
 * 이벤트 탭 — 왼쪽에 제목, 오른쪽에 공개된 이벤트의 띠들. 불러오기에 실패하면 빈 상태로 보여 준다.
 */
export default async function EventsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "events" });

  let events: EventSummary[] = [];
  try {
    events = [...(await eventsApi.list())].sort((a, b) => a.card.order - b.card.order);
  } catch {
    events = [];
  }

  return (
    <StoreView mid={<EventsMid />}>
      {events.length === 0 ? (
        <p className="m-0 px-[20px] py-[24px] text-[17px] leading-[1.4] text-grey md:px-[32px] md:py-[32px]">
          {t("empty")}
        </p>
      ) : (
        <ul className="m-0 list-none p-0 max-md:border-t max-md:border-line">
          {events.map((event) => (
            <li key={event.eventId} className="border-b border-line last:border-b-0">
              <EventCard event={event} />
            </li>
          ))}
        </ul>
      )}
    </StoreView>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

function EventsMid() {
  const t = useTranslations("store.event");
  return (
    <>
      <h1 className="store-title m-0 font-medium leading-[0.9] tracking-[-0.04em]">{t("title")}</h1>
      <p className="store-lead">{t("body")}</p>
    </>
  );
}
