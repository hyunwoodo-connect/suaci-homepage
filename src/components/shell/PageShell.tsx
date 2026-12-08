import type { ReactNode } from "react";
import PageFooter from "./PageFooter";
import PageHeader from "./PageHeader";

/**
 * 안쪽 화면 공용 셸 — 흰 바탕(주문서·주문·계정·약관·로그인). 스토어 화면은 `components/store` 의 틀을 쓴다.
 * 헤더 + 페이지 타이틀 행(.sec) + 콘텐츠(.page-cell) + 푸터.
 */
interface PageShellProps {
  /** 페이지 타이틀 */
  title: ReactNode;
  /** 타이틀 우측 메타. 불러오는 동안에는 같은 자리에 Skeleton 을 넣어 줄 높이가 튀지 않게 한다 */
  meta?: ReactNode;
  children: ReactNode;
}

export default function PageShell({ title, meta, children }: PageShellProps) {
  return (
    <main className="relative flex min-h-dvh w-full flex-col bg-paper">
      <PageHeader />
      <div className="sec">
        <h1 className="sec__ti m-0">{title}</h1>
        {meta && <div className="sec__me">{meta}</div>}
      </div>
      <div className="page-cell flex-1">{children}</div>
      <PageFooter />
    </main>
  );
}
