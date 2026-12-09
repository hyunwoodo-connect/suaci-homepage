import type { ReactNode } from "react";

import StoreView from "@/components/store/StoreView";

/**
 * 안쪽 화면(주문·배송 조회, 주문서, 계정, 로그인, 약관…) 공용 셸 — 스토어와 같은 반반 틀을 쓴다:
 * 왼쪽에 워드마크·메뉴·큰 제목, 오른쪽에 내용(넓은 화면은 오른쪽만 스크롤). 폰은 제목 아래로 내용이 이어진다.
 */
interface PageShellProps {
  /** 페이지 타이틀 */
  title: ReactNode;
  /** 타이틀 아래 메타. 불러오는 동안에는 같은 자리에 Skeleton 을 넣어 줄 높이가 튀지 않게 한다 */
  meta?: ReactNode;
  children: ReactNode;
}

export default function PageShell({ title, meta, children }: PageShellProps) {
  const mid = (
    <>
      <h1 className="m-0 text-[clamp(34px,4.4vw,64px)] font-medium lowercase leading-[1] tracking-[-0.04em] [text-wrap:balance] [word-break:keep-all]">
        {title}
      </h1>
      {meta && <div className="mt-[12px] text-[15px] font-normal empty:hidden">{meta}</div>}
    </>
  );
  return (
    <StoreView mid={mid}>
      <div className="px-[20px] pb-[72px] pt-[8px] font-normal md:px-[32px] md:pb-[96px] md:pt-[32px]">
        {children}
      </div>
    </StoreView>
  );
}
