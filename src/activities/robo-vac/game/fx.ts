import type { Dir } from "./room";

// 잠깐 떴다 사라지는 것들: 먼지를 먹은 자리의 고리, "쿵"·"켁" 같은 한 글자, 민 쪽의 화살표, 박았을 때의 흔들림,
// 다 치운 바닥의 반짝임. 시간만 센다 — 그리기는 paint 가 한다

/** 먹은 자리에서 퍼지는 고리 */
export interface Pop {
  cell: number;
  /** 뜬 지(초) */
  age: number;
}

/** 청소기 위로 떠오르는 짧은 말 */
export interface Word {
  text: string;
  /** 뜬 자리(칸 단위, 소수) */
  x: number;
  y: number;
  age: number;
}

/** 민 쪽을 청소기 곁에 보여 주는 화살표. held: 예약돼 꺾이기를 기다린다 · taken: 먹혔다 · dropped: 길이 없어 버려졌다 */
export interface Aim {
  dir: Dir;
  state: "held" | "taken" | "dropped";
  /** 지금 모습이 된 지(초) */
  age: number;
}

/** 먹힌 화살표가 사라지는 시간(초) */
export const TAKEN_SECONDS = 0.3;
/** 버려진 화살표가 사라지는 시간(초) — 왜 안 꺾였는지 읽을 틈 */
export const DROPPED_SECONDS = 0.6;
/** 다 치운 바닥이 한 번 반짝 쓸리는 시간(초) */
export const SHINE_SECONDS = 0.7;
/** 고리가 보이는 시간(초) */
export const POP_SECONDS = 0.28;
/** 말이 보이는 시간(초) */
export const WORD_SECONDS = 0.7;
/** 박고 흔들리는 시간(초) */
const SHAKE_SECONDS = 0.22;

/** 잠깐 뜨는 것들 */
export class Fx {
  pops: Pop[] = [];
  words: Word[] = [];
  /** 마지막으로 민 쪽의 화살표(없으면 null) */
  aim: Aim | null = null;
  /** 바닥이 반짝 쓸리기 시작한 지(초). 쓸리지 않으면 null */
  shineAge: number | null = null;
  /** 흔들림이 남은 시간(초)과 세기(px) */
  private shakeLeft = 0;
  private shakeSize = 0;

  /** 먹은 자리에 고리 */
  pop(cell: number) {
    this.pops.push({ cell, age: 0 });
  }

  /** (x, y) 칸 위로 말이 떠오른다 */
  say(text: string, x: number, y: number) {
    this.words.push({ text, x, y, age: 0 });
  }

  /** dir 쪽으로 밀었다: isHeld 면 꺾일 때까지 떠 있고, 아니면 바로 먹힌 것이다 */
  aimAt(dir: Dir, isHeld: boolean) {
    this.aim = { dir, state: isHeld ? "held" : "taken", age: 0 };
  }

  /** 기다리던 dir 쪽 화살표가 먹혔거나(taken) 버려졌다(dropped) */
  settle(dir: Dir, state: "taken" | "dropped") {
    if (this.aim?.state !== "held" || this.aim.dir !== dir) return;
    this.aim = { dir, state, age: 0 };
  }

  /** 바닥을 한 번 반짝 쓴다 */
  shine() {
    this.shineAge = 0;
  }

  /** size px 로 흔든다 */
  shake(size: number) {
    this.shakeLeft = SHAKE_SECONDS;
    this.shakeSize = size;
  }

  /** 지금 화면이 밀린 만큼(px) */
  offset(time: number): number {
    if (this.shakeLeft <= 0) return 0;
    const fade = this.shakeLeft / SHAKE_SECONDS,
      phase = time * 90,
      wave = Math.sin(phase);
    return wave * this.shakeSize * fade;
  }

  /** dt 초가 흘렀다 */
  step(dt: number) {
    for (const pop of this.pops) pop.age += dt;
    for (const word of this.words) word.age += dt;
    this.pops = this.pops.filter((pop) => pop.age < POP_SECONDS);
    this.words = this.words.filter((word) => word.age < WORD_SECONDS);
    this.stepAim(dt);
    if (this.shineAge !== null) this.shineAge += dt;
    if (this.shineAge !== null && this.shineAge >= SHINE_SECONDS) this.shineAge = null;
    const left = this.shakeLeft - dt;
    this.shakeLeft = Math.max(0, left);
  }

  private stepAim(dt: number) {
    const { aim } = this;
    if (!aim) return;
    aim.age += dt;
    const lasts = aim.state === "taken" ? TAKEN_SECONDS : DROPPED_SECONDS;
    if (aim.state !== "held" && aim.age >= lasts) this.aim = null;
  }

  /** 모두 지운다 */
  clear() {
    this.pops = [];
    this.words = [];
    this.aim = null;
    this.shineAge = null;
    this.shakeLeft = 0;
  }
}
