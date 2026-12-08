import PointerDot from "@/components/store/PointerDot";
import StoreFrame from "@/components/store/StoreFrame";
import Ticker from "@/components/store/Ticker";

/**
 * 스토어 화면들(홈·제품·스토리·놀이)의 공통 틀 — 맨 위 흐르는 띠와 색 범위, 사진 위 포인터 점.
 * 띠는 화면을 옮겨도 끊기지 않게 여기 둔다. 화면마다의 좌우 배치는 `StoreView` 가 한다.
 * 주문서·주문 내역·계정·약관 같은 안쪽 화면은 이 묶음 밖이다(흰 바탕의 `PageShell`).
 */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreFrame>
      <Ticker />
      {children}
      <PointerDot />
    </StoreFrame>
  );
}
