import { REFRESH_PATH } from "./site";

/** 스토어 화면 이름 — 화면마다 왼쪽·오른쪽을 다르게 쓴다(`StoreView` 의 `view`) */
export type StoreViewName = "home" | "take" | "story" | "lookbook" | "look" | "refresh" | "page";

/** 왼쪽 메뉴의 한 칸 */
interface StoreMenuItem {
  /** 메시지 `store.menu.{key}` */
  key: "take" | "story" | "lookbook" | "refresh";
  href: string;
}

/**
 * 왼쪽 메뉴의 화면들. 시안의 play 는 룩북에 합치고 그 자리에 refresh(내 아바타와 게임들)를 둔다.
 * 룩북은 사진이 있을 때만(`store/scenes` 의 `HAS_REFERENCE_PHOTOS`), refresh 는 메뉴를 열어 둔 동안만(`IS_REFRESH_MENU_VISIBLE`) 보인다.
 */
export const STORE_MENU: readonly StoreMenuItem[] = [
  { key: "take", href: "/take-01" },
  { key: "story", href: "/story" },
  { key: "lookbook", href: "/lookbook" },
  { key: "refresh", href: REFRESH_PATH },
];
