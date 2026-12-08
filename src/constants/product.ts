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
 * 제품 사진 — 실제 사이트에 올려도 되는 사진은 이 다섯 장뿐이다(오너 2026-12-08: 시안의 나머지 사진은 남의 참고용).
 * 순서가 곧 제품 화면의 사진 넘김 순서. 대체 글은 메시지 `store.photos.{key}`. 4:5 (1120×1400).
 * v6 폴더는 1년 캐시 — 사진을 바꿀 땐 같은 이름으로 덮지 말고 새 이름으로.
 */
export const PRODUCT_PHOTOS = [
  { key: "hero", src: "/image/v6/take-01-hero.webp" },
  { key: "spray", src: "/image/v6/take-01-spray.webp" },
  { key: "box", src: "/image/v6/take-01-box.webp" },
  { key: "duo", src: "/image/v6/take-01-duo.webp" },
  { key: "stack", src: "/image/v6/take-01-stack.webp" },
] as const;

/** 제품 사진 한 장 */
export type ProductPhoto = (typeof PRODUCT_PHOTOS)[number];
