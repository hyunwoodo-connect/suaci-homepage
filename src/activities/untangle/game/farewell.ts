/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  /** 구슬을 옮긴 수 */
  moves: number;
  /** 가장 적게 옮겨서 풀 수 있었던 수 */
  par: number;
  /** 고양이가 친 구슬 수 */
  swats: number;
  /** 반짝임을 본 줄 수 */
  helped: number;
}

/**
 * 끝 화면의 한 줄. 다 풀어서 곱게 감아 주머니에 넣었는데 — 꺼내 보면 또 꼬여 있다.
 * 이 판에서 가장 이야깃거리가 되는 것 하나를 앞에 붙인다(좁은 화면에서도 한 줄에 들어가게 짧다).
 * 쉼표에서 숨을 쉰다 — 크게 띄울 때는 거기서 줄을 바꾼다
 */
export function punchline({ moves, par, swats, helped }: Recap): string {
  // 반짝임을 따라 푼 판에 "안 헤맸다"고 하지 않는다 — 도움받은 것부터 본다
  if (helped >= 3) return "겨우 풀었는데, 또 꼬였다";
  if (swats > 0) return "고양이는 갔는데, 또 꼬였다";
  if (moves <= par && helped === 0) return "한 번도 안 헤맸는데, 또 꼬였다";
  if (moves >= par * 2) return `${moves}번을 옮겼는데, 또 꼬였다`;
  return "주머니에 넣자마자, 또 꼬였다";
}
