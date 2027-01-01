// 만든 파일 — 손으로 고치지 않는다. suaci-api `yarn contract` 가 도메인의 DTO·View 타입에서 만든다(scripts/gen-contract.mjs).
// 계약을 바꾸려면 suaci-api 의 `<d>.types.ts` 를 고치고 다시 만든다.
// ── src/domains/activities/take-four/strip.types.ts

/** 하루 한도 종류. 카운터 SK 의 `QUOTA#{KIND}#…` 자리에 들어간다. */
export type StripQuotaKind = 'POST' | 'REPORT'

/** 만들기 응답. 브라우저가 두 목적지에 차례로 POST 한 뒤 확정을 부른다. */
export interface CreatedStripView {
  stripId: string
  uploads: { original: UploadTarget; thumb: UploadTarget }
}

/** 벽에 보이는 네컷. "내 거"·"리본 달았어요" 는 서버가 아니라 브라우저가 안다(캐시된 목록이 기기마다 같게). */
export interface StripView {
  stripId: string
  serial: number
  eventId: string | null
  ribbons: number
  thumbUrl: string
  photoUrl: string
  postedAt: number
  postedDtm: string
}

/** 관리자 목록 필터. flagged: 가린 것(GSI2), wall: 지금 벽에 올라가 있는 것(GSI1 — 가린 것은 없다). */
export type AdminStripFilter = 'flagged' | 'wall'

/** 관리 툴이 보는 네컷. 공개 뷰에 상태·가림 여부·사유·신고 수를 더한다. */
export interface AdminStripView extends StripView {
  /** 관리자 목록·가리기는 확정된 네컷만 다룬다. */
  status: 'posted'
  hidden: boolean
  hiddenReason: 'reported' | 'admin' | null
  reportCount: number
  flaggedAt: number | null
  flaggedDtm: string | null
}

// ── src/domains/address/address.types.ts

/** 생성 입력. isDefault 를 생략하면 첫 주소일 때만 기본배송지가 된다. */
export interface CreateAddressInput {
  label?: string
  recipient: string
  phone: string
  zipcode: string
  addr1: string
  addr2?: string
  isDefault?: boolean
  metadata?: Metadata
}

/** 수정 입력. 전부 선택 — 보낸 필드만 바뀐다. */
export interface UpdateAddressInput {
  label?: string
  recipient?: string
  phone?: string
  zipcode?: string
  addr1?: string
  addr2?: string
  isDefault?: boolean
  metadata?: Metadata
}

/** 응답 뷰. PK/SK·userId 를 뺀 모양. */
export interface AddressView {
  addressId: string
  label?: string
  recipient: string
  phone: string
  zipcode: string
  addr1: string
  addr2?: string
  isDefault: boolean
  metadata?: Metadata
}

// ── src/domains/auth/auth.types.ts

/** 약관 동의 입력. 필수: terms·privacy·age. 선택: marketing. */
export interface ConsentInput {
  terms: boolean
  privacy: boolean
  marketing: boolean
  age: boolean
}

/** POST /auth/signup 본문. `parseSignupBody` 가 만든다. */
export interface SignupInput {
  email: string
  password: string
  name: string
  consents: ConsentInput
  /** 가입 화면 언어 — 인증번호 메일을 그 언어로, 회원 속성(`locale`)에도 남겨 나중 메일(비밀번호 찾기)도 그 언어로 */
  locale?: SiteLocale
}

/** POST /auth/confirm 본문. 메일로 받은 인증코드를 확인한다. */
export interface ConfirmInput {
  email: string
  code: string
  /** 가입할 때 넣은 비밀번호 — 내가 한 가입일 때만 인증한다(남이 내 이메일로 해 둔 가입을 열어 주지 않게) */
  password: string
}

/** POST /auth/login 본문. 형식은 검증하지 않는다(틀린 자격은 Cognito 가 거절). */
export interface LoginInput {
  email: string
  password: string
}

/** POST /auth/refresh 본문. */
export interface RefreshInput {
  refreshToken: string
}

/** POST /auth/resend-code 본문. */
export interface ResendCodeInput {
  email: string
  /** 화면 언어 — 인증번호 메일 언어 */
  locale?: SiteLocale
}

/** POST /auth/password/forgot 본문. 재설정 코드를 메일로 보낸다. */
export interface ForgotPasswordInput {
  email: string
  /** 화면 언어 — 재설정 인증번호 메일 언어 */
  locale?: SiteLocale
}

/** POST /auth/password/reset 본문. 코드와 새 비밀번호(8자 이상)로 확정한다. */
export interface ResetPasswordInput {
  email: string
  code: string
  newPassword: string
}

/** POST /auth/password/change 본문(로그인 상태). */
export interface ChangePasswordInput {
  previousPassword: string
  newPassword: string
}

/** 인증 토큰 묶음 (로그인/리프레시 응답) */
export interface AuthTokens {
  idToken: string
  accessToken: string
  refreshToken: string
  /** 액세스 토큰 만료까지 남은 초. */
  expiresIn: number
}

/** 회원가입 결과 (인증코드 발송됨). */
export interface SignupResult {
  email: string
}

/** POST /auth/social/{provider} 입력. 프로바이더가 돌려준 인가 코드와, 그때 쓴 돌아올 주소 */
export interface SocialSignInInput {
  code: string
  redirectUri: string
  /** 인가 때 쓴 state(네이버는 토큰 요청에 필요). 없으면 보내지 않는다 */
  state?: string
}

/** 소셜 로그인 결과. 처음 온 사람은 동의를 받아야 해서 가입 표를 돌려준다 */
export type SocialSignInResult =
  | { status: 'signed_in'; tokens: AuthTokens }
  | { status: 'needs_consent'; signupToken: string; email?: string; name?: string }

/** POST /auth/social/complete 입력 */
export interface SocialCompleteInput {
  signupToken: string
  consents: ConsentInput
  /** 화면에서 고친 이름(없으면 프로바이더 이름) */
  name?: string
}

/** 카카오 연결 해제 웹훅 입력. `authorization` 은 확인 전 원문 헤더. */
export interface KakaoUnlinkInput {
  authorization: string | undefined
  appId: string
  userId: string
  referrerType: string
}

// ── src/domains/brand/brand.types.ts

/** 브랜드 생성 입력 (admin). */
export interface CreateBrandInput {
  slug: string
  name: string
  nameKo: string
  description?: string
  logo?: string
  status?: 'active' | 'hidden'
}

/** 브랜드 수정 입력 (admin). slug는 변경 불가(유일성 lookup 정합성). */
export interface UpdateBrandInput {
  name?: string
  nameKo?: string
  description?: string
  logo?: string
  status?: 'active' | 'hidden'
}

/** 클라이언트 노출용 브랜드 뷰 (키/GSI 제거). */
export interface BrandView {
  brandId: string
  slug: string
  name: string
  nameKo: string
  description?: string
  logo?: string
  status: 'active' | 'hidden'
}

// ── src/domains/challenge/challenge.types.ts

/** `POST /challenges`·`POST /guest/challenges` 본문. `look` 은 손님만 — 회원의 차림은 서버가 안다. */
export interface CreateChallengeInput {
  playId: string
  look?: WardrobeLook
}

/** 만든 링크의 코드. */
export interface ChallengeCodeView {
  code: string
}

/** `GET /challenges/{code}` — 받은 사람이 보는 도전장. */
export interface ChallengeView {
  code: string
  slug: string
  title: string
  name: string
  look?: WardrobeLook
  kind: 'seconds' | 'score'
  value: number
}

/** `POST /challenges/{code}/accept` — 이번에 받은 뽑기권. 새 회원이 아니거나 이미 받았으면 0. */
export interface AcceptedChallengeView {
  tickets: number
}

// ── src/domains/checkout/checkout.types.ts

/** 구매 시트가 미리 채울 값. 없으면 null — 화면이 처음 입력을 받는다 */
export interface CheckoutDefaultsView {
  address: AddressView | null
  /** 토스·목업이 남긴 수단 이름(카드·간편결제(네이버페이) 등) */
  lastPaymentMethod: string | null
}

// ── src/domains/claim/claim.refund.ts

/** 반품 사유. 단순 변심만 손님 탓(배송비 손님 부담, 7일·미개봉), 나머지는 회사 탓(배송비 회사 부담, 3개월·개봉해도 됨). */
export type ReturnReason = '단순변심' | '상품하자' | '오배송' | '표시광고상이'

// ── src/domains/claim/claim.types.ts

/** 클레임(취소형 환불) 생성 입력. lines 생략 = 전체취소. */
export interface CreateClaimInput {
  /** 필수 멱등키 (더블서브밋 방지 — 동일 claimId·동일 토스키). */
  idempotencyKey: string
  reasonCode: ReasonCode
  reasonDetail?: string
  /** 부분취소 라인 (생략 시 전체 잔여). */
  lines?: { lineId: string; quantity: number }[]
  metadata?: Metadata
}

/**
 * 환불 금액 미리 보기 입력 — 신청 폼이 보내기 전에 "이대로 신청하면 얼마가 돌아오나"를 묻는다.
 * `type` 은 발송 전 취소 또는 반품, `reasonCode` 는 반품일 때만 금액을 바꾼다(단순 변심은 반품 배송비를 뺀다). lines 생략 = 남은 수량 전부.
 */
export type RefundPreviewInput =
  | { type: 'cancel'; reasonCode: ReasonCode; lines?: { lineId: string; quantity: number }[] }
  | { type: 'return'; reasonCode: RequestReturnInput['reasonCode']; lines?: { lineId: string; quantity: number }[] }

/**
 * 환불 금액 미리 보기 — 신청을 만들 때와 같은 계산(`claim.quote`)이라 화면이 금액을 따로 셈하지 않는다.
 * `refundAmount` = `itemsAmount` + `refundedShipping` − `returnShippingFee` − `priorCompensation`.
 */
export interface RefundPreviewView {
  /** 고른 줄의 상품 금액 합 */
  itemsAmount: number
  /** 같이 돌려주는 처음 배송비(남은 것을 다 취소하거나 회사 탓 반품일 때) */
  refundedShipping: number
  /** 손님 부담 반품 배송비(단순 변심 반품 — 무료 배송 주문이면 처음 배송비까지) */
  returnShippingFee: number
  /** 먼저 드린 보상 환불 때문에 뺀 금액(없으면 0) */
  priorCompensation: number
  /** 돌려드릴 금액 */
  refundAmount: number
}

/** 반품 신청 입력(환불 정책 v2). lines 생략 = 남은 수량 전부. 단순 변심은 미개봉·미사용 확인이 필수. */
export interface RequestReturnInput {
  /** 필수 멱등키 (더블서브밋 방지). */
  idempotencyKey: string
  reasonCode: ReturnReason
  reasonDetail?: string
  lines?: { lineId: string; quantity: number }[]
  /** 손님이 '밀봉을 뜯지 않았고 사용하지 않았어요'에 체크했는지 */
  unopenedConfirmed: boolean
  /** 미리 올린 사진(`POST /orders/{orderId}/claim-photos`) 0~3장 — 손님 신청만 */
  photoIds?: string[]
}

/** 관리자 반품 처리: 회수 확인 후 환불, 또는 거절(이유는 손님에게 보인다). */
export type ResolveReturnInput = { action: 'refund' } | { action: 'reject'; reason: string }

/** 손님이 고를 수 있는 교환 사유 — 회사 탓 셋. 단순 변심 교환은 손님 화면에서 받지 않는다(왕복 배송비를 받을 길이 없다, PM 11/7) */
export type CustomerExchangeReason = Exclude<ReturnReason, '단순변심'>

/** 손님 교환 신청 입력(같은 제품의 새 제품으로). lines 생략 = 남은 수량 전부. */
export interface RequestExchangeInput {
  idempotencyKey: string
  reasonCode: CustomerExchangeReason
  reasonDetail?: string
  lines?: { lineId: string; quantity: number }[]
  /** 미리 올린 사진 0~3장 */
  photoIds?: string[]
}

/** 보상 환불 사유 — 회사 탓(하자·오배송·정보와 다름)과 배송 지연·기타. 단순 변심은 보상이 아니다 */
export type CompensationReason = Extract<ReasonCode, '상품하자' | '오배송' | '표시광고상이' | '배송지연' | '기타'>

/**
 * 관리자 보상 환불(#328 E2) — 회수 없이 금액만 토스 부분 취소로 돌려준다. `reasonDetail` 은 손님 주문 화면·메일에 보이는 말.
 * 금액은 남은 결제 금액보다 작아야 한다(전액은 취소·반품으로)
 */
export interface AdminCompensateInput {
  idempotencyKey: string
  amount: number
  reasonCode: CompensationReason
  reasonDetail: string
}

/** 관리자가 여는 교환 — 사유 넷(메일로 온 단순 변심 포함), 기한은 보지 않는다. `feeNote` 는 시스템 밖에서 받은 배송비 메모 */
export interface AdminOpenExchangeInput {
  idempotencyKey: string
  reasonCode: ReturnReason
  reasonDetail?: string
  lines?: { lineId: string; quantity: number }[]
  feeNote?: string
}

/** 관리자 교환 처리 한 단계: 회수 확인 / 새 제품 발송(택배사·송장) / 끝(새 제품 배송 완료) / 거절(이유는 손님에게 보인다). */
export type ResolveExchangeInput =
  | { action: 'receive' }
  | { action: 'ship'; carrier: CarrierCode; trackingNumber: string }
  | { action: 'complete' }
  | { action: 'reject'; reason: string }

/** 교환 처리 한 단계의 응답. `restockKept` 면 거절은 됐지만 돌아온 제품이 이미 팔려 재고에서 다시 빼지 않았다 — 손님은 반품(환불)으로 안내 */
export interface ResolvedExchangeView extends ClaimView {
  restockKept?: boolean
}

/** 관리자 화면의 클레임 한 줄: 손님 뷰 + 누가 열고 처리했는지·교환 메모·재고 되돌림 여부. */
export interface AdminClaimView extends ClaimView {
  /** 관리자가 연 클레임이면 그 사람, 손님이 연 것은 없다 */
  createdBy?: string
  receivedBy?: string
  rejectedBy?: string
  shippedBy?: string
  /** 회수 송장을 넣은 사람·때 */
  pickupSetBy?: string
  pickupSetAt?: number
  feeNote?: string
  /** 반품 환불·교환 회수 확인 때 재고를 되돌리는지(단순 변심만) — 관리 툴 확인 창 문구 */
  restock: boolean
  /** 거절한 교환: 돌아온 제품이 이미 팔려 재고를 다시 빼지 않았다 */
  restockKept?: boolean
  /** 단순 변심인데 재고를 되돌리지 않는 반품·교환: 이 교환(claimId)에서 이미 되돌렸다. 수량이 더 많으면 나머지는 재고 화면에서 맞춘다 */
  restockSkippedFor?: string
  /** 이 클레임이 손님 화면에서 보이는 상태 이름(한국어) — 관리 화면 이름과 다를 때 '고객 화면: …' */
  customerStatusLabel: string
  /** 이 클레임으로 손님에게 간(또는 못 간) 메일 — 관리 툴 주문 상세의 메일 기록 */
  emails: ClaimEmailRecord[]
  /** 끝나지 않은 환불을 토스가 마지막으로 거절한 이유(토스 오류 코드)와 때 — 주문 상세·클레임 목록에만(오늘 할 일에는 없다) */
  refundError?: { code: string; at: number }
  /** 수동 환불처리 중 표시 — 결제취소 실패(refund_failed)에서 이 값의 유무와 `verifiedAt` 이 관리 화면의 세 모양을 가른다 */
  manualHold?: Claim['manualHold']
  /** 마지막으로 수동 환불처리를 거둔 기록 */
  manualHoldCancelled?: Claim['manualHoldCancelled']
  /** 처리기한(Unix ms, 보여 주기만) — 교환 수거완료 뒤 재배송까지 3영업일(네이버 기준). 그 상태일 때만 */
  processBy?: number
}

/** 수동 환불처리 시작·확인·거두기의 응답 — 지금 표시(거뒀으면 없음). `verifiedAt` 이 있어야 이체해도 된다 */
export interface ManualRefundProgress {
  orderId: string
  claimId: string
  manualHold?: Claim['manualHold']
}

/**
 * 클레임 메일 한 종류의 기록. 보냈으면 sentAt, 다시 보내도 안 되는 실패면 failedAt·failedReason
 * (못 보냈다가 다시 보내 성공했으면 둘 다 — 메일 기록 줄 `types/mail-log` 에서 읽는다).
 */
export interface ClaimEmailRecord {
  kind: ClaimEmailKind
  sentAt?: number
  failedAt?: number
  failedReason?: string
}

/** 관리자 목록의 클레임 줄 — 어느 상품인지(주문 줄 스냅샷 이름). 여러 상품 주문에서 무엇을 회수·발송할지 목록에서 보인다 */
export interface AdminClaimLine extends ClaimLine {
  productName?: string
  productNameKo?: string
  optionName?: string
}

/** 관리자 반품·교환 목록 한 줄: 클레임 + 주문번호·테스트 결제 여부·받은 때 + 줄마다 상품 이름 + 신청 사진 보기 주소(10분). */
export interface AdminReturnView extends AdminClaimView {
  orderNo: string
  test: boolean
  deliveredAt?: number
  lines: AdminClaimLine[]
  photos: { photoId: string; url: string }[]
}

/** 관리자 교환 목록 한 줄 — 반품 목록과 같은 모양. */
export type AdminExchangeView = AdminReturnView

/** 관리자 반품 목록에서 고를 수 있는 상태 — 반품이 가질 수 있는 상태 전부. */
export type AdminReturnStatus = ClaimStatusByType['return']

/** 관리자 취소 목록에서 고를 수 있는 상태 — 환불 진행 중(refunding)·재시도 중(refund_failed)·끝(refunded). */
export type AdminCancelStatus = ClaimStatusByType['cancel']

/** 관리자 교환 목록에서 고를 수 있는 상태 — 교환이 가질 수 있는 상태 전부. */
export type AdminExchangeStatus = ClaimStatusByType['exchange']

/** 클레임 응답. pgTxKey·GSI·처리한 직원 id 는 뺀다. */
export interface ClaimView {
  claimId: string
  orderId: string
  type: ClaimType
  status: ClaimStatus
  reasonCode: ReasonCode
  reasonDetail?: string
  lines: ClaimLine[]
  refundAmount: number
  refundedShipping: number
  returnShippingFee: number
  /** 취소는 신청 때, 반품은 회수 확인 때 정해진다 */
  refundDueAt?: number
  refundDueDtm?: string
  /** 반품·교환: 회수 확인·거절 시각과 거절 이유 */
  receivedAt?: number
  rejectedAt?: number
  rejectReason?: string
  /** 반품·교환: 손님이 신청을 거둔 때 */
  withdrawnAt?: number
  /** 반품: 회수 송장 없이 14일이 지나 신청을 닫은 때 */
  expiredAt?: number
  /** 신청 때 붙인 사진 수(사진 자체는 관리 툴만 본다) */
  photoCount: number
  /** 토스 밖에서 돌려주고 닫은 환불 기록(관리자 수동 처리) — 손님 화면은 상태(환불 완료)만 본다 */
  manualRefund?: Claim['manualRefund']
  /** 반품·교환 회수 송장: 택배사 코드·송장번호·배송 조회 링크·트래커 마지막 상태(`AT_PICKUP`·`IN_TRANSIT`·`DELIVERED` …)·회사 도착 시각 */
  pickupCarrier?: string
  pickupTrackingNumber?: string
  pickupTrackingUrl?: string
  pickupStatus?: string
  pickupArrivedAt?: number
  /** 교환: 새 제품을 보낸 택배사 코드·송장번호·택배사 배송 조회 링크·보낸 때 */
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
  shippedAt?: number
  createdAt: number
  createdDtm: string
  resolvedAt?: number
  resolvedDtm?: string
}

// ── src/domains/event/event.phase.ts

/** 목록 태그가 쓰는 세 단계. 경계는 `eventPhase` 가 정한다. */
export type EventPhase = 'upcoming' | 'live' | 'ended'

// ── src/domains/event/event.types.ts

/** 이벤트 생성 입력 (admin). `endAt` 이 없으면 기간 없는 놀거리, `play` 가 없으면 게임 틀 밖의 놀거리. */
export interface CreateEventInput {
  eventId: string
  slug: string
  activityId: string
  visibility?: EventVisibility
  startAt: number
  endAt?: number
  announceAt?: number
  card: EventCard
  copy?: EventCopy
  switches?: Record<string, boolean>
  locales?: string[]
  play?: EventPlay
}

/**
 * 이벤트 수정 입력 (admin). `eventId`·`slug`·`activityId` 는 변경 불가. `card`·`copy` 는 보낸 칸만 덮어쓴다.
 * `null`(지움)은 `endAt`·`announceAt`·`play`·`card.thumbnail` 만 받는다. `copy` 의 칸은 덮어쓸 수만 있고 지우지 못한다.
 */
export interface UpdateEventInput {
  visibility?: EventVisibility
  startAt?: number
  /** `null` 이면 종료일을 지운다(기간 없는 놀거리로). */
  endAt?: number | null
  /** `null` 이면 발표 시각을 지운다. */
  announceAt?: number | null
  /** `card.thumbnail: null` 이면 썸네일을 지운다. */
  card?: Partial<Omit<EventCard, 'thumbnail'>> & { thumbnail?: string | null }
  copy?: EventCopy
  switches?: Record<string, boolean>
  locales?: string[]
  /** 통째로 바꾼다. `null` 이면 규칙을 지운다. */
  play?: EventPlay | null
}

/** 손님에게 보이는 놀거리 규칙 — 박스 풀의 무게와 받는 점수의 한계는 싣지 않는다. */
export interface EventPlayView {
  minSeconds: number
  rank: EventRank
  points: number
  boxCount: number
}

/** 목록 카드용 공개 뷰. */
export interface EventSummaryView {
  eventId: string
  slug: string
  activityId: string
  phase: EventPhase
  startAt: number
  startDtm: string
  /** 없으면 기간 없는 놀거리. */
  endAt?: number
  endDtm?: string
  announceAt?: number
  announceDtm?: string
  card: EventCard
  /** 게임 틀을 쓰는 놀거리만 가진다. */
  play?: EventPlayView
}

/** 상세 공개 뷰. */
export type EventDetailView = EventSummaryView & {
  copy: EventCopy
  switches: Record<string, boolean>
  locales: string[]
}

/** 관리자 뷰. 공개 여부와 미리보기 토큰까지 보인다. */
export type AdminEventView = Omit<EventDetailView, 'play'> & {
  /** 관리 툴은 규칙 전부(박스 풀 포함)를 본다. */
  play?: EventPlay
  visibility: EventVisibility
  previewToken: string
  createdDtm: string
  updatedDtm: string
}

/**
 * 놀이 쪽이 보는 유일한 이벤트 포트: 지금 `public` 이고 `live` 인 그 놀이의 이벤트 id(카드 순서상 첫 번째), 없으면 `null`.
 * 공개 규칙은 이벤트 도메인이 갖는다 — 놀이는 이 함수 타입만 `import type` 하고, `src/app/activities.ts` 가 꽂는다.
 */
export type FindLiveEventId = (activityId: string, now: number) => Promise<string | null>

/** 놀이 한 판이 이벤트에서 알아야 하는 것. `test` 는 미리보기 토큰으로 들어온 판이다(보상은 주되 랭킹·통계에서 뺀다). */
export interface PlayableEvent {
  eventId: string
  slug: string
  activityId: string
  title: string
  phase: EventPhase
  play: EventPlay | undefined
  test: boolean
}

/**
 * 놀이 기록(play)·랭킹 도메인이 보는 이벤트 포트. `findPlayable` 은 상세 조회와 같은 공개 규칙(공개이거나, 미리보기에 토큰이 맞거나)으로
 * 찾고 안 보이면 `null`. `findPlayableById` 는 이미 연 판의 규칙을 다시 읽는다(공개 여부는 판을 열 때 봤다).
 */
export interface PlayEventPort {
  findPlayable(slug: string, previewToken: string | undefined, now: number): Promise<PlayableEvent | null>
  findPlayableById(eventId: string, now: number): Promise<PlayableEvent | null>
}

// ── src/domains/legal/legal.types.ts

/** 새 판(초안) 입력 (admin). `effectiveAt` 은 Unix ms. */
export interface CreateLegalVersionInput {
  title: string
  body: string
  effectiveAt: number
}

/** 초안 수정 입력 (admin). 보낸 칸만 덮어쓴다. 게시된 판에는 쓸 수 없다. */
export interface UpdateLegalVersionInput {
  title?: string
  body?: string
  effectiveAt?: number
}

/** 판 하나의 노출 뷰(키 제거). 공개 조회는 `published` 판만 이 모양으로 나간다. */
export interface LegalVersionView {
  slug: LegalSlug
  version: number
  title: string
  body: string
  status: LegalVersionStatus
  effectiveAt: number
  effectiveDtm: string
  publishedDtm?: string
  createdDtm: string
  updatedDtm: string
}

/** 개정 이력 한 줄. 본문 없이 번호·제목·시행일만(목록·"곧 시행" 예고용). */
export interface LegalHistoryItem {
  version: number
  title: string
  effectiveAt: number
  effectiveDtm: string
}

/** 홈페이지가 읽는 문서 뷰: 지금 시행 중인 판, 게시됐지만 아직 시행 전인 판(있으면), 게시된 판 이력(최신 먼저). */
export interface LegalDocumentView {
  slug: LegalSlug
  current: LegalVersionView
  upcoming: LegalHistoryItem | null
  history: LegalHistoryItem[]
}

// ── src/domains/lucky/lucky.types.ts

/** 오늘의 세 판에 드는 놀거리. */
export interface QuestGame {
  eventId: string
  slug: string
  title: string
  /** 무엇으로 줄 세우나 — `none` 이면 겨루지 않는 게임. */
  rank: 'none' | 'seconds' | 'score'
}

/** `GET /refresh/lucky` — 누구에게나 같은 것: 오늘의 세 판과 적어 두는 숫자. */
export interface LuckyBoardView {
  kstDay: string
  quest: QuestGame[]
  /** 등급마다 나올 확률(%). 합은 100. */
  odds: Record<LuckyTier, number>
  cost: number
  pity: number
  goUp: number
  goMax: number
  stampsFull: number
  digsPerDay: number
}

/** 상자의 지금. locked: 아직 세 판을 못 깼다, ready: 열거나 GO, open: 열었다. */
export interface ChestView {
  state: 'locked' | 'ready' | 'open'
  /** 어느 날의 상자인가 — GO 와 열기에 그대로 돌려보낸다. */
  kstDay: string
  tier: LuckyTier
  /** GO 에 져도 이 아래로는 내려가지 않는다. */
  floor: LuckyTier
  goes: number
  canGo: boolean
  prize?: LuckyPrize
}

/** `GET /me/lucky` — 내 것. */
export interface MyLuckyView {
  balance: number
  tickets: number
  /** 전설이 꼭 나올 때까지 남은 횟수(1 이면 다음이 전설). */
  untilLegend: number
  stamps: number
  /** 오늘의 세 판 가운데 깬 것. */
  cleared: string[]
  chest: ChestView
  /** 오늘 더 팔 수 있는 섬 수. */
  digsLeft: number
  /** 오늘 판 섬의 코드들 — 다시 갔을 때 이미 판 섬인지 안다. */
  dug: string[]
  /** 내 섬의 코드(아직 만들지 않았으면 없다). */
  island?: string
}

/** 무엇이 나왔나와 그 뒤의 내 것. */
export interface LuckyDrawView {
  prize: LuckyPrize
  mine: MyLuckyView
}

/** `POST /me/lucky/pull` 본문. */
export interface PullInput {
  /** 화면이 한 번 돌릴 때마다 만드는 키 — 같은 키로 다시 오면 처음 결과를 돌려준다. */
  idempotencyKey: string
  pay: 'points' | 'ticket'
}

/** `POST /me/lucky/open` 본문. 화면에 보이던 상자의 날 — 늦게 온 요청이 다른 날의 상자를 열지 않게. */
export interface OpenInput {
  kstDay: string
}

/** `POST /me/lucky/go` 본문. `goes` 는 지금까지 부른 GO 의 수 — 같은 수로 두 번 와도 한 번만 부른다. */
export interface GoInput extends OpenInput {
  goes: number
}

/** `GET /me/island` — 내 섬의 코드(처음이면 만든다). */
export interface MyIslandView {
  code: string
}

/** 섬에 걸리는 이번 주 기록 하나. */
export interface IslandRecordView {
  slug: string
  title: string
  kind: 'seconds' | 'score'
  value: number
}

/** `GET /islands/{code}` — 남이 보는 섬. 회원 번호와 실명은 없다. */
export interface IslandView {
  code: string
  name: string
  look?: WardrobeLook
  records: IslandRecordView[]
}

/** `POST /islands/{code}/dig` 본문. */
export interface DigInput {
  spot: number
}

/** 판 결과. `spots` 는 세 자리의 것 전부(어느 자리를 골라도 확률은 같다). */
export interface DigView {
  spot: number
  spots: LuckyPrize[]
  prize: LuckyPrize
  mine: MyLuckyView
}

// ── src/domains/order/order.fulfillment.ts

/** 관리 툴이 누르는 배송 동작. */
export type FulfillmentAction = 'prepare' | 'ship' | 'deliver'

// ── src/domains/order/order.types.ts

/** 주문 라인 요청. 상품·옵션·수량만 받고 가격은 서버가 카탈로그로 정한다. */
export interface OrderLineRequest {
  productId: string
  variantId: string
  quantity: number
}

/** 결제 뒤 배송지 변경 입력(손님) — 손님 주소록의 하나로 바꾼다 */
export interface ChangeShippingAddressInput {
  addressId: string
}

/** 체크아웃 입력. 품목은 요청의 `items` 뿐이다(장바구니 없음) — validator 가 1~40개·옵션 중복 없음을 지킨다. */
export interface CheckoutInput {
  addressId: string
  /** 중복 주문 방지용 클라이언트 멱등키. */
  idempotencyKey: string
  items: OrderLineRequest[]
  /**
   * 손님 화면이 보여 준 결제 금액(상품 합계 + 배송비, 원). 서버가 계산한 금액과 다르면 주문을 만들지 않는다 —
   * 화면과 서버의 가격이 어긋난 사이에 손님이 본 것과 다른 금액을 받지 않게
   */
  expectedTotal: number
  metadata?: Metadata
}

/** 주문 라인 응답. 환불 누적기(refundedQty 등)는 내보내지 않는다. */
export interface OrderItemView {
  lineId: string
  productId: string
  variantId: string
  sku: string
  productName: string
  productNameKo?: string
  optionName: string
  thumbnail?: string
  unitPrice: number
  compareAtPrice: number
  quantity: number
  lineSubtotal: number
}

/** 주문 상세 응답. 결제 원장(txns)은 내보내지 않는다. */
export interface OrderView {
  orderId: string
  orderNo: string
  /** 손님 화면 상태 이름 하나(세 축을 서버가 접은 값) — 화면은 이 값의 문구·색만 정한다 */
  state: CustomerOrderState
  status: OrderStatus
  paymentStatus: PaymentStatus
  fulfillmentStatus: FulfillmentStatus
  totals: OrderTotals
  shippingAddress: Order['shippingAddress']
  items: OrderItemView[]
  /** 발송되면: 택배사 코드·송장번호·택배사 배송 조회 링크(손님 배송 조회) */
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
  shippedAt?: number
  deliveredAt?: number
  /** 발송기한(결제한 날부터 3영업일째 끝) — 보낼 주문(결제됨·발송 전)만, 테스트 결제는 없음. 넘기면 손님 화면에 발송 지연 안내 */
  shipBy?: number
  /** 결제수단 이름(토스 method, 간편결제는 `간편결제(카카오페이)`) — 결제 뒤에만 */
  paymentMethod?: string
  /** 결제한 때(Unix ms) */
  paidAt?: number
  /** 결제 대기 주문의 결제 마감(Unix ms) — 지나면 주문이 저절로 닫힌다. 결제 대기일 때만 */
  paymentDueAt?: number
  /** 토스 영수증(매출전표) 주소 — 있을 때만 */
  receiptUrl?: string
  createdAt: number
  createdDtm: string
}

/** 목록용 요약 (아이템 미포함). */
export interface OrderSummaryView {
  orderId: string
  orderNo: string
  /** 손님 화면 상태 이름 하나(세 축을 서버가 접은 값) */
  state: CustomerOrderState
  status: OrderStatus
  paymentStatus: PaymentStatus
  /** 손님 목록의 한 줄 상태 이름(배송 준비·배송 중 등)에 쓴다 */
  fulfillmentStatus: FulfillmentStatus
  grandTotal: number
  /** 품목 요약(첫 품목 이름·수량 합·줄 수) — 2026-11-09 전 주문엔 없다 */
  itemSummary?: OrderItemSummary
  /** 진행 중인 반품·교환이 있다 — 목록 상태가 '배송완료'로만 보이지 않게 */
  hasOpenClaim: boolean
  createdAt: number
  createdDtm: string
}

/** 관리자 목록용 요약(관리 툴 주문 화면). 금액 분해·결제수단·테스트 여부·닫힌 이유까지, 배송지 같은 개인정보는 싣지 않는다. */
export interface AdminOrderSummaryView {
  orderId: string
  orderNo: string
  /** 관리 화면 주문 상태 하나(세 축을 서버가 접은 값) — 일부 취소는 `paymentStatus` 로 화면이 칩을 따로 보인다 */
  state: AdminOrderState
  /** 같은 주문이 손님 화면에서 보이는 상태와 그 한국어 이름 — 관리 화면 이름과 다를 때 '고객 화면: …' */
  customerState: CustomerOrderState
  customerStateLabel: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  fulfillmentStatus: FulfillmentStatus
  grandTotal: number
  itemsSubtotal: number
  shippingFee: number
  refundedAmount: number
  paymentMethod?: string
  paymentProvider?: string
  /** 돈이 움직이지 않은 결제(토스 테스트 키·목업) — `shared/payment-provider` 규칙 */
  test: boolean
  cancelReason?: OrderCancelReason
  createdAt: number
  createdDtm: string
  placedAt?: number
  placedDtm?: string
  cancelledAt?: number
  cancelledDtm?: string
}

/**
 * 관리 툴 배송 처리 입력. `ship` 이면 택배사 코드·송장번호가 함께 온다(validator 가 지킨다).
 * `correct_tracking` 은 단계가 아니라 배송 중 주문의 택배사·송장 바로잡기(손님에게 바뀐 송장 메일).
 */
export type FulfillmentInput =
  | {
      action: FulfillmentAction
      carrier?: CarrierCode
      trackingNumber?: string
      /** `ship` 때 필수: 화면이 본 누적 환불액 — 그사이 손님이 취소했으면 ORDER_CHANGED */
      expectedRefundedAmount?: number
    }
  | { action: 'correct_tracking'; carrier: CarrierCode; trackingNumber: string }

/** 관리자가 고쳐 넣는 배송지(손님 주소록과 같은 칸). 전화는 숫자만으로 맞춰 둔다(validator). */
export type ShippingAddressInput = Order['shippingAddress']

/**
 * 관리자 주문 상세(관리 툴 주문 화면 → 출고). 목록 요약 + 배송지·배송 메모·품목·배송 단계 기록.
 * 배송지는 출고에 필요해 상세에만 싣는다(목록에는 없다).
 */
export interface AdminOrderDetailView extends AdminOrderSummaryView {
  /** 발송기한(Unix ms) — 아직 보낼 주문일 때만(결제한 날부터 3영업일째 끝, 보여 주기만) */
  shipBy?: number
  /** 이 주문의 취소·반품·교환, 신청 최신 먼저(손님 취소 내역을 관리 툴이 본다) */
  claims: AdminClaimView[]
  /** 결제·환불 거래(원장), 오래된 순 */
  transactions: AdminTxnView[]
  /** 손님에게 간(또는 못 간) 메일 — 주문 메일과 클레임 메일, 시각순 */
  emails: AdminEmailRecord[]
  /** 관리자 내부 메모(손님에게 안 보인다), 오래된 순 */
  notes: AdminNoteView[]
  /** 처음 배송비를 이미 돌려줬는지(전체 취소·회사 탓 반품) — 관리 툴 취소 예상 금액 */
  shippingRefunded: boolean
  addressChangedAt?: number
  addressChangedBy?: string
  trackingCorrectedAt?: number
  trackingCorrectedBy?: string
  shippingAddress: Order['shippingAddress']
  deliveryMemo?: string
  /** 품목 + 이미 환불된 수량 — 출고는 `quantity − refundedQty` 만 보낸다(손님이 배송 준비 전에 일부 취소했으면) */
  items: Array<OrderItemView & { refundedQty: number }>
  preparingAt?: number
  preparingDtm?: string
  preparingBy?: string
  shippedAt?: number
  shippedDtm?: string
  shippedBy?: string
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
  deliveredAt?: number
  deliveredDtm?: string
  deliveredBy?: string
}

/** 관리자 상세의 결제·환불 거래 한 줄(결제키는 뺀다). */
export interface AdminTxnView {
  txnId: string
  type: OrderTransaction['type']
  amount: number
  status: OrderTransaction['status']
  /** 결제를 받은 어댑터(toss·toss-test·mock) */
  provider: string
  reason?: string
  claimId?: string
  /** 토스 밖에서 돌려주고 닫은 환불 */
  manual?: boolean
  createdAt: number
}

/**
 * 손님 메일 한 통의 기록 — 주문 메일(확인·발송 안내·발송 지연·바뀐 송장)과 클레임 메일. `pending` 은 바뀐 송장 메일이 아직 안 나간 것.
 * 주문 파티션의 메일 기록 줄(`types/mail-log`)에서 만든다
 */
export interface AdminEmailRecord extends Omit<ClaimEmailRecord, 'kind'> {
  kind: ClaimEmailRecord['kind'] | OrderEmailKind | 'trackingCorrected'
  claimId?: string
  pending?: boolean
}

/** 관리자 내부 메모 한 줄. */
export interface AdminNoteView {
  noteId: string
  body: string
  by: string
  createdAt: number
}

/** 보낼 주문 한 줄(관리 툴 오늘 할 일·출고 CSV) — 요약 + 받는 곳·배송 메모·품목(환불된 수량 포함)·발송 기한. */
export interface AdminShipItem extends AdminOrderSummaryView {
  shippingAddress: Order['shippingAddress']
  deliveryMemo?: string
  /** 보낼 수량 = quantity − refundedQty */
  items: Array<OrderItemView & { refundedQty: number }>
  /** 발송 기한 — 결제한 날(KST)부터 3영업일째 끝(정책 2판) */
  shipBy: number
  overdue: boolean
}

/** 오늘 할 일 개수 — 실제 주문만(테스트 결제는 세지 않는다, 목록에는 `test` 로 남는다). 메뉴 배지·카드·아침 요약이 쓴다. */
export interface AdminWorklistCounts {
  toShip: number
  toShipOverdue: number
  returnsRequested: number
  exchangesRequested: number
  exchangesReceived: number
  exchangesShipped: number
  refundsFailed: number
}

/** 재시도 중 환불 한 줄 — 클레임 관리자 뷰 + 주문번호 + 테스트 결제 주문인지(개수에서 빠진다). */
export type AdminFailedRefund = AdminClaimView & { orderNo: string; test: boolean }

/** 오늘 할 일(관리 툴 첫 화면) — 열린 일 인덱스에서 읽어 달 창이 없다(오래 묵은 일도 전부). 목록은 오래된 것 먼저. */
export interface AdminWorklist {
  counts: AdminWorklistCounts
  toShip: AdminShipItem[]
  refundsFailed: AdminFailedRefund[]
}

/** 송장 일괄 한 줄 입력(검증 전 — 줄마다 결과로 알린다). */
export interface ShipBatchRow {
  orderNo: string
  carrier: string
  trackingNumber: string
  expectedRefundedAmount: number
}

/** 송장 일괄 한 줄 결과. 순서는 요청과 같다. */
export type ShipBatchResult =
  | { orderNo: string; ok: true; orderId: string }
  | {
      orderNo: string
      ok: false
      error: 'ORDER_NOT_FOUND' | 'FULFILLMENT_NOT_ALLOWED' | 'ORDER_CHANGED' | 'INVALID_FIELD'
      field?: 'carrier' | 'trackingNumber' | 'orderNo'
    }

/** 주문 찾기 결과 한 줄. `matchedBy` 는 무엇으로 찾았는지. */
export interface AdminSearchHit extends AdminOrderSummaryView {
  recipient: string
  phone: string
  carrier?: string
  trackingNumber?: string
  matchedBy: 'orderNo' | 'email' | 'phone' | 'tracking' | 'name'
}

// ── src/domains/payment/payment.types.ts

/**
 * @module payment.types
 * @description Payment 도메인 DTO. confirm 입력 + webhook 이벤트.
 */
/** 결제 confirm 입력 (orderId는 path). */
export interface ConfirmPaymentInput {
  paymentKey: string
  amount: number
}

/** 토스 webhook 이벤트 (파싱 후). data.orderId는 우리 orderNo. */
export interface WebhookEvent {
  eventType: string
  data: { paymentKey: string; orderId: string; status: string }
}

// ── src/domains/play/play.types.ts

/** 판의 주인. 회원은 회원 파티션에, 손님은 기기 파티션에 쓴다. 회원도 기기 해시를 같이 남길 수 있다. */
export type PlayOwner =
  | { kind: 'user'; userId: string; deviceHash?: string; ipHash?: string }
  | { kind: 'device'; deviceHash: string; ipHash?: string }

/** `POST /plays`·`POST /guest/plays` 본문. */
export interface StartPlayInput {
  slug: string
  previewToken?: string
  client?: PlayClient
  userAgent?: string
}

/**
 * `POST /plays/{playId}/clear` 본문. `seconds` 는 게임이 잰 기록(소수 셋째 자리까지), `score` 는 점수로 줄 세우는 놀거리만.
 * `penalty` 는 그 기록 안에 게임 규칙이 벌로 더한 시간(초) — 실제로 흐르지 않은 시간이라 서버 시계와 댈 때는 뺀다.
 */
export interface ClearPlayInput {
  seconds: number
  score?: number
  penalty?: number
}

/** 판을 연 답. */
export interface StartedPlayView {
  playId: string
}

/**
 * 깼다는 보고의 답. `first` 가 true 면 오늘 이 놀거리의 첫 판이라 `reward` 가 있다. `balance` 는 회원만(보상 뒤의 잔액).
 * 같은 판을 다시 보내면 처음 답을 그대로 돌려준다.
 */
export interface ClearedPlayView {
  first: boolean
  reward?: PlayReward
  balance?: number
}

/** 손님 때 받은 것을 계정으로 옮긴 결과 — 옮긴 판 수와 이번에 받은 포인트·옷, 옮긴 뒤의 잔액. 옮길 것이 없으면 전부 0. */
export interface ClaimedPlaysView {
  plays: number
  points: number
  items: string[]
  balance: number
}

/** 관리자: 놀거리의 하루 통계. 미리보기로 연 판(`test`)은 따로 센다. */
export interface PlayDayStatsView {
  eventId: string
  /** KST 날짜 `yyyyMMdd`. */
  day: string
  started: number
  cleared: number
  rejected: number
  /** 깬 판을 손님·회원으로 가른 수. */
  clearedByGuest: number
  clearedByMember: number
  /** 그날 보상을 받은 사람 수(첫 판). */
  firstClears: number
  /** 미리보기로 연 판 — 위 숫자에 들어 있지 않다. */
  test: number
}

// ── src/domains/point/point.types.ts

/** `POST /admin/users/{userId}/points` 본문. `delta` 는 0 이 아닌 정수(양수는 주기, 음수는 거두기), 사유는 필수. */
export interface AdjustPointsInput {
  /** 화면이 조정 한 번마다 만드는 키 — 같은 키로 다시 오면 처음 결과를 돌려준다 */
  idempotencyKey: string
  delta: number
  reason: string
}

/** 회원의 포인트 요약. */
export interface PointBalanceView {
  userId: string
  balance: number
  earnedTotal: number
  spentTotal: number
}

/** 장부 한 줄(관리자 화면). */
export interface PointEntryView {
  entryId: string
  type: PointLedgerEntry['type']
  delta: number
  eventId?: string
  playId?: string
  item?: string
  reason?: string
  actor: string
  createdAt: number
  createdDtm: string
}

/** `GET /admin/users/{userId}/points` — 요약과 장부 한 페이지. `cursor` 가 있으면 다음 페이지가 있다. */
export interface AdminPointsView {
  balance: PointBalanceView
  entries: PointEntryView[]
  cursor?: string
}

/** 조정한 답 — 넣은 줄과 조정 뒤의 요약. */
export interface AdjustedPointsView {
  entry: PointEntryView
  balance: PointBalanceView
}

// ── src/domains/product/product.types.ts

/** 가격 입력 (통화는 서버에서 KRW 고정). */
export interface PriceInput {
  list: number
  sale?: number
}

/** 상품 생성 입력(admin). status 생략 = draft. */
export interface CreateProductInput {
  brandId: string
  slug: string
  name: string
  nameKo: string
  descriptor?: string
  category: string
  images?: string[]
  status?: ProductStatus
}

/** 상품 수정 입력. slug·brandId 는 바꿀 수 없다(lookup 정합성). */
export interface UpdateProductInput {
  name?: string
  nameKo?: string
  descriptor?: string
  category?: string
  images?: string[]
  status?: ProductStatus
  defaultVariantId?: string
}

/** 옵션 생성 입력. 통화는 서버가 KRW 로 고정한다. 재고는 0 으로 시작하고 입고(재고 원장)로만 들어온다. */
export interface CreateVariantInput {
  sku: string
  optionName: string
  price: PriceInput
  status?: VariantStatus
}

/** 옵션 수정 입력. `stock` 은 받지 않는다 — 재고는 원장 엔트리로만 바뀐다(덮어쓰기 금지). */
export interface UpdateVariantInput {
  sku?: string
  optionName?: string
  price?: PriceInput
  status?: VariantStatus
}

/** 옵션 응답. available 은 팔 수 있는 수량(= stock, 음수면 0). */
export interface VariantView {
  variantId: string
  sku: string
  optionName: string
  price: Price
  /** 총 재고 */
  stock: number
  /** 판매가능 수량(= stock, 음수면 0) */
  available: number
  status: VariantStatus
}

/** 상품 상세 응답(옵션 포함). */
export interface ProductView {
  productId: string
  brandId: string
  slug: string
  name: string
  nameKo: string
  descriptor?: string
  category: string
  images: string[]
  status: ProductStatus
  defaultVariantId?: string
  variants: VariantView[]
}

/** 목록용 요약 (옵션 미포함). */
export interface ProductSummary {
  productId: string
  brandId: string
  slug: string
  name: string
  nameKo: string
  descriptor?: string
  category: string
  images: string[]
  status: ProductStatus
}

// ── src/domains/ranking/ranking.types.ts

/** 랭킹 한 줄(공개). `name` 은 정한 이름이나 기본 이름, `look` 은 그 사람의 지금 차림. */
export interface RankRowView {
  rank: number
  name: string
  value: number
  look?: WardrobeLook
  achievedAt: number
}

/** `GET /events/{slug}/ranking` — 한 주의 위 50명. `kind` 가 `none` 이면 랭킹이 없는 놀거리(`rows` 는 빈 목록). */
export interface RankingView {
  eventId: string
  week: string
  kind: 'none' | 'seconds' | 'score'
  rows: RankRowView[]
}

/** 어제의 1등 — 오늘 하루 왕관을 쓴다. */
export interface ChampionView {
  name: string
  look?: WardrobeLook
  value: number
  /** 어제의 한 판 이름과 겨룬 것. */
  title: string
  kind: 'seconds' | 'score'
}

/** `GET /refresh/today` — 오늘의 한 판과 그 순위. 열린 게임이 없으면 `game` 이 없다. */
export interface TodayView {
  kstDay: string
  /** 오늘이 끝나는 때(Unix ms). */
  endsAt: number
  game?: QuestGame
  rows: RankRowView[]
  champion?: ChampionView
}

/** 내 바로 앞이나 뒤에 있는 사람 한 줄 — 공개 목록과 같은 이름·값·등수(회원 id 는 없다). */
export interface RankNeighborView {
  rank: number
  name: string
  value: number
}

/**
 * `GET /me/ranking` — 내 이번 주 기록. 기록이 없으면 `value`·`rank` 가 없다. 1,000위 밖이면 `rank` 대신 `isBeyond`.
 * 등수가 있으면 바로 앞 사람(`above` — 1등이면 없다)과 바로 뒤 사람(`below` — 꼴찌면 없다)을 같이 싣는다:
 * 화면이 "넘을 기록"과 "○○님을 넘었어요"를 서버가 준 값으로만 말하게.
 */
export interface MyRankView {
  eventId: string
  /** 물은 기간 — 주(`2026W52`)나 날(`20261231`). */
  week: string
  kind: 'none' | 'seconds' | 'score'
  value?: number
  rank?: number
  isBeyond?: boolean
  isHidden?: boolean
  above?: RankNeighborView
  below?: RankNeighborView
}

/** 관리자가 보는 랭킹 한 줄 — 가린 것도, 회원 id 도 보인다. */
export interface AdminRankRowView {
  userId: string
  name: string
  nickname?: string
  value: number
  playId: string
  achievedAt: number
  achievedDtm: string
  hidden: boolean
}

/** `GET /admin/events/{eventId}/ranking` — 그 주에 오른 사람 전부(좋은 기록부터). */
export interface AdminRankingView {
  eventId: string
  week: string
  rows: AdminRankRowView[]
}

// ── src/domains/return-address/return-address.types.ts

/** 보낼 곳 — 손님이 보는 세 칸(`GET /return-address`, 접수 메일) */
export interface ReturnAddressView {
  recipient: string
  phone: string
  address: string
}

/** 관리 툴의 회수 주소(`GET`·`PUT /admin/return-address`) */
export interface ReturnAddressAdminView extends ReturnAddressView {
  /** 한 번도 바꾼 적 없어 사업자등록 주소를 쓰는 중 */
  isDefault: boolean
  /** 마지막으로 바꾼 사람·때. 기본값이면 없다 */
  changedBy?: string
  changedAt?: number
  changedDtm?: string
}

/** `PUT /admin/return-address` 입력 */
export type SetReturnAddressInput = ReturnAddressView

// ── src/domains/sales/sales.types.ts

/** SSM 에서 읽은 판매 설정 원문. 파라미터를 안 만들었으면 시작 시각이 없고 허용 목록이 비어 있다 — 배포만으로는 아무것도 막지 않는다 */
export interface SalesConfig {
  /** 판매 시작 시각 ISO 8601(예 `2027-01-05T00:00:00+09:00`). 없으면 시각으로는 막지 않는다 */
  opensAt?: string
  /** 막힌 동안에도 살 수 있는 계정 이메일(소문자로 비교) — 라이브 소액 점검용 */
  allowlist: readonly string[]
}

/** 공개 판매 상태(`GET /sales/status`) — 홈페이지 구매 버튼이 '1월 5일 판매 시작'으로 바뀐다 */
export interface SalesStatusView {
  open: boolean
  /** 판매 전일 때 시작 시각(Unix ms·KST ISO). 설정 값이 틀려 모르면 없다 */
  opensAt?: number
  opensAtDtm?: string
}

/** `PUT /admin/sales/lock` 입력 — 스위치를 켤지(true = 구매를 막는다)와 남길 메모 */
export interface SetSalesLockInput {
  locked: boolean
  note?: string
}

/** 스위치를 바꾼 기록 한 줄(관리 툴) */
export interface SalesLockLogView {
  /** 바꾼 뒤 상태 — true 면 막았다, false 면 열었다 */
  locked: boolean
  changedBy: string
  note?: string
  changedAt: number
  changedDtm: string
}

/** 관리 툴의 구매 막기 화면(`GET`·`PUT /admin/sales/lock`) */
export interface SalesLockAdminView {
  /** 스위치 — 켜져 있으면(true) 구매를 막는다. 한 번도 누른 적 없으면 false */
  locked: boolean
  /** 지금 손님이 살 수 있는가 — 스위치와 판매 시작 시각을 합친 결과(`GET /sales/status` 의 `open` 과 같다) */
  open: boolean
  /** 마지막으로 바꾼 사람·메모·시각. 한 번도 누른 적 없으면 없다 */
  changedBy?: string
  note?: string
  changedAt?: number
  changedDtm?: string
  /** 판매 시작 시각(SSM)이 걸려 있고 아직 전일 때 — 스위치를 꺼도 이 시각까지는 막힌다. 스위치가 꺼져 있는데 `open` 이 false 고 이 값도 없으면 시각 설정이 틀린 것이다 */
  opensAt?: number
  opensAtDtm?: string
  /** 막힌 동안에도 살 수 있는 계정(SSM 허용 목록 — 라이브 점검용) */
  allowlist: string[]
  /** 바꾼 기록, 최신 먼저(최근 20줄) */
  history: SalesLockLogView[]
}

// ── src/domains/stock/stock.types.ts

/** 관리자가 만드는 변동 종류. 시스템 종류(`sale`·`restore`)는 결제·환불 트랜잭션만 만든다. */
export type ManualStockType = Extract<StockLedgerType, 'receive' | 'adjust'>

/** 입고·조정 입력(admin). `receive` 는 delta ≥ 1, `adjust` 는 delta ≠ 0. `expectedStock` 은 실사용 낙관 조건. */
export interface AppendStockEntryInput {
  idempotencyKey: string
  type: ManualStockType
  delta: number
  reason: string
  lotNo?: string
  expiresOn?: string
  expectedStock?: number
}

/** 원장 엔트리 응답. 키는 내보내지 않는다. */
export interface StockEntryView {
  entryId: string
  type: StockLedgerType
  delta: number
  reason?: string
  orderId?: string
  claimId?: string
  lotNo?: string
  expiresOn?: string
  /** 테스트 결제(돈이 안 움직임)로 생긴 행이면 true */
  test?: true
  actor: string
  createdAt: number
  createdDtm: string
}

// ── src/domains/tracking/tracking.types.ts

/** 트래커 이벤트 상태(TrackEventStatusCode) */
export type TrackStatusCode =
  | 'UNKNOWN'
  | 'INFORMATION_RECEIVED'
  | 'AT_PICKUP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'ATTEMPT_FAIL'
  | 'DELIVERED'
  | 'AVAILABLE_FOR_PICKUP'
  | 'EXCEPTION'

/** 트래커가 준 마지막 이벤트 */
export interface TrackEvent {
  status: TrackStatusCode
  /** Unix ms. 트래커가 시각을 주지 않으면 없다 */
  at?: number
  description?: string
}

/** 트래커 포트 — 실제 구현은 `tracking.gateway`(GraphQL), 조립은 `src/app/tracking`. */
export interface TrackerGateway {
  /** 송장 하나의 마지막 이벤트. 아직 이벤트가 없으면 undefined */
  track(carrierId: string, trackingNumber: string): Promise<TrackEvent | undefined>
  /** 상태가 바뀌면 `callbackUrl` 로 알려 달라고 건다(같은 송장이면 만료만 민다) */
  registerWebhook(input: {
    carrierId: string
    trackingNumber: string
    callbackUrl: string
    expiresAt: Date
  }): Promise<void>
}

// ── src/domains/user/user.types.ts

/**
 * 클라이언트에 노출하는 유저 프로필.
 * DynamoDB 키(PK/SK)·엔티티 메타를 제거한 안전한 형태.
 */
export interface UserProfile {
  userId: string
  email: string
  name: string
  phone?: string
  status: UserStatus
  createdAt: number
  createdDtm: string
}

/** POST /me/withdrawal 입력. */
export interface WithdrawInput {
  /** 출시 알림 명단에서도 빼 달라(탈퇴와 출시 알림은 따로 동의한 것이라 손님이 고른다). 기본 false */
  leaveWaitlist: boolean
}

/** 탈퇴 요청의 맥락 — 기록에 남길 요청 번호와 유스케이스 진입 시각. */
export interface WithdrawContext {
  /** API Gateway requestId — 탈퇴 기록과 로그를 맞춰 볼 때 */
  requestId: string
  now: Date
  /** 토큰이 admin 그룹인가 — 관리자 계정은 이 길로 탈퇴하지 못한다(403) */
  isAdmin: boolean
}

/**
 * 탈퇴 한 번(시도)에서 지운 것 — 탈퇴 기록(`AccountWithdrawal`)에 더해 적는다. 중간에 멈춰도 거기까지 지운 것을 남긴다.
 * 연락처는 없다(수와 여부뿐).
 */
export interface WithdrawalProgress {
  removedAddresses: number
  removedConsents: number
  /** refresh 에서 지운 행(놀이 기록·포인트·옷장·랭킹) */
  removedRefreshRows: number
  /** 소셜 연결 파티션에서 지운 행(연결 + 해제 기록) */
  removedSocialRows: number
  providersUnlinked: SocialProvider[]
  /** 카카오 쪽 연결 끊기 결과 — 이번 시도에서 불렀을 때만(이미 끊었거나 카카오 가입자가 아니면 없다) */
  kakaoUnlinked?: boolean
  /** 소셜 연결 행의 주인이 이 회원이 아니라 지우지 않았다 */
  socialLinkMismatch: boolean
  userRowRemoved: boolean
  waitlistRemoved: boolean
  cognitoDeleted: boolean
  /** 이번 시도가 멈춘 단계와 이유(오류 이름) — 끝까지 갔으면 없다 */
  failure?: { stage: WithdrawalStage; reason: string }
}

/** 완료 메일 한 번의 결과 — 탈퇴 기록에 따로 적는다(메일은 다 지운 뒤에 보낸다). */
export type WithdrawalMailOutcome =
  { status: 'sent'; messageId: string } | { status: 'failed'; reason: string } | { status: 'no_address' }

// ── src/domains/waitlist/waitlist.types.ts

/** POST /waitlist 입력. 두 동의는 검증에서 true 만 통과한다. */
export interface JoinWaitlistInput {
  email: string
  locale?: string
  source?: string
}

/** 관리자 목록 한 줄(키 제거). 내려받기(CSV)가 이 칸을 그대로 쓴다. */
export interface WaitlistEntryView {
  email: string
  consentVersion: string
  locale?: string
  source?: string
  createdAt: number
  createdDtm: string
}

// ── src/domains/wardrobe/wardrobe.types.ts

/** `GET /refresh/wardrobe` — 잠긴 옷의 목록(공개). 손님의 옷장도 이것으로 잠근다. */
export interface WardrobeLockView {
  items: LockedItem[]
  /** 모두 초기화한 때(UTC 밀리초). 기기는 이보다 앞선 자기 기록을 비운다. 초기화한 적이 없으면 없다. */
  resetAt?: number
}

/** `GET /me/refresh` — refresh 화면이 한 번에 받는 내 것. `name` 은 보이는 이름(정한 것이 없으면 기본 이름). */
export interface MeRefreshView {
  points: { balance: number; earnedTotal: number; spentTotal: number }
  owned: string[]
  look?: WardrobeLook
  nickname?: string
  name: string
  /** 오늘(KST) 이미 보상을 받은 놀거리의 id. */
  clearedToday: string[]
}

/** `PUT /me/wardrobe/look` 본문. */
export interface SaveLookInput {
  look: WardrobeLook
}

/** `PUT /me/nickname` 본문. `null` 이면 이름을 지운다(기본 이름으로 돌아간다). */
export interface SetNicknameInput {
  nickname: string | null
}

/** 이름을 정한 답. */
export interface NicknameView {
  nickname?: string
  name: string
}

/** `POST /me/wardrobe/buy` 본문. */
export interface BuyItemInput {
  item: string
}

/** 옷을 산 답 — 산 옷, 낸 값, 사고 난 뒤의 잔액과 가진 옷. */
export interface BoughtItemView {
  item: string
  price: number
  balance: number
  owned: string[]
}

/** `PUT /admin/refresh/wardrobe` 본문. */
export interface SaveWardrobeConfigInput {
  items: LockedItem[]
}

/** 관리자가 보는 잠긴 옷 설정. */
export interface AdminWardrobeConfigView {
  items: LockedItem[]
  updatedBy?: string
  updatedDtm?: string
}

// ── src/shared/display-state.ts

/** 손님에게 보이는 주문 상태 하나 */
export type CustomerOrderState =
  | 'awaitingPayment'
  | 'paid'
  | 'preparing'
  | 'shipping'
  | 'delivered'
  | 'returnInProgress'
  | 'exchangeInProgress'
  | 'refunding'
  | 'partiallyRefunded'
  | 'refunded'
  | 'cancelled'

/** 관리 화면 주문 상태 하나(판매자 화면처럼 주문마다 하나 — 일부 취소는 상태를 바꾸지 않고 화면이 칩으로 따로 보인다) */
export type AdminOrderState =
  'paymentPending' | 'paid' | 'preparing' | 'shipping' | 'delivered' | 'cancelling' | 'cancelled' | 'refunded'

// ── src/shared/shipping.ts

export declare const CARRIERS: { readonly cj: "CJ대한통운"; readonly epost: "우체국택배"; readonly hanjin: "한진택배"; readonly lotte: "롯데택배"; readonly logen: "로젠택배"; }

/** 택배사 코드. */
export type CarrierCode = keyof typeof CARRIERS

// ── src/shared/upload.ts

/** 브라우저가 S3 로 `multipart/form-data` POST 할 때 쓰는 목적지. `fields` 를 먼저, 파일을 마지막에 붙인다. */
export interface UploadTarget {
  url: string
  fields: Record<string, string>
  key: string
}

// ── src/types/account-withdrawal.ts

/**
 * 탈퇴가 지우는 단계(순서대로). `cognito` 까지는 회원 행·로그인이 살아 있어 회원이 다시 불러 이어서 끝낼 수 있고,
 * 그 뒤(`social`·`user_row`·`record`)에서 멈추면 로그인 계정이 이미 없어 사람이 끝내야 한다
 */
export type WithdrawalStage =
  'addresses' | 'consents' | 'waitlist' | 'refresh' | 'cognito' | 'social' | 'user_row' | 'record'

// ── src/types/claim.ts

/**
 * 시스템이 연 취소의 까닭 — 결제(캡처)는 됐는데 주문이 될 수 없었다.
 * out_of_stock=확정 때 재고가 모자람(마지막 재고를 다른 손님이 먼저 삼), payment_after_close=닫힌 주문에 뒤늦게 승인된 결제,
 * amount_mismatch=토스가 승인한 금액이 주문 금액과 다름
 */
export type SystemCancelReason = 'out_of_stock' | 'payment_after_close' | 'amount_mismatch'

/** 클레임 종류 — 발송 전 취소 / 받은 뒤 반품 / 받은 뒤 교환 / 금액만 돌려주는 보상 환불. */
export type ClaimType = 'cancel' | 'return' | 'exchange' | 'compensation'

/**
 * 손님에게 가는 클레임 메일 종류(클레임마다 한 번씩). 보낸 기록은 클레임 행이 아니라 주문 파티션의 메일 기록 줄
 * (`types/mail-log`, `MAIL#CLAIM#{claimId}#{kind}`)에 남는다.
 * 대부분 스트림이 클레임 행의 상태 전이를 받아 고른다(`notification.service` 의 `claimEmailKind`).
 * 상태가 안 바뀌는 둘은 매일 정리가 보낸다: 반품 상품 기다림 안내(`returnReminder`, 7일째)·환불 지연(`refundDelayed`, 재시도 중 1시간 넘음).
 */
export type ClaimEmailKind =
  | 'cancelCompleted'
  | 'returnRequested'
  | 'returnReminder'
  | 'returnExpired'
  | 'returnRejected'
  | 'returnRefunded'
  | 'refundDelayed'
  | 'compensationRefunded'
  | 'exchangeRequested'
  | 'exchangeReceived'
  | 'exchangeShipped'
  | 'exchangeCompleted'
  | 'exchangeRejected'

/** 수동 환불처리를 거둔 기록 — 누가 언제 왜 거뒀고, 누가 언제 시작한 것이었나(이체한 뒤 거두면 이중 환불이라 남긴다) */
export interface ManualHoldCancelled {
  by: string
  at: number
  dtm: string
  utc: string
  reason: string
  startedBy: string
  startedAt: number
  /** 토스 확인까지 끝나 '이체해도 된다'가 뜬 뒤에 거뒀으면 그 확인 시각 — 두 번 환불됐다는 연락이 오면 여기부터 본다 */
  verifiedAt?: number
}

/** 클레임이 취소한 라인과 수량. 재고 복원의 단위. */
export interface ClaimLine {
  lineId: string
  productId: string
  variantId: string
  quantity: number
}

/**
 * 클레임의 종류·상태를 뺀 칸. 엔티티는 `Claim`(종류와 그 종류의 상태를 묶은 것).
 * 열린 일 키(`GSI3PK`·`GSI3SK`)는 끝나지 않은 상태일 때만 있다 — 정렬 키는 만들 때 한 번, 끝나는 쓰기가 둘 다 지운다.
 * 손님 메일을 보냈는지는 이 행에 없다 — 같은 주문 파티션의 메일 기록 줄(`types/mail-log`)에 있다.
 */
export interface ClaimFields extends OpenWorkKeys<OpenClaimKey> {
  PK: `ORDER#${string}`
  SK: `CLAIM#${string}`
  entityType: 'CLAIM'
  schemaVersion: number
  claimId: string
  orderId: string
  userId: string
  reasonCode: ReasonCode
  reasonDetail?: string
  lines: ClaimLine[]
  refundAmount: number
  refundedShipping: number
  /** 손님이 부담해 환불액에서 뺀 반품 배송비(단순 변심 반품만, 취소는 0). */
  returnShippingFee: number
  /**
   * 보상 환불로 먼저 돌려준 금액 때문에 이 취소·반품 환불에서 뺀 금액(#328 E2) — 줄 금액만 보는 계산이 보상과 합쳐 결제액을 넘지 않게
   * 남은 결제 금액까지만 돌려줬다. 없으면 뺀 것 없음. 메일의 금액 줄이 이것을 보인다
   */
  priorCompensation?: number
  /** 단순 변심 반품: 손님이 '밀봉을 뜯지 않았고 사용하지 않았다'고 확인했는지(신청 화면 체크) */
  unopenedConfirmed?: boolean
  /**
   * 반품: 환불할 때 재고를 되돌릴지(신청 때 정한다). 단순 변심만 true — 미개봉 확인을 받아 다시 팔 수 있다.
   * 하자·오배송·표시와 다름은 불량·개봉 상품일 수 있어 되돌리지 않는다(다시 팔 수 있으면 관리자가 재고 조정).
   * 취소는 늘 되돌린다(이 칸 없음) — 시스템이 연 취소만 false(확정 전이라 재고가 빠진 적이 없다)
   */
  restock?: boolean
  /** 거절한 교환: 회수 때 재고로 되돌린 제품이 그사이 팔려 다시 빼지 못했다 — 그 제품은 이미 재고 계산에 들어 있다 */
  restockKept?: boolean
  /** 단순 변심인데 재고를 되돌리지 않는 까닭: 같은 제품을 이 교환(`restockKept`)에서 이미 되돌렸다 */
  restockSkippedFor?: string
  /** 시스템이 연 취소의 까닭(`createdBy` 가 `system` 일 때만) */
  systemReason?: SystemCancelReason
  /** 결제키 스냅샷 (PG 환불용). */
  pgTxKey: string
  /** 전자상거래법 제18조 환급기한 — 취소는 신청 + 3영업일, 반품은 상품 도착(기록이 없으면 회수 확인) + 3영업일(신청 상태에선 없음). */
  refundDueAt?: number
  refundDueDtm?: string
  /** 반품: 관리자가 회수를 확인하고 환불을 시작한 때·사람 */
  receivedAt?: number
  receivedDtm?: string
  receivedBy?: string
  /** 반품·교환: 관리자가 거절한 때·사람·이유(손님 화면에 보인다) */
  rejectedAt?: number
  rejectedDtm?: string
  rejectedBy?: string
  rejectReason?: string
  /** 관리자가 연 클레임(관리자 취소·관리자 교환)이면 그 사람(`X-Admin-Actor`), 시스템이 연 취소면 `system`. 손님이 연 것은 없다 */
  createdBy?: string
  /** 반품·교환: 손님이 신청을 거둔 때 */
  withdrawnAt?: number
  withdrawnDtm?: string
  /** 반품: 회수 송장 없이 14일이 지나 매일 정리가 닫은 때(`claim.followup`) */
  expiredAt?: number
  expiredDtm?: string
  /** 교환: 새 제품을 보낸 택배사 코드·송장번호·때·사람 */
  carrier?: string
  trackingNumber?: string
  shippedAt?: number
  shippedDtm?: string
  shippedBy?: string
  /**
   * 반품·교환 회수 송장(#304 2단계): 관리자가 택배사에 회수를 접수하고 받은 송장 — 신청 상태일 때만 넣고 바꾼다.
   * 배송 조회가 상태(`pickupStatus` — 트래커 코드)·확인 시각을 쓰고, 회사에 도착하면 `pickupArrivedAt`(운영 알림 '회수 도착').
   * 돈·재고는 움직이지 않는다 — 회수 확인은 여전히 관리자가 누른다.
   */
  pickupCarrier?: string
  pickupTrackingNumber?: string
  pickupSetAt?: number
  pickupSetDtm?: string
  pickupSetBy?: string
  pickupStatus?: string
  pickupCheckedAt?: number
  pickupCheckedDtm?: string
  pickupArrivedAt?: number
  pickupArrivedDtm?: string
  /**
   * 반품·교환 신청 사진(#299, 0~3장) — 비공개 버킷의 키. 손님이 신청할 때 붙인다(`domains/claim/claim.photos`).
   * 관리 툴만 10분짜리 서명 주소로 본다. 버킷 수명 규칙이 3년 3개월에 지운다.
   */
  photos?: { photoId: string; key: string }[]
  /** 교환: 새 제품 배송 완료(교환 끝)를 누른 사람 */
  completedBy?: string
  /** 교환: 관리자 메모 — 단순 변심 교환의 왕복 배송비를 시스템 밖에서 받은 기록(0~200자) */
  feeNote?: string
  /** 토스가 끝내 거절한 환불을 관리자가 토스 밖에서 돌려주고 닫은 기록(사유·사람·시각) */
  manualRefund?: { reason: string; by: string; at: number }
  /** 수동 환불처리 중 표시의 화면용 사본(판정은 환불 거래의 것으로 한다). 환불이 끝난 뒤에도 이력으로 남는다 */
  manualHold?: ManualRefundHold
  /** 마지막으로 수동 환불처리를 거둔 기록 — 거두면 자동 재시도가 다시 돈다 */
  manualHoldCancelled?: ManualHoldCancelled
  metadata?: Metadata
  createdAt: number
  createdDtm: string
  updatedAt: number
  updatedDtm: string
  resolvedAt?: number
  resolvedDtm?: string
  GSI2PK: string
  GSI2SK: string
}

/** 한 종류의 클레임 — 그 종류가 가질 수 있는 상태만 가진다 */
export type ClaimOf<T extends ClaimType> = ClaimFields & { type: T; status: ClaimStatusByType[T] }

/** 클레임 엔티티(종류로 갈리는 합집합 — `type` 을 보면 `status` 가 그 종류의 상태로 좁혀진다). 상태 전이는 `ClaimStatusByType` 주석 */
export type Claim = { [T in ClaimType]: ClaimOf<T> }[ClaimType]

// ── src/types/common.ts

/**
 * DynamoDB Single-Table 공통 타입.
 *
 * 테이블 `suaci-{stage}`, 키 PK/SK + 오버로드 GSI1·GSI2 + 열린 일 GSI3(sparse, `types/open-work`). 엔티티는 `entityType` 으로 구분한다.
 * 타임스탬프 컨벤션(`*At` Unix ms, `*Dtm` KST ISO)은 `shared/time.ts`.
 * 엔티티 타입은 `types/{entity}.ts` 에 하나씩 둔다.
 */
/** 유저 상태. pending: 이메일 미인증, active: 정상, banned: 정지, withdrawn: 탈퇴하는 중(지우다 멈춘 계정도 이 상태 — 주문을 만들 수 없고, 다 지우면 회원 행이 없어진다). */
export type UserStatus = 'pending' | 'active' | 'banned' | 'withdrawn'

/** 클레임 사유 (전자상거래법 카테고리). 사업자귀책=하자/오배송/표시광고상이. */
export type ReasonCode = '단순변심' | '상품하자' | '오배송' | '표시광고상이' | '배송지연' | '기타'

/**
 * 환불이 있는 클레임의 환불 단계 — 이름이 뜻 그대로다: refunding(환불을 시작해 토스에 보냈거나 보내는 중) →
 * refunded(돌려줌) | refund_failed(토스가 실패 — reconcile·관리자가 다시 보낸다, 끝내 안 되면 수동 환불처리로 refunded).
 */
export type RefundStatus = 'refunding' | 'refund_failed' | 'refunded'

/**
 * 클레임 종류마다 가질 수 있는 상태(종류에 없는 상태는 타입으로 막는다).
 * - cancel(발송 전 취소·시스템 취소)·compensation(보상 환불): 열리면 바로 환불 — 환불 단계 셋뿐.
 * - return(반품): requested(손님 신청) → rejected(관리자 거절) | withdrawn(손님 철회) | expired(14일 지나도 상품이 안 옴 — 매일 정리) |
 *   refunding(회수 확인·환불 시작) → refunded | refund_failed.
 * - exchange(교환): requested → received(회수 확인, 건너뛸 수 있다) → shipped(새 제품 발송) → completed, requested → rejected | withdrawn. 돈은 안 움직인다.
 */
export interface ClaimStatusByType {
  cancel: RefundStatus
  compensation: RefundStatus
  return: 'requested' | RefundStatus | 'rejected' | 'withdrawn' | 'expired'
  exchange: 'requested' | 'received' | 'shipped' | 'completed' | 'rejected' | 'withdrawn'
}

/** 클레임 상태 전부(종류를 모를 때 — 상태 버킷·목록). 종류별로는 `ClaimStatusByType` */
export type ClaimStatus = ClaimStatusByType[keyof ClaimStatusByType]

/** 결제 상태 (주문 결제 축). */
export type PaymentStatus = 'pending' | 'paid' | 'partially_refunded' | 'refunded' | 'voided' | 'refunding'

/** 이행 상태 (주문 배송 축). */
export type FulfillmentStatus = 'unfulfilled' | 'preparing' | 'shipped' | 'delivered'

/** 주문 top-level 상태 (두 축에서 파생). */
export type OrderStatus = 'pending' | 'open' | 'cancelled'

/** 결제 통화. 단일 통화로 시작한다. */
export type Currency = 'KRW'

/** 홈페이지 화면 언어 — 인증번호 메일 등 손님에게 가는 글을 그 언어로(가입·비밀번호 찾기가 받는다) */
export type SiteLocale = 'ko' | 'en' | 'ja'

/** 확장용 커스텀 메타데이터 (선물 메시지·배송 요청사항 등). 코드 변경 없이 부가정보 수용. */
export type Metadata = Record<string, string>

// ── src/types/event.ts

/** 박스 풀의 한 칸. 덤 포인트이거나 옷(옷장의 잠긴 칸 id). `weight` 가 클수록 자주 나온다. */
export type BoxSlot = { weight: number } & ({ kind: 'points'; points: number } | { kind: 'item'; item: string })

/** 게임 틀을 쓰는 놀거리의 규칙 — 깼다는 보고를 무엇으로 거르고, 하루 첫 판에 무엇을 주는가. */
export interface EventPlay {
  /** 이보다 빨리 깼다는 보고는 받지 않는다(초). */
  minSeconds: number
  /** 랭킹에 올리는 값. `seconds` 는 작을수록, `score` 는 클수록 위. `none` 이면 랭킹 없음. */
  rank: EventRank
  /** `rank` 가 `score` 일 때 받는 가장 큰 점수. */
  scoreMax?: number
  /** 하루 첫 판에 늘 주는 포인트. */
  points: number
  /** 하루 첫 판에 여는 박스 수와 풀(무게 뽑기). 풀에는 포인트 칸이 하나 이상 있다 — 옷을 다 가진 사람의 박스가 갈 곳. */
  boxes: { count: number; pool: BoxSlot[] }
}

/** 랭킹에 올리는 값의 종류. */
export type EventRank = 'none' | 'seconds' | 'score'

/** 공개 상태. hidden 은 관리 툴에서만, preview 는 토큰이 맞을 때만, public 은 모두에게. */
export type EventVisibility = 'hidden' | 'preview' | 'public'

/** 이벤트 목록 카드. */
export interface EventCard {
  title: string
  summary: string
  thumbnail?: string
  order: number
}

/** 기간별로 바뀌는 안내 문구. */
export interface EventCopy {
  upcoming?: string
  live?: string
  ended?: string
  announced?: string
}

// ── src/types/legal.ts

export declare const LEGAL_SLUGS: readonly ["terms", "privacy", "refund", "business"]

/** `LEGAL_SLUGS` 의 원소. */
export type LegalSlug = (typeof LEGAL_SLUGS)[number]

/** 판 상태. `draft` 만 고칠 수 있고 `published` 는 불변. */
export type LegalVersionStatus = 'draft' | 'published'

// ── src/types/lucky.ts

export declare const LUCKY_TIERS: readonly ["points", "rare", "epic", "legend"]

/** 등급 하나. */
export type LuckyTier = (typeof LUCKY_TIERS)[number]

/** 나온 것 하나. 등급의 옷을 다 가졌으면 그 등급 값의 포인트로 나온다. */
export type LuckyPrize = { tier: LuckyTier } & (
  { kind: 'item'; item: string } | { kind: 'points'; points: number } | { kind: 'ticket'; tickets: number }
)

// ── src/types/open-work.ts

/** 열린 주문 상태 — pending(결제 대기), to_ship(보낼 주문). */
export type OpenOrderState = 'pending' | 'to_ship'

export declare const CLAIM_IS_OPEN: { readonly requested: true; readonly received: true; readonly shipped: true; readonly refunding: true; readonly refund_failed: true; readonly refunded: false; readonly completed: false; readonly rejected: false; readonly withdrawn: false; readonly expired: false; }

/** 끝나지 않은 클레임 상태 — 열린 일 인덱스에 파티션이 있는 상태. */
export type OpenClaimStatus = {
  [S in ClaimStatus]: (typeof CLAIM_IS_OPEN)[S] extends true ? S : never
}[ClaimStatus]

/** 열린 일 키 두 칸(`K` = 그 엔티티의 파티션 키 모양). 열린 상태일 때만 있고, 둘이 같이 있거나 같이 없다. */
export interface OpenWorkKeys<K extends string> {
  GSI3PK?: K
  GSI3SK?: string
}

/** 열린 주문 파티션 키 모양. */
export type OpenOrderKey = `OPEN#ORDER#${OpenOrderState}`

/** 열린 클레임 파티션 키 모양. */
export type OpenClaimKey = `OPEN#CLAIM#${OpenClaimStatus}`

// ── src/types/order.ts

/**
 * 결제를 확정하지 못하고 주문이 닫힌 이유. customer=손님이 취소, payment_unpaid=토스가 만료·중단·취소라 하거나 결제창을 끝내 열지 않음(reconcile·webhook).
 * 결제는 됐는데 주문이 될 수 없어 시스템이 전액 환불하며 닫은 것(시스템 취소 클레임이 같이 생긴다): out_of_stock=재고 부족,
 * amount_mismatch=토스 승인 금액이 다름. 닫힌 주문에 뒤늦게 들어온 결제(payment_after_close)는 처음 닫힌 이유를 그대로 둔다
 */
export type OrderCancelReason = 'customer' | 'amount_mismatch' | 'payment_unpaid' | 'out_of_stock'

/**
 * 손님에게 가는 주문 메일 종류(주문마다 한 번씩) — 결제 완료·발송·발송 지연. 보낸 기록은 주문 헤더가 아니라
 * 주문 파티션의 메일 기록 줄(`types/mail-log`, `MAIL#ORDER#{kind}`)에 남는다. 바로잡을 때마다 보내는 바뀐 송장은 `OrderMailKind`.
 */
export type OrderEmailKind = 'confirmation' | 'shipped' | 'shipDelay'

/** 주문 금액 분해 (정수 KRW). */
export interface OrderTotals {
  /** 유효단가×수량 합 (실결제 대상 상품금액). */
  itemsSubtotal: number
  /** 정가 대비 할인액 합 (정보성). */
  discountTotal: number
  /** 배송비. */
  shippingFee: number
  /** VAT(10% 포함가 기준, 정보성). grandTotal에 더하지 않는다. */
  taxTotal: number
  /** 최종 결제금액 = itemsSubtotal + shippingFee. */
  grandTotal: number
}

/** 주문에 스냅샷된 배송지. */
export interface ShippingAddressSnapshot {
  recipient: string
  phone: string
  zipcode: string
  addr1: string
  addr2?: string
}

/**
 * 주문 헤더 엔티티. 금액은 totals, 환불 누적은 refundedAmount·shippingRefunded.
 * 열린 일 키(`GSI3PK`·`GSI3SK`)는 결제 대기(pending)·보낼 주문(to_ship)일 때만 있다 — 그 상태를 떠나는 쓰기가 같은 식에서 지운다.
 * 손님 메일을 보냈는지는 헤더에 없다 — 같은 파티션의 메일 기록 줄(`types/mail-log`)에 있다.
 */
export interface Order extends OpenWorkKeys<OpenOrderKey> {
  PK: `ORDER#${string}`
  SK: '#METADATA'
  entityType: 'ORDER'
  schemaVersion: number
  orderId: string
  /** 사람용 주문번호 (예 20260714-ABC123). */
  orderNo: string
  userId: string
  currency: Currency
  status: OrderStatus
  paymentStatus: PaymentStatus
  fulfillmentStatus: FulfillmentStatus
  totals: OrderTotals
  /** 누적 환불액 (생성 시 0). 초과환불 가드 앵커. */
  refundedAmount: number
  /** 원배송비 환불 1회성 플래그 (생성 시 false). */
  shippingRefunded: boolean
  shippingAddress: ShippingAddressSnapshot
  /** 결제 기한(주문 + 30분). 지나고 토스가 '안 된 결제'라고 하면 reconcile 이 주문을 닫는다. */
  paymentDueAt: number
  paymentDueDtm: string
  /** 정리 작업이 이 결제 대기 주문을 다음에 볼 때(Unix ms). 없으면 기한이 지나는 대로. 결제창을 안 연 주문이 정리 작업의 앞자리를 차지하지 않게 한다 */
  nextCheckAt?: number
  /** 정리 작업이 결제 대기로 보고 넘긴 횟수 — 다음에 볼 때까지의 간격을 정한다 */
  pendingChecks?: number
  /**
   * 이 주문에서 본 토스 결제 키(DynamoDB 문자열 집합) — 승인을 부르기 직전과 웹훅이 온 때에 적는다. 한 주문번호에 결제가 여럿이면(첫 카드 거절 뒤
   * 둘째 카드) 주문번호 조회가 어느 것을 줄지 모르므로 키로 직접 묻는다. 확정된 결제는 `pgTxKey`
   */
  paymentKeysSeen?: Set<string>
  metadata?: Metadata
  createdAt: number
  createdDtm: string
  updatedAt: number
  updatedDtm: string
  /** 결제완료 시각. */
  placedAt?: number
  placedDtm?: string
  cancelledAt?: number
  cancelledDtm?: string
  /** 왜 닫혔나. 결제 전 취소에만 있다(환불은 클레임이 남긴다). */
  cancelReason?: OrderCancelReason
  completedAt?: number
  completedDtm?: string
  /** PG 결제키 (토스 paymentKey). 결제완료 시 기록. */
  pgTxKey?: string
  /** 결제수단 (카드/가상계좌 등). */
  paymentMethod?: string
  /** 결제 어댑터 이름(toss|mock). 목업 결제를 나중에 가려낼 수 있다 */
  paymentProvider?: string
  /** 배송 상태 전이 기록 — 단계마다 시각과 누른 사람(관리 툴 `X-Admin-Actor`). `order.fulfillment` 순서대로만 채워진다 */
  preparingAt?: number
  preparingDtm?: string
  preparingBy?: string
  shippedAt?: number
  shippedDtm?: string
  shippedBy?: string
  /** 발송 때 넣는 택배사 코드(`order.fulfillment` CARRIERS)·송장번호 */
  carrier?: string
  trackingNumber?: string
  /** 관리자가 발송 뒤 택배사·송장을 바로잡은 때·사람. 발송 시각·사람(`shipped*`)은 그대로 둔다 */
  trackingCorrectedAt?: number
  trackingCorrectedDtm?: string
  trackingCorrectedBy?: string
  /**
   * 바뀐 송장 메일을 보낼 차례인가 — 송장을 바로잡으면 `due`, 메일을 보내면 `sent`(다시 보내도 안 되는 실패면 `failed`). 스트림 필터가 `due` 인 기록만 받는다
   * (같은 주문을 여러 번 바로잡아도 다시 `due` 가 되어 다시 간다 — 한 번만 보내는 기록으로는 안 된다).
   * 스트림을 부르는 방아쇠라 헤더에 남는다. 보낸 때·메시지 ID·못 보낸 이유는 메일 기록 줄(`MAIL#ORDER#trackingCorrected`)에 — 이 값과 한 트랜잭션으로 쓴다
   */
  trackingNotice?: 'due' | 'sent' | 'failed'
  /** 배송지를 바꾼 때·사람(`customer` 또는 관리자 id). 주문의 배송지 스냅샷이 바뀐다 */
  addressChangedAt?: number
  addressChangedDtm?: string
  addressChangedBy?: string
  deliveredAt?: number
  deliveredDtm?: string
  deliveredBy?: string
  /** 진행 중인 반품·교환 신청(claimId). 주문당 하나만 — 신청 때 조건식으로 세우고 거절·철회·환불 완료·교환 완료 때 지운다 */
  openReturnClaimId?: string
  /** 그 진행 중 신청이 반품인지 교환인지 — 주문 목록·상세의 상태 이름('반품 진행 중'·'교환 진행 중')을 클레임을 읽지 않고 정한다. `openReturnClaimId` 와 같이 세우고 같이 지운다 */
  openClaimType?: 'return' | 'exchange'
  /** 목록 한 줄에 보일 품목 요약(주문 때 스냅샷) — 첫 품목 이름 + 전체 수량·줄 수. 2026-11-09 전에 만든 주문엔 없다 */
  itemSummary?: OrderItemSummary
  /** 토스 영수증(매출전표) 주소 — 승인 응답의 receipt.url. 목업·2026-11-09 전 주문엔 없다 */
  receiptUrl?: string
  /**
   * 환불을 시작했지만 확정하지 못한 클레임(claimId). 주문당 하나만 — 환불 시작(취소·반품 회수 확인)이 조건식으로 세우고 확정이 지운다.
   * 두 환불이 겹치면 늦게 끝나는 쪽의 확정 조건(결제 상태)이 먼저 끝난 쪽 때문에 깨져 재고 복원이 빠지고 reconcile 이 영원히 다시 시도한다
   */
  refundingClaimId?: string
  GSI1PK: `USER#${string}`
  GSI1SK: string
  GSI2PK: string
  GSI2SK: string
}

/** 주문 헤더의 품목 요약 — 손님 목록이 라인을 읽지 않고 'take 01 … 외 N · 2개'를 보이게 */
export interface OrderItemSummary {
  productName: string
  productNameKo?: string
  /** 모든 줄의 수량 합 */
  quantity: number
  /** 줄(옵션) 수 — 2 이상이면 '외 N' */
  lineCount: number
}

/** 토스가 환불 요청에 답한 오류 한 번 — 어느 멱등키 차례(`attempt`)에 언제 */
export interface RefundPgError {
  code: string
  httpStatus: number
  attempt: number
  at: number
  dtm: string
  utc: string
}

/** 결제 승인이 주문에 확정된 길 */
export type CaptureSource = 'confirm' | 'webhook' | 'reconcile' | 'cancel'

/**
 * 수동 환불처리 중 표시 — 관리자가 토스 밖에서(계좌이체) 돌려주기로 하고 자동 재시도를 멈춘 환불. 환불 거래가 기준이고 클레임에는 화면용 사본을 둔다
 * (두 행은 늘 한 트랜잭션에서 같이 쓴다). 표시가 있으면 토스에 다시 보내지 않는다. `verifiedAt` 이 있어야 이체해도 된다
 */
export interface ManualRefundHold {
  /** 시작한 사람 */
  by: string
  at: number
  dtm: string
  utc: string
  /** 이때부터 토스 확인을 할 수 있다 — 마지막 거절 뒤 늦게 처리된 환불이 토스 잔액에 비칠 때까지 기다린다 */
  readyAt: number
  /** 토스 잔액으로 "아직 안 돌려줬다"를 확인한 때 */
  verifiedAt?: number
  /** 확인한 사람, 정리 작업이면 `system` */
  verifiedBy?: string
}

/** 결제 원장 (append-only). capture=결제(payment), refund=환불(claim/자동환불). */
export interface OrderTransaction {
  PK: `ORDER#${string}`
  SK: `TXN#${string}`
  entityType: 'ORDER_TXN'
  txnId: string
  type: 'capture' | 'refund'
  amount: number
  provider: string
  pgTxKey: string
  status: 'pending' | 'success' | 'failed'
  reason?: string
  /** 이 환불의 클레임 — 환불 거래는 늘 클레임에 딸린다(시스템 취소 포함). reconcile 이 이것으로 클레임과 거래를 짝짓는다 */
  claimId?: string
  /**
   * 금액을 주지 않고 그 결제 전체를 취소하는 환불(시스템 취소) — 토스가 승인한 금액이 주문과 달라도(amount_mismatch) 남김없이 돌려준다.
   * 처음 요청과 재시도가 같은 본문을 보내게 거래에 남긴다. `amount` 는 장부에 적는 금액(승인 금액, 모르면 주문 합계)
   */
  wholePayment?: true
  /** 토스가 끝내 거절해 관리자가 토스 밖(계좌이체 등)에서 돌려주고 닫은 환불 — 성공으로 바꾸며 남긴다 */
  manual?: true
  manualReason?: string
  /**
   * 환불 재시도가 지금 쓰는 토스 멱등키 차례(없으면 0 = 처음 키). 토스는 같은 키면 첫 응답(오류 포함)을 15일 되풀이해서,
   * 토스가 오류로 답한 키는 다시 써도 소용없다 — 그때만 이 차례를 올려 새 키(`…#r{n}`)로 보낸다
   */
  pgAttempt?: number
  /** 지금 차례의 키에 토스가 오류로 답한 때(그 키는 실행되지 않았다 — 다음 재시도는 새 키) */
  pgKeyBurnedAt?: number
  /** 토스가 이 환불을 마지막으로 거절한 이유 — 토스 오류 코드 그대로(관리 툴·운영 알림이 보여 준다). 성공한 뒤에도 이력으로 남는다 */
  lastPgError?: RefundPgError
  /** 결제(capture) 거래: 어느 길로 확정됐나 — 손님 확정 요청·토스 웹훅·정리 작업·결제 전 취소가 찾아낸 승인 */
  source?: CaptureSource
  /** 수동 환불처리 중 — 있으면 정리 작업·관리자 다시 시도가 토스에 보내지 않는다 */
  manualHold?: ManualRefundHold
  /** 재시도 잠금 — 이 시각까지 다른 재시도·수동 환불처리가 토스에 보내지 않는다(정리 작업·관리자 다시 시도가 동시에 보내지 않게) */
  retryLockUntil?: number
  createdAt: number
  createdDtm: string
  /** UTC ISO. 데이터 원칙(2026-10-26) 이후의 행에만 있다 */
  createdUtc?: string
}

// ── src/types/play.ts

/** 박스 하나에서 나온 것. 풀의 칸에서 무게를 뗀 모양. */
export type BoxPrize = { kind: 'points'; points: number } | { kind: 'item'; item: string }

/** 하루 첫 판의 보상. `points` 는 늘 주는 포인트, `boxes` 는 박스마다 나온 것. */
export interface PlayReward {
  points: number
  boxes: BoxPrize[]
}

/** 홈페이지가 판을 열 때 같이 보내는 맥락. 전부 선택 — 없다고 판을 막지 않는다. */
export interface PlayClient {
  /** 홈페이지 빌드 커밋·게임 버전·에셋 버전. */
  build?: string
  game?: string
  assets?: string
  /** 입력 방식과 화면 크기(`390x844`). */
  input?: 'touch' | 'mouse'
  screen?: string
  locale?: string
  referrer?: string
  utm?: { source?: string; medium?: string; campaign?: string }
}

// ── src/types/point.ts

/**
 * 변동 종류. play: 놀이 보상, claim: 손님 때 받은 것을 옮김, buy: 옷을 삼, adjust: 관리자가 주거나 거둠,
 * pull: 뽑기(낸 값과 나온 포인트를 더한 것), chest: 오늘의 상자, dig: 친구 섬 파기, host: 내 섬에 온 손님.
 */
export type PointLedgerType = 'play' | 'claim' | 'buy' | 'adjust' | 'pull' | 'chest' | 'dig' | 'host'

/** 포인트 변동 한 건. `delta` 는 부호 있는 정수(0 아님). */
export interface PointLedgerEntry {
  PK: `USER#${string}`
  SK: `POINT#${string}`
  entityType: 'POINT_LEDGER_ENTRY'
  schemaVersion: number
  entryId: string
  userId: string
  type: PointLedgerType
  delta: number
  /** 놀이·옮김의 출처. */
  eventId?: string
  playId?: string
  /** 산 옷·뽑은 옷. */
  item?: string
  /** 낸 값과 받은 값을 한 줄로 더한 변동(뽑기)에서 낸 값. `delta` = 받은 값 − 낸 값. */
  cost?: number
  /** 관리자 작업의 사유. 운 놀이면 그 기록(LUCKYLOG)의 id — 섬 주인이 받은 줄은 판 손님 쪽 기록이다. */
  reason?: string
  /** 관리자 작업 = `X-Admin-Actor`, 그 밖은 `system`. */
  actor: string
  createdAt: number
  createdDtm: string
}

// ── src/types/product.ts

/** 정가/할인가/통화. 할인율은 파생. */
export interface Price {
  /** 정가 */
  list: number
  /** 할인가 (없으면 정가만) */
  sale?: number
  currency: Currency
}

/** 상품 상태. 공개 조회는 active·soldout 만 보인다. */
export type ProductStatus = 'draft' | 'active' | 'soldout' | 'hidden'

/** 옵션 상태. 주문은 active 만 받는다. */
export type VariantStatus = 'active' | 'soldout' | 'hidden'

// ── src/types/social.ts

export declare const SOCIAL_PROVIDERS: readonly ["kakao", "naver"]

/** `SOCIAL_PROVIDERS` 의 원소. */
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]

// ── src/types/stock-ledger.ts

/**
 * StockLedgerEntry 엔티티 — 옵션(SKU) 재고의 변동 한 건. append-only.
 *
 * `Variant.stock` 은 현재 수량이고, 그 수량을 바꾸는 모든 경로(관리자 입고·조정, 결제 차감, 환불 복원)가
 * 같은 TransactWriteItems 안에 이 행을 하나 넣는다. 그래서 불변식 "Σdelta = Variant.stock" 이 구성상 성립한다.
 * 행은 고치거나 지우지 않는다 — 잘못 넣은 입고는 반대 부호의 `adjust` 로 정정한다.
 * "이후 수량" 은 저장하지 않는다(결제 트랜잭션은 재고를 읽지 않고 조건부로 차감하므로 알 수 없다).
 *
 * 액세스 패턴:
 *   - 옵션 이력(최신 먼저): Query PK=STOCK#{variantId}, ScanIndexForward=false, 커서 페이지
 *   - 한 건(멱등 재조회): GetItem PK=STOCK#{variantId}, SK=ENTRY#{entryId}
 * 자기 파티션에 두는 이유: 상품 상세(공개)가 PRODUCT# 파티션 전체를 Query 하므로 거기 두면 이력까지 읽는다.
 */
/** 변동 종류. 관리자 작업(`receive`·`adjust`)과 시스템 작업(`sale` 결제 차감·`restore` 환불·교환 회수 복원·`exchange` 교환 새 제품 출고). 새 종류는 값만 더한다. */
export type StockLedgerType = 'receive' | 'adjust' | 'sale' | 'restore' | 'exchange'

// ── src/types/wardrobe.ts

/** 지금 차림 — 칸 이름(윗옷·치마·손…)마다 고른 것의 id. 칸의 뜻은 홈페이지가 안다. */
export type WardrobeLook = Record<string, string>

/** 아바타의 몸. 머리처럼 한 몸만 입는 옷이 있다. */
export type BodyId = 'a' | 'b'

/** 잠긴 옷 하나 — 어디서 받는지와 포인트 값(값이 없으면 살 수 없다). */
export interface LockedItem {
  item: string
  /** 받는 곳 이름(놀거리 이름) — 옷장의 잠긴 칸에 "'틈'에서 받아요"로 보인다. */
  source: string
  price?: number
  /** 이 몸만 입는 옷. 없으면 두 몸이 다 입는다. */
  body?: BodyId
}
