"use client";

import { Link } from "@/i18n/navigation";

import { useStoreFrame } from "./store-frame";

interface StoreLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  /** 눌렀을 때 먼저 할 일(폰 메뉴 닫기 등) */
  onNavigate?: () => void;
  "aria-label"?: string;
  "aria-current"?: "page";
  style?: React.CSSProperties;
  /** 사진 위 포인터 점의 크기 */
  "data-dot"?: string;
}

/**
 * 스토어 화면 사이의 링크 — 누르면 지금 화면의 좌우가 반대 방향으로 나간 뒤 그 주소로 간다(`StoreFrame`).
 * 새 탭으로 열기(⌘·Ctrl·가운데 버튼)와 틀 밖에서는 보통 링크다.
 */
export default function StoreLink({ href, children, onNavigate, ...rest }: StoreLinkProps) {
  const frame = useStoreFrame();

  function leave(e: React.MouseEvent<HTMLAnchorElement>) {
    onNavigate?.();
    const isPlainClick = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (!frame || !isPlainClick) return;
    e.preventDefault();
    frame.leaveTo(href);
  }

  return (
    // 다음 화면을 통째로 미리 받아 둔다 — 나가는 움직임이 끝나면 기다림 없이 새 화면이 들어온다
    <Link href={href} prefetch onClick={leave} {...rest}>
      {children}
    </Link>
  );
}
