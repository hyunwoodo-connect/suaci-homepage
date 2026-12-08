import { PRODUCT_PHOTOS, type ProductPhoto } from "@/constants/product";

import type { ReelPhoto } from "./Reel";

/** 제품 사진에 그 언어의 대체 글을 붙인다(`t` 는 `store.photos` 의 번역 함수). `keys` 를 주면 그 사진들만 그 순서로 */
export function reelPhotos(
  t: (key: ProductPhoto["key"]) => string,
  keys?: readonly ProductPhoto["key"][],
): ReelPhoto[] {
  const picked = keys
    ? keys.map((key) => PRODUCT_PHOTOS.find((photo) => photo.key === key)).filter(isPhoto)
    : PRODUCT_PHOTOS;
  return picked.map((photo) => ({ src: photo.src, alt: t(photo.key) }));
}

/* ─── 내부 ─────────────────────────── */

function isPhoto(photo: ProductPhoto | undefined): photo is ProductPhoto {
  return photo !== undefined;
}
