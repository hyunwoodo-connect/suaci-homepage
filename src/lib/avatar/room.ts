import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { LoadedAsset } from "@/lib/asset-kit/load";
import { createAssetLoader } from "@/lib/asset-kit/load";
import type { Manifest } from "@/lib/asset-kit/manifest";

import { AVATAR_BUNDLE, avatarAssetUrl } from "./bundle";
import { closetLabels } from "./closet-labels";
import { Dancer } from "./dance";
import { legacyAvatar } from "./legacy-record";
import { AvatarModels } from "./models";
import { blankOutfit } from "./outfit-shader";
import { AVATAR_BODY } from "./parts";
import { AvatarProfile } from "./profile";
import { emptyAvatarRecord, LocalAvatarStore, MemoryAvatarStore } from "./record";
import type { RigHandle } from "./rig";
import { setupRig } from "./rig";
import type { AvatarLook, BodyId, Locks } from "./outfit";
import { isleOf } from "./sets";
import type { PoseInput } from "./rig-pose";
import type { StudioHost } from "./studio";
import { Studio } from "./studio";
import { Wardrobe } from "./wardrobe";

// 아바타의 방: refresh 의 내 섬에 내 아바타를 세우고 그 자리에서 꾸민다.
// 평소에는 무대(RoomSet)가 카메라와 손짓을 맡고, 옷장을 열면 꾸미기 씬(studio)이 카메라를 잡는다. 차림은 놀이와 같은 기록이라 어느 놀이에서든 그대로 나온다.
// 방은 장면·카메라·빛을 내주고 프레임을 돌리기만 한다

/** 화면이 섬에 맞출 것: 하늘 아래쪽 색(무대 아래로 이어진다)과 밤인지(위에 얹은 글자색) */
export interface IsleMood {
  low: number;
  isNight: boolean;
}

/** 방에 차린 무대가 받는 것 */
export interface SetParts {
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  /** 아바타를 담은 틀 — 무대가 돌린다(옷장을 열면 방이 앞을 보게 되돌린다) */
  avatar: THREE.Group;
  /** 아바타를 톡 눌렀다 — 폴짝 뛰며 다음 춤을 춘다 */
  poke(): void;
  /** 손으로 밀었다 */
  onTurn(): void;
  /** 무대의 손짓을 받아도 되나(그리기 시작했고 옷장이 닫혀 있다) */
  canPlay(): boolean;
  /** 둘레에 세울 모델을 받는다. 하나 올 때마다 onEach — 못 받은 것은 그 자리만 빈다 */
  load(keys: readonly string[], onEach: (key: string, model: THREE.Object3D) => void): void;
  /** 지금 차림(입어 보는 것도) — 사는 섬이 여기 있다 */
  look(): Readonly<AvatarLook>;
  /** 아직 받지 못한 것 */
  locks(): Locks;
  /** 섬이 바뀌었다 */
  onIsle(mood: IsleMood): void;
  /** 움직임 줄이기를 켰다 */
  isStill: boolean;
}

/** 방에 차린 무대: 옷장이 닫혀 있는 동안 카메라와 둘레의 것을 맡는다 */
export interface RoomSet {
  /** isDressing: 옷장이 열려 있다 — 카메라는 옷장이 잡고, 무대는 제 것만 움직인다 */
  step(dt: number, camera: THREE.PerspectiveCamera, isDressing: boolean): void;
  dispose(): void;
}

/** 방을 여는 값 */
interface RoomOptions {
  /** 방을 여는 화면의 언어(옷장 글자) */
  locale: string;
  /** 아직 받지 못한 것(지금 — 놀이를 깨면 열리는 옷) */
  locks: () => Locks;
  /** 아바타 둘레에 차릴 무대 */
  set: (parts: SetParts) => RoomSet;
  /** 남의 섬에 놀러 왔다: 그 사람의 차림. 이 기기의 기록은 읽지도 쓰지도 않는다 */
  visiting?: AvatarLook;
}

/** 방을 여는 쪽(화면)에 알리는 것 */
interface RoomHandlers {
  /** 몸과 지금 차림을 받아 그리기 시작했다 */
  onReady(): void;
  /** 옷장이 열리고 닫힐 때(완성을 누르면 닫힌다) */
  onToggle(isOpen: boolean): void;
  /** 밀어서 돌리기 시작했다(돌려 볼 수 있다는 안내를 거둘 때) */
  onTurn(): void;
  /** 섬이 바뀌었다(처음 세울 때도) */
  onIsle(mood: IsleMood): void;
  /** 아직 고른 적 없는 사람인가(그리기 시작할 때와 기록이 바뀌었을 때) */
  onNewcomer(isNew: boolean, body: BodyId): void;
  /** 몸을 받지 못했다 */
  onFail(): void;
}

/** 열려 있는 방 */
export interface OpenRoom {
  /** 옷장을 연다(그리기 시작한 뒤에만 열린다) */
  dress(): void;
  /** 옷장을 닫는다(완성 단추와 같다) */
  finish(): void;
  /** 밖에서 바뀐 기록(계정에서 내려온 차림)으로 갈아입는다 */
  refit(): void;
  /** 몸을 고른다 — 바로 갈아입고 폴짝 뛴다 */
  chooseBody(body: BodyId): void;
  /** 고른 몸으로 정했다(다시 묻지 않는다) */
  settleBody(): void;
  /** 지금 섬의 사진. 그리기 전이면 null */
  photo(): HTMLCanvasElement | null;
  /** 멈추고 그리던 것·지켜보던 것·DOM 을 치운다 */
  stop(): void;
}

/** 하늘빛·땅빛과 그 세기, 해의 세기 — 놀이(틈)의 꾸미기 씬과 같은 밝기 */
const SKY_LIGHT = 0xffffff,
  GROUND_LIGHT = 0xd2d5d4,
  SKY_POWER = 2.0,
  SUN_POWER = 1.3;
/** 땅의 높이(아바타를 담은 틀 기준)와, 보드를 탔을 때 떠 있는 높이(m) */
const GROUND = -0.8,
  BOARD_LIFT = 0.36;
/** 발밑 그림자: 반지름(m)·짙기, 땅에서 조금 위(같은 높이면 두 면이 겹쳐 깨져 보인다) */
const SHADOW_RADIUS = 0.72,
  SHADOW_INK = 0.2,
  SHADOW_Y = -0.785;

/**
 * 방을 연다: 기록을 읽어 차림을 정하고, 몸과 그 차림의 부품·무늬를 받은 뒤 그리기 시작한다.
 * 나머지 부품·무늬는 옷장을 열 때 뒤에서 받는다(고르는 순간 바로 입게)
 */
export function openAvatarRoom(
  canvas: HTMLCanvasElement,
  manifest: Manifest,
  options: RoomOptions,
  on: RoomHandlers,
): OpenRoom {
  const stage = createStage(canvas);
  const { renderer, scene, camera } = stage;
  const loader = createAssetLoader(AVATAR_BUNDLE, manifest);
  const outfit = blankOutfit();
  const models = new AvatarModels(manifest, loader, outfit);
  // 아바타가 선 자리: 장면의 가운데에서 위(+y)를 이고 앞(+z)을 본다
  const tiltG = new THREE.Group();
  scene.add(tiltG);
  let rig: RigHandle | null = null;
  const rigWaiting: ((rig: RigHandle) => void)[] = [];
  const avatar = {
    tiltG,
    whenRig(cb: (rig: RigHandle) => void) {
      if (rig) cb(rig);
      else rigWaiting.push(cb);
    },
  };
  setupRig(models, { tiltG, standIns: [] }, (arrived) => {
    rig = arrived;
    for (const cb of rigWaiting.splice(0)) cb(arrived);
  });
  let isDressing = false;
  // 움직임 줄이기를 켠 사람에게는 춤과 저절로 돌기를 멈춰 둔다
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dancer = new Dancer(isStill);
  const { visiting } = options;
  const theirs = { ...emptyAvatarRecord(), look: visiting ?? null, dressed: true };
  const store = visiting ? new MemoryAvatarStore(theirs) : new LocalAvatarStore();
  const profile = new AvatarProfile(store, legacyAvatar);
  // 처음 온 사람은 아무 차림이나 입고 서 있다 — 꾸미지 않고 놀이에 들어가도 그 차림으로 나온다
  const wardrobe = new Wardrobe(outfit, avatar, profile, {
    dressNewcomer: true,
    rand: () => Math.random(),
    locks: options.locks,
  });
  wardrobe.useLoader(loader);
  const urlOf = (key: string) => avatarAssetUrl(manifest, key);
  const host: StudioHost = {
    camera,
    avatar: tiltG,
    labels: closetLabels(options.locale),
    locks: options.locks,
    need: (key) => models.need(key),
    onToggle(isOpen) {
      isDressing = isOpen;
      dancer.setLively(!isOpen);
      tiltG.rotation.y = 0;
      on.onToggle(isOpen);
    },
    onPicked: (tab) => dancer.react(tab),
    onDance: () => dancer.next(),
  };
  const parent = canvas.parentElement ?? document.body;
  const studio = new Studio(host, wardrobe, parent, urlOf);

  const shadow = createShadow();
  shadow.position.y = SHADOW_Y;
  scene.add(shadow);

  let stopped = false,
    isStarted = false,
    isVisible = true,
    raf = 0,
    last = 0;
  const poke = () => dancer.next();
  const canPlay = () => isStarted && !isDressing && !stopped;
  const onTurn = () => on.onTurn();
  const load: SetParts["load"] = (keys, onEach) => {
    void loader.loadMany(keys, (key, asset) => {
      if (!stopped && asset.kind === "model") onEach(key, asset.scene);
    });
  };
  const look = () => wardrobe.look;
  const { locks } = options;
  const onIsle = (mood: IsleMood) => on.onIsle(mood);
  const mine = { avatar: tiltG, look, locks, poke };
  const set = options.set({ scene, canvas, ...mine, onTurn, onIsle, canPlay, load, isStill });
  // 보드를 탄 아바타의 몸짓: 제자리에서 둥실 떠 있는다
  const frame: PoseInput = { dt: 0, tot: 0, vy: 0, air: 0, fx: 0, time: 0 };
  const step = (dt: number) => {
    frame.dt = dt;
    if (!isStill) frame.time += dt;
    const hasBoard = wardrobe.look.board !== "";
    const isle = isleOf(wardrobe.look.suit);
    dancer.setIsle(isle);
    const { step: pose, lift } = dancer.step(dt);
    // 보드를 탄 사람은 떠서 타고, 나머지는 땅을 딛고 춤춘다
    if (hasBoard) {
      rig?.pose(frame);
      if (rig) {
        rig.hold.position.x = 0;
        rig.hold.position.y += BOARD_LIFT + lift;
      }
    } else rig?.dance(pose, GROUND, lift);
    studio.update();
    set.step(dt, camera, isDressing);
    renderer.render(scene, camera);
  };
  const tick = (now: number) => {
    raf = 0;
    if (stopped) return;
    const elapsed = (now - last) / 1000;
    last = now;
    // 한 프레임은 길어도 0.1 초로 자른다(다른 탭에 다녀온 뒤 몸짓이 튀지 않게)
    const dt = Math.min(0.1, elapsed);
    step(dt);
    // 화면 밖으로 밀려 올라가 있는 동안은 그리지 않는다
    if (isVisible) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (stopped || !isStarted || !isVisible || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  // 틀의 크기가 바뀌면(창 크기, 옷장을 열어 화면 가득 커질 때) 그 크기로 다시 그린다 — 크기를 바꾸면 그림이 비므로 바로
  const sizer = new ResizeObserver(() => {
    if (stopped) return;
    stage.resize();
    // 몸을 받기 전에는 빈 장면(배경색)만 — 그리지 않은 캔버스는 브라우저에 따라 검게 보인다
    if (isStarted) step(0);
    else renderer.render(scene, camera);
  });
  sizer.observe(canvas);
  const watcher = new IntersectionObserver((entries) => {
    // 한 번에 여러 알림이 오면 마지막 것이 지금이다
    const latest = entries[entries.length - 1];
    isVisible = latest.isIntersecting;
    wake();
  });
  watcher.observe(canvas);
  const deliver = (key: string, asset: LoadedAsset) => {
    if (asset.kind === "model") models.deliver(key, asset.scene);
  };
  const tellNewcomer = () => {
    const body = wardrobe.look.body === "b" ? "b" : "a";
    on.onNewcomer(wardrobe.isNew, body);
  };
  wardrobe.ready
    .then(() => {
      const wearing = wardrobe.assetKeys();
      return loader.loadMany([AVATAR_BODY, ...wearing], deliver);
    })
    .then(() => {
      if (stopped) return;
      // 몸이 없으면 보여 줄 것이 없다(부품·무늬는 못 받아도 그 자리만 비고 꾸미기는 된다)
      if (!rig) {
        on.onFail();
        return;
      }
      stage.resize();
      isStarted = true;
      on.onReady();
      tellNewcomer();
      wake();
    })
    .catch((err) => {
      console.error("avatar room", err);
      if (!stopped) on.onFail();
    });
  return {
    dress() {
      if (isStarted && !stopped) studio.show(true);
    },
    finish() {
      if (!stopped) studio.show(false);
    },
    refit() {
      if (stopped) return;
      void wardrobe.refit().then(() => {
        if (stopped) return;
        studio.redraw();
        if (isStarted) tellNewcomer();
      });
    },
    chooseBody(body) {
      if (!isStarted || stopped) return;
      wardrobe.chooseBody(body);
      dancer.next();
    },
    settleBody() {
      if (!stopped) wardrobe.markDressed();
    },
    photo() {
      if (!isStarted || stopped) return null;
      // 그린 그림은 다음 프레임에 지워진다 — 그린 자리에서 바로 옮겨 담는다
      step(0);
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext("2d")?.drawImage(canvas, 0, 0);
      return copy;
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      sizer.disconnect();
      watcher.disconnect();
      shadow.removeFromParent();
      shadow.geometry.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      studio.dispose();
      set.dispose();
      models.dispose();
      stage.dispose();
    },
  };
}

/* ─── 내부 ─────────────────────────── */

// 발밑 그림자: 가운데가 짙고 가장자리로 사라지는 둥근 그림자(바닥에 눕힌 원판)
function createShadow(): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
  const size = 128,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    const fade = pen.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, `rgba(20,20,20,${SHADOW_INK})`);
    fade.addColorStop(0.55, `rgba(20,20,20,${SHADOW_INK * 0.45})`);
    fade.addColorStop(1, "rgba(20,20,20,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, size, size);
  }
  const map = new THREE.CanvasTexture(pad),
    geometry = new THREE.CircleGeometry(SHADOW_RADIUS, 40),
    material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

// 그리는 틀: 렌더러·장면·카메라·빛·반사.
function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // 고해상도 화면도 배율 2 까지만 그린다(배율을 올리면 그릴 픽셀 수가 제곱으로 는다)
  const deviceRatio = window.devicePixelRatio || 1;
  const pixelRatio = Math.min(deviceRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const sky = new THREE.HemisphereLight(SKY_LIGHT, GROUND_LIGHT, SKY_POWER);
  // 해는 얼굴 앞 위쪽에서 — 어느 쪽으로 돌려 봐도 얼굴과 옷의 앞이 밝다
  const sun = new THREE.DirectionalLight(SKY_LIGHT, SUN_POWER);
  sun.position.set(3, 7, 6);
  scene.add(sky, sun);
  // 몸과 부품이 바람 넣은 풍선처럼 매끈하게 빛나게 하는 반사
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  scene.environment = envTex;
  return {
    renderer,
    scene,
    camera,
    resize() {
      const width = canvas.clientWidth || innerWidth,
        height = canvas.clientHeight || innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    dispose() {
      envTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
