import type { ReactNode } from "react";

/** 글자 크기 — 입력 폼(로그인·가입·비밀번호·배송지·시트)은 작게, 주문 화면의 관리·신청은 그 화면 본문과 같게 */
const SIZE = { sm: "text-[13px]", md: "text-[14px]" } as const;

interface ErrorTextProps {
  children: ReactNode;
  size?: keyof typeof SIZE;
  /** 둘레 여백 — 기본은 없음(m-0) */
  className?: string;
}

/** 무엇이 안 됐는지 알리는 한 줄 — 나타나면 화면 읽기가 바로 읽는다(role="alert"). 색은 두 색 밖의 하나인 alert */
export default function ErrorText({ children, size = "sm", className = "m-0" }: ErrorTextProps) {
  return (
    <p role="alert" className={`${className} ${SIZE[size]} text-alert`}>
      {children}
    </p>
  );
}
