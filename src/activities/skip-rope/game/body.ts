// 뛰는 몸: 톡 누르면 짧게, 누르고 있으면 오래 떠 있고, 아래로 밀면 납작 엎드린다. 그림을 모른다

/** 땅을 차는 빠르기(m/s) · 떨어지는 힘 · 누르고 있을 때의 힘(m/s²) */
const KICK = 3,
  FALL = 14,
  FLOAT = 4.7;
/** 이만큼 누르고 있으면 뜨기 시작하고, 이만큼이면 손을 떼도 끝까지 뜬다(초) */
const FLOAT_AT = 0.12,
  LATCH_AT = 0.26;
/** 납작하게 있는 시간(초) */
export const DUCK_SECONDS = 0.6;
/** 내려온 뒤 다시 뛸 수 있을 때까지: 줄을 넘었을 때 · 오래 떴을 때 · 헛뛰었을 때 · 공중에서 더 눌렀을 때(초) */
const READY = { cleared: 0.04, long: 0.12, empty: 0.3, flurry: 0.26 } as const;
/** 땅에 닿기 바로 앞에 누른 것은 기억했다가 뛴다(초) */
const EARLY = 0.11;

/** 땅에 닿았을 때 알리는 것 */
export type Landing = "none" | "land";

/** 줄 앞에 선 몸 */
export class Body {
  /** 발의 높이(m) */
  y = 0;
  vy = 0;
  /** 뛴 뒤 지난 시간. 땅에 있으면 -1 */
  aired = -1;
  /** 끝까지 뜨기로 했다 */
  isLatched = false;
  /** 엎드린 뒤 지난 시간. 서 있으면 -1 */
  ducked = -1;
  /** 이번 뜀에 넘은 줄의 수 */
  cleared = 0;
  private isHeld = false;
  private tired = 0;
  private wanted = 0;
  private flurry = 0;

  get isGrounded(): boolean {
    return this.aired < 0;
  }

  /** 누른다. 뛰었으면 true */
  press(): boolean {
    this.isHeld = true;
    if (this.aired >= 0) this.flurry += 1;
    this.wanted = EARLY;
    return this.tryJump();
  }

  release() {
    this.isHeld = false;
  }

  /** 엎드린다. 떠 있었으면 바로 떨어진다 */
  duck() {
    this.isHeld = false;
    this.wanted = 0;
    if (this.tired > 0.2) return false;
    this.aired = -1;
    this.isLatched = false;
    this.y = 0;
    this.vy = 0;
    this.ducked = 0;
    return true;
  }

  /** 걸려 넘어졌다: 모두 놓는다 */
  drop() {
    this.y = 0;
    this.vy = 0;
    this.aired = -1;
    this.ducked = -1;
    this.isLatched = false;
    this.isHeld = false;
    this.tired = 0;
    this.wanted = 0;
    this.flurry = 0;
    this.cleared = 0;
  }

  /** dt 초를 보낸다. 땅에 닿았으면 land */
  advance(dt: number): Landing {
    const rested = this.tired - dt,
      faded = this.wanted - dt;
    this.tired = Math.max(0, rested);
    this.wanted = Math.max(0, faded);
    if (this.ducked >= 0) {
      this.ducked += dt;
      if (this.ducked >= DUCK_SECONDS) this.ducked = -1;
    }
    if (this.aired < 0) {
      if (this.wanted > 0) this.tryJump();
      return "none";
    }
    this.aired += dt;
    if (this.isHeld && this.aired >= LATCH_AT) this.isLatched = true;
    const isFloating = this.aired >= FLOAT_AT && (this.isHeld || this.isLatched),
      pull = isFloating ? FLOAT : FALL;
    this.y += this.vy * dt - (pull * dt * dt) / 2;
    this.vy -= pull * dt;
    if (this.y > 0 || this.vy > 0) return "none";
    this.land();
    return "land";
  }

  /* ─── 내부 ─────────────────────────── */

  private tryJump(): boolean {
    if (this.aired >= 0 || this.ducked >= 0 || this.tired > 0) return false;
    this.wanted = 0;
    this.aired = 0;
    this.vy = KICK;
    this.y = 0;
    this.isLatched = false;
    this.cleared = 0;
    this.flurry = 0;
    return true;
  }

  // 헛뛰거나 공중에서 자꾸 누르면 숨이 차서 조금 늦게 다시 뛴다 — 마구 누르는 손이 보고 뛰는 손을 이기지 못한다
  private land() {
    const base = this.cleared === 0 ? READY.empty : this.isLatched ? READY.long : READY.cleared,
      isEager = this.wanted > 0,
      spare = isEager ? this.flurry - 1 : this.flurry;
    this.tired = base + spare * READY.flurry;
    if (this.tired > EARLY) this.wanted = 0;
    this.y = 0;
    this.vy = 0;
    this.aired = -1;
    this.isLatched = false;
  }
}
