import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import AvatarStage from "@/components/avatar/AvatarStage";
import EventCard from "@/components/events/EventCard";
import DuoFilter from "@/components/game/DuoFilter";
import ItemShop from "@/components/refresh/ItemShop";
import Rankings from "@/components/refresh/Rankings";
import RefreshMine from "@/components/refresh/RefreshMine";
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
  return { title: `${t("refresh.title")} — suaci`, description: t("store.refresh.body") };
}

/**
 * refresh — 잠깐 쉬러 오는 곳. 왼쪽에 제목, 오른쪽에 위에서부터 내 아바타(여기서 꾸민다) · 내 포인트와 이름 · 게임들의 작은 칸 · 이번 주 랭킹(게임을 골라 본다) · 포인트로 받는 옷.
 * 게임을 불러오지 못하면 빈 상태로 보여 준다(아바타와 내 것은 그대로 선다).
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

  // 줄 세우는 게임만 랭킹이 있다(끝난 게임의 랭킹은 보이지 않는다)
  const ranked = events
    .filter((e) => e.phase === "live" && e.play && e.play.rank !== "none")
    .map(({ slug, card }) => ({ slug, title: card.title }));

  return (
    <StoreView mid={<RefreshMid />}>
      <DuoFilter />
      {/* 아바타는 열린 게임이 없어도 늘 서 있다(오너 12/22) — refresh 는 내 아바타가 사는 곳이다 */}
      <AvatarStage />
      <RefreshMine />
      {events.length === 0 ? (
        <p className="m-0 px-[20px] py-[24px] text-[17px] leading-[1.4] text-grey md:px-[32px] md:py-[32px]">
          {t("empty")}
        </p>
      ) : (
        <section className="border-b border-line">
          <div className="flex flex-col gap-[4px] px-[20px] py-[24px] md:px-[32px] md:py-[28px]">
            <h2 className="m-0 text-[22px] leading-[1.1] font-medium tracking-[-0.03em]">
              {t("games")}
            </h2>
            <p className="m-0 text-[14px] leading-[1.4] text-grey">{t("gamesNote")}</p>
          </div>
          <ul className="m-0 grid list-none grid-cols-2 p-0 lg:grid-cols-3">
            {events.map((event) => (
              <li key={event.eventId}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <Rankings games={ranked} />
      <ItemShop />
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
