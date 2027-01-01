import type { ReactNode } from "react";

import type { Locale } from "@/i18n/routing";
import type { EventDetail } from "@/types";

/** 입구·하위 화면이 받는 요청 정보. */
interface RouteContext {
  /** 손님의 언어 */
  locale: Locale;
  /** 요청 UA. PC·인앱·카메라 안내를 서버에서 고른다(깜빡임 없이) */
  userAgent: string;
  /** 입구의 절대 주소(쓸 수 있는 미리보기 토큰 포함). PC QR·밖의 브라우저로 넘길 때 쓴다 */
  url: string;
}

/** 놀이 모듈의 입구 화면이 받는 값 — 요청 정보와 이벤트 레코드 */
export interface EntranceProps extends RouteContext {
  event: EventDetail;
  /** 친구가 보낸 도전장의 코드(주소의 vs — 모양을 본 값). 게임 틀만 쓴다 */
  challengeCode?: string;
}

/** 놀이 모듈. 이벤트 페이지(`/refresh/{slug}`)와 그 아래 화면을 그린다. */
export interface ActivityModule {
  id: string;
  /** 이벤트 목록 카드의 섬네일(정사각, public 경로). 없으면 스튜디오 그레이 칸에 이름만 */
  thumbnail?: string;
  Entrance: (props: EntranceProps) => ReactNode;
  /** `/refresh/{slug}/{...rest}` 화면. 모르는 경로면 null(→ 404) */
  route(rest: string[], event: EventDetail, ctx: RouteContext): ReactNode | null;
}
