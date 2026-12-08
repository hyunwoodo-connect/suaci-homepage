"use client";

import { useState } from "react";

import { usePathname } from "@/i18n/navigation";

interface StoreFrameProps {
  children: React.ReactNode;
}

/**
 * 스토어 화면들의 바깥 틀 — 색 범위(`.store`)와 화면 높이를 잡는다. 넓은 화면은 창 높이에 딱 맞추고(왼쪽은 서 있고 오른쪽만 스크롤),
 * 폰은 문서가 그대로 스크롤된다. 다른 스토어 화면에서 옮겨 왔는지도 여기서 센다 — 옮겨 온 화면만 글·사진이 미끄러져 들어온다.
 */
export default function StoreFrame({ children }: StoreFrameProps) {
  const pathname = usePathname();
  const [firstPath] = useState(pathname);
  const [hasMoved, setHasMoved] = useState(false);
  // 처음 연 화면과 주소가 달라진 순간부터 '옮겨 왔다' — 그 뒤로는 처음 화면에 돌아와도 미끄러져 들어온다
  if (!hasMoved && pathname !== firstPath) setHasMoved(true);

  return (
    <div
      data-moved={hasMoved}
      className="store flex min-h-dvh flex-col font-sans antialiased md:h-dvh md:overflow-hidden"
    >
      {children}
    </div>
  );
}
