import { CHECKOUT_PRICING } from "./checkout";

/**
 * 단일 SKU — 라임바질 페이셜 세럼 미스트 · take 01. 화면의 브랜드 표기는 메시지 `store.productName`(2026-12-08 시안 표기).
 * 홈·구매 시트가 참조하는 정적 값. 가격·재고의 권위는 백엔드(seam)이며,
 * id는 운영 상품(관리 API로 2026-11-06 등록, slug `take-01`)의 번호 그대로 — 목업 fixtures 도 같은 번호를 쓴다.
 */
export const PRODUCT = {
  productId: "01M6Q9CRE26QQ23008GC0M9C0N",
  variantId: "01M6Q9CSF159ZC0FD4GMR8WDQB",
  name: "라임바질 페이셜 세럼 미스트 · take-01",
  /** KRW 판매가 — 한 곳(constants/checkout)의 값을 그대로 쓴다 */
  price: CHECKOUT_PRICING.price,
  maxQuantity: 9,
} as const;

/**
 * 제품 사진 — 실제 사이트에 올려도 되는 사진은 이 일곱 장이다(오너가 2026-12-09 에 준 사진. 시안의 생활 사진은 남의 참고용).
 * 순서가 곧 제품 화면의 사진 넘김 순서. 대체 글은 메시지 `store.photos.{key}`.
 * 앞의 다섯 장은 4:5(1725×2156). 흰 바탕의 두 장(frontBack·box)은 2:3(1360×2048)이고 라벨·상자가 잘리면 안 되는 컷이라
 * 칸에 통째로 넣는다(`isWhole`).
 * v7 폴더는 1년 캐시(`customHttp.yml`) — 사진을 바꿀 땐 같은 이름으로 덮지 말고 새 이름·새 폴더로.
 */
export const PRODUCT_PHOTOS = [
  { key: "hero", src: "/image/v7/take-01-hero.webp", isWhole: false },
  { key: "spray", src: "/image/v7/take-01-spray.webp", isWhole: false },
  { key: "withBox", src: "/image/v7/take-01-with-box.webp", isWhole: false },
  { key: "flatlay", src: "/image/v7/take-01-flatlay.webp", isWhole: false },
  { key: "boxes", src: "/image/v7/take-01-boxes.webp", isWhole: false },
  { key: "frontBack", src: "/image/v7/take-01-front-back.webp", isWhole: true },
  { key: "box", src: "/image/v7/take-01-box.webp", isWhole: true },
] as const;

/** 제품 사진 한 장 */
export type ProductPhoto = (typeof PRODUCT_PHOTOS)[number];
