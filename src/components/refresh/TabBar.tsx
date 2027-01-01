"use client";

import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";

import PlayIcon from "./PlayIcon";
import { REFRESH_TABS } from "./tabs";
import type { RefreshTab } from "./tabs";

/** 탭 내용 칸의 id — 탭 단추가 가리킨다 */
export const PANEL_ID = "refresh-panel";

const ICONS = { play: "pad", match: "trophy", quest: "quest", shop: "bag" } as const;
const STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

interface TabBarProps {
  tab: RefreshTab;
  onPick(tab: RefreshTab): void;
}

/** 탭 단추의 id — 탭 내용 칸이 제 이름으로 읽는다 */
export function tabId(tab: RefreshTab): string {
  return `refresh-tab-${tab}`;
}

/** 탭 줄: 폰에서는 화면 맨 아래에, 넓은 화면에서는 섬 아래에 붙는다(globals.css 의 .play-tabs). 화살표로 옮기고 Enter 로 연다 */
export default function TabBar({ tab, onPick }: TabBarProps) {
  const t = useTranslations("refresh.tabs");
  const listRef = useRef<HTMLDivElement>(null);

  function move(e: KeyboardEvent<HTMLDivElement>) {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const buttons = [...(listRef.current?.children ?? [])] as HTMLElement[];
    const at = buttons.findIndex((button) => button === document.activeElement);
    const next = (at + step + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={t("label")}
      className="play-tabs"
      onKeyDown={move}
    >
      {REFRESH_TABS.map((one) => (
        <button
          key={one}
          id={tabId(one)}
          type="button"
          role="tab"
          aria-selected={one === tab}
          aria-controls={PANEL_ID}
          tabIndex={one === tab ? 0 : -1}
          className="play-tab"
          onClick={() => onPick(one)}
        >
          <PlayIcon name={ICONS[one]} size={26} />
          {t(one)}
        </button>
      ))}
    </div>
  );
}
