import type { Bits } from "@/lib/game-kit/bits";

import type { Round } from "./rules";

// 굴러가며 남기는 것: 새 눈을 밟는 눈가루와 소리, 녹는 데서 떨어지는 물방울, 강아지와 넉가래가 날리는 눈

const WHITE = ["#ffffff", "#dfeaff", "#ffffff"],
  WET = ["#8fd0ff", "#c8ecff"];

/** 눈가루와 물방울 */
export class Trail {
  /** 다음 눈 밟는 소리·물방울·날리는 눈까지 남은 것 */
  private crunch = 0;
  private drip = 0;
  private spray = 0;

  /** rustle: 높이(pitch)를 받아 눈 밟는 소리를 낸다 */
  constructor(
    private readonly bits: Bits,
    private readonly rustle: (pitch: number) => void,
  ) {}

  /** 새 판 */
  reset() {
    this.crunch = 0;
    this.drip = 0;
    this.spray = 0;
  }

  /** 한 장 */
  update(dt: number, round: Round) {
    const { ball, field, isMelting, dog, sweeper } = round,
      { bits } = this,
      speed = Math.hypot(ball.vx, ball.vz);
    this.drip -= dt;
    if (isMelting && this.drip <= 0) {
      const y = ball.r * 0.6;
      this.drip = 0.16;
      bits.burst([ball.x, y, ball.z], 5, WET, 1.6);
      this.rustle(1.7);
    }
    this.spray -= dt;
    if (this.spray <= 0) {
      const { blade } = sweeper;
      this.spray = 0.12;
      if (dog.mood === "dig") bits.burst([dog.x, 0.2, dog.z], 6, WHITE, 2.4);
      if (sweeper.state === "work") bits.burst([blade.x, 0.2, blade.z], 2, WHITE, 1.2);
    }
    this.crunch -= dt * speed;
    if (this.crunch > 0 || speed < 0.6) return;
    this.crunch = 0.75;
    const ahead = ball.r * 1.05,
      x = ball.x + (ball.vx / speed) * ahead,
      z = ball.z + (ball.vz / speed) * ahead;
    if (field.at(x, z) < 0.4) return;
    const pitch = 1.1 - ball.r * 0.3 + Math.random() * 0.15;
    this.rustle(pitch);
    bits.burst([x, 0.05, z], 3, WHITE, 1.2);
  }
}
