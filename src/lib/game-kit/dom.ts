/** 인라인 스타일 묶음 */
export type Css = Partial<CSSStyleDeclaration>;

/** 요소에 스타일을 입힌다 */
export function style(el: HTMLElement, css: Css) {
  Object.assign(el.style, css);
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
