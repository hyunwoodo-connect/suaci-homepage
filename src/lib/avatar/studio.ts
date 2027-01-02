import * as THREE from "three";

import { assetKeyOf } from "./asset-keys";
import { Closet } from "./closet";
import type { ClosetLabels } from "./closet-labels";
import type { Locks, LookTab } from "./outfit";
import { PRINTS } from "./outfit";
import { PARTS } from "./parts";
import type { IsleId } from "./sets";
import { canMoveIn, dressAs, dressOwned } from "./sets";
import type { Wardrobe } from "./wardrobe";

// 꾸미기 씬: 내 섬에 선 아바타에게 카메라가 다가가고 옷장(closet)이 열린다.
// 아바타는 손으로 밀 때만 돈다 — 옷을 고른다고 저절로 돌지 않는다(오너 12/30). 고르면 그 옷을 보여 주는 몸짓을 한다.
// 잠긴 옷은 입어만 볼 수 있다(기록에 남지 않고, 닫으면 벗는다)

/** 꾸미기 씬을 여는 쪽(방)이 내주는 것 */
export interface StudioHost {
  camera: THREE.PerspectiveCamera;
  /** 아바타를 담은 틀 — 미는 만큼 돌린다 */
  avatar: THREE.Group;
  /** 옷장에 쓸 글자(여는 화면의 언어 — closet-labels) */
  labels: ClosetLabels;
  /** 아직 받지 못한 것(지금). 옷장을 만들 때 넘긴 것과 같은 것이어야 한다 */
  locks(): Locks;
  /** 부품 모델을 미리 받아 둔다(고르는 순간 바로 입게) */
  need(key: string): void;
  onToggle(isOpen: boolean): void;
  /** 그 칸의 옷을 갈아입었다(입어 본 것도) */
  onPicked(tab: LookTab): void;
  /** 춤을 춘다(아바타를 톡 눌렀거나 한 벌이 통째로 바뀌었다) */
  onDance(): void;
}

/** 미는 만큼 도는 각(라디안/px) */
const TURN_PER_PX = 0.012;
/** 화각 */
const FOV = 40;
/** 화면에 담는 아바타의 자리(m): 머리 장식 끝, 발밑 */
const TOP = 1.2,
  FLOOR = -0.95;
/** 위쪽 단추 줄의 몫(px) */
const HEAD_PX = 70;
/** 몸 가운데에서 펫의 바깥 끝까지(m) */
const PET_REACH = 1.02;
/** 물러서고 다가가는 빠르기(프레임마다 남은 거리의 몫) */
const ZOOM_EASE = 0.14;

/** 꾸미기 씬 */
export class Studio {
  private open = false;
  /** 지금 1px 에 담는 길이(m). 0 이면 아직 맞추지 않았다 */
  private zoom = 0;
  private readonly closet: Closet;

  /** urlOf: 에셋 키 → 받을 주소(옷장 칸 그림) */
  constructor(
    private readonly host: StudioHost,
    private readonly wardrobe: Wardrobe,
    parent: HTMLElement,
    urlOf: (key: string) => string | null,
  ) {
    this.closet = new Closet(
      parent,
      urlOf,
      {
        onDone: () => this.show(false),
        onPick: (tab, value) => this.pick(tab, value),
        onTry: (tab, value) => this.tryOn(tab, value),
        onSet: (isle) => this.pickSet(isle),
        onUndo: () => {
          if (this.wardrobe.undo()) this.redraw();
        },
        onBody: () => {
          const other = this.wardrobe.look.body === "b" ? "a" : "b";
          this.wardrobe.chooseBody(other);
          this.wardrobe.markSeen();
          this.redraw();
          host.onDance();
        },
        onShuffle: () => {
          this.wardrobe.shuffle();
          this.redraw();
          host.onDance();
        },
        onTurn: (dx) => {
          host.avatar.rotation.y += dx * TURN_PER_PX;
        },
        onTap: () => host.onDance(),
      },
      { labels: host.labels, locks: () => host.locks() },
    );
  }

  /** 열고 닫는다. 닫으면 입어 보던 것은 벗고, 꾸미기 씬을 지났다고 기록한다 */
  show(on: boolean) {
    if (on === this.open) return;
    this.open = on;
    if (on) {
      this.zoom = 0;
      this.wardrobe.clearHistory();
      this.wardrobe.markSeen();
      // 고르는 순간 바로 입게 옷장의 부품·무늬를 미리 받아 둔다
      for (const id of Object.keys(PARTS)) {
        const key = assetKeyOf(id, "model");
        this.host.need(key);
      }
      this.wardrobe.prefetchPrints(PRINTS);
    } else {
      this.host.camera.clearViewOffset();
      this.wardrobe.endTrial();
      // 꾸몄다고 적은 뒤에 알린다 — 듣는 쪽이 꾸민 차림만 계정에 올린다
      this.wardrobe.markDressed();
    }
    this.host.onToggle(on);
    this.closet.show(on);
    this.redraw();
  }

  /** 지금 차림으로 옷장을 다시 그린다(열려 있을 때만) */
  redraw() {
    if (!this.open) return;
    const { look, own, trying, canUndo, hasNewsOnOther } = this.wardrobe;
    this.closet.draw(look, { trying, canUndo, home: own.isle, hasNewsOnOther });
  }

  /** 열려 있으면 카메라를 옷장이 가리지 않는 자리에 맞춘다 */
  update() {
    if (!this.open) return;
    this.closet.fit();
    const { camera } = this.host;
    // 단추 줄과 옷장 판 사이에 머리끝부터 발밑까지 담기는 거리
    const height = Math.max(1, innerHeight),
      foot = height - this.closet.footRoom,
      free = foot - HEAD_PX,
      room = Math.max(120, free),
      perPx = (TOP - FLOOR) / room,
      halfFov = THREE.MathUtils.degToRad(FOV) / 2,
      // 펫은 몸 옆에 떠 있다 — 좁은 화면에서는 장비 칸 뒤에 숨지 않을 만큼 물러선다
      covered = this.closet.sideWidth,
      beside = (innerWidth - covered) / 2 - this.closet.slotsWidth,
      side = Math.max(56, beside),
      wide = this.wardrobe.look.pet === "" ? 0 : PET_REACH / side,
      want = Math.max(perPx, wide);
    this.zoom += (want - this.zoom) * (this.zoom === 0 ? 1 : ZOOM_EASE);
    const span = this.zoom,
      distance = (span * height) / 2 / Math.tan(halfFov);
    // 그 자리의 가운데가 화면 가운데에서 비켜난 만큼 카메라를 내린다
    const offset = height / 2 - (HEAD_PX + room / 2),
      y = (TOP + FLOOR) / 2 - offset * span;
    camera.fov = FOV;
    // 판이 오른쪽에 서면 그만큼 그림을 왼쪽으로 민다 — 아바타가 남은 자리의 가운데에 선다
    const shift = covered / 2;
    camera.setViewOffset(innerWidth, height, shift, 0, innerWidth, height);
    camera.up.set(0, 1, 0);
    const eye = y + 0.35;
    camera.position.set(0, eye, distance);
    camera.lookAt(0, y, 0);
  }

  dispose() {
    this.closet.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pick(tab: LookTab, value: string) {
    if (!this.wardrobe.pick(tab, value)) return;
    this.redraw();
    this.closet.cheer(value);
    this.host.onPicked(tab);
  }

  // 섬의 한 벌: 이사할 만큼 모았으면 받은 것을 입고 그 섬으로 이사하고, 아니면 그 섬에 선 모습을 입어 본다. 처음 섬으로는 옷을 입은 채 돌아간다
  private pickSet(isle: IsleId | "") {
    const { wardrobe, host } = this;
    if (isle === "") wardrobe.moveTo("");
    else {
      const locks = host.locks(),
        isMine = canMoveIn(isle, locks),
        look = isMine ? dressOwned(wardrobe.own, isle, locks) : dressAs(wardrobe.own, isle);
      wardrobe.wearSet(look, isMine);
      if (isMine) this.closet.cheerSet(host.labels.isles[isle]);
    }
    this.redraw();
  }

  // 잠긴 옷: 입어 본다. 입어 보던 것을 다시 누르면 벗는다
  private tryOn(tab: LookTab, value: string) {
    const isSame = this.wardrobe.trying === value;
    if (isSame) this.wardrobe.endTrial();
    else if (!this.wardrobe.tryOn(tab, value)) return;
    this.redraw();
    if (isSame) return;
    this.closet.cheer(value);
    this.host.onPicked(tab);
  }
}
