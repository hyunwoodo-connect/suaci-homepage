import type { BundleAddress } from "@/lib/asset-kit/manifest";
import { assetUrl } from "@/lib/asset-kit/manifest";

// 소리: 브라우저는 사람이 건드리기 전에는 소리를 막으므로 첫 손짓에 장치를 깨우고 배경 음악을 튼다.
// 끄기는 이 기기에 기억하고, 꺼져 있거나 탭이 숨으면 장치를 멈춘다.
// 아이폰은 무음 스위치가 웹 소리를 끈다 → 나는 동안만 소리 세션을 '재생'으로 두고, 멈추면 돌려 다른 앱의 음악이 다시 돌게 한다

/** 소리 끄기는 게임마다가 아니라 refresh 전체의 것 — 한 게임에서 끄면 다음 게임도 조용하다 */
export const MUTED_KEY = "suaci.refresh.muted";

const UNLOCK_EVENTS = ["pointerdown", "touchend", "keydown"] as const;

/** 이어 도는 배경 음악(bgm.mp3). from 과 from + seconds 는 같은 박자여야 이음새가 들리지 않는다 */
export interface MusicLoop {
  volume: number;
  from: number;
  seconds: number;
}

/** 한 게임의 소리: 파일은 <이름>.mp3, volumes 의 값은 크기 */
export interface SoundSet<Key extends string> {
  /** 게임 ID */
  id: string;
  bundle: BundleAddress;
  volumes: Readonly<Record<Key, number>>;
  /** 없으면 배경 음악 없이 논다(박자를 게임이 직접 치는 게임) */
  music?: MusicLoop;
}

/** 소리판 */
export class Sounds<Key extends string> {
  private ctx: AudioContext | null = null;
  private isUnlocked = false;
  private readonly mutedKey: string;
  private muted: boolean;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly unlock = () => this.wake();
  private readonly follow = () => this.applyState();

  constructor(private readonly set: SoundSet<Key>) {
    this.mutedKey = MUTED_KEY;
    this.muted = readMuted(this.mutedKey);
    for (const type of UNLOCK_EVENTS)
      addEventListener(type, this.unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", this.follow);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** 끄기·켜기(이 기기에 기억한다) */
  setMuted(muted: boolean) {
    this.muted = muted;
    writeMuted(this.mutedKey, muted);
    this.applyState();
  }

  /** 효과음 한 번(rate: 빠르기이자 음높이) */
  play(key: Key, rate = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    void this.load(ctx, key).then((buffer) => {
      if (!buffer || this.ctx !== ctx) return;
      const source = this.connect(ctx, buffer, this.set.volumes[key]);
      source.playbackRate.value = rate;
      source.start();
    });
  }

  /** 듣기를 그치고 장치를 닫는다 */
  dispose() {
    for (const type of UNLOCK_EVENTS) removeEventListener(type, this.unlock, { capture: true });
    document.removeEventListener("visibilitychange", this.follow);
    const ctx = this.ctx;
    this.ctx = null;
    setAudioSession("auto");
    if (ctx) void ctx.close();
  }

  /* ─── 내부 ─────────────────────────── */

  // 손짓: 처음이면 장치를 만들고 소리를 받아 둔다. 그 뒤에는 멈춘 장치를 다시 깨운다(iOS)
  private wake() {
    this.isUnlocked = true;
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      for (const key of Object.keys(this.set.volumes)) void this.load(ctx, key);
      const { music } = this.set;
      if (music)
        void this.load(ctx, "bgm").then((buffer) => {
          if (!buffer || this.ctx !== ctx) return;
          const { volume, from, seconds } = music;
          const source = this.connect(ctx, buffer, volume);
          source.loop = true;
          source.loopStart = from;
          source.loopEnd = from + seconds;
          source.start();
        });
    }
    this.applyState();
  }

  private applyState() {
    const ctx = this.ctx;
    if (!ctx || !this.isUnlocked) return;
    const isSilent = this.muted || document.hidden;
    const session = isSilent ? "auto" : "playback";
    setAudioSession(session);
    if (isSilent) void ctx.suspend();
    else if (ctx.state !== "running") void ctx.resume();
  }

  private connect(ctx: AudioContext, buffer: AudioBuffer, volume: number): AudioBufferSourceNode {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(ctx.destination);
    return source;
  }

  // 한 번만 받아 푼다(못 받으면 그 소리는 없는 것으로 — 게임은 그대로 간다)
  private load(ctx: AudioContext, key: string): Promise<AudioBuffer | null> {
    const known = this.buffers.get(key);
    if (known) return known;
    const url = assetUrl(this.set.bundle, `${key}.mp3`);
    const job = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => null);
    this.buffers.set(key, job);
    return job;
  }
}

/* ─── 내부 ─────────────────────────── */

function readMuted(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeMuted(key: string, muted: boolean) {
  try {
    if (muted) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {}
}

// 사파리의 소리 세션(창구가 없는 브라우저는 그대로)
function setAudioSession(type: "playback" | "auto") {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession && audioSession.type !== type) audioSession.type = type;
}
