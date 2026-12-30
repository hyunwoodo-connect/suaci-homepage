"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";
import { ISLAND_PATH, REFRESH_PATH } from "@/constants/site";
import type { StoreViewName } from "@/constants/store";

import { StoreFrameContext } from "./store-frame";
import StoreFoot from "./StoreFoot";
import StoreNav from "./StoreNav";
import Ticker from "./Ticker";

/** 화면이 나가는 데 걸리는 시간(CSS `.store[data-swap]` 과 같다) — 끝나면 주소를 옮긴다 */
const LEAVE_MS = 420;

interface StoreFrameProps {
  /** 화면이 꽂는 두 조각(`StoreView` — 왼쪽 가운데 글과 오른쪽 칸) */
  children: React.ReactNode;
}

/**
 * 사이트 모든 화면의 틀 — 색 범위(`.store`)와 화면을 옮겨도 그대로 서 있는 것들(띠·워드마크·메뉴·아래 링크).
 * 문서가 보통처럼 스크롤되고, 넓은 화면에서는 왼쪽이 제자리에 붙어 있다(배치는 globals.css 의 `.store-shell`).
 * 틀은 모든 화면에서 똑같다 — 바뀌는 것은 화면이 꽂는 두 조각뿐이다. 화면을 옮길 때 오른쪽 칸은 아래로 내려가고
 * 가운데 글은 제자리에서 사라진 뒤(`data-swap`), 새 화면의 두 조각이 아래에서 올라온다(`data-moved`).
 */
export default function StoreFrame({ children }: StoreFrameProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [shownPath, setShownPath] = useState(pathname);
  const [hasMoved, setHasMoved] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shell = useRef<HTMLDivElement>(null);

  // 주소가 바뀐 그 그리기에서 나가는 표시를 거둔다(새 화면의 조각이 들어오는 움직임으로 선다)
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setHasMoved(true);
    setIsLeaving(false);
  }

  // 주소가 바뀌면(도착했거나, 나가는 동안 뒤로 가기를 눌렀거나) 기다리던 이동을 거둔다 — 떠나려던 곳으로 다시 밀려가지 않게
  useEffect(() => {
    return () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    };
  }, [pathname]);

  // 아래 링크 줄의 높이를 재서 CSS 에 알린다 — 그 높이만큼 가운데 글이 자리를 비운다(언어마다 줄 수가 다르다)
  useEffect(() => {
    const el = shell.current;
    const foot = el?.querySelector<HTMLElement>(".store-foot");
    if (!el || !foot || !("ResizeObserver" in window)) return;
    const publish = () => el.style.setProperty("--store-foot-h", `${String(foot.offsetHeight)}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(foot);
    return () => observer.disconnect();
  }, []);

  const leaveTo = useCallback(
    (href: string) => {
      const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isWide = window.matchMedia("(min-width: 768px)").matches;
      // 지금 화면으로 가는 링크는 나가는 움직임 없이 — 주소가 안 바뀌면 나간 내용을 다시 들일 계기가 없다
      const isSamePage = pathOf(href) === pathname;
      if (isStill || !isWide || isSamePage) {
        router.push(href);
        return;
      }
      setIsLeaving(true);
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(() => router.push(href), LEAVE_MS);
    },
    [pathname, router],
  );
  const frame = useMemo(() => ({ leaveTo }), [leaveTo]);
  const view = viewOf(pathname);

  return (
    <StoreFrameContext.Provider value={frame}>
      <div
        data-moved={hasMoved}
        data-swap={isLeaving}
        className="store flex min-h-dvh flex-col font-sans antialiased"
      >
        {/* 틀의 조각은 여기서 바로 그린다 — 서버에서 넘겨받으면 조각의 코드가 늦게 올 때 첫 그리기가 어긋나 화면을 통째로 다시 그린다 */}
        <Ticker />
        <div ref={shell} data-view={view} className="store-shell group/shell">
          <StoreNav />
          {children}
          <StoreFoot />
        </div>
      </div>
    </StoreFrameContext.Provider>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 링크 주소에서 경로만(쿼리·해시를 뗀다) */
function pathOf(href: string): string {
  const [path = ""] = href.split(/[?#]/);
  return path;
}

/** 주소 → 화면 이름. 스토어의 여섯 화면 말고는 모두 안쪽 화면(page)이다 */
function viewOf(path: string): StoreViewName {
  if (path === "/") return "home";
  if (path === "/take-01") return "take";
  if (path === "/story") return "story";
  if (path === "/lookbook") return "lookbook";
  if (path.startsWith("/lookbook/")) return "look";
  if (path === REFRESH_PATH || path.startsWith(`${ISLAND_PATH}/`)) return "refresh";
  return "page";
}
