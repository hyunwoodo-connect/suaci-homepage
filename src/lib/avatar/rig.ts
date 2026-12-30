import type { Step } from "./dance";
import { danceFrame } from "./dance";
import type * as THREE from "three";

import type { PartSlot } from "./parts";
import { AVATAR_BODY } from "./parts";
import type { RigSlots } from "./rig-body";
import { measureRig } from "./rig-body";
import type { PoseFn } from "./rig-pose";
import { poseFrame } from "./rig-pose";
import type { ModelSource } from "./rig-wear";
import { stripSlot, wearPart } from "./rig-wear";

// 뼈대가 있는 아바타. 몸이 오면 한 번 재고(rig-body), 그 상태(Rig) 하나를 몸짓(rig-pose)·손에 든 것(rig-hand)·꾸미기(rig-wear)가 같이 쓴다

/** 뼈대 있는 몸이 오면 넘기는 것 */
export interface RigHandle {
  pose: PoseFn;
  /** 땅(틀 기준 높이)을 딛고 그 자세로 선다. pose 대신 부른다 */
  dance(step: Step, ground: number, lift: number): void;
  /** 부품을 끼운다(같은 칸의 것은 빠진다). 모델을 아직 안 받았으면 받아서 끼운다 — 그사이 같은 칸에 다른 것을 고르면 늦게 온 것은 버린다 */
  wear(key: string): void;
  /** 그 칸을 비운다 */
  strip(slot: PartSlot): void;
  /** 몸과 끼운 부품을 담은 틀(꾸미기 씬이 이 틀만 보이게 한다) */
  hold: THREE.Group;
}

/**
 * 뼈대 있는 몸이 오면 대신 서 있던 것을 숨기고 끼운 뒤, 몸짓 함수와 부품 끼우기를 onReady 로 넘긴다(무엇을 입을지는 옷장이 정한다).
 * 재질은 모델을 내주는 곳이 받을 때 키마다 한 번 칠해 둔다(아바타의 칠 — paint)
 */
export function setupRig(models: ModelSource, slots: RigSlots, onReady: (rig: RigHandle) => void) {
  if (!models.has(AVATAR_BODY)) return;
  models.when(AVATAR_BODY, (av) => {
    const rig = measureRig(av, slots);
    const pose: PoseFn = (i) => poseFrame(rig, i);
    const wear = (key: string) => wearPart(rig, models, key);
    const strip = (slot: PartSlot) => stripSlot(rig, slot);
    const dance = (step: Step, ground: number, lift: number) => danceFrame(rig, step, ground, lift);
    onReady({ pose, dance, wear, strip, hold: rig.hold });
  });
}
