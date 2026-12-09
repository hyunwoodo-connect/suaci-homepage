import Image from "next/image";

import type { StorePhoto } from "./scenes";

/** 제품 사진을 낼 때의 압축 품질 — 기본(75)은 병의 색 번짐과 물방울이 뭉개진다. `next.config.ts` 의 `images.qualities` 에 있는 값 */
const PHOTO_QUALITY = 92;

interface PhotoProps {
  photo: StorePhoto;
  /** 브라우저에 알려 주는 사진 폭 */
  sizes: string;
  /** 첫 화면에 바로 보이는 사진 */
  isPriority?: boolean;
  /** 화면 밖에서 기다리는 사진도 미리 받는다(사진 넘김 — 올라오는 동안 비어 보이지 않게) */
  isEager?: boolean;
  /** true 면 칸을 가득 채운다(부모가 크기를 정한다). false 면 사진 제 비율대로 폭에 맞춘다 */
  isFill?: boolean;
  className?: string;
}

/**
 * 스토어의 사진 한 장 — 참고용 사진이면 시안처럼 'reference · replace before launch' 딱지를 붙인다.
 * 부모는 `relative` 여야 한다(딱지와 가득 채우는 사진이 그 칸을 기준으로 선다).
 */
export default function Photo({
  photo,
  sizes,
  isPriority = false,
  isEager = false,
  isFill = true,
  className,
}: PhotoProps) {
  const loading = isEager && !isPriority ? "eager" : undefined;
  // 흰 바탕 제품 컷은 통째로(남는 자리는 같은 흰색), 나머지는 칸을 가득 채운다
  const fit = photo.isWhole ? "bg-white object-contain" : "object-cover";
  const photoClass = className ?? fit;
  return (
    <>
      {isFill ? (
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes={sizes}
          priority={isPriority}
          loading={loading}
          unoptimized={photo.isReference}
          quality={PHOTO_QUALITY}
          className={photoClass}
        />
      ) : (
        // 제 비율대로 — 크기를 모르는 참고용 사진이라 폭만 정하고 높이는 사진을 따른다
        // eslint-disable-next-line @next/next/no-img-element -- 크기를 모르는 사진을 제 비율로 세운다
        <img src={photo.src} alt={photo.alt} className={photoClass} />
      )}
      {photo.isReference && (
        <span className="absolute bottom-[12px] left-[12px] bg-white px-[9px] py-[5px] text-[10px] font-semibold uppercase leading-[1.4] tracking-[0.06em] text-[#111111]">
          reference · replace before launch
        </span>
      )}
    </>
  );
}
