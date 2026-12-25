import * as THREE from "three";

import type { Rig } from "@/lib/avatar/rig-body";

import { paintTexture } from "./texture";

// 수면 안대: 아바타의 눈은 늘 떠 있어서 그냥 누우면 자는 것 같지 않다. 감은 눈을 수놓은 안대를 씌우고, 벌떡 일어나면 이마로 튄다

const COLUMNS = 22,
  LINES = 8;
/** 얼굴을 감는 각의 반(라디안)과, 머리 높이에 대한 안대의 반 높이 */
const WRAP = 1.12,
  HALF_HEIGHT = 0.17;
/** 머리 가운데에서 눈까지, 그리고 이마까지(머리 높이에 대한 몫) */
const EYES = -0.31,
  BROW = 0.16;

/** 수면 안대 */
export class SleepMask {
  private readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly low: number;
  private readonly high: number;

  /** 처음 선 자세일 때 머리뼈에 끼운다 */
  constructor(rig: Rig) {
    const { hs, hc, faceDir, av, B } = rig;
    this.low = hc.y + EYES * hs.y;
    this.high = hc.y + BROW * hs.y;
    const material = new THREE.MeshStandardMaterial({
      map: maskTexture(),
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
    const geometry = maskGeometry(hs, faceDir);
    this.cloth = new THREE.Mesh(geometry, material);
    this.cloth.castShadow = true;
    this.cloth.frustumCulled = false;
    this.cloth.position.y = this.low;
    const holder = new THREE.Group();
    holder.position.set(hc.x, 0, hc.z);
    holder.add(this.cloth);
    av.add(holder);
    holder.updateMatrixWorld(true);
    B.Head.attach(holder);
  }

  /** 이마로 밀려 올라간 정도(0 = 눈을 덮음, 1 = 이마) */
  lift(share: number) {
    this.cloth.position.y = this.low + (this.high - this.low) * share;
    this.cloth.rotation.x = share * 0.12;
  }

  /** 치운다 */
  dispose() {
    this.cloth.geometry.dispose();
    this.cloth.material.map?.dispose();
    this.cloth.material.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 얼굴의 둥글기를 따라 휜 천. 얼굴은 x 축을 보고 좌우가 z 축이다(rig-body)
function maskGeometry(head: THREE.Vector3, faceDir: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(2, 2, COLUMNS, LINES);
  const { position } = geometry.attributes;
  const depth = head.x * 0.56,
    width = head.z * 0.5,
    height = head.y * HALF_HEIGHT;
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getX(i),
      v = position.getY(i);
    const angle = u * WRAP;
    // 콧등 쪽은 아래가 살짝 파이고, 귀 쪽으로 갈수록 좁아진다
    const taper = 1 - 0.5 * u * u * u * u,
      nose = -u * u * 40,
      notch = v < 0 ? 0.3 * Math.exp(nose) : 0;
    const puff = 1 + 0.05 * (1 - v * v);
    const x = Math.cos(angle) * depth * puff * faceDir,
      y = v * height * (taper - notch),
      z = -Math.sin(angle) * width * puff * faceDir;
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** 감은 눈꺼풀의 호(그림판의 px) */
const LID = { y: 74, radius: 44, from: Math.PI * 0.12, to: Math.PI * 0.88 };

function maskTexture(): THREE.CanvasTexture {
  return paintTexture(512, 192, (pen) => {
    pen.fillStyle = "#5a49c4";
    pen.fillRect(0, 0, 512, 192);
    pen.strokeStyle = "#ffd257";
    pen.lineWidth = 12;
    pen.strokeRect(4, 4, 504, 184);
    pen.strokeStyle = "#fff4e3";
    pen.lineCap = "round";
    pen.lineWidth = 11;
    for (const x of [166, 346]) {
      pen.beginPath();
      pen.arc(x, LID.y, LID.radius, LID.from, LID.to);
      pen.stroke();
      for (const turn of [0.25, 0.5, 0.75]) {
        const angle = Math.PI * turn,
          c = Math.cos(angle),
          s = Math.sin(angle);
        const root = LID.radius + 2,
          tip = LID.radius + 20;
        const rootX = x + c * root,
          rootY = LID.y + s * root,
          tipX = x + c * tip,
          tipY = LID.y + s * tip;
        pen.beginPath();
        pen.moveTo(rootX, rootY);
        pen.lineTo(tipX, tipY);
        pen.stroke();
      }
    }
  });
}
