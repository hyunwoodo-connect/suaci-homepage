import type { LookTab } from "./outfit";

// 옷장의 그림 글자. 옷장은 React 밖에서 그리므로 SVG 를 글로 둔다

/** 탭 그림(읽는 이름은 옷장 글자의 tabs) */
export const TAB_ICONS: Readonly<Record<LookTab, string>> = {
  suit: icon(
    "M9 3 6 5 4 11l2.500.800V21h4.500v-6h2v6h4.500v-9.200L20 11l-2-6-3-2a3 3 0 0 1-6 0ZM6.500 13h11",
  ),
  top: icon("M8.5 4 4 6.5l1.6 3.9 1.9-.800V20h9V9.600l1.9.800L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0Z"),
  bot: icon("M8 5h8l4 13c-5 2-11 2-16 0L8 5ZM8 9h8M10.5 9 9 19M13.5 9 15 19"),
  shoe: icon("M4 7v10h16v-2.500c0-2-2-2.5-4-3L12 7l-2 2H7L4 7ZM4 14h16"),
  hair: icon("M5 20V11a7 7 0 0 1 14 0v9h-3v-7c-3 0-6-1-7.5-3L8 13v7H5Z"),
  hat: icon("M4 8l4 4 4-7 4 7 4-4-1.5 11h-13L4 8Z"),
  face: icon("M3 10h18M4 10a4 4 0 0 0 8 0M12 10a4 4 0 0 0 8 0"),
  ear: icon("M12 12 5 7v10l7-5ZM12 12l7-5v10l-7-5Z"),
  back: icon(
    "M12 8C9 4 5 4 3 5c0 4 1 6 3 7-.5 3 1 5 3 6 2-1 3-4 3-6V8ZM12 8c3-4 7-4 9-3 0 4-1 6-3 7 .5 3-1 5-3 6-2-1-3-4-3-6",
  ),
  waist: icon(
    "M12 7c5 0 9 2.200 9 5s-4 5-9 5-9-2.200-9-5 4-5 9-5ZM12 10c2.500 0 4.500.900 4.500 2s-2 2-4.500 2-4.500-.900-4.500-2 2-2 4.500-2Z",
  ),
  hand: icon("M7 8h10l2 11H5L7 8ZM9 8V7a3 3 0 0 1 6 0v1"),
  board: icon("M2 9c1 2 2 3 4 3h12c2 0 3-1 4-3M7 16.500h.010M17 16.500h.01"),
  pet: icon(
    "M12 12c-3 0-5 3-5 5s2 2.5 5 2.5 5-.5 5-2.5-2-5-5-5ZM5 11h.010M9 6.500h.010M15 6.500h.010M19 11h.01",
  ),
};

/** 바지를 입는 몸의 아래옷 그림(탭 그림의 아래옷은 치마다) */
export const SHORTS_ICON = icon("M6 5h12l2 13h-6.5L12 11l-1.500 7H4L6 5ZM6 8.500h12");

/** 비운 칸 */
export const NONE_ICON = icon("M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM6 6l12 12");

/** 뒤로 */
export const BACK_ICON = icon("M15 5l-7 7 7 7");

/** 아직 받지 못한 칸 */
export const LOCK_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/></svg>`;

/** 이사할 수 있는 칸(집) */
export const HOUSE_ICON = `<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 12h3v9h5v-6h4v6h5v-9h3L12 3Z" fill="currentColor"/></svg>`;

/** 몸 바꾸기(그림을 못 받았을 때) */
export const BODY_ICON = icon(
  "M8 4.500a2 2 0 1 0 0 .010M16 4.500a2 2 0 1 0 0 .010M8 8v12M16 8v12M5 10h6M13 10h6",
);

/** 되돌리기 */
export const UNDO_ICON = icon("M4 5v5h5M4.500 10a8 8 0 1 1 .5 6");

/** 아무거나(주사위) */
export const DICE_ICON = icon("M5 5h14v14H5V5ZM9 9h.010M15 9h.010M12 12h.010M9 15h.010M15 15h.01");

/* ─── 내부 ─────────────────────────── */

function icon(path: string): string {
  return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}
