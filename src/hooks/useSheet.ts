"use client";

import { useEffect, useRef } from "react";

import { useBodyScrollLock } from "./useBodyScrollLock";
import { useCloseOnBack } from "./useCloseOnBack";
import { useFocusTrap } from "./useFocusTrap";

/**
 * 시트(아래에서 올라오는 창)의 공통 — 뒤 화면 스크롤 잠금, 폰의 뒤로가기·Esc 로 닫기, 열리면 시트로 초점이 가고
 * Tab 은 시트 안에서만 돌며 닫히면 연 버튼으로 돌아간다(UX 리뷰 H1).
 * 돌려주는 `close` 는 X·바깥 누르기에 걸고, `panelRef` 는 role="dialog" 칸에 건다.
 * onClose 가 닫기를 거절하면(보내는 중) 시트는 열린 채 남는다 — 뒤로가기 칸도 다시 쌓인다(`useCloseOnBack`).
 */
export function useSheet(onClose: () => void) {
  useBodyScrollLock(true);
  const close = useCloseOnBack(true, onClose);
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  return { close, panelRef };
}
