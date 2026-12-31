import * as THREE from "three";

import type { AssetLoader } from "@/lib/asset-kit/load";
import type { Manifest } from "@/lib/asset-kit/manifest";
import { legacyAvatar } from "@/lib/avatar/legacy-record";
import { AvatarModels } from "@/lib/avatar/models";
import type { Locks } from "@/lib/avatar/outfit";
import { blankOutfit } from "@/lib/avatar/outfit-shader";
import type { PartSlot } from "@/lib/avatar/parts";
import { AVATAR_BODY, isSkin, PARTS } from "@/lib/avatar/parts";
import { AvatarProfile } from "@/lib/avatar/profile";
import { LocalAvatarStore } from "@/lib/avatar/record";
import type { RigHandle } from "@/lib/avatar/rig";
import type { Rig } from "@/lib/avatar/rig-body";
import { measureRig } from "@/lib/avatar/rig-body";
import { stripSlot, wearPart } from "@/lib/avatar/rig-wear";
import { Wardrobe } from "@/lib/avatar/wardrobe";

// 게임에 나오는 내 아바타: 사이트에서 꾸민 차림 그대로 서 있다. 몸짓은 게임마다 다르므로 여기서는 몸만 내어 준다

/** 발에서 몸 가운데까지(m) — 아바타의 키는 1.5 로 맞춰져 온다 */
export const BODY_CENTER = 0.75;

/**
 * 게임에는 두고 가는 것: 보드(발밑이 게임의 것이다), 날개와 펫(눕고 앉고 좁은 데를 지나는 게임에서 바닥과 가구를 뚫는다),
 * 허리에 두른 것(몸 앞에서 하는 놀이의 물건과 두 손을 가린다).
 * 머리·모자·얼굴·귀·손에 든 것·옷과 별가루는 게임에서도 그대로다
 */
const LEFT_HOME: readonly PartSlot[] = ["board", "back", "pet", "waist"];

/** 게임에 나오는 내 아바타. 발밑이 root 의 원점이고 +z 를 본다 */
export class Actor {
  readonly root = new THREE.Group();
  /** 몸 가운데를 축으로 기울이고 누르는 자리(기본 높이 BODY_CENTER) */
  readonly tilt = new THREE.Group();
  /** 기록을 읽어 차림이 정해졌다(그 뒤에 assetKeys 를 부른다) */
  readonly ready: Promise<void>;
  /** 뼈대. 몸을 받기 전에는 null */
  rig: Rig | null = null;
  private readonly models: AvatarModels;
  private readonly wardrobe: Wardrobe;

  constructor(manifest: Manifest, loader: AssetLoader, locks: () => Locks) {
    const outfit = blankOutfit();
    this.models = new AvatarModels(manifest, loader, outfit);
    const waiting: ((handle: RigHandle) => void)[] = [];
    this.models.when(AVATAR_BODY, (body) => {
      const rig = measureRig(body, { tiltG: this.tilt, standIns: [] });
      this.rig = rig;
      body.traverse((c) => {
        c.castShadow = true;
      });
      const handle: RigHandle = {
        hold: rig.hold,
        // 몸짓은 게임의 것을 쓴다 — 옷장은 끼우고 빼기만 부른다
        pose: () => {},
        dance: () => {},
        wear: (key) => {
          const part = PARTS[key];
          const isHere = isSkin(key) || (part && !LEFT_HOME.includes(part.slot));
          if (isHere) wearPart(rig, this.models, key);
        },
        strip: (slot) => stripSlot(rig, slot),
      };
      for (const cb of waiting) cb(handle);
    });
    const store = new LocalAvatarStore();
    const profile = new AvatarProfile(store, legacyAvatar);
    const owner = { whenRig: (cb: (handle: RigHandle) => void) => void waiting.push(cb) };
    this.wardrobe = new Wardrobe(outfit, owner, profile, {
      dressNewcomer: true,
      rand: () => Math.random(),
      locks,
    });
    this.wardrobe.useLoader(loader);
    this.ready = this.wardrobe.ready;
    this.tilt.position.y = BODY_CENTER;
    this.root.add(this.tilt);
  }

  /** 첫 화면에 받을 것: 몸과 지금 차림(게임에 데려가지 않는 칸은 빼고 선다) */
  assetKeys(): string[] {
    const left = LEFT_HOME.map((slot) => this.wardrobe.look[slot]);
    const worn = this.wardrobe.assetKeys().filter((key) => !left.includes(key));
    return [AVATAR_BODY, ...worn];
  }

  /** 받은 모델을 넘긴다 */
  deliver(key: string, scene: THREE.Group) {
    this.models.deliver(key, scene);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.models.dispose();
  }
}
