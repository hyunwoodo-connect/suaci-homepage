import * as THREE from "three";

import { createAssetLoader } from "@/lib/asset-kit/load";
import type { Manifest } from "@/lib/asset-kit/manifest";

import { REFRESH_BUNDLE } from "./bundle";
import { Crown } from "./crown";
import type { Step } from "./dance";
import { Dancer, stepOf } from "./dance";
import { legacyAvatar } from "./legacy-record";
import { AvatarModels } from "./models";
import { readLook } from "./outfit";
import { blankOutfit } from "./outfit-shader";
import { AVATAR_BODY } from "./parts";
import { AvatarProfile } from "./profile";
import { emptyAvatarRecord, MemoryAvatarStore } from "./record";
import type { RigHandle } from "./rig";
import { setupRig } from "./rig";
import { isleOf } from "./sets";
import { createShadow, createStage } from "./stage";
import { Wardrobe } from "./wardrobe";

// 여러 사람의 아바타를 한 그림에 나란히 세운다 — 시상대와 도전장의 승패가 쓴다.
// 남의 차림은 받은 값으로만 입히고 이 기기의 기록은 건드리지 않는다

/** 기분: 춤춘다 · 이겨서 자꾸 뛴다 · 져서 고개를 떨군다 */
export type Mood = "dance" | "cheer" | "slump";

/** 발밑의 단 */
interface Podium {
  height: number;
  color: string;
  /** 앞면에 적는 등수 */
  rank: number;
}

/** 한 자리 */
export interface LineupSpot {
  /** 입을 것(서버나 기기에서 온 값 그대로 — 모르는 옷은 버린다). 없으면 사람 없이 단만 선다 */
  look?: object;
  /** 가운데에서 옆으로(m) */
  x: number;
  mood: Mood;
  isCrowned?: boolean;
  podium?: Podium;
}

/** 그림에 담을 폭(m)과, 그림의 아래 끝에 올 높이(m) */
export interface LineupView {
  width: number;
  bottom: number;
}

/** 아바타의 키 가운데에서 발까지(m) */
const SOLE = 0.8;
/** 몸을 담은 틀이 단 위에 설 때 발이 닿는 높이 */
const GROUND = -SOLE;
const PODIUM_WIDTH = 1.02,
  PODIUM_DEPTH = 0.9;
/** 이긴 사람이 다시 뛰기까지(초) */
const CHEER_EVERY = 1.5;
const FOV = 13,
  HALF_FOV = FOV / 2;

/** 사람들을 세우고 그린다. 돌려준 것을 부르면 모두 치운다 */
export function openLineup(
  canvas: HTMLCanvasElement,
  manifest: Manifest,
  spots: readonly LineupSpot[],
  view: LineupView,
): () => void {
  const stage = createStage(canvas, true);
  const { renderer, scene, camera } = stage;
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const people = spots.map((spot) => new Person(scene, manifest, spot, isStill));
  let stopped = false,
    isVisible = true,
    raf = 0,
    last = 0;
  camera.fov = FOV;

  const fit = () => {
    stage.resize();
    // 폭을 꼭 맞춘다 — 아래에 글자로 적는 이름이 제 사람 밑에 온다
    const half = THREE.MathUtils.degToRad(HALF_FOV),
      slope = Math.tan(half),
      far = view.width / 2 / slope / camera.aspect,
      tall = view.width / camera.aspect,
      middle = view.bottom + tall / 2;
    camera.position.set(0, middle, far);
    camera.updateMatrixWorld();
  };
  const draw = (dt: number) => {
    for (const person of people) person.step(dt);
    renderer.render(scene, camera);
  };
  const tick = (now: number) => {
    raf = 0;
    if (stopped) return;
    const elapsed = (now - last) / 1000;
    last = now;
    // 다른 탭에 다녀온 뒤 몸짓이 튀지 않게 자른다
    const dt = Math.min(0.1, elapsed);
    draw(dt);
    if (isVisible) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (stopped || !isVisible || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const sizer = new ResizeObserver(() => {
    if (stopped) return;
    fit();
    draw(0);
  });
  sizer.observe(canvas);
  const watcher = new IntersectionObserver((entries) => {
    isVisible = entries[entries.length - 1].isIntersecting;
    wake();
  });
  watcher.observe(canvas);
  fit();
  wake();
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    sizer.disconnect();
    watcher.disconnect();
    for (const person of people) person.dispose();
    stage.dispose();
  };
}

/* ─── 내부 ─────────────────────────── */

/** 한 자리에 선 사람과 발밑의 단 */
class Person {
  private readonly root = new THREE.Group();
  private readonly dancer: Dancer;
  private readonly shadow = createShadow();
  private readonly crown: Crown | null = null;
  private readonly models: AvatarModels | null = null;
  private readonly trash: { dispose(): void }[] = [];
  private rig: RigHandle | null = null;
  private time = 0;
  private cheering = 0;

  constructor(
    scene: THREE.Scene,
    manifest: Manifest,
    private readonly spot: LineupSpot,
    private readonly isStill: boolean,
  ) {
    const { look, x, podium, isCrowned } = spot;
    this.dancer = new Dancer(isStill);
    this.root.position.x = x;
    scene.add(this.root);
    const floor = podium?.height ?? 0;
    if (podium) this.build(podium);
    this.shadow.position.y = floor + 0.012;
    this.shadow.visible = false;
    this.root.add(this.shadow);
    if (!look) return;
    const body = new THREE.Group();
    body.position.y = floor + SOLE;
    // 몸이 옷보다 먼저 온다 — 다 입을 때까지 감춘다
    body.visible = false;
    this.root.add(body);
    if (isCrowned) {
      this.crown = new Crown();
      body.add(this.crown.root);
      this.crown.root.visible = false;
    }
    this.models = this.dress(body, manifest, look);
  }

  step(dt: number) {
    const { rig, spot, dancer } = this;
    if (!rig) return;
    if (!this.isStill) this.time += dt;
    this.crown?.step(this.time);
    if (spot.mood === "slump") {
      const sad = slumped(this.time);
      rig.dance(sad, GROUND, 0);
      return;
    }
    this.cheering -= dt;
    if (spot.mood === "cheer" && this.cheering <= 0) {
      this.cheering = CHEER_EVERY;
      dancer.next();
    }
    const { step, lift } = dancer.step(dt);
    rig.dance(step, GROUND, lift);
  }

  dispose() {
    this.shadow.geometry.dispose();
    this.shadow.material.map?.dispose();
    this.shadow.material.dispose();
    this.crown?.dispose();
    this.models?.dispose();
    for (const piece of this.trash) piece.dispose();
    this.root.removeFromParent();
  }

  private dress(body: THREE.Group, manifest: Manifest, raw: object): AvatarModels {
    const look = readLook(raw);
    // 사람마다 모델을 따로 받는다 — 같은 몸을 둘이 나눠 쓰면 한 사람만 보인다(파일은 브라우저가 한 번만 받는다)
    const loader = createAssetLoader(REFRESH_BUNDLE, manifest);
    const outfit = blankOutfit();
    const models = new AvatarModels(manifest, loader, outfit);
    const waiting: ((rig: RigHandle) => void)[] = [];
    let arrived: RigHandle | null = null;
    setupRig(models, { tiltG: body, standIns: [] }, (rig) => {
      arrived = rig;
      for (const cb of waiting.splice(0)) cb(rig);
    });
    const owner = {
      whenRig(cb: (rig: RigHandle) => void) {
        if (arrived) cb(arrived);
        else waiting.push(cb);
      },
    };
    const record = { ...emptyAvatarRecord(), look, dressed: true },
      store = new MemoryAvatarStore(record);
    const profile = new AvatarProfile(store, legacyAvatar);
    const wardrobe = new Wardrobe(outfit, owner, profile, {
      dressNewcomer: false,
      rand: Math.random,
      locks: () => new Map(),
    });
    wardrobe.useLoader(loader);
    void wardrobe.ready
      .then(() => {
        const worn = wardrobe.assetKeys();
        return loader.loadMany([AVATAR_BODY, ...worn], (key, asset) => {
          if (asset.kind === "model") models.deliver(key, asset.scene);
        });
      })
      .then(() => {
        // 옷까지 다 온 뒤에 선다 — 맨몸이 먼저 보이지 않게
        const isle = isleOf(look.suit);
        this.dancer.setIsle(isle);
        this.rig = arrived;
        body.visible = arrived !== null;
        this.shadow.visible = arrived !== null;
        if (this.crown) this.crown.root.visible = arrived !== null;
      })
      .catch(() => {});
    return models;
  }

  private build({ height, color, rank }: Podium) {
    const box = new THREE.BoxGeometry(PODIUM_WIDTH, height, PODIUM_DEPTH),
      paint = new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
      block = new THREE.Mesh(box, paint);
    block.position.y = height / 2;
    const map = numeral(rank),
      sheet = new THREE.PlaneGeometry(0.4, 0.4),
      ink = new THREE.MeshBasicMaterial({ map, transparent: true }),
      number = new THREE.Mesh(sheet, ink);
    number.position.y = height / 2;
    number.position.z = PODIUM_DEPTH / 2 + 0.004;
    this.root.add(block, number);
    this.trash.push(box, paint, map, sheet, ink);
  }
}

// 고개를 떨구고 무릎이 풀린 채 천천히 숨 쉰다
function slumped(time: number): Step {
  const slow = time * 1.7,
    sigh = Math.sin(slow) * 0.03,
    still = stepOf("stand", 0),
    arm = { sw: 0.2, low: 0.5, bend: 0.06 };
  return { ...still, nod: 0.42 + sigh, crouch: 0.16 + sigh, left: arm, right: arm };
}

// 단의 앞면에 적는 등수
function numeral(rank: number): THREE.CanvasTexture {
  const size = 128,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#08341e";
    pen.font = `900 ${size * 0.9}px Geist, sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const text = String(rank);
    pen.fillText(text, half, half);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
