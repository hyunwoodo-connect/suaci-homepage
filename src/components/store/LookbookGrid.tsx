import { useTranslations } from "next-intl";

import type { LookbookTake } from "./scenes";
import StoreLink from "./StoreLink";

interface LookbookGridProps {
  takes: readonly LookbookTake[];
}

/**
 * 룩북 격자 — 컷마다 사진 한 장, 누르면 그 컷 화면으로. 다섯 번째마다 큰 칸(가로·세로 두 칸)이 섞이고,
 * 사진들이 차례로 솟아오른다. 넓은 화면은 세 줄, 폰은 두 줄.
 */
export default function LookbookGrid({ takes }: LookbookGridProps) {
  const t = useTranslations("store.lookbook");
  return (
    <div className="grid grid-flow-dense grid-cols-2 md:grid-cols-3">
      {takes.map((take, i) => {
        const name = t(`takes.${take.key}.name`);
        return (
          <StoreLink
            key={take.no}
            href={`/lookbook/${take.no}`}
            aria-label={t("tileLabel", { no: take.no, name })}
            data-dot="big"
            style={{ "--i": i } as React.CSSProperties}
            className="store-tile relative block aspect-[20/27] overflow-hidden [&:nth-child(5n+1)]:col-span-2 [&:nth-child(5n+1)]:row-span-2 md:[&:nth-child(10n+6)]:col-span-2 md:[&:nth-child(10n+6)]:col-start-2"
          >
            {/* 크기를 모르는 참고용 사진을 칸에 채운다 */}
            {/* eslint-disable-next-line @next/next/no-img-element -- 미리 보기의 참고용 사진(그림 최적화 서버를 거치지 않는다) */}
            <img
              src={take.photo.src}
              alt={take.photo.alt}
              loading="lazy"
              className="size-full object-cover"
            />
          </StoreLink>
        );
      })}
    </div>
  );
}
