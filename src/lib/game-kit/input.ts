/** 시작 화면이나 랜덤박스가 게임을 덮고 있지 않나 — 그 뒤에서 키로 판이 시작되지 않게 */
export function isOnTop(canvas: HTMLCanvasElement): boolean {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const x = left + width / 2,
    y = top + height / 2;
  return document.elementFromPoint(x, y) === canvas;
}

/** 단추·링크에 초점이 있을 때 누른 키인가(그 단추의 키다 — 게임이 먹지 않는다) */
export function isForButton(e: KeyboardEvent): boolean {
  const { target } = e;
  return target instanceof HTMLElement && target.closest("button, a, input") !== null;
}
