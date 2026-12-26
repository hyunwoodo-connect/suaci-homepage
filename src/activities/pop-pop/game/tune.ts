// 이어 터질 때의 가락. 꼭대기에 붙어 한 음만 울리지 않게, 여덟 방울짜리 오르내리는 음계를 되풀이한다

/** 여덟 방울의 음(반음): 다섯 번 오르고 세 번 내려온다 */
const SCALE = [0, 2, 4, 5, 7, 5, 4, 2] as const;

/** 이어서 chain 번째로 터지는 방울의 음높이(재생 빠르기의 배수, 1 이 본디 음) */
export function popPitch(chain: number): number {
  const index = (chain - 1) % SCALE.length,
    note = SCALE[index > 0 ? index : 0];
  return 2 ** (note / 12);
}
