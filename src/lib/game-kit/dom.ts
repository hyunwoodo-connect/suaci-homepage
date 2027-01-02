/** 인라인 스타일 묶음 */
export type Css = Partial<CSSStyleDeclaration>;

/** 요소에 스타일을 입힌다 */
export function style(el: HTMLElement, css: Css) {
  Object.assign(el.style, css);
}

/** 이보다 낮은 누운 화면은 눕힌 폰이다(px) */
const LYING_HEIGHT = 600;

/** 눕힌 폰인가 — 아래가 좁아 안내와 손 그림을 옆으로 비킨다. 넓고 높은 PC 화면은 아니다 */
export function isLyingPhone({ clientWidth, clientHeight }: HTMLElement): boolean {
  return clientWidth > clientHeight && clientHeight < LYING_HEIGHT;
}

/** PC 화면인가 — globals.css 의 pc 와 같은 잣대. 안내(.game-tip)가 커져 아래를 더 차지한다 */
export function isPcScreen({ clientWidth, clientHeight }: HTMLElement): boolean {
  return clientWidth >= 1024 && clientHeight >= LYING_HEIGHT;
}

/** 요소를 만들어 스타일을 입히고 parent 에 붙인다 */
export function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  css: Css,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  style(el, css);
  parent.append(el);
  return el;
}
