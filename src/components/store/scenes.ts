import { PRODUCT_PHOTOS, type ProductPhoto } from "@/constants/product";

/**
 * 화면마다 거는 사진 — 시안의 자리 그대로.
 * 시안의 생활 사진은 남의 참고용이라 저장소(공개)에 두지 않는다. 미리 보기에서만 따로 올려 둔 주소
 * (`NEXT_PUBLIC_REFERENCE_PHOTO_BASE`)에서 불러와 시안과 같게 보여 주고, 사진에 'reference · replace before launch' 딱지를 붙인다.
 * 그 값이 없는 운영에서는 참고용 사진이 나가지 않는다 — 제품 사진으로 채우고 룩북은 닫는다. 진짜 사진이 오면 이 파일의 목록만 바꾼다.
 */

/** 화면에 거는 사진 한 장 */
export interface StorePhoto {
  src: string;
  /** 대체 글 — 참고용 사진은 곧 바뀔 자리라 비운다 */
  alt: string;
  /** 남의 참고용 사진인가(딱지를 붙이고, 그림 최적화 서버를 거치지 않는다) */
  isReference: boolean;
}

/** 룩북의 한 컷 */
export interface LookbookTake {
  /** 주소에 쓰는 두 자리 번호("01"~) */
  no: string;
  /** 컷 이름과 한 줄 문구 — 메시지 `store.lookbook.takes.{key}.name|line` */
  key: (typeof TAKE_PHOTOS)[number][1];
  photo: StorePhoto;
}

const REFERENCE_BASE = process.env.NEXT_PUBLIC_REFERENCE_PHOTO_BASE ?? "";

/** 참고용 사진을 불러올 곳이 있는가(미리 보기). 없으면 룩북은 없는 화면이다 */
export const HAS_REFERENCE_PHOTOS = REFERENCE_BASE !== "";

// 시안의 룩북 순서 — 사진 이름과 컷 이름이 짝이다
const TAKE_PHOTOS = [
  ["zest", "read"],
  ["pop", "play"],
  ["lake", "reset"],
  ["knit", "mini"],
  ["lounge", "nap"],
  ["hair", "turn"],
  ["stairs", "rinse"],
  ["water", "hide"],
  ["fruit", "snack"],
  ["net", "mist"],
  ["walk", "spin"],
  ["limes", "pick"],
] as const;

/** 컷 화면에서 그 컷부터 몇 칸 뒤의 사진들을 가로로 잇는가(시안) */
const LOOK_OFFSETS = [0, 2, 4, 5, 7];

type AltOf = (key: ProductPhoto["key"]) => string;

/** 홈의 사진 넘김 */
export function homePhotos(altOf: AltOf): StorePhoto[] {
  if (HAS_REFERENCE_PHOTOS) return ["lake", "lounge", "pop"].map(referencePhoto);
  return productPhotos(altOf, ["hero", "spray", "stack"]);
}

/** 스토리의 세 줄 옆 사진 */
export function storyPhotos(altOf: AltOf): StorePhoto[] {
  if (HAS_REFERENCE_PHOTOS) return ["lounge", "stairs", "knit"].map(referencePhoto);
  return productPhotos(altOf, ["spray", "duo", "stack"]);
}

/** 놀이 화면에 쌓는 사진 */
export function playPhotos(altOf: AltOf): StorePhoto[] {
  if (HAS_REFERENCE_PHOTOS) return ["hair", "walk"].map(referencePhoto);
  return productPhotos(altOf, ["stack"]);
}

/** 인트로의 배경 사진 */
export function introPhoto(): StorePhoto {
  if (HAS_REFERENCE_PHOTOS) return referencePhoto("desk");
  return { src: PRODUCT_PHOTOS[0].src, alt: "", isReference: false };
}

/** 제품 사진 — `keys` 를 주면 그 사진들만 그 순서로 */
export function productPhotos(altOf: AltOf, keys?: readonly ProductPhoto["key"][]): StorePhoto[] {
  const picked = keys
    ? keys.map((key) => PRODUCT_PHOTOS.find((photo) => photo.key === key)).filter(isPhoto)
    : PRODUCT_PHOTOS;
  return picked.map((photo) => ({ src: photo.src, alt: altOf(photo.key), isReference: false }));
}

/** 룩북의 컷들(순서대로). 참고용 사진을 불러올 곳이 없으면 비어 있다 */
export function lookbookTakes(): LookbookTake[] {
  if (!HAS_REFERENCE_PHOTOS) return [];
  return TAKE_PHOTOS.map(([photo, key], i) => {
    const order = i + 1;
    const no = String(order).padStart(2, "0");
    return { no, key, photo: referencePhoto(photo) };
  });
}

/** 컷 화면의 가로 사진들 — 그 컷의 사진부터 정해 둔 칸만큼 뒤의 사진들 */
export function lookPhotos(takes: readonly LookbookTake[], index: number): StorePhoto[] {
  return LOOK_OFFSETS.map((offset) => takes[(index + offset) % takes.length])
    .filter((take) => take !== undefined)
    .map((take) => take.photo);
}

/* ─── 내부 ─────────────────────────── */

function referencePhoto(name: string): StorePhoto {
  return { src: `${REFERENCE_BASE}/${name}.webp`, alt: "", isReference: true };
}

function isPhoto(photo: ProductPhoto | undefined): photo is ProductPhoto {
  return photo !== undefined;
}
