import * as THREE from "three";

import type { Rig } from "./rig-body";
import { regrip } from "./rig-grip";
import type { ModelSource } from "./rig-wear";

// 겉몸 갈아 끼우기. 남자 몸과 전신 의상은 받은 몸과 같은 뼈대로 만든 다른 메시다 — 뼈대와 잰 값, 끼운 부품은 그대로 두고
// 보이는 메시만 바꾼다. 그래서 어느 놀이의 몸짓이든 그대로 통한다

/** 처음 받은 몸의 메시(벗으면 돌아온다) */
const first = new WeakMap<Rig, THREE.SkinnedMesh[]>();
/** 이 몸에 한 번 붙인 겉몸(키마다) */
const made = new WeakMap<Rig, Map<string, THREE.SkinnedMesh[]>>();
/** 지금 입으려는 겉몸 — 늦게 온 것이 그 뒤에 고른 것을 덮지 않게 */
const wanted = new WeakMap<Rig, string>();

/** 겉몸을 key 의 것으로 바꾼다. 모델이 오는 동안은 지금 겉몸이 그대로 보인다 */
export function wearSuit(rig: Rig, models: ModelSource, key: string) {
  wanted.set(rig, key);
  if (!models.has(key)) {
    stripSuit(rig);
    return;
  }
  models.need(key);
  models.when(key, (root) => {
    if (wanted.get(rig) !== key) return;
    const skins = suitOf(rig, key, root);
    show(rig, skins);
  });
}

/** 받은 몸으로 돌아간다 */
export function stripSuit(rig: Rig) {
  wanted.delete(rig);
  const skins = first.get(rig);
  if (skins) show(rig, skins);
}

/* ─── 내부 ─────────────────────────── */

// 받은 모델의 메시를 이 몸의 뼈대에 묶는다. 뼈의 차례는 이름으로 맞춰 본다 — 다르면 살이 엉뚱한 뼈를 따라간다
function suitOf(rig: Rig, key: string, root: THREE.Group): THREE.SkinnedMesh[] {
  const kept = made.get(rig) ?? new Map<string, THREE.SkinnedMesh[]>();
  made.set(rig, kept);
  const ready = kept.get(key);
  if (ready) return ready;
  const base = (first.get(rig) ?? rig.skins)[0],
    names = base.skeleton.bones.map((b) => b.name).join(),
    skins: THREE.SkinnedMesh[] = [];
  root.traverse((c) => {
    if (!(c instanceof THREE.SkinnedMesh)) return;
    const own = c.skeleton.bones.map((b) => b.name).join();
    if (own !== names) throw new Error(`${key} 의 뼈대가 몸과 다르다`);
    const mesh = new THREE.SkinnedMesh(c.geometry, c.material);
    mesh.name = key;
    mesh.frustumCulled = false;
    mesh.castShadow = base.castShadow;
    mesh.receiveShadow = base.receiveShadow;
    mesh.position.copy(base.position);
    mesh.quaternion.copy(base.quaternion);
    mesh.scale.copy(base.scale);
    base.parent?.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(base.skeleton, base.bindMatrix);
    skins.push(mesh);
  });
  kept.set(key, skins);
  return skins;
}

// 보이는 겉몸을 바꾼다. 쥐고 있던 손은 새 살에서 다시 쥔다
function show(rig: Rig, skins: THREE.SkinnedMesh[]) {
  if (rig.skins === skins || skins.length === 0) return;
  if (!first.has(rig)) first.set(rig, rig.skins);
  for (const mesh of rig.skins) mesh.visible = false;
  for (const mesh of skins) mesh.visible = true;
  rig.skins = skins;
  regrip(rig);
}
