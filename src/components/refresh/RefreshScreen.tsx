"use client";

import { Suspense, useLayoutEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import AvatarStage from "@/components/avatar/AvatarStage";
import type { LuckyBoard, Today } from "@/types";

import DailyQuest from "./DailyQuest";
import GameLobby from "./GameLobby";
import type { LobbyGame } from "./GameLobby";
import ItemShop from "./ItemShop";
import LuckyMachine from "./LuckyMachine";
import MatchStrip from "./MatchStrip";
import RefreshMine from "./RefreshMine";
import StickerBook from "./StickerBook";
import TabBar, { PANEL_ID, tabId } from "./TabBar";
import { readTab, searchWith } from "./tabs";
import type { RefreshTab } from "./tabs";
import TodayGame from "./TodayGame";
import TodayMatch from "./TodayMatch";
import { useLucky } from "./useLucky";
import type { LuckyControl } from "./useLucky";
import { useLuckyBoard } from "./useLuckyBoard";
import { useToday } from "./useToday";

interface RefreshScreenProps {
  /** 이 언어의 이름으로 옮긴 게임들, 목록의 차례대로 */
  games: readonly LobbyGame[];
  /** 게임의 기록 이름 → 이 언어의 이름 */
  gameNames: Readonly<Record<string, string>>;
  /** 서버가 그릴 때의 오늘의 세 판과 뽑기 규칙(받지 못했으면 null) */
  board: LuckyBoard | null;
  /** 서버가 그릴 때의 오늘의 한 판(받지 못했으면 null) */
  today: Today | null;
}

/**
 * refresh 한 화면: 위에는 내 섬, 아래에는 탭 하나(PLAY · MATCH · QUEST · SHOP). 넓은 화면에서는 섬이 왼쪽에 붙어 서고 탭은 오른쪽이다. 탭은 주소에 남는다(`?tab=`).
 * 탭을 바꿔도 섬(3D)은 그대로 서 있고, 여러 탭이 같이 보는 것(뽑기와 상자·오늘의 한 판)은 여기서 든다 — 탭이 사라져도 답을 기다리던 뽑기의 키를 잃지 않게
 */
export default function RefreshScreen({ games, gameNames, board, today }: RefreshScreenProps) {
  const lucky = useLucky();
  const shared = {
    games,
    gameNames,
    lucky,
    board: useLuckyBoard(board),
    today: useToday(today),
  };
  const mine = <RefreshMine tickets={lucky.mine?.tickets} />;
  return (
    <div className="play-split">
      {/* 아바타는 열린 게임이 없어도 늘 서 있다(오너 12/22) — refresh 는 내 아바타가 사는 곳이다 */}
      <div className="play-home">
        <AvatarStage gameNames={gameNames} corner={mine} />
      </div>
      {/* 주소의 쿼리는 브라우저만 안다 — 서버는 기본 탭을 그려 두고, 화면이 뜨면 주소의 탭으로 선다 */}
      <div className="play-side">
        <Suspense fallback={<Tabs {...shared} tab="play" />}>
          <AddressTabs {...shared} />
        </Suspense>
      </div>
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface SharedProps extends RefreshScreenProps {
  lucky: LuckyControl;
}

/** 주소에 적힌 탭 */
function AddressTabs(props: SharedProps) {
  const query = useSearchParams();
  const asked = query.get("tab");
  const tab = readTab(asked);
  return <Tabs {...props} tab={tab} />;
}

interface TabsProps extends SharedProps {
  tab: RefreshTab;
}

/** 탭 줄과 지금 탭의 내용 */
function Tabs({ tab, lucky, ...shared }: TabsProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const hasPicked = useRef(false);

  // 내려가 있던 사람만 새 내용의 맨 위로 — 맨 위에 있던 사람에게는 섬이 그대로 보인다
  function goTop() {
    const panel = panelRef.current;
    if (!panel) return;
    const margin = getComputedStyle(panel).scrollMarginTop;
    const offset = Number.parseFloat(margin) || 0;
    if (panel.getBoundingClientRect().top < offset) panel.scrollIntoView({ behavior: "instant" });
  }

  useLayoutEffect(() => {
    if (!hasPicked.current) return;
    hasPicked.current = false;
    goTop();
  }, [tab]);

  function pick(next: RefreshTab) {
    // 돌리는 중에 탭을 떠나면 무엇이 나왔는지 보지 못한다
    if (lucky.isBusy) return;
    if (next === tab) {
      goTop();
      return;
    }
    hasPicked.current = true;
    const { pathname, search } = window.location;
    const query = searchWith(next, search);
    window.history.pushState(null, "", `${pathname}${query}`);
  }

  return (
    <>
      <TabBar tab={tab} onPick={pick} />
      <div
        ref={panelRef}
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={tabId(tab)}
        className="play-tabpanel mx-auto flex w-full max-w-[1080px] flex-col gap-[20px] px-[16px] pt-[12px] pb-[40px] md:gap-[36px] md:px-[28px] md:pt-[24px] md:pb-[64px]"
      >
        <TabContent {...shared} tab={tab} lucky={lucky} onMatch={() => pick("match")} />
      </div>
    </>
  );
}

interface TabContentProps extends TabsProps {
  onMatch(): void;
}

/** 탭 하나의 내용 */
function TabContent({ tab, games, gameNames, board, today, lucky, onMatch }: TabContentProps) {
  if (tab === "match") {
    if (!today?.game) return <Vacant />;
    return <TodayMatch today={today} games={games} gameNames={gameNames} />;
  }
  if (tab === "quest") {
    const hasQuest = board !== null && board.quest.length > 0;
    return (
      <>
        {board ? <DailyQuest board={board} lucky={lucky} games={games} /> : null}
        {hasQuest ? null : <TodayGame games={games} />}
        <StickerBook games={games} />
      </>
    );
  }
  if (tab === "shop") {
    return (
      <>
        {board ? <LuckyMachine board={board} lucky={lucky} /> : null}
        <ItemShop />
      </>
    );
  }
  return (
    <>
      {today ? <MatchStrip today={today} games={games} onOpen={onMatch} /> : null}
      {games.length > 0 ? <GameLobby games={games} /> : <Vacant />}
    </>
  );
}

/** 아직 보일 것이 없는 탭 */
function Vacant() {
  const t = useTranslations("refresh");
  return (
    <p className="m-0 play-panel px-[20px] py-[28px] text-center text-[17px] leading-[1.4]">
      {t("empty")}
    </p>
  );
}
