import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { getActivity } from "@/activities";
import RefreshScreen from "@/components/refresh/RefreshScreen";
import StoreView from "@/components/store/StoreView";
import type { Locale } from "@/i18n/routing";
import { eventsApi } from "@/lib/api";
import { refreshApi } from "@/lib/api/refresh";
import { togetherApi } from "@/lib/api/together";
import type { EventSummary, LuckyBoard, Today } from "@/types";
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
 * refresh — 잠깐 쉬러 오는 곳. 위에는 내 섬(내 아바타를 여기서 꾸민다), 아래에는 탭 하나: 게임들(PLAY) · 모두가 겨루는 오늘의 한 판(MATCH) ·
 * 오늘의 세 판과 스티커북(QUEST) · 옷을 얻는 곳(SHOP). 게임마다의 이번 주 랭킹은 그 게임의 시작 화면과 끝 화면에 있다.
 * 받지 못한 것은 빈 상태로 보여 준다(아바타와 내 것은 그대로 선다).
 */
export default async function RefreshPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const language = asLocale(locale);

  const eventsJob = eventsApi.list().catch((): EventSummary[] => []);
  const boardJob = refreshApi.luckyBoard().catch((): LuckyBoard | null => null);
  const todayJob = togetherApi.today().catch((): Today | null => null);
  const [listed, board, today] = await Promise.all([eventsJob, boardJob, todayJob]);
  // 다른 언어에서는 옮긴 이름만 보인다 — 한 줄 소개는 기록에 한국어로만 있다
  const events = listed
    .map((event) => localized(event, language))
    .sort((a, b) => a.card.order - b.card.order);

  const names = listed.map(({ activityId, card }): [string, string] => [
    card.title,
    gameTitle(activityId, card.title, language),
  ]);
  const gameNames = Object.fromEntries(names);

  // 목록 그림은 게임 모듈이 가진다 — 놀이 목록을 브라우저 묶음에 싣지 않게 여기서 주소만 뽑아 넘긴다
  const games = events.map((event) => ({
    event,
    thumbnail: getActivity(event.activityId)?.thumbnail,
  }));

  return (
    <StoreView mid={<RefreshMid />}>
      <RefreshScreen games={games} gameNames={gameNames} board={board} today={today} />
    </StoreView>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

function RefreshMid() {
  const t = useTranslations("store.refresh");
  return (
    <>
      {/* 폰의 섬은 낮아서 제목이 설 자리가 없고, 넓은 화면에서는 바로 위 메뉴가 같은 말을 한다 */}
      <h1 className="store-title max-md:sr-only split:sr-only">{t("title")}</h1>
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
