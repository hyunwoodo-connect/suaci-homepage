// 폰에서 튀어 오르는 것들. 일 알림은 그어서 끄고, 반가운 알림은 그냥 둔다

/** 그어서 끄는 일 알림: 단체방 말풍선 · 메일 · 전화 · 회의 달력 */
export const WORK_KINDS = ["chat", "mail", "call", "meet"] as const;
/** 그으면 안 되는 반가운 알림: 치킨 도착 · 택배 도착 · 하트 */
export const NICE_KINDS = ["chicken", "parcel", "heart"] as const;

/** 일 알림 하나 */
export type WorkKind = (typeof WORK_KINDS)[number];
/** 반가운 알림 하나 */
export type NiceKind = (typeof NICE_KINDS)[number];
/** 튀어 오르는 것의 모양 */
export type Kind = WorkKind | NiceKind;

/** 반가운 알림인가 */
export function isNice(kind: Kind): kind is NiceKind {
  return (NICE_KINDS as readonly string[]).includes(kind);
}
