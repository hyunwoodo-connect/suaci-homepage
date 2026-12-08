/** 스토어 화면 이름 — 화면마다 왼쪽·오른쪽을 다르게 쓴다(`StoreView` 의 `view`) */
export type StoreViewName = "home" | "take" | "story" | "lookbook" | "look" | "play" | "page";

/** 왼쪽 메뉴의 한 칸 */
export interface StoreMenuItem {
  /** 메시지 `store.menu.{key}` */
  key: "take" | "story" | "lookbook" | "play";
  href: string;
}

/** 왼쪽 메뉴의 화면들(시안 순서). 룩북은 사진이 있을 때만 보인다(`store/scenes` 의 `HAS_REFERENCE_PHOTOS`) */
export const STORE_MENU: readonly StoreMenuItem[] = [
  { key: "take", href: "/take-01" },
  { key: "story", href: "/story" },
  { key: "lookbook", href: "/lookbook" },
  { key: "play", href: "/play" },
];
