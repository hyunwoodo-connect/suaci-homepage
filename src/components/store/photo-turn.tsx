"use client";

import { createContext, useContext, useMemo, useState } from "react";

interface PhotoTurn {
  /** 지금 보이는 사진의 차례(0부터) */
  index: number;
  show: (index: number) => void;
}

const PhotoTurnContext = createContext<PhotoTurn | null>(null);

interface PhotoTurnProviderProps {
  children: React.ReactNode;
}

/**
 * 제품 화면에서 왼쪽의 작은 사진(`Thumbs`)과 오른쪽의 큰 사진(`Reel`)이 같은 차례를 본다 — 둘이 화면의 다른 쪽에 있어 위에서 묶는다.
 */
export function PhotoTurnProvider({ children }: PhotoTurnProviderProps) {
  const [index, setIndex] = useState(0);
  const turn = useMemo(() => ({ index, show: setIndex }), [index]);
  return <PhotoTurnContext.Provider value={turn}>{children}</PhotoTurnContext.Provider>;
}

/** 묶여 있으면 그 차례, 아니면 undefined(혼자 도는 사진 넘김) */
export function usePhotoTurn(): PhotoTurn | undefined {
  return useContext(PhotoTurnContext) ?? undefined;
}
