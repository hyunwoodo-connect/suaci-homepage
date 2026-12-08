/** 스토어 화면 이름 — 화면마다 왼쪽·오른쪽을 다르게 쓴다(`StoreView` 의 `view`) */
export type StoreViewName = "home" | "take" | "story" | "play";

interface StoreMenuItem {
  /** 메시지 `store.menu.{key}` */
  key: "take" | "story" | "play";
  href: string;
}

/**
 * 왼쪽 메뉴의 화면들(순서대로). 시안의 룩북은 아직 없다 — 사진이 전부 남의 참고용이고 문구도 미정이라(오너 2026-12-08),
 * 사진과 문구가 오면 화면을 만들고 여기에 넣는다.
 */
export const STORE_MENU: readonly StoreMenuItem[] = [
  { key: "take", href: "/take-01" },
  { key: "story", href: "/story" },
  { key: "play", href: "/play" },
];
