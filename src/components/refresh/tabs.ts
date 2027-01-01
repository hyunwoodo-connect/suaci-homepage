import { REFRESH_PATH } from "@/constants/site";

/** refresh 의 탭(차례대로). 첫째가 기본이고 주소에 적지 않는다 */
export const REFRESH_TABS = ["play", "match", "quest", "shop"] as const;

/** 탭 하나의 이름 — 주소의 `?tab=` 에 그대로 적힌다 */
export type RefreshTab = (typeof REFRESH_TABS)[number];

/** 주소에 적힌 값 → 탭. 없거나 모르는 값이면 PLAY */
export function readTab(value: string | null): RefreshTab {
  return REFRESH_TABS.find((tab) => tab === value) ?? "play";
}

/** 지금 주소의 쿼리에서 탭만 바꾼 쿼리(`?` 포함, 남는 것이 없으면 빈 글) */
export function searchWith(tab: RefreshTab, search: string): string {
  const query = new URLSearchParams(search);
  if (tab === "play") query.delete("tab");
  else query.set("tab", tab);
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** 로그인 화면으로 — 마치면 누르던 그 탭으로 돌아온다 */
export function loginHref(tab: RefreshTab) {
  const search = searchWith(tab, "");
  return { pathname: "/login", query: { next: `${REFRESH_PATH}${search}` } } as const;
}
