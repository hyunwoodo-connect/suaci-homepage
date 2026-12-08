"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";
import type { StoreViewName } from "@/constants/store";

import { StoreFrameContext } from "./store-frame";

/** 화면이 나가는 데 걸리는 시간(CSS `.store[data-swap]` 과 같다) — 끝나면 주소를 옮긴다 */
const LEAVE_MS = 420;

interface StoreFrameProps {
  /** 맨 위 흐르는 띠 */
  ticker: React.ReactNode;
  /** 왼쪽 위 — 워드마크·언어·계정·메뉴 */
  nav: React.ReactNode;
  /** 왼쪽 아래 링크 줄 */
  foot: React.ReactNode;
  /** 화면이 꽂는 두 조각(`StoreView` — 왼쪽 가운데 글과 오른쪽 칸) */
  children: React.ReactNode;
}

/**
 * 사이트 모든 화면의 틀 — 색 범위(`.store`), 화면 높이, 그리고 화면을 옮겨도 그대로 서 있는 것들(띠·워드마크·메뉴·아래 링크).
 * 넓은 화면은 창 높이에 딱 맞추고(왼쪽은 서 있고 오른쪽만 스크롤), 폰은 문서가 그대로 스크롤된다.
 * 화면을 옮길 때: 왼쪽 가운데 글은 위로, 오른쪽 칸은 아래로 나가고(`data-swap`) 새 화면의 두 조각이 같은 길로 들어온다(`data-moved`).
 * 서 있는 것들은 다시 그리지 않으니 좌우 폭·워드마크 크기가 화면 이름(`data-view`)을 따라 부드럽게 변한다.
 */
export default function StoreFrame({ ticker, nav, foot, children }: StoreFrameProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [shownPath, setShownPath] = useState(pathname);
  const [hasMoved, setHasMoved] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 주소가 바뀐 그 그리기에서 나가는 표시를 거둔다(새 화면의 조각이 들어오는 움직임으로 선다)
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setHasMoved(true);
    setIsLeaving(false);
  }

  useEffect(() => {
    return () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
    };
  }, []);

  const leaveTo = useCallback(
    (href: string) => {
      const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isWide = window.matchMedia("(min-width: 768px)").matches;
      if (isStill || !isWide) {
        router.push(href);
        return;
      }
      setIsLeaving(true);
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(() => router.push(href), LEAVE_MS);
    },
    [router],
  );
  const frame = useMemo(() => ({ leaveTo }), [leaveTo]);
  const view = viewOf(pathname);

  return (
    <StoreFrameContext.Provider value={frame}>
      <div
        data-moved={hasMoved}
        data-swap={isLeaving}
        className="store flex min-h-dvh flex-col font-sans antialiased md:h-dvh md:overflow-hidden"
      >
        {ticker}
        <div data-view={view} className="store-shell group/shell">
          {nav}
          {children}
          {foot}
        </div>
      </div>
    </StoreFrameContext.Provider>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 주소 → 화면 이름. 스토어의 여섯 화면 말고는 모두 안쪽 화면(page)이다 */
function viewOf(path: string): StoreViewName {
  if (path === "/") return "home";
  if (path === "/take-01") return "take";
  if (path === "/story") return "story";
  if (path === "/lookbook") return "lookbook";
  if (path.startsWith("/lookbook/")) return "look";
  if (path === "/play") return "play";
  return "page";
}
