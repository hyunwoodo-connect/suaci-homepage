import type { StoreViewName } from "@/constants/store";

import StoreFoot from "./StoreFoot";
import StoreLegal from "./StoreLegal";
import StoreNav from "./StoreNav";

interface StoreViewProps {
  /** 어느 화면인가 — 화면마다 좌우를 다르게 쓴다(룩북은 왼쪽이 좁고, 스토리는 좌우를 없앤다) */
  view: StoreViewName;
  /** 왼쪽 가운데 글(제목·가격·buy). 스토리처럼 없는 화면도 있다 */
  mid?: React.ReactNode;
  /** true 면 왼쪽 위에 워드마크만(언어·계정·메뉴 없이) — 주소 쿼리가 중요한 화면 */
  isBare?: boolean;
  /** 오른쪽 칸 — 스토어는 사진, 안쪽 화면은 내용 */
  children: React.ReactNode;
}

/**
 * 스토어 한 화면 — 왼쪽(워드마크·메뉴·가운데 글·아래 링크)과 오른쪽(사진). 넓은 화면은 왼쪽이 서 있고 오른쪽만 스크롤한다.
 * 폰은 한 줄로 쌓는다: 위 줄 → 글 → 사진 → 아래 링크 → 법적 표시(홈만 사진이 글보다 먼저 — 시안). 좌우 묶음을 풀어(`contents`) 순서만 바꾼다.
 */
export default function StoreView({ view, mid, isBare = false, children }: StoreViewProps) {
  return (
    <div
      data-view={view}
      className="group/shell relative flex min-h-0 flex-1 flex-col md:flex-row md:data-[view=story]:flex-col"
    >
      <div className="store-left contents md:flex md:w-1/2 md:flex-none md:flex-col md:group-data-[view=lookbook]/shell:w-[max(24%,230px)] md:overflow-hidden md:border-r md:border-ink md:pb-[20px] md:pl-[20px] md:pr-[24px] md:pt-[16px] md:group-data-[view=story]/shell:w-full md:group-data-[view=story]/shell:border-b md:group-data-[view=story]/shell:border-r-0 md:group-data-[view=take]/shell:overflow-y-auto">
        <StoreNav isBare={isBare} />
        {mid !== undefined && (
          <div className="store-mid order-2 min-h-0 px-[20px] pb-[24px] pt-[22px] group-data-[view=home]/shell:order-3 group-data-[view=home]/shell:border-t group-data-[view=home]/shell:border-ink group-data-[view=home]/shell:pb-[16px] group-data-[view=home]/shell:pt-[14px] md:mt-auto md:border-t-0! md:px-0 md:pb-[36px] md:pt-0 md:group-data-[view=take]/shell:shrink-0 md:group-data-[view=take]/shell:pt-[40px]">
            {mid}
          </div>
        )}
        {/* 가운데 글이 없는 화면(스토리) — 메뉴와 아래 링크 사이를 띄운다 */}
        {mid === undefined && <div className="hidden md:block md:h-[22px] md:flex-none" />}
        <StoreFoot />
      </div>
      {/* 오른쪽 — 넓은 화면에서만 스크롤 칸. 띠가 이 칸의 스크롤 방향을 본다 */}
      <div
        data-store-scroller=""
        className="contents md:block md:min-h-0 md:min-w-0 md:flex-1 md:overflow-y-auto md:overflow-x-hidden md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden"
      >
        <div className="store-pane order-3 group-data-[view=home]/shell:relative group-data-[view=home]/shell:order-2 group-data-[view=home]/shell:min-h-[92vw] group-data-[view=home]/shell:flex-1 md:min-h-full md:group-data-[view=home]/shell:min-h-full">
          {children}
        </div>
        <StoreLegal />
      </div>
    </div>
  );
}
