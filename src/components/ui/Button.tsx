import type { ButtonHTMLAttributes, Ref } from "react";

/**
 * 공용 버튼 — 시안의 buy 버튼과 같은 각진 사각형. 채움과 선의 세기로 역할을 가른다(상태를 알리는 Badge 는 작은 사각형).
 *
 * 한 화면에 primary 는 하나만 둔다. 나머지는 한 단계씩 조용하게.
 *  - "primary"   그 화면의 목적(구매하기·결제하기·저장). 잉크 채움 + 흰 글자
 *  - "secondary" 곁가지 행동(주문 상세 보기·배송지 변경·다시 시도). 흰 바탕 + 회색 선
 *  - "text"      글자 링크 모양(뒤로·더 보기·닫기). 테두리 없이, 누르는 자리는 그래도 44px
 *  - "danger"    되돌리기 어려운 행동(주문 취소·환불 요청·탈퇴). 빨간 글자 + 옅은 빨간 선.
 *                누르면 바로 실행하지 않고 반드시 한 번 더 묻는 단계(확인 버튼·사유 폼)를 거친다
 * size: "md" 화면의 주 행동(52px, 엄지 자리), "sm" 카드 안의 작은 행동(44px)
 *
 * 색은 화면 범위의 토큰을 따른다 — 짙은 초록 위에서 primary 는 라임 채움에 짙은 글자가 된다(`bg-ink text-paper`).
 */
export type ButtonVariant = "primary" | "secondary" | "text" | "danger";
/** 버튼 크기 — 높이 `md` 52px, `sm` 44px */
export type ButtonSize = "md" | "sm";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 초점을 돌려줄 때 쓴다 */
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BASE =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-[8px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40";

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "h-[52px] px-[24px] text-[15px]",
  sm: "h-[44px] px-[16px] text-[14px]",
};

// 글자 버튼은 알약이 아니라 글줄에 맞춘다 — 좌우 여백 없이 본문 왼쪽 선에 서고, 높이만 44px
const TEXT_SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-[44px] rounded-[2px] text-[15px]",
  sm: "min-h-[44px] rounded-[2px] text-[14px]",
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-soft",
  secondary: "border border-edge bg-paper text-ink hover:border-ink",
  text: "text-grey underline-offset-[4px] hover:text-ink hover:underline",
  danger: "border border-alert/35 bg-paper text-alert hover:border-alert hover:bg-alert/[0.04]",
};

/** 버튼 모양 클래스 — 링크를 버튼처럼 보여야 할 때(ButtonLink)도 같은 모양을 쓴다 */
export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  const sizeClasses = variant === "text" ? TEXT_SIZE_CLASSES[size] : SIZE_CLASSES[size];
  return `${BASE} ${sizeClasses} ${VARIANT_CLASSES[variant]}`;
}

export default function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={`${buttonClasses(variant, size)} ${className}`} {...rest} />
  );
}
