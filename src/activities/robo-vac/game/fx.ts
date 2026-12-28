// 잠깐 떴다 사라지는 것들: 먼지를 먹은 자리의 고리, "쿵"·"켁" 같은 한 글자, 박았을 때의 흔들림. 시간만 센다 — 그리기는 paint 가 한다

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
    const left = this.shakeLeft - dt;
    this.shakeLeft = Math.max(0, left);
  }

  /** 모두 지운다 */
  clear() {
    this.pops = [];
    this.words = [];
    this.shakeLeft = 0;
  }
}
