import StoreLegal from "./StoreLegal";

interface StoreViewProps {
  /** 왼쪽 가운데 글(제목·가격·buy). 스토리처럼 없는 화면도 있다 */
  mid?: React.ReactNode;
  /** 오른쪽 칸 — 스토어는 사진, 안쪽 화면은 내용 */
  children: React.ReactNode;
}

/**
 * 한 화면이 틀에 꽂는 두 조각 — 왼쪽 가운데 글과 오른쪽 칸. 워드마크·메뉴·아래 링크는 틀(`StoreFrame`)이 들고 서 있고,
 * 화면을 옮기면 이 두 조각만 나갔다 들어온다. 좌우 배치와 폰의 쌓는 순서는 globals.css 의 `.store-shell` 이 화면 이름에 따라 정한다.
 */
export default function StoreView({ mid, children }: StoreViewProps) {
  return (
    <>
      {mid !== undefined && <div className="store-mid">{mid}</div>}
      {/* 오른쪽 — 넓은 화면에서만 스크롤 칸. 띠가 이 칸의 스크롤 방향을 본다 */}
      <div data-store-scroller="" className="store-right">
        <div className="store-pane">{children}</div>
        <StoreLegal />
      </div>
    </>
  );
}
