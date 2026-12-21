import type {
  CheckoutDefaults,
  SocialCompleteRequest,
  SocialProvider,
  SocialSignInRequest,
  SocialSignInResult,
  User,
  TokenResponse,
  SignupRequest,
  ConfirmRequest,
  ResendCodeRequest,
  LoginRequest,
  ResetPasswordRequest,
  WithdrawAccountRequest,
  Address,
  CreateAddressRequest,
  UpdateAddressRequest,
  OrderSummary,
  Order,
  CreateOrderRequest,
  ConfirmPaymentRequest,
  Claim,
  CreateClaimRequest,
  CreateReturnRequest,
  CreateExchangeRequest,
  RefundPreview,
  RefundPreviewRequest,
  ReturnAddress,
  ChangeShippingAddressRequest,
  ApiPage,
  PageParams,
  SalesStatus,
} from "@/types";

/** 커머스 API 의 모양 — `createHttpClient` 가 구현하고, 화면 테스트는 이 모양으로 `@/lib/api` 를 바꿔 낀다 */
export interface ApiClient {
  signup(r: SignupRequest): Promise<{ email: string }>;
  /** 가입 인증번호 확인 — `password` 가 가입한 비밀번호와 다르면 401 `AUTH_INVALID_CREDENTIALS`(남이 한 가입을 열어 주지 않는다) */
  confirm(r: ConfirmRequest): Promise<{ confirmed: boolean }>;
  resendCode(r: ResendCodeRequest): Promise<{ sent: boolean }>;
  login(r: LoginRequest): Promise<TokenResponse>;
  refresh(refreshToken: string): Promise<TokenResponse>;
  /** 비밀번호 재설정 인증번호 메일 — `locale` 은 메일 언어(화면 언어) */
  forgotPassword(email: string, locale?: string): Promise<{ sent: boolean }>;
  resetPassword(r: ResetPasswordRequest): Promise<{ reset: boolean }>;
  logout(): Promise<{ loggedOut: boolean }>;
  /** 카카오·네이버 인가 코드 → 로그인 또는 가입 표(UX 두 번 클릭의 로그인). */
  socialSignIn(provider: SocialProvider, r: SocialSignInRequest): Promise<SocialSignInResult>;
  socialComplete(r: SocialCompleteRequest): Promise<TokenResponse>;
  getMe(): Promise<User>;
  /**
   * 회원 탈퇴. 끝나지 않은 주문·신청이 있으면 409 `ACCOUNT_WITHDRAWAL_BLOCKED`, 관리자 계정이면 403 `ACCOUNT_WITHDRAWAL_ADMIN_FORBIDDEN`.
   * 실패한 뒤 다시 불러도 된다(서버가 남은 일을 이어서 끝낸다)
   */
  withdrawAccount(r: WithdrawAccountRequest): Promise<{ withdrawn: boolean }>;
  /** 구매 시트가 미리 채울 기본 배송지·지난 결제수단. */
  getCheckoutDefaults(): Promise<CheckoutDefaults>;
  /** 판매 상태(공개) — 출시 전이면 구매 버튼을 막는다. 서버가 주문·결제 승인에서 다시 막는다 */
  getSalesStatus(): Promise<SalesStatus>;
  listAddresses(): Promise<Address[]>;
  createAddress(r: CreateAddressRequest): Promise<Address>;
  updateAddress(id: string, r: UpdateAddressRequest): Promise<Address>;
  deleteAddress(id: string): Promise<void>;
  listOrders(p?: PageParams): Promise<ApiPage<OrderSummary>>;
  getOrder(orderId: string): Promise<Order>;
  createOrder(r: CreateOrderRequest): Promise<Order>;
  cancelOrder(orderId: string): Promise<{ cancelled: boolean }>;
  confirmPayment(orderId: string, r: ConfirmPaymentRequest): Promise<Order>;
  listClaims(orderId: string): Promise<Claim[]>;
  createClaim(orderId: string, r: CreateClaimRequest): Promise<Claim>;
  /** 이대로 취소·반품을 신청하면 돌아올 금액 — 서버가 신청 때와 같은 계산으로 알려 준다(아무것도 쓰지 않는다) */
  previewRefund(orderId: string, r: RefundPreviewRequest): Promise<RefundPreview>;
  /** 반품·교환 신청에 붙일 사진 한 장을 올린다(비공개, 회사만 본다) → 신청의 `photoIds` 에 넣을 ID */
  uploadClaimPhoto(orderId: string, photo: Blob): Promise<string>;
  createReturn(orderId: string, r: CreateReturnRequest): Promise<Claim>;
  createExchange(orderId: string, r: CreateExchangeRequest): Promise<Claim>;
  /** 신청 상태(requested)인 반품·교환을 손님이 거둔다 */
  withdrawClaim(orderId: string, claimId: string): Promise<Claim>;
  /** 반품·교환 상품을 보낼 곳(공개) — 주문 상세가 상품을 기다리는 반품·교환 옆에 보여 준다 */
  getReturnAddress(): Promise<ReturnAddress>;
  /** 결제 뒤 상품 준비 전 주문의 배송지를 손님 배송지 목록의 하나로 바꾼다 */
  changeShippingAddress(orderId: string, r: ChangeShippingAddressRequest): Promise<Order>;
}
