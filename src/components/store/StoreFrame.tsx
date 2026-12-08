"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";

import { StoreFrameContext } from "./store-frame";

/** 화면이 나가는 데 걸리는 시간(CSS `.store[data-swap]` 과 같다) — 끝나면 주소를 옮긴다 */
const LEAVE_MS = 420;

interface StoreFrameProps {
  children: React.ReactNode;
}

/**
 * 스토어 화면들의 바깥 틀 — 색 범위(`.store`)와 화면 높이를 잡고, 화면이 바뀔 때의 움직임을 맡는다.
 * 넓은 화면은 창 높이에 딱 맞추고(왼쪽은 서 있고 오른쪽만 스크롤), 폰은 문서가 그대로 스크롤된다.
 * 화면을 옮길 때: 지금 화면의 좌우가 반대 방향으로 나가고(`data-swap`), 새 화면이 같은 길로 들어온다(`data-moved`).
 * 앞 화면이 좌우를 어떻게 썼는지(`data-from`)도 남겨, 왼쪽 칸의 폭이 그 폭에서부터 움직이게 한다.
 */
export default function StoreFrame({ children }: StoreFrameProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [shownPath, setShownPath] = useState(pathname);
  const [fromPath, setFromPath] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 주소가 바뀐 그 그리기에서 앞 화면을 적고 나가는 표시를 거둔다(새 화면이 들어오는 움직임으로 선다)
  if (shownPath !== pathname) {
    setFromPath(shownPath);
    setShownPath(pathname);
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

  return (
    <StoreFrameContext.Provider value={frame}>
      <div
        data-moved={fromPath !== null}
        data-from={fromPath === null ? undefined : splitOf(fromPath)}
        data-swap={isLeaving}
        className="store flex min-h-dvh flex-col font-sans antialiased md:h-dvh md:overflow-hidden"
      >
        {children}
      </div>
    </StoreFrameContext.Provider>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 그 주소의 화면이 좌우를 어떻게 쓰는가 — 룩북 격자는 왼쪽이 좁고(narrow), 스토리는 좌우가 없고(wide), 나머지는 반반(half) */
function splitOf(path: string): "narrow" | "wide" | "half" {
  if (path === "/lookbook") return "narrow";
  if (path === "/story") return "wide";
  return "half";
}
