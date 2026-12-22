import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { usesAvatar } from "@/activities";
import AvatarStage from "@/components/avatar/AvatarStage";
import EventCard from "@/components/events/EventCard";
import DuoFilter from "@/components/game/DuoFilter";
import StoreView from "@/components/store/StoreView";
import { listBoxPlans } from "@/events/boxes";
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
  return { title: `${t("refresh.title")} — suaci`, description: t("store.refresh.body") };
}

/**
 * refresh — 잠깐 쉬러 오는 곳. 왼쪽에 제목, 오른쪽에 내 아바타(여기서 꾸민다)와 그 아래 게임들의 띠.
 * 아바타는 그것을 데리고 들어가는 게임이 열려 있거나 곧 열릴 때만 선다. 불러오기에 실패하면 빈 상태로 보여 준다.
 */
export default async function RefreshPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "refresh" });

  let events: EventSummary[] = [];
  try {
    events = [...(await eventsApi.list())].sort((a, b) => a.card.order - b.card.order);
  } catch {
    events = [];
  }

  const hasAvatarGame = events.some((e) => e.phase !== "ended" && usesAvatar(e.activityId));

  return (
    <StoreView mid={<RefreshMid />}>
      <DuoFilter />
      {hasAvatarGame ? <AvatarStage plans={listBoxPlans()} /> : null}
      {events.length === 0 ? (
        <p className="m-0 px-[20px] py-[24px] text-[17px] leading-[1.4] text-grey md:px-[32px] md:py-[32px]">
          {t("empty")}
        </p>
      ) : (
        <ul aria-label={t("games")} className="m-0 list-none p-0">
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

function RefreshMid() {
  const t = useTranslations("store.refresh");
  return (
    <>
      <h1 className="store-title">{t("title")}</h1>
      <p className="store-lead">{t("body")}</p>
    </>
  );
}
