// 글 없는 시연: 첫 손길 전에 손 그림이 눌렀다 떼고, 아바타가 그대로 웅크렸다 다음 칸으로 뛰어 보인다. 판정은 건드리지 않고 보이는 것만 흉내 낸다

/** 시연의 한 순간 */
export interface Demo {
  /** 모은 척하는 시간(초) — 점선이 이만큼 자란다 */
  hold: number;
  /** 손가락이 누르고 있나 */
  isDown: boolean;
  /** 뗀 뒤로 지난 시간(초) — 이만큼 뛰어가 있다. 떼기 전이면 null */
  after: number | null;
}

/** 누르기 전에 쉬는 시간과, 뗀 뒤 뛰어가 닿은 것을 보여 주는 시간(초) */
const REST_SECONDS = 0.5,
  SHOWN_SECONDS = 1.2;

/** 시연이 time 초 돌았을 때의 모습. full: 다음 칸 한가운데까지 모을 시간(초) */
export function demoAt(time: number, full: number): Demo {
  const cycle = REST_SECONDS + full + SHOWN_SECONDS,
    at = time % cycle;
  if (at < REST_SECONDS) return { hold: 0, isDown: false, after: null };
  const held = at - REST_SECONDS;
  if (held < full) return { hold: held, isDown: true, after: null };
  return { hold: full, isDown: false, after: held - full };
}
