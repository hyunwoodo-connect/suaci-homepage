"use client";

import { createContext, useContext } from "react";

/** 스토어 틀이 화면들에 내어 주는 것 */
export interface StoreFrameValue {
  /** 지금 화면을 내보낸 뒤(왼쪽 글은 위로, 오른쪽 사진은 아래로) 그 주소로 간다 */
  leaveTo: (href: string) => void;
}

/** 틀 밖에서 쓰이면 null — 그때 링크는 보통 링크처럼 바로 간다 */
export const StoreFrameContext = createContext<StoreFrameValue | null>(null);

/** 스토어 틀(없으면 undefined) */
export function useStoreFrame(): StoreFrameValue | undefined {
  return useContext(StoreFrameContext) ?? undefined;
}
