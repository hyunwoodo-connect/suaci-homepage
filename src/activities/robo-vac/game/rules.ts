// 판의 숫자들. 판정(run)·배치(layout)·화면이 같은 값을 읽는다

/** 깨려면 먹어야 하는 먼지 */
export const GOAL = 50;
/** 한 번에 바닥에 깔리는 먼지. 다 먹으면 다음 묶음이 떨어진다 */
export const WAVE_SIZE = 10;
/** 묶음의 수 */
export const WAVES = GOAL / WAVE_SIZE;

/** 묶음마다 청소기의 빠르기(칸/초) — 뒤로 갈수록 빨라지고, 마지막 묶음은 터보다 */
export const SPEEDS: readonly number[] = [2.6, 2.7, 2.9, 3.1, 3.9];
/** 양말이 새로 떨어지는 묶음(0부터 센다)과 그때 떨어지는 수 */
export const SOCKS_AT: Readonly<Record<number, number>> = { 1: 1, 2: 2 };
/** 이 묶음(0부터 센다)이 떨어질 때 공이 굴러 들어온다 — 서 있던 것만 피하던 판이 움직이는 것을 피하는 판으로 바뀐다 */
export const BALL_WAVE = 3;
/** 공이 혼자 구르는 빠르기(칸/초) — 청소기보다 한참 느려서 보고 피할 수 있다 */
export const BALL_SPEED = 1.2;
/** 청소기에 차인 공의 빠르기(칸/초) */
export const KICK_SPEED = 7;
/** 차인 공의 빠르기가 잦아드는 정도(칸/초²) */
export const KICK_FADE = 9;
/** 공에 부딪혀 멈칫하는 시간(ms) */
export const BUMP_MS = 400;
/** 공은 청소기가 있을 수 있는 자리에서 이만큼(칸) 떨어진 데로 굴러 들어온다 */
export const BALL_CLEARANCE = 4;

/** 가구·벽에 박고 멈칫하는 시간(ms) */
export const BONK_MS = 400;
/** 첫 묶음에서는 살짝만 멈칫한다(ms) — 벽이 무엇인지 배우는 동안은 값이 싸다 */
export const FIRST_BONK_MS = 250;
/** 한 묶음에서 이만큼 박으면 다음 묶음은 가까이, 한 줄로 이어서 깔아 준다 */
export const GENTLE_AFTER = 1;
/** 쉬운 묶음은 먼지가 이만큼 남았을 때 자리를 정한다 — 청소기가 마지막에 설 자리가 그때쯤 보인다 */
export const GENTLE_AT = 3;
/** 이보다 많이 박는 손은 보지 않고 미는 손이다 — 쉬운 묶음을 깔아 주지 않는다 */
export const GENTLE_UNTIL = 6;
/** 양말을 삼키고 켁켁대는 시간(ms) */
export const SOCK_MS = 800;
/** 꺾을 칸을 이만큼(칸) 지나쳐서 밀어도 그 칸에서 꺾은 것으로 쳐 준다 */
export const LATE_TURN = 0.3;
/** 민 쪽이 막혀 있으면 이만큼(칸)은 더 가면서 길이 열리기를 기다린다 — 가구 옆을 지나며 조금 일찍 밀어도 박지 않는다 */
export const HOLD_CELLS = 3;
/** 벽 앞에 닿고 이 시간(ms) 안에 다른 쪽으로 밀면 박지 않는다 — 한 박자 늦은 손은 봐준다 */
export const GRACE_MS = 400;
/** 남은 먼지가 이만큼이면 다음 묶음이 떨어질 자리가 흐리게 보인다 — 일찍 알려야 빈 바닥만 보이는 틈이 없다 */
export const PREVIEW_AT = 5;
/** 양말은 청소기에서 이만큼(칸) 떨어져 있어야 바닥에 놓인다 — 코앞에 떨어져 피할 틈도 없이 먹지 않게 */
export const SOCK_CLEARANCE = 3;
/**
 * 묶음마다(0부터 센다) 먼지가 줄지어 놓이는 모양: 줄마다의 먼지 수(합이 WAVE_SIZE). 한 번 꺾어 여러 개를 먹는다 —
 * 꺾을 일이 줄어 늦는 손도 따라온다. 첫 묶음은 십자라 여기 없고, 마지막 묶음은 둘씩 짧게 끊겨 더 바쁘다
 */
export const TRAILS: Readonly<Record<number, readonly number[]>> = {
  1: [3, 3, 2, 2],
  2: [3, 3, 2, 2],
  3: [3, 3, 2, 2],
  4: [2, 2, 2, 2, 2],
};
/** 묶음마다 박지 않고 가장 짧게 돌 때의 길(칸) — 배치가 판마다 이 길이에 맞춰 깔린다(첫 묶음의 십자는 늘 17칸) */
export const PAR_CELLS: readonly number[] = [17, 27, 27, 27, 30];
/** 남은 먼지가 이만큼이면 남은 수를 크게 센다 */
export const COUNTDOWN_FROM = 5;
