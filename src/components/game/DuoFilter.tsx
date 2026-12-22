/** `.game-duo` 가 가리키는 필터의 이름. globals.css 의 `filter: url(#suaci-duo)` 와 같아야 한다 */
const DUO_FILTER_ID = "suaci-duo";

/**
 * 게임 그림(섬네일·목표·박스)을 사이트의 두 색으로 찍는 필터: 밝기만 남겨 어두운 곳은 ink, 밝은 곳은 paper 로 옮긴다(투명한 곳은 그대로).
 * 그림들은 옛 라임으로 그려져 있어 그대로 두면 라임 바탕 위에서 따로 논다 — 새로 그리지 않고 한 번에 맞춘다.
 * `.game-duo` 를 쓰는 화면마다 한 번 둔다(사파리는 문서 안의 필터만 읽는다). 표의 값은 globals.css `:root` 의 `--ink`·`--paper`
 */
export default function DuoFilter() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute">
      <filter id={DUO_FILTER_ID} colorInterpolationFilters="sRGB">
        <feColorMatrix
          type="matrix"
          values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
        />
        {/* 그림들이 밝은 쪽에 몰려 있어 그대로 옮기면 납작하다 — 중간 밝기를 눌러 짙은 쪽을 살린다 */}
        <feComponentTransfer>
          <feFuncR type="gamma" exponent="2.4" />
          <feFuncG type="gamma" exponent="2.4" />
          <feFuncB type="gamma" exponent="2.4" />
        </feComponentTransfer>
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0.043 0.824" />
          <feFuncG type="table" tableValues="0.361 0.941" />
          <feFuncB type="table" tableValues="0.208 0.455" />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}
