import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Round } from "./rules";
import { SMALLEST } from "./rules";
import type { Spot } from "./town";

// 카메라: 눈덩이를 따라가며 가는 쪽을 더 보여 준다. 시작 전에는 첫 자리까지, 끝에는 누운 사람과 눈사람 셋을 한 화면에 담는다

/** 내려다보는 기울기(rad) */
const LIFT = 0.8;

/** 따라가는 카메라 */
export class Chase {
  /** 보는 자리 */
  readonly look = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private far = 8;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** 새 판: 바로 제자리로 */
  snap(round: Round) {
    this.aim(round, false);
    this.look.copy(this.goal);
    this.far = this.reach(round, false);
    this.place();
  }

  /** 노는 동안 */
  follow(dt: number, round: Round, isStarted: boolean) {
    this.aim(round, isStarted);
    const wanted = this.reach(round, isStarted);
    this.ease(dt, 5, wanted);
  }

  /** 끝 장면: (x, z)에 누운 사람과 눈사람의 모자 끝까지 */
  rest(dt: number, at: Spot) {
    const isWide = this.camera.aspect > 1,
      z = at.z - (isWide ? 1.2 : 1.5),
      y = isWide ? 1.5 : 1.1,
      // 세운 폰에서는 눈사람 셋의 너비가 들어올 만큼 물러난다
      roomy = 4.95 / this.camera.aspect,
      wanted = isWide ? 9.6 : roomy;
    this.goal.set(at.x, y, z);
    this.ease(dt, 2.6, wanted);
  }

  /* ─── 내부 ─────────────────────────── */

  private ease(dt: number, quick: number, wanted: number) {
    const share = ease(quick, dt);
    this.look.lerp(this.goal, share);
    this.far += (wanted - this.far) * share * 0.6;
    this.place();
  }

  private place() {
    const { camera, look, far } = this,
      y = look.y + Math.sin(LIFT) * far,
      z = look.z + Math.cos(LIFT) * far;
    camera.position.set(look.x, y, z);
    camera.lookAt(look);
  }

  private reach(round: Round, isStarted: boolean): number {
    const isWide = this.camera.aspect > 1,
      near = isWide ? 7.2 : 8.8,
      // 시작하기 전에는 첫 눈사람 자리까지 보이게 물러나 있다
      back = isWide ? 3.4 : 2.4,
      base = isStarted ? near : near + back;
    return base + (round.ball.r - SMALLEST) * 5;
  }

  // 볼 자리: 가는 쪽을 더 보여 주고, 위쪽 표시에 가리지 않게 사람을 조금 아래에 둔다
  private aim(round: Round, isStarted: boolean) {
    const { ball, site } = round,
      isWide = this.camera.aspect > 1,
      above = isWide ? 0.35 : 0.75,
      y = ball.r + 0.75;
    if (isStarted) {
      const x = ball.x + ball.vx * 0.42,
        z = ball.z + ball.vz * 0.42 - above;
      this.goal.set(x, y, z);
      return;
    }
    // 손 시범을 보일 빈 눈밭을 아래에 남긴다
    const x = (ball.x + site.x) / 2,
      z = (ball.z + site.z) / 2 + (isWide ? 0.95 : 1.1);
    this.goal.set(x, y, z);
  }
}
