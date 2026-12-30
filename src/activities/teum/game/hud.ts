import type { Frame } from "./core/frame";
import { REDUCED_MOTION } from "./core/motion";

// 화면 위 글자와 끌기 표시. 게임은 맵만 보이고, 아래쪽 안내 한 줄과 끄는 동안의 동그라미만 둔다.
// 처음 끌어 보기 전까지는 엄지 자리에 끌기 시연(손가락이 동그라미를 위로 미는 그림)이 되풀이된다 — 글 없이 조작을 알린다.
// 소리가 생기면(낼 소리가 있을 때만) 오른쪽 위에 작은 소리 끄기 단추가 붙는다.
// 랜드마크의 말은 아래 안내 줄이 아니라 그 랜드마크 위의 말풍선에 뜬다(안내 줄은 놀이기구 안내만)

/** 게임 위 글자의 글꼴(옷장도 같이 쓴다) */
export const HUD_FONT =
  '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';

// 소리 끄기 단추 그림(스피커 — 켜짐은 소리 물결, 꺼짐은 ×)
const SPEAKER = '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/>';
const SPEAKER_ON = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${SPEAKER}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const SPEAKER_OFF = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${SPEAKER}<path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
/** 나가기 단추 그림(왼쪽을 가리키는 꺾쇠) */
const LEAVE_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** 끌기 시연의 손가락 그림(검지를 편 손 — 테두리를 먼저 그리고 흰 속을 덮어 한 덩어리로 보이게) */
const HAND_SHAPES =
  '<rect x="13" y="1" width="11" height="26" rx="5.5"/><rect x="7" y="17" width="25" height="22" rx="9"/><rect x="1" y="19" width="11" height="15" rx="5.5" transform="rotate(-18 6 26)"/>';
const HAND_ICON = `<svg width="36" height="42" viewBox="-1 -1 36 42" aria-hidden="true"><g fill="none" stroke="#2b2e2d" stroke-width="3.2">${HAND_SHAPES}</g><g fill="#fff">${HAND_SHAPES}</g></svg>`;
/** 끌기 시연: 한 번 도는 시간(초) · 그 가운데 나타나는 · 위로 미는 · 머무는 구간의 끝(초) · 미는 거리(px) */
const COACH_LOOP = 1.7,
  COACH_IN = 0.25,
  COACH_PUSH = 0.95,
  COACH_HOLD = 1.35,
  COACH_REACH = 34;
/** 끌기 시연의 동그라미 크기(px) — 끄는 동안 뜨는 동그라미와 같다 */
const COACH_RING = 84;
/** 놀이기구에 붙잡혀 끌기가 먹지 않는 동안의 끌기 동그라미 진하기 */
const STICK_DIM = 0.3;
/** 3D 세계 위의 흰 단추에 주는 그림자 · 옷장(밝은 바탕)에서의 단추 색 */
const ICON_SHADOW = "drop-shadow(0 1px 3px rgba(0,0,0,.4))",
  STUDIO_INK = "#08341e";

/** 안내 글자·끌기 동그라미 */
export class Hud {
  readonly hint: HTMLDivElement;
  readonly stick: HTMLDivElement;
  readonly knob: HTMLDivElement;
  /** 끌기 시연(처음 끌어 보기 전까지) */
  readonly coach: HTMLDivElement;
  private readonly coachKnob: HTMLDivElement;
  private readonly coachHand: HTMLDivElement;
  private coachClock = 0;
  private coachUp = 0;
  private isCoached = false;
  /** 랜드마크 말풍선 */
  readonly talk: HTMLDivElement;
  private readonly talkText: HTMLSpanElement;
  /** 안내가 남아 있을 시간(초) */
  private toast = 0;
  /** 먼저 읽혀야 하는 안내가 다른 안내를 막는 남은 시간(초) */
  private guard = 0;
  /** 처음 한 번만 하는 안내를 이미 했나 */
  private readonly said = new Set<string>();
  /** 소리 끄기 단추(낼 소리가 있을 때만) */
  private mute: HTMLButtonElement | null = null;
  /** 나가기 단추 */
  private leave: HTMLButtonElement | null = null;
  private readonly parent: HTMLElement;
  private inStudio = false;

  /** 캔버스 위(같은 부모)에 안내 글자와 끌기 동그라미를 만든다 */
  constructor(parent: HTMLElement) {
    this.parent = parent;
    this.hint = document.createElement("div");
    this.hint.textContent = "정처 없이 떠다녀요";
    Object.assign(this.hint.style, {
      position: "fixed",
      left: "50%",
      transform: "translateX(-50%)",
      // 왼쪽 아래 옷장 단추를 덮지 않게 양쪽을 비운다(긴 글은 두 줄로)
      width: "max-content",
      maxWidth: "calc(100% - 164px)",
      boxSizing: "border-box",
      bottom: "calc(15px + env(safe-area-inset-bottom))",
      padding: "7px 13px",
      borderRadius: "17px",
      // 밝은 땅(구름 마을의 흰 바닥) 위에서도 읽히게 먹색 반투명 바탕을 깐다
      background: "rgba(43,46,45,.5)",
      textAlign: "center",
      fontSize: "13px",
      lineHeight: "1.4",
      fontFamily: HUD_FONT,
      color: "#fff",
      pointerEvents: "none",
      transition: "opacity .6s",
    });
    this.stick = document.createElement("div");
    Object.assign(this.stick.style, {
      position: "fixed",
      width: "84px",
      height: "84px",
      margin: "-42px 0 0 -42px",
      borderRadius: "50%",
      border: "1.5px solid rgba(43,46,45,.25)",
      pointerEvents: "none",
      display: "none",
    });
    this.knob = document.createElement("div");
    Object.assign(this.knob.style, {
      position: "fixed",
      width: "26px",
      height: "26px",
      margin: "-13px 0 0 -13px",
      borderRadius: "50%",
      background: "rgba(43,46,45,.35)",
      pointerEvents: "none",
      display: "none",
    });
    // 끌기 시연: 화면 아래쪽 가운데(엄지 자리)에 동그라미 · 손잡이 · 손가락. 손가락을 받지 않는다
    this.coach = document.createElement("div");
    this.coach.setAttribute("aria-hidden", "true");
    Object.assign(this.coach.style, {
      position: "fixed",
      left: "50%",
      bottom: "calc(17% + env(safe-area-inset-bottom))",
      width: `${COACH_RING}px`,
      height: `${COACH_RING}px`,
      marginLeft: `${-COACH_RING / 2}px`,
      boxSizing: "border-box",
      borderRadius: "50%",
      border: "2.5px solid rgba(255,255,255,.92)",
      background: "rgba(43,46,45,.16)",
      boxShadow: "0 2px 10px rgba(0,0,0,.22)",
      pointerEvents: "none",
    });
    this.coachKnob = document.createElement("div");
    Object.assign(this.coachKnob.style, {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "28px",
      height: "28px",
      margin: "-14px 0 0 -14px",
      borderRadius: "50%",
      background: "rgba(255,255,255,.95)",
      boxShadow: "0 1px 5px rgba(0,0,0,.3)",
    });
    this.coachHand = document.createElement("div");
    this.coachHand.innerHTML = HAND_ICON;
    Object.assign(this.coachHand.style, {
      position: "absolute",
      // 검지 끝이 손잡이 가운데에 오게
      left: "50%",
      top: "50%",
      margin: "-4px 0 0 -19px",
      filter: "drop-shadow(0 2px 4px rgba(0,0,0,.3))",
    });
    this.coach.append(this.coachKnob, this.coachHand);
    this.drawCoach();
    this.talk = document.createElement("div");
    Object.assign(this.talk.style, {
      position: "fixed",
      left: "50%",
      top: "110px",
      transform: "translate(-50%, -100%)",
      maxWidth: "230px",
      background: "#fff",
      borderRadius: "14px",
      padding: "9px 13px",
      fontSize: "13px",
      lineHeight: "1.45",
      fontFamily: HUD_FONT,
      color: "#2b2e2d",
      boxShadow: "0 3px 14px rgba(0,0,0,.12)",
      opacity: "0",
      transition: "opacity .25s",
      pointerEvents: "none",
      textAlign: "center",
    });
    this.talkText = document.createElement("span");
    const tail = document.createElement("div");
    Object.assign(tail.style, {
      position: "absolute",
      left: "50%",
      bottom: "-6px",
      width: "12px",
      height: "12px",
      marginLeft: "-6px",
      background: "#fff",
      transform: "rotate(45deg)",
    });
    this.talk.append(this.talkText, tail);
    parent.append(this.hint, this.coach, this.stick, this.knob, this.talk);
  }

  /**
   * 먼저 읽혀야 하는 안내(놀이의 목표): seconds 초 띄우고, 처음 guard 초 동안은 다른 안내(랜드마크·고래·놀이기구)가 덮지 못한다
   */
  sayFirst(text: string, seconds: number, guard: number) {
    this.guard = 0;
    this.say(text, seconds);
    this.guard = guard;
  }

  /** 안내 한 줄을 띄운다(seconds 초, 없으면 2.2초). 먼저 읽혀야 하는 안내가 지키는 동안은 띄우지 않는다 */
  say(text: string, seconds = 2.2) {
    if (this.guard > 0) return;
    this.hint.textContent = text;
    this.hint.style.opacity = "1";
    this.toast = seconds;
  }

  /** 이 안내(key)는 처음 한 번만 */
  sayOnce(key: string, text: string) {
    // 지키는 동안 지나간 안내는 '했다'고 치지 않는다 — 다음에 다시 만나면 그때 한다
    if (this.said.has(key) || this.guard > 0) return;
    this.said.add(key);
    this.say(text);
  }

  /** 안내 글자를 숨긴다(끌거나 칙 하면) */
  hideHint() {
    this.hint.style.opacity = "0";
  }

  /** 끌기 시연을 끝낸다(처음 끌었다 · 방향키로 움직였다) — 다시 나오지 않는다 */
  endCoach() {
    if (this.isCoached) return;
    this.isCoached = true;
    this.coach.style.display = "none";
  }

  /** 끌기 시연의 손잡이가 지금 밀려 올라간 거리(px) — 시험이 읽는다 */
  get coachLift(): number {
    return this.coachUp;
  }

  /** 끌기 동그라미를 흐리게(놀이기구에 붙잡혀 끌기가 먹지 않는 동안) 또는 제 진하기로 */
  dimStick(dim: boolean) {
    const opacity = dim ? String(STICK_DIM) : "1";
    if (this.stick.style.opacity === opacity) return;
    this.stick.style.opacity = this.knob.style.opacity = opacity;
  }

  /** 소리 끄기 단추를 단다: 누르면 onToggle(끌지)를 부르고 모양을 바꾼다. 누르는 칸 44px(캔버스 끌기와 겹치지 않는다) */
  showMuteToggle(muted: boolean, onToggle: (muted: boolean) => void) {
    if (this.mute) return;
    const b = document.createElement("button");
    b.type = "button";
    Object.assign(b.style, {
      position: "fixed",
      top: "calc(8px + env(safe-area-inset-top))",
      right: "calc(8px + env(safe-area-inset-right))",
      width: "44px",
      height: "44px",
      padding: "0",
      border: "0",
      borderRadius: "50%",
      background: "transparent",
      color: "#fff",
      filter: ICON_SHADOW,
      cursor: "pointer",
      touchAction: "manipulation",
    });
    let isMuted = muted;
    const draw = () => {
      b.innerHTML = isMuted ? SPEAKER_OFF : SPEAKER_ON;
      const label = isMuted ? "소리 켜기" : "소리 끄기",
        pressed = String(isMuted);
      b.setAttribute("aria-label", label);
      b.setAttribute("aria-pressed", pressed);
    };
    draw();
    b.addEventListener("click", () => {
      isMuted = !isMuted;
      draw();
      onToggle(isMuted);
    });
    this.mute = b;
    this.parent.append(b);
  }

  /**
   * 나가기 단추를 단다(왼쪽 위 — 소리 단추의 맞은편, 누르는 칸 44px): 놀이 도중에도, 성공 판을 닫고 계속 놀 때도 나갈 길이 있게.
   * 누르면 onLeave(어디로 나가는지는 놀이를 연 쪽이 정한다)
   */
  showLeave(onLeave: () => void) {
    if (this.leave) return;
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = LEAVE_ICON;
    b.setAttribute("aria-label", "나가기");
    Object.assign(b.style, {
      position: "fixed",
      top: "calc(8px + env(safe-area-inset-top))",
      left: "calc(8px + env(safe-area-inset-left))",
      width: "44px",
      height: "44px",
      padding: "0",
      border: "0",
      borderRadius: "50%",
      background: "transparent",
      color: "#fff",
      filter: ICON_SHADOW,
      cursor: "pointer",
      touchAction: "manipulation",
    });
    b.addEventListener("click", () => onLeave());
    this.leave = b;
    this.parent.append(b);
  }

  /** 말풍선을 띄운다 */
  showTalk(text: string) {
    this.talkText.textContent = text;
    this.talk.style.opacity = "1";
  }

  /** 말풍선을 화면의 (x, y) 위에 둔다(꼬리가 그 자리를 가리킨다) */
  placeTalk(x: number, y: number) {
    this.talk.style.left = `${x}px`;
    this.talk.style.top = `${y}px`;
  }

  /** 말풍선을 숨긴다 */
  hideTalk() {
    this.talk.style.opacity = "0";
  }

  /**
   * 꾸미기 씬 동안은 안내 줄·말풍선·나가기 단추·끌기 시연을 숨기고(씬을 닫으면 돌아온다 — 그 자리에는 씬의 되돌리기 단추가 있다),
   * 소리 단추는 무대 위 오른쪽 위 단추(아무거나) 왼쪽으로 옮긴다 — 배경 음악이 도는 동안 끌 수 있어야 한다
   */
  setStudio(on: boolean) {
    this.inStudio = on;
    const display = on ? "none" : "";
    for (const el of [this.hint, this.talk]) el.style.display = display;
    if (!this.isCoached) this.coach.style.display = display;
    // 꾸미는 동안에도 나갈 수 있다 — 옷장 무대(화면을 덮는다) 위로 올린다
    // 옷장 바탕은 밝다 — 흰 단추는 안 보이니 그동안은 짙은 초록으로
    const tint = { color: on ? STUDIO_INK : "#fff", filter: on ? "none" : ICON_SHADOW };
    const above = on ? "4" : "";
    if (this.leave) Object.assign(this.leave.style, tint, { zIndex: above });
    const mute = this.mute;
    if (!mute) return;
    Object.assign(mute.style, tint, {
      top: on ? "calc(15px + env(safe-area-inset-top))" : "calc(8px + env(safe-area-inset-top))",
      right: on
        ? "calc(122px + env(safe-area-inset-right))"
        : "calc(8px + env(safe-area-inset-right))",
      zIndex: on ? "4" : "",
    });
  }

  /** 꾸미기 씬이 열려 있나 — 게임 위에 따로 얹은 화면(물풍선 놀이)이 같이 숨는다 */
  get isInStudio(): boolean {
    return this.inStudio;
  }

  /** 지금 말풍선의 글(시험 창구가 읽는다) */
  get talkLine(): string {
    return this.talkText.textContent ?? "";
  }

  /** 안내가 시간이 다 되면 사라지고, 끌기 시연의 손가락이 민다 */
  update(f: Frame) {
    if (!this.isCoached && !this.inStudio && !REDUCED_MOTION) {
      this.coachClock = (this.coachClock + f.dt) % COACH_LOOP;
      this.drawCoach();
    }
    if (this.guard > 0) this.guard -= f.dt;
    if (this.toast <= 0) return;
    this.toast -= f.dt;
    if (this.toast <= 0) this.hideHint();
  }

  /** 안내 글자와 동그라미를 지운다 */
  dispose() {
    this.hint.remove();
    this.coach.remove();
    this.stick.remove();
    this.knob.remove();
    this.talk.remove();
    this.mute?.remove();
    this.leave?.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  // 끌기 시연의 한 장면: 손가락이 가운데에 닿고(나타남) → 위로 밀고 → 잠깐 머물다 → 뗀다(사라짐).
  // 움직임 줄이기면 밀어 올린 그림으로 서 있는다
  private drawCoach() {
    const t = REDUCED_MOTION ? COACH_HOLD : this.coachClock;
    let lift = 1,
      alpha = 1;
    if (t < COACH_IN) {
      lift = 0;
      alpha = t / COACH_IN;
    } else if (t < COACH_PUSH) {
      const along = (t - COACH_IN) / (COACH_PUSH - COACH_IN);
      // 처음에 빠르고 끝에서 느려지게
      lift = 1 - (1 - along) * (1 - along);
    } else if (t > COACH_HOLD) alpha = 1 - (t - COACH_HOLD) / (COACH_LOOP - COACH_HOLD);
    this.coachUp = lift * COACH_REACH;
    const shift = `translateY(${(-this.coachUp).toFixed(1)}px)`,
      shown = alpha.toFixed(2);
    this.coachKnob.style.transform = this.coachHand.style.transform = shift;
    this.coachKnob.style.opacity = this.coachHand.style.opacity = shown;
  }
}
