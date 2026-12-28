/** 깬 판 */
export interface Evening {
  seconds: number;
  /** 그어 버린 반가운 알림·놓친 일 알림의 수 */
  oops: number;
  missed: number;
  /** 한 획에 가장 많이 끈 수 */
  bestCombo: number;
}

/** 끝 화면의 한 줄: 치킨을 몇 번 꺼 버렸고 얼마나 시원하게 그었나에 따라 다르다 */
export function eveningNote({ seconds, oops, missed, bestCombo }: Evening): string {
  if (oops >= 6) return `치킨·택배를 ${oops}번이나 꺼 버림`;
  if (oops === 0 && missed <= 3) return "치킨도 택배도 무사. 이게 퇴근이지";
  if (bestCombo >= 7) return `한 획에 ${bestCombo}개, 손이 칼이네`;
  if (seconds < 45) return "답장은 내일의 내가 할게요";
  if (oops === 0) return "반가운 건 하나도 안 건드렸어";
  if (missed >= 40) return "반은 그냥 흘려보냄, 그것도 방법";
  if (oops === 1) return "치킨 한 번 꺼 버린 건 비밀";
  return "급한 일이면 전화하겠지";
}
