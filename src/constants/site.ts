/** 사이트 이름·주소·기본 제목과 설명 — 메타데이터와 매니페스트가 읽는다 */
export const SITE = {
  name: "suaci",
  wordmark: "suaci",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://suaci.com",
  title: "suaci — take suaci",
  description:
    "take 01 facial relief serum mist. for when you need a short break — a serum mist that adds moisture to your skin, with the fresh scent of lime and basil.",
  copyright: "© 2026 suaci",
} as const;

/**
 * 메뉴의 '이벤트' 탭을 보이는가(오너 12/9: 이벤트 탭을 둔다). false 로 바꾸면 탭만 숨기고 `/events` 목록·이벤트 페이지 주소는 그대로 열린다.
 * 목록은 서버가 공개한 이벤트만 보인다 — take four 를 여닫는 것은 suaci-api 템플릿 파라미터 `TakeFourWall` 이다.
 */
export const IS_EVENTS_MENU_VISIBLE: boolean = true;

/** 이벤트 페이지가 서는 운영 주소의 호스트. QR 옆 안내·스토리 주소·밖으로 넘기는 링크의 기준 */
export const SITE_HOST = "takesuaci.com";

/**
 * 사이버몰 운영자 표시(전자상거래법 제10조·제13조). 상호·대표·등록번호·주소는 사업자등록증(서랍 운영/서류) 글자 그대로,
 * 나머지 번호·연락처는 서랍 "사업자 정보 (사이트 표시용)". 바뀌면 여기 한 곳과 약관의 '사업자 정보' 판을 같이 고친다
 */
export const BUSINESS = {
  name: "수아시",
  representatives: "진시우, 도현우",
  registrationNo: "315-15-68551",
  mailOrderNo: "제2026-대전유성-0535호",
  cosmeticsNo: "제53463호",
  /** 사업장 소재지 — 정정 발급된 사업자등록증(2026-12-22, 서대전세무서) 글자 그대로. 약관의 '사업자 정보' 판과 suaci-api 기본 회수 주소도 같은 글자다 */
  address: "대전광역시 서구 계백로 1159, 5층 47호(도안동)",
  /** 고객센터 대표번호(2026-12-04 개통, 오너 12/7) */
  phone: "0505-007-3757",
  email: "hello@takesuaci.com",
  privacyOfficer: "도현우",
  /** 공정위 사업자정보 공개 페이지(시행규칙 제7조 — 사이버몰 초기 화면에서 연결) */
  verifyUrl: "https://www.ftc.go.kr/bizCommPop.do?wrkr_no=3151568551",
} as const;

/**
 * 사이트의 두 색(바탕·글씨)과 에러 글자색 — CSS 변수(`globals.css` :root 의 --paper·--ink·--alert)를 읽을 수 없는 곳에서 쓰는 같은 값:
 * 브라우저 테마색, 앱 매니페스트, 루트 404, 잠금 화면. 색을 바꿀 땐 `globals.css` 와 여기를 같이 고친다.
 */
export const BRAND_COLORS = { paper: "#d2f074", ink: "#0b5c35", alert: "#a51d12" } as const;
