// 모델을 줄이는 목표: 폴더마다 하나. 새 모델은 폴더의 값을 그대로 쓰고, 다르게 줄여야 하는 것만 아래에 따로 적는다.
// tris: 폴리곤 목표(이보다 15% 넘게 많을 때만 줄인다. 0 이면 줄이지 않는다) · tex: 그림 한 변(px)

const BY_FOLDER = {
  // 뼈대가 있는 것은 줄이지 않는다(스키닝이 깨진다)
  "avatar/body": { tris: 0, tex: 1024 },
  "avatar/suit": { tris: 0, tex: 1024 },
  "avatar/hair": { tris: 7000, tex: 512 },
  "avatar/hat": { tris: 5000, tex: 512 },
  "avatar/face": { tris: 4500, tex: 512 },
  "avatar/ear": { tris: 3500, tex: 512 },
  "avatar/back": { tris: 5000, tex: 512 },
  "avatar/waist": { tris: 6000, tex: 512 },
  "avatar/hand": { tris: 6000, tex: 512 },
  "avatar/board": { tris: 5000, tex: 512 },
  "avatar/pet": { tris: 6000, tex: 512 },
  "avatar/companion": { tris: 3500, tex: 512 },
  "world/creatures/common": { tris: 3500, tex: 512 },
  "world/creatures/legend": { tris: 4500, tex: 512 },
  "world/sculptures/large": { tris: 6000, tex: 1024 },
  "world/sculptures/small": { tris: 1600, tex: 512 },
  "world/scenery/trees": { tris: 5000, tex: 512 },
  "world/scenery/flowers": { tris: 3500, tex: 512 },
  "world/scenery/landmarks": { tris: 6000, tex: 512 },
  "world/scenery/props": { tris: 3500, tex: 512 },
  "world/rides": { tris: 4500, tex: 512 },
  // 프로모션 오브젝트(로고·제품)
  "world/brand": { tris: 5000, tex: 1024 },
};

const BY_KEY = {
  hair_bob: { tris: 5000 },
  glass_heart: { tris: 3500 },
  ribbon: { tris: 4500 },
  crown: { tris: 4500 },
  winged_crown: { tris: 4500 },
  butterfly: { tris: 6000 },
  angel_wings: { tris: 6000 },
  // 원본이 이미 알맞게 줄여 온 것 — 더 줄이면 모양이 바뀐다
  towel_turban: { tris: 0 },
  beanie: { tris: 0 },
  helmet_astro: { tris: 0 },
  face_pack: { tris: 0 },
  camp_pack: { tris: 0 },
  jetpack: { tris: 0 },
};

/**
 * 금속·거칠기·요철 그림을 그대로 싣는 모델: 내 섬은 모델을 받은 재질 그대로 세운다(src/lib/refresh-world/isles.ts 가 부르는 것 모두 —
 * 빠지면 isles.test.ts 가 알린다). 나머지는 화면이 받자마자 이 그림들을 버리므로(src/lib/asset-kit/material.ts) 싣지 않는다
 */
const KEEPS_MAPS = new Set(
  "balloon bathtub boat cake campfire candycart cannon carousel castle dome ducktube fountaintower gumdrops hammock hotairballoon knittree lifering lighthouse macaron moon moonswing mushroom observatory parasol picnic pod s_icecream s_lollipop sofa star startower teacup tent whale wishtree".split(
    " ",
  ),
);

/** 그 모델의 금속·거칠기·요철 그림을 싣나 */
export const keepsMaps = (key) => KEEPS_MAPS.has(key);

/** 그 모델을 줄이는 목표. 모르는 폴더면 던진다 */
export function recipeOf(folder, key) {
  const base = BY_FOLDER[folder];
  if (!base) throw new Error(`모델을 두는 폴더가 아니다: ${folder} (recipe.mjs 에 없다)`);
  return { ...base, ...BY_KEY[key], maps: keepsMaps(key) };
}
