import type { ReactNode } from "react";

import StoreView from "@/components/store/StoreView";

interface PayResultProps {
  /** 무슨 일이 있었고 무엇을 하면 되는지 한두 문장 */
  message: string;
  /** 다음 행동(주 버튼 하나, 필요하면 그 아래 작은 링크) */
  children?: ReactNode;
}

/**
 * 결제창에서 돌아온 자리(확인 중·멈춤·거절·잠깐 막힘) — 로고만 있는 헤더(나갈 길), 가운데 한 문장 + 엄지 자리 버튼 하나.
 * 결제 흐름 한가운데라 푸터·큰 제목은 두지 않는다.
 */
export default function PayResult({ message, children }: PayResultProps) {
  const status = (
    <p
      role="status"
      className="m-0 max-w-[440px] text-[clamp(22px,2.6vw,34px)] font-medium leading-[1.25] tracking-[-0.02em]"
    >
      {message}
    </p>
  );
  return (
    // 이 화면에서는 틀이 워드마크만 보인다(`StoreNav` — 언어 링크는 경로만 들고 가 결제 결과 주소의 쿼리를 잃는다)
    <StoreView mid={status}>
      <div className="flex min-h-[40vh] flex-col items-stretch justify-center px-[20px] py-[32px] font-normal md:min-h-[calc(100dvh-var(--store-bar))] md:px-[32px]">
        {children && (
          <div className="mx-auto flex w-full max-w-[400px] flex-col items-stretch gap-[8px]">
            {children}
          </div>
        )}
      </div>
    </StoreView>
  );
}
