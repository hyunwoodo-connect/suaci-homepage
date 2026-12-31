/** refresh 화면의 그림 글자 — 말 대신 쓴다. 이름은 쓰는 쪽이 aria-label 이나 sr-only 로 붙인다 */
const PATHS = {
  /** 꾸미기(옷) */
  wear: "M8.5 4 4 6.5l1.6 3.9 1.9-.8V20h9V9.6l1.9.8L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0Z",
  /** 이름 바꾸기 */
  edit: "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19 4 20ZM13.5 7l3.5 3.5",
  /** 받음 */
  check: "M5 12.5l4.5 4.5L19 7.5",
  /** 보내기 */
  share: "M12 15V3.500M7.500 8 12 3.500 16.500 8M5 13v7h14v-7",
  /** 사진 찍기 */
  camera:
    "M4 8h3.500L9 5h6l1.500 3H20v11H4V8ZM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600Z",
  /** 옆으로 민다 */
  swipe: "M7 8l-4 4 4 4M17 8l4 4-4 4M3 12h18",
  /** 깬 것·순위 */
  trophy:
    "M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4.5c0 3 1.3 4.5 3.5 5M16 6h3.500c0 3-1.3 4.5-3.5 5M12 14v4M8 20h8",
} as const;

interface PlayIconProps {
  name: keyof typeof PATHS;
  size?: number;
}

/** 굵은 선 그림 하나(글자 색을 따른다) */
export default function PlayIcon({ name, size = 24 }: PlayIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
