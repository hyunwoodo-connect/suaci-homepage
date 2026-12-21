import { CHECKOUT_PRICING } from "./checkout";

/**
 * 단일 SKU — 테이크 01 페이셜 릴리프 세럼 미스트. 이름·향·용량 표기는 서랍 'take 01 확정본 (12.14)'의 표시 문구 그대로:
 * 영문 `take 01` / `facial relief serum mist`, 향은 따로 `lime & basil`(이름에 붙이지 않는다), 용량은 중량 100 g / 3.52 oz. 화면 표기는 메시지 `store.productName`·`store.scent`·`store.product.name`.
 * 홈·구매 시트가 참조하는 정적 값. 가격·재고의 권위는 백엔드(seam)이며,
 * id는 운영 상품(관리 API로 2026-11-06 등록, slug `take-01`)의 번호 그대로 — 목업 fixtures 도 같은 번호를 쓴다.
 */
export const PRODUCT = {
  productId: "01M6Q9CRE26QQ23008GC0M9C0N",
  variantId: "01M6Q9CSF159ZC0FD4GMR8WDQB",
  /** 결제창·카드 명세에 찍히는 주문 이름의 앞부분 */
  name: "테이크 01 페이셜 릴리프 세럼 미스트",
  /** KRW 판매가 — 한 곳(constants/checkout)의 값을 그대로 쓴다 */
  price: CHECKOUT_PRICING.price,
  maxQuantity: 9,
} as const;

/**
 * 제품 사진 — 우리 사진은 이 일곱 장이다(오너가 2026-12-09 에 준 에셋 묶음 `suaci_take01_에셋_전체/1_이미지`. 시안의 생활 사진은 남의 참고용).
 * 순서가 곧 제품 화면의 사진 넘김 순서. 대체 글은 메시지 `store.photos.{key}`.
 * 앞의 다섯 장은 4:5(1792×2240). 흰 바탕의 두 장(frontBack·box)은 2:3(1360×2048)이고 라벨·상자가 잘리면 안 되는 컷이라
 * 칸에 통째로 넣는다(`isWhole`).
 * 파일은 에셋 묶음의 원본에서 한 번만 만든다 — PNG 는 JPEG 품질 95·색 줄임 없음(4:4:4), JPEG 원본은 그대로 복사
 * (여러 번 압축하면 병의 색 번짐이 얼룩진다. 채팅에 붙여 받은 사본은 줄고 다시 압축된 것이라 쓰지 않는다). 화면에 낼 때의 압축도 약하게(`Photo` 의 quality).
 * 용기 라벨은 확정본(12.14) 전의 판이다(이름에 relief 가 없고 100 ml) — 실물 사진이 오면 모두 바꾼다.
 * v8 폴더는 1년 캐시(`customHttp.yml`) — 사진을 바꿀 땐 같은 이름으로 덮지 말고 새 이름·새 폴더로.
 */
export const PRODUCT_PHOTOS = [
  { key: "hero", src: "/image/v8/take-01-hero.jpg", isWhole: false },
  { key: "spray", src: "/image/v8/take-01-spray.jpg", isWhole: false },
  { key: "withBox", src: "/image/v8/take-01-with-box.jpg", isWhole: false },
  { key: "flatlay", src: "/image/v8/take-01-flatlay.jpg", isWhole: false },
  { key: "boxes", src: "/image/v8/take-01-boxes.jpg", isWhole: false },
  { key: "frontBack", src: "/image/v8/take-01-front-back.jpg", isWhole: true },
  { key: "box", src: "/image/v8/take-01-box.jpg", isWhole: true },
] as const;

/** 제품 사진 한 장 */
export type ProductPhoto = (typeof PRODUCT_PHOTOS)[number];
