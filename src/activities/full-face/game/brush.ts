import type { Product, ProductId } from "./products";
import type { Brush } from "./targets";
import { SCALE } from "./zones";

// 붓과 채점을 잇는 값: 한 칸이 덮였다고 칠 양과, 밑그림을 지을 때 보는 붓 굵기

/** 한 칸이 덮였다고 치려면 붓 한 번의 양이 몇 번 쌓여야 하나 — 한 번 곱게 지나가면 붓 자국만큼은 덮인다 */
export const PASSES = 1.5;

/** 한 칸이 '덮였다'고 칠 양(알갱이는 한 알이면 된다) */
export function enoughOf(product: Product): number {
  return product.grains ? 1 : product.flow * PASSES;
}

/** 제품마다의 붓 굵기(층 px)와 문턱 — 밑그림을 조각낼 때 쓴다 */
export function brushesOf(products: readonly Product[]): Record<ProductId, Brush> {
  const pairs = products.map((product) => {
    const brush: Brush = { radius: product.radius * SCALE, need: product.need };
    return [product.id, brush] as const;
  });
  return Object.fromEntries(pairs) as Record<ProductId, Brush>;
}
