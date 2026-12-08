/** 스토어 화면 이름 — 화면마다 왼쪽·오른쪽을 다르게 쓴다(`StoreView` 의 `view`) */
export type StoreViewName = "home" | "take" | "story" | "lookbook" | "look" | "event" | "page";

/** 왼쪽 메뉴의 한 칸 */
interface StoreMenuItem {
  /** 메시지 `store.menu.{key}` */
  key: "take" | "story" | "lookbook" | "event";
  href: string;
}

/**
 * 왼쪽 메뉴의 화면들. 시안의 play 는 룩북에 합치고 그 자리에 이벤트 탭을 둔다(오너 12/9).
 * 룩북은 사진이 있을 때만(`store/scenes` 의 `HAS_REFERENCE_PHOTOS`), 이벤트는 메뉴를 열어 둔 동안만(`IS_EVENTS_MENU_VISIBLE`) 보인다.
 */
export const STORE_MENU: readonly StoreMenuItem[] = [
  { key: "take", href: "/take-01" },
  { key: "story", href: "/story" },
  { key: "lookbook", href: "/lookbook" },
  { key: "event", href: "/events" },
];
