import * as THREE from "three";
import type { Bits } from "./bits";
import { DRIP } from "./fx";
import type { Logs } from "./logs";
import type { Round } from "./round";

/** 물방울이 떨어지는 사이(초) */
const EVERY = 0.22;

/** 젖은 통나무가 돌 것을 미리 알린다: 줄에서 기다릴 때부터 다 돌 때까지 물방울이 떨어진다 */
export class Drip {
  private since = 0;
  private readonly spot = new THREE.Vector3();

  /** 한 프레임 */
  update(dt: number, logs: Logs, round: Round, bits: Bits) {
    this.since += dt;
    if (this.since < EVERY) return;
    if (!logs.dripping(this.spot, round)) return;
    this.since = 0;
    bits.burst(this.spot, DRIP);
  }
}
