import * as THREE from "three";

import { AVATAR_BUNDLE } from "@/lib/avatar/bundle";
import { DEFAULT_LOOK } from "@/lib/avatar/outfit";
import { AVATAR_KEY } from "@/lib/avatar/record";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm, reachHand, shoulderAt } from "@/lib/avatar/rig-arm";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { fistCenter, gripHand } from "@/lib/avatar/rig-grip";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import type { Actor } from "@/lib/game-kit/actor";
import { fetchCast } from "@/lib/game-kit/fetch";

// 아바타 자세 시험 화면의 씬(개발 빌드 전용). 아바타 하나를 세우고 자세·보는 쪽·확대할 곳을 골라 한 장씩 그린다.
// 검수는 window.__poseLab 으로 한다: shot(한 장) · sheet(여러 장을 표로 붙인 그림)

/** 자세: 서서 팔 내림 · 두 손으로 가로 막대 · 한 손으로 세로 막대(팔꿈치 90도) · 두 팔 벌림 · 쥔 채 앞뒤로 흔드는 중간 */
export type LabPose = "stand" | "bar" | "ladle" | "spread" | "swing";
/** 보는 쪽: 정면 · 옆 · 뒤 3/4 · 오른팔 쪽에서 본 옆과 뒤(sideR·backR) · 머리카락 밑에서 올려다본 옆(low·lowR) */
export type LabView = "front" | "side" | "back" | "sideR" | "backR" | "low" | "lowR";
/** 확대할 곳: 온몸 · 손 · 팔꿈치 */
export type LabFocus = "body" | "handL" | "handR" | "elbowL" | "elbowR";

/** 표의 한 칸 */
export interface LabCell {
  pose: LabPose;
  view: LabView;
  focus: LabFocus;
}

/** 검수 스크립트가 쓰는 창구 */
interface LabHandle {
  shot(cell: LabCell, isGrip: boolean): void;
  sheet(rows: LabCell[][], isGrip: boolean, size: number): string;
}

declare global {
  interface Window {
    __poseLab?: LabHandle;
  }
}

const CELL = 480;
const SIDES: readonly ArmSide[] = ["left", "right"];
/** 보는 쪽마다 카메라가 서는 방향(아바타는 +z 를 본다) */
const VIEW_WAY: Record<LabView, THREE.Vector3> = {
  front: new THREE.Vector3(0.12, 0.1, 1).normalize(),
  side: new THREE.Vector3(1, 0.1, 0.15).normalize(),
  back: new THREE.Vector3(0.7, 0.2, -0.75).normalize(),
  sideR: new THREE.Vector3(-1, 0.1, 0.15).normalize(),
  backR: new THREE.Vector3(-0.7, 0.2, -0.75).normalize(),
  low: new THREE.Vector3(1, -0.7, 0.3).normalize(),
  lowR: new THREE.Vector3(-1, -0.7, 0.3).normalize(),
};
/** 확대한 칸이 담는 높이(m) — 온몸(1.8)의 여섯 배쯤 */
const CLOSE_TALL = 0.42,
  BODY_TALL = 1.8;
const FOV = 24;

/** 시험 화면을 시작한다. 돌려주는 것은 치우는 함수 */
export function startPoseLab(canvas: HTMLCanvasElement, query: URLSearchParams): () => void {
  let isStopped = false;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(CELL, CELL, true);
  const scene = buildScene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
  saveLook(query);
  const cast = fetchCast({
    bundle: AVATAR_BUNDLE,
    models: { version: AVATAR_BUNDLE.version, assets: {} },
    locks: () => new Map(),
    onProp: () => {},
    onProgress: () => {},
    isStopped: () => isStopped,
  });
  cast
    .then((actor) => {
      if (!actor || !actor.rig) return;
      scene.add(actor.root);
      const lab = new Lab(actor, actor.rig, scene, camera, renderer);
      // 무늬 그림은 옷장이 따로 받는다 — 입혀질 때까지 잠깐 기다린 뒤 열었다고 알린다
      window.setTimeout(() => lab.open(query), 1500);
    })
    .catch((err: unknown) => console.error("pose lab", err));
  return () => {
    isStopped = true;
    delete window.__poseLab;
    renderer.dispose();
  };
}

/* ─── 내부 ─────────────────────────── */

// 주소 값의 차림을 이 기기의 아바타 기록에 적는다(아바타는 그 기록을 읽어 입는다)
function saveLook(query: URLSearchParams) {
  const look = { ...DEFAULT_LOOK };
  look.top = query.get("top") ?? "";
  look.bot = query.get("bot") ?? "";
  look.hand = query.get("hand") ?? "";
  const record = { v: 1, look, dressed: true },
    text = JSON.stringify(record);
  localStorage.setItem(AVATAR_KEY, text);
}

function buildScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe6ee);
  const sky = new THREE.HemisphereLight(0xffffff, 0x9aa3ad, 1.5),
    sun = new THREE.DirectionalLight(0xffffff, 1.6),
    back = new THREE.DirectionalLight(0xffffff, 0.7);
  sun.position.set(1.5, 3, 2.5);
  back.position.set(-1.5, 2, -2.5);
  scene.add(sky, sun, back);
  return scene;
}

class Lab {
  private readonly palms: Record<ArmSide, SkinPoint[]>;
  private readonly bar: THREE.Mesh;
  private readonly rod: THREE.Mesh;
  private readonly at = new THREE.Vector3();
  private readonly other = new THREE.Vector3();
  private isGrip = false;

  constructor(
    private readonly actor: Actor,
    private readonly rig: Rig,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly renderer: THREE.WebGLRenderer,
  ) {
    this.palms = {
      left: handSkinPoints(rig, rig.leftDir),
      right: handSkinPoints(rig, -rig.leftDir),
    };
    const stick = new THREE.CylinderGeometry(0.016, 0.016, 1, 16),
      paint = new THREE.MeshStandardMaterial({ color: 0x2456c8, roughness: 0.5 });
    this.bar = new THREE.Mesh(stick, paint);
    this.rod = new THREE.Mesh(stick, paint);
    scene.add(this.bar, this.rod);
  }

  open(query: URLSearchParams) {
    const pose = (query.get("pose") ?? "stand") as LabPose,
      view = (query.get("view") ?? "front") as LabView,
      focus = (query.get("focus") ?? "body") as LabFocus,
      isGrip = query.get("grip") === "1";
    this.shot({ pose, view, focus }, isGrip);
    window.__poseLab = {
      shot: (cell, grip) => this.shot(cell, grip),
      sheet: (rows, grip, size) => this.sheet(rows, grip, size),
    };
  }

  private shot(cell: LabCell, isGrip: boolean) {
    this.pose(cell.pose, isGrip);
    this.aim(cell.view, cell.focus);
    this.renderer.render(this.scene, this.camera);
  }

  // 칸들을 표로 붙여 #lab-sheet 그림으로 건다(이미 있으면 바꾼다). 돌려주는 것은 "가로x세로"
  private sheet(rows: LabCell[][], isGrip: boolean, size: number): string {
    const wide = Math.max(...rows.map((row) => row.length)),
      sheet = document.createElement("canvas");
    sheet.width = wide * size;
    sheet.height = rows.length * size;
    const pen = sheet.getContext("2d");
    if (!pen) return "";
    this.renderer.setSize(size, size, true);
    rows.forEach((row, r) => {
      row.forEach((cell, c) => {
        this.shot(cell, isGrip);
        const x = c * size,
          y = r * size;
        pen.drawImage(this.renderer.domElement, x, y);
        pen.fillStyle = "#111";
        pen.font = "13px monospace";
        const label = `${cell.pose}·${cell.view}·${cell.focus}`,
          textX = x + 4,
          textY = y + 14;
        pen.fillText(label, textX, textY);
        pen.strokeStyle = "#fff";
        pen.strokeRect(x, y, size, size);
      });
    });
    document.getElementById("lab-sheet")?.remove();
    sheet.id = "lab-sheet";
    sheet.style.cssText = "position:absolute;top:0;left:0;z-index:10000;display:block";
    document.body.append(sheet);
    return `${sheet.width}x${sheet.height}`;
  }

  private pose(pose: LabPose, isGrip: boolean) {
    const rig = this.rig;
    for (const [bone, p, q, s] of rig.bind) {
      bone.position.copy(p);
      bone.quaternion.copy(q);
      bone.scale.copy(s);
    }
    this.actor.root.updateMatrixWorld(true);
    this.bar.visible = pose === "bar";
    this.rod.visible = pose === "ladle" || pose === "swing";
    this.isGrip = isGrip;
    const amount = isGrip ? 1 : 0;
    for (const side of SIDES) gripHand(rig, side, amount);
    if (pose === "stand") for (const side of SIDES) this.reachFrom(side, 0.1, -0.3, 0.02);
    if (pose === "bar") for (const side of SIDES) this.reachFrom(side, -0.03, -0.14, 0.2);
    if (pose === "ladle") {
      this.reachFrom("right", 0, -0.16, 0.18);
      this.reachFrom("left", 0.1, -0.3, 0.02);
    }
    if (pose === "spread") {
      const leftWay = new THREE.Vector3(1, 0, 0),
        rightWay = new THREE.Vector3(-1, 0, 0);
      pointArm(rig, "left", leftWay, 0);
      pointArm(rig, "right", rightWay, 0);
    }
    if (pose === "swing") {
      this.reachFrom("right", 0.02, -0.22, 0.2);
      this.reachFrom("left", 0.04, -0.26, -0.16);
    }
    this.actor.root.updateMatrixWorld(true);
    followHand(rig);
    this.placeProps();
  }

  // 그 팔의 손목을 어깨에서 (바깥·위·앞)만큼 떨어진 자리로 보낸다
  private reachFrom(side: ArmSide, out: number, up: number, front: number) {
    const sign = side === "left" ? 1 : -1,
      x = sign * out;
    shoulderAt(this.rig, side, this.at);
    this.at.x += x;
    this.at.y += up;
    this.at.z += front;
    reachHand(this.rig, side, this.at);
  }

  // 가로 막대는 두 손바닥을 지나게, 세로 막대는 오른손바닥을 지나게 놓는다
  private placeProps() {
    this.palmAt("left", this.at);
    this.palmAt("right", this.other);
    const across = new THREE.Vector3().subVectors(this.at, this.other),
      up = new THREE.Vector3(0, 1, 0);
    across.normalize();
    this.bar.position.addVectors(this.at, this.other).multiplyScalar(0.5);
    this.bar.quaternion.setFromUnitVectors(up, across);
    this.bar.scale.set(1, 0.7, 1);
    this.rod.position.copy(this.other);
    this.rod.scale.set(1, 0.5, 1);
  }

  // 그 손이 쥐는 자리(세계): 쥔 손이면 주먹 가운데, 편 손이면 손바닥 가운데
  private palmAt(side: ArmSide, out: THREE.Vector3) {
    if (this.isGrip) return fistCenter(this.rig, side, out);
    palmCenter(this.rig, this.palms[side], out);
    return this.rig.av.localToWorld(out);
  }

  private aim(view: LabView, focus: LabFocus) {
    const target = this.at,
      tall = focus === "body" ? BODY_TALL : CLOSE_TALL;
    if (focus === "body") target.set(0, 0.78, 0);
    if (focus === "handL") this.palmAt("left", target);
    if (focus === "handR") this.palmAt("right", target);
    if (focus === "elbowL") this.rig.B.LeftForeArm.getWorldPosition(target);
    if (focus === "elbowR") this.rig.B.RightForeArm.getWorldPosition(target);
    const halfDegrees = FOV / 2,
      half = THREE.MathUtils.degToRad(halfDegrees),
      far = tall / 2 / Math.tan(half);
    this.camera.position.copy(target).addScaledVector(VIEW_WAY[view], far);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld(true);
  }
}
