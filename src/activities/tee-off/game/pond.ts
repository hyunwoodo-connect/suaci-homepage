import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { QUARTER } from "./measure";

// 코스가 떠 있는 연못. 종이배와 오리가 둥둥 떠 있다. 카메라를 따라다니는 판 하나라 홀이 늘어도 늘지 않는다

const BOATS = 8,
  /** 이 간격(m)으로 되풀이해 놓는다 */
  STEP = 9;

/** 네모 기둥을 모서리가 아니라 변이 앞에 오게 돌리는 각 */
const CORNER = Math.PI / 4;

/** 물에 덧입히는 색: 한낮 · 노을 */
const DAY = new THREE.Color("#ffffff"),
  // 하늘색 물에 곱해 보랏빛이 되게 붉은 몫을 1 넘게 준다(그냥 덧칠하면 잿빛이 된다)
  DUSK = new THREE.Color(3.9, 0.6, 0.94);

/** 물과 그 위의 것 */
export class Pond {
  readonly root = new THREE.Group();
  private readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly floats: THREE.Mesh[] = [];
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private rippled = -9;
  private now = 0;

  constructor(toy: THREE.Material) {
    const map = drawTexture(256, 256, (pen) => {
      pen.fillStyle = "#62c6e6";
      pen.fillRect(0, 0, 256, 256);
      pen.strokeStyle = "rgba(255,255,255,.42)";
      pen.lineWidth = 5;
      pen.lineCap = "round";
      for (const [x, y, long] of [
        [30, 40, 46],
        [150, 84, 60],
        [70, 150, 40],
        [180, 200, 44],
        [24, 222, 34],
      ]) {
        pen.beginPath();
        pen.moveTo(x, y);
        const middle = x + long / 2,
          crest = y - 12,
          end = x + long;
        pen.quadraticCurveTo(middle, crest, end, y);
        pen.stroke();
      }
    });
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(14, 14);
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70).rotateX(-QUARTER),
      new THREE.MeshBasicMaterial({ map }),
    );
    this.water.position.y = -0.5;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 0.92, 40).rotateX(-QUARTER),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true }),
    );
    this.ring.visible = false;
    this.root.add(this.water, this.ring);
    for (let i = 0; i < BOATS; i += 1) {
      const float = i % 3 === 1 ? duck(toy) : boat(toy);
      this.floats.push(float);
      this.root.add(float);
    }
  }

  /** 막판의 노을: 0 이면 한낮, 1 이면 해가 진다 */
  tint(share: number) {
    this.water.material.color.copy(DAY).lerp(DUSK, share);
  }

  ripple(x: number, z: number) {
    this.ring.position.set(x, -0.46, z);
    this.rippled = this.now;
  }

  update(time: number, z: number) {
    this.now = time;
    this.root.visible = true;
    this.water.position.z = z;
    const { map } = this.water.material;
    // 판은 카메라를 따라가도 물결은 제자리에 있다
    const drift = time * 0.012,
      flow = -z / 5 + swing(time, 0.5) * 0.02,
      passed = -z / STEP,
      first = Math.ceil(passed) - 2;
    map?.offset.set(drift, flow);
    for (const [i, float] of this.floats.entries()) {
      const pair = (i - (i % 2)) / 2,
        row = first + pair,
        side = i % 2 ? 1 : -1,
        seat = row * 2 + (i % 2),
        // 자리마다 다르되 늘 같은 어긋남
        apart = swing(seat, 2.3),
        x = side * (3.9 + Math.abs(apart) * 0.9) + swing(time, 0.4, seat) * 0.15,
        y = -0.47 + swing(time, 1.9, seat) * 0.05,
        far = -row * STEP - swing(seat, 5.1) * 2.4,
        yaw = seat * 1.9 + swing(time, 0.3, seat) * 0.5,
        rock = swing(time, 1.5, seat) * 0.08;
      float.position.set(x, y, far);
      float.rotation.set(0, yaw, rock);
    }
    const along = (time - this.rippled) / 0.9;
    this.ring.visible = along < 1;
    if (along >= 1) return;
    const size = 0.7 + along * 1.9;
    this.ring.scale.setScalar(size);
    this.ring.material.opacity = 1 - along;
  }
}

/* ─── 내부 ─────────────────────────── */

function boat(toy: THREE.Material): THREE.Mesh {
  const hull = new THREE.CylinderGeometry(0.62, 0.3, 0.34, 4, 1).rotateY(CORNER),
    sail = new THREE.ConeGeometry(0.34, 0.8, 4).rotateY(CORNER);
  const made = new Solid()
    .add(hull, "#ffffff", { at: [0, 0.16, 0], size: [1.5, 1, 0.72] })
    .add(sail, "#eef6ff", { at: [0, 0.6, 0], size: [1, 1, 0.35] });
  return made.mesh(toy, false);
}

function duck(toy: THREE.Material): THREE.Mesh {
  const beak = new THREE.ConeGeometry(0.1, 0.2, 10).rotateX(QUARTER);
  const made = new Solid({ corner: 2, radius: 0.05, sides: 20, ball: [20, 14] })
    .ball(0.42, "#ffd23f", { at: [0, 0.2, 0], size: [0.9, 0.72, 1.25] })
    .ball(0.16, "#ffd23f", { at: [0, 0.34, -0.5], size: [0.9, 1, 1.1] })
    .ball(0.29, "#ffd23f", { at: [0, 0.68, 0.3] })
    .add(beak, "#ff8a3c", { at: [0, 0.64, 0.64], size: [1.4, 0.6, 1] });
  for (const x of [-0.13, 0.13]) made.ball(0.04, "#2f2a35", { at: [x, 0.76, 0.53] });
  return made.mesh(toy, false);
}
