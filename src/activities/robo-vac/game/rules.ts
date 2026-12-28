// 판의 숫자들. 판정(run)·배치(layout)·화면이 같은 값을 읽는다

/** 깨려면 먹어야 하는 먼지 */
export const GOAL = 50;
/** 한 번에 바닥에 깔리는 먼지. 다 먹으면 다음 묶음이 떨어진다 */
export const WAVE_SIZE = 10;
/** 묶음의 수 */
export const WAVES = GOAL / WAVE_SIZE;

/** 묶음마다 청소기의 빠르기(칸/초) — 뒤로 갈수록 빨라지고, 마지막 묶음은 터보다 */
export const SPEEDS: readonly number[] = [3, 3.3, 3.6, 3.9, 4.6];
/** 양말이 새로 떨어지는 묶음(0부터 센다)과 그때 떨어지는 수 */
export const SOCKS_AT: Readonly<Record<number, number>> = { 2: 3, 3: 3 };

/** 가구·벽에 박고 멈칫하는 시간(ms) */
export const BONK_MS = 600;
/** 첫 묶음에서는 살짝만 멈칫한다(ms) — 벽이 무엇인지 배우는 동안은 값이 싸다 */
export const FIRST_BONK_MS = 250;
/** 양말을 삼키고 켁켁대는 시간(ms) */
export const SOCK_MS = 1200;
/** 꺾을 칸을 이만큼(칸) 지나쳐서 밀어도 그 칸에서 꺾은 것으로 쳐 준다 */
export const LATE_TURN = 0.3;
/** 민 쪽이 막혀 있으면 이만큼(칸)은 더 가면서 길이 열리기를 기다린다 — 가구 옆을 지나며 조금 일찍 밀어도 박지 않는다 */
export const HOLD_CELLS = 2;
/** 벽 앞에 닿고 이 시간(ms) 안에 다른 쪽으로 밀면 박지 않는다 — 한 박자 늦은 손은 봐준다 */
export const GRACE_MS = 220;
/** 남은 먼지가 이만큼이면 다음 묶음이 떨어질 자리가 흐리게 보인다 */
export const PREVIEW_AT = 3;
/** 양말은 청소기에서 이만큼(칸) 떨어져 있어야 바닥에 놓인다 — 코앞에 떨어져 피할 틈도 없이 먹지 않게 */
export const SOCK_CLEARANCE = 3;
