import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import AvatarStage from "@/components/avatar/AvatarStage";
import { getActivity } from "@/activities";
import LuckyZone from "@/components/refresh/LuckyZone";
import GameLobby from "@/components/refresh/GameLobby";
import ItemShop from "@/components/refresh/ItemShop";
import Rankings from "@/components/refresh/Rankings";
import RefreshMine from "@/components/refresh/RefreshMine";
import StoreView from "@/components/store/StoreView";
import type { Locale } from "@/i18n/routing";
import { eventsApi } from "@/lib/api";
import { refreshApi } from "@/lib/api/refresh";
import type { EventSummary, LuckyBoard } from "@/types";
import { gameTitle } from "@/lib/game-titles";
import { asLocale } from "@/lib/game-words";
import { pageAddress } from "@/lib/page-address";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    title: `${t("refresh.title")} — suaci`,
    description: t("store.refresh.body"),
    alternates: pageAddress(locale, "/refresh"),
  };
}

/**
 * refresh — 잠깐 쉬러 오는 곳. 왼쪽에 제목, 오른쪽은 게임 로비다: 위에서부터 내 아바타(여기서 꾸민다) · 내 포인트와 이름 · 오늘의 세 판과 상자 · 캡슐 뽑기 · 게임들(깬 게임에는 도장) · 이번 주 랭킹(게임을 골라 본다) · 포인트로 받는 옷.
 * 게임을 불러오지 못하면 빈 상태로 보여 준다(아바타와 내 것은 그대로 선다).
 */
export default async function RefreshPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const language = asLocale(locale);
  const t = await getTranslations({ locale, namespace: "refresh" });

  const eventsJob = eventsApi.list().catch((): EventSummary[] => []);
  const boardJob = refreshApi.luckyBoard().catch((): LuckyBoard | null => null);
  const [listed, board] = await Promise.all([eventsJob, boardJob]);
  // 다른 언어에서는 옮긴 이름만 보인다 — 한 줄 소개는 기록에 한국어로만 있다
  const events = listed
    .map((event) => localized(event, language))
    .sort((a, b) => a.card.order - b.card.order);

  const names = listed.map(({ activityId, card }): [string, string] => [
    card.title,
    gameTitle(activityId, card.title, language),
  ]);
  const gameNames = Object.fromEntries(names);

  // 오늘의 세 판도 같은 이름으로 부른다
  const titles = new Map(events.map((event) => [event.eventId, event.card.title]));
  const quest = board?.quest.map((game) => ({
    ...game,
    title: titles.get(game.eventId) ?? game.title,
  }));
  const titled = board && quest ? { ...board, quest } : null;

  // 줄 세우는 게임만 랭킹이 있다(끝난 게임의 랭킹은 보이지 않는다)
  const ranked = events
    .filter((e) => e.phase === "live" && e.play && e.play.rank !== "none")
    .map(({ slug, card }) => ({ slug, title: card.title }));

  // 목록 그림은 게임 모듈이 가진다 — 놀이 목록을 브라우저 묶음에 싣지 않게 여기서 주소만 뽑아 넘긴다
  const games = events.map((event) => ({
    event,
    thumbnail: getActivity(event.activityId)?.thumbnail,
  }));

  return (
    <StoreView mid={<RefreshMid />}>
      {/* 아바타는 열린 게임이 없어도 늘 서 있다(오너 12/22) — refresh 는 내 아바타가 사는 곳이다 */}
      <AvatarStage gameNames={gameNames} />
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-[36px] px-[16px] pt-[28px] pb-[64px] md:gap-[52px] md:px-[28px] md:pt-[44px]">
        <RefreshMine />
        {events.length === 0 ? (
          <p className="m-0 play-panel px-[20px] py-[28px] text-center text-[17px] leading-[1.4]">
            {t("empty")}
          </p>
        ) : (
          <>
            {titled ? <LuckyZone board={titled} games={games} /> : null}
            <GameLobby games={games} hasQuest={(board?.quest.length ?? 0) > 0} />
          </>
        )}
        <Rankings games={ranked} />
        <ItemShop />
      </div>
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

/* ─── 내부 ─────────────────────────── */

function localized(event: EventSummary, locale: Locale): EventSummary {
  if (locale === "ko") return event;
  const title = gameTitle(event.activityId, event.card.title, locale);
  return { ...event, card: { ...event.card, title, summary: "" } };
}
