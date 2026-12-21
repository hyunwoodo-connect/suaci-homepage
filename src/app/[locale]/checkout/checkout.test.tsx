import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { resetSalesStatusCache } from "@/lib/sales/sales-lock";
import type { SalesStatus, CheckoutDefaults } from "@/types";

const {
  listAddresses,
  getCheckoutDefaults,
  createAddress,
  createOrder,
  navigate,
  push,
  searchParams,
  payReady,
  recheckSession,
  getSalesStatus,
} = vi.hoisted(() => ({
  listAddresses: vi.fn(),
  // 지난 결제수단 — 기본은 없음(첫 구매)
  getCheckoutDefaults: vi.fn((): Promise<CheckoutDefaults> =>
    Promise.resolve({ address: null, lastPaymentMethod: null }),
  ),
  createAddress: vi.fn(),
  createOrder: vi.fn(),
  navigate: vi.fn(),
  push: vi.fn(),
  searchParams: { value: new URLSearchParams("qty=1") },
  payReady: { value: true },
  recheckSession: vi.fn(),
  getSalesStatus: vi.fn((): Promise<SalesStatus> => Promise.resolve({ open: true })),
}));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: { listAddresses, getCheckoutDefaults, createAddress, createOrder, getSalesStatus },
  };
});
vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({ status: "authenticated", user: { userId: "u1" }, recheckSession }),
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/checkout",
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams.value,
}));
vi.mock("@/lib/payment/providers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/payment/providers")>();
  return {
    ...actual,
    browserPaymentAdapters: () =>
      payReady.value
        ? [actual.createMockAdapter({ origin: "https://x", navigate, newKey: () => "k1234567" })]
        : [],
  };
});

// Daum 레이어 스텁
vi.stubGlobal("daum", {
  Postcode: class {
    oncomplete: (d: { zonecode: string; roadAddress: string }) => void;
    constructor(opts: { oncomplete: (d: { zonecode: string; roadAddress: string }) => void }) {
      this.oncomplete = opts.oncomplete;
    }
    embed() {}
  },
});

import { ApiClientError } from "@/lib/api";
import { savePendingOrder } from "@/lib/payment/pending";

import CheckoutPage from "./page";

const ADDRESS = {
  addressId: "a1",
  recipient: "미나",
  phone: "010-1234-5678",
  zipcode: "04524",
  addr1: "서울 중구 세종대로 110",
  addr2: "10층",
  isDefault: true,
};

function renderPage() {
  return render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <CheckoutPage />
    </NextIntlClientProvider>,
  );
}

describe("주문서(첫 구매)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSalesStatusCache();
    sessionStorage.clear();
    localStorage.clear();
    searchParams.value = new URLSearchParams("qty=1");
    payReady.value = true;
  });

  it("결제를 받기 전(어댑터 없음) → 주문서는 보이고, '결제 준비 중' 비활성 + 출시 알림, 주문은 만들지 않는다", async () => {
    payReady.value = false;
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    expect(await screen.findByText(/서울 중구 세종대로 110/)).toBeTruthy();
    // 맨 위 한 줄 + 결제수단은 흐리게 보이고 왜 안 되는지 붙는다(카드 심사자·손님이 헷갈리지 않게)
    expect(
      screen.getByText(
        "판매 시작 전이라 아직 결제할 수 없어요. 배송지는 미리 저장해 둘 수 있어요.",
      ),
    ).toBeTruthy();
    for (const m of ["신용·체크카드", "카카오페이", "네이버페이", "토스페이"]) {
      expect((screen.getByRole("button", { name: m }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.queryByRole("radio")).toBeNull();
    // 같은 안내를 한 화면에 두 번 쓰지 않는다(위 한 줄만)
    expect(screen.queryByText("출시 전이라 아직 결제할 수 없어요.")).toBeNull();
    expect(screen.getByText("₩22,900")).toBeTruthy();
    const cta = screen.getByRole("button", { name: "결제 준비 중" }) as HTMLButtonElement;
    expect(cta.disabled).toBe(true);
    expect(screen.getByRole("link", { name: "출시 알림 신청" })).toHaveAttribute("href", "/notify");
    await act(async () => {
      fireEvent.click(cta);
    });
    expect(createOrder).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("판매 전(출시 전 구매 차단) → 결제 버튼이 '1월 5일 판매 시작'으로 막히고 주문을 만들지 않는다", async () => {
    getSalesStatus.mockResolvedValueOnce({
      open: false,
      opensAt: Date.parse("2027-01-05T00:00:00+09:00"),
    });
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    const cta = (await screen.findByRole("button", {
      name: "1월 5일 판매 시작",
    })) as HTMLButtonElement;
    expect(cta.disabled).toBe(true);
    expect(screen.getByRole("link", { name: "출시 알림 신청" })).toHaveAttribute("href", "/notify");
    await act(async () => {
      fireEvent.click(cta);
    });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("구매 막기 스위치가 켜져 있으면(시작 날짜 없음) → 결제 버튼이 '출시 예정'으로 막히고 주문을 만들지 않는다", async () => {
    getSalesStatus.mockResolvedValueOnce({ open: false });
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    const cta = (await screen.findByRole("button", { name: "출시 예정" })) as HTMLButtonElement;
    expect(cta.disabled).toBe(true);
    await act(async () => {
      fireEvent.click(cta);
    });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("주소 없음 → '배송지 입력' + 주소 폼", async () => {
    listAddresses.mockResolvedValue([]);
    await act(async () => {
      renderPage();
    });
    expect(await screen.findByText("배송지 입력")).toBeTruthy();
    expect(screen.getByText("도로명, 지번, 건물명으로 검색하세요.")).toBeTruthy();
  });

  it("배송지를 받다가 로그인이 풀리면 → '배송지 입력' 폼을 띄우지 않고 세션을 다시 확인한다", async () => {
    listAddresses.mockRejectedValueOnce(new ApiClientError("AUTH_REQUIRED", "Unauthorized", 401));
    await act(async () => {
      renderPage();
    });
    expect(recheckSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("배송지 입력")).toBeNull();
  });

  it("배송지를 못 받은 그 밖의 실패 → 새 배송지 폼으로 이어 간다", async () => {
    listAddresses.mockRejectedValueOnce(new ApiClientError("SERVER_ERROR", "", 500));
    await act(async () => {
      renderPage();
    });
    expect(await screen.findByText("배송지 입력")).toBeTruthy();
    expect(recheckSession).not.toHaveBeenCalled();
  });

  it("기본 결제수단은 재구매 시트와 같은 규칙 — 지난 수단(카드)이 로그인 프로바이더 페이(카카오)보다 먼저", async () => {
    localStorage.setItem("suaci.auth.lastProvider", "kakao");
    getCheckoutDefaults.mockResolvedValueOnce({ address: null, lastPaymentMethod: "카드" });
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    await waitFor(() =>
      expect(
        screen.getByRole("radio", { name: "신용·체크카드" }).getAttribute("aria-checked"),
      ).toBe("true"),
    );
    expect(screen.getByRole("radio", { name: "카카오페이" }).getAttribute("aria-checked")).toBe(
      "false",
    );
  });

  it("지난 수단이 없으면 로그인 프로바이더의 페이(카카오 → 카카오페이)", async () => {
    localStorage.setItem("suaci.auth.lastProvider", "kakao");
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "카카오페이" }).getAttribute("aria-checked")).toBe(
        "true",
      ),
    );
  });

  it("주소 있으면 카드 + 결제하기 → createOrder(screen checkout) → 목업 결제창", async () => {
    listAddresses.mockResolvedValue([ADDRESS]);
    createOrder.mockResolvedValue({
      orderId: "o1",
      paymentStatus: "pending",
      orderNo: "20261026-A",
      totals: { grandTotal: 22900 },
    });
    await act(async () => {
      renderPage();
    });
    expect(await screen.findByText(/서울 중구 세종대로 110/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "₩22,900 결제하기" }));
    });
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(createOrder.mock.calls[0]?.[0]).toMatchObject({
      addressId: "a1",
      items: [expect.objectContaining({ quantity: 1 })],
      metadata: { deliveryMemo: "문 앞에 놓아 주세요", channel: "web", screen: "checkout" },
    });
    expect((navigate.mock.calls[0] as string[])[0]).toBe(
      "https://x/pay/complete?o=o1&paymentKey=mock_CARD_k1234567&orderId=20261026-A&amount=22900",
    );
  });
});

describe("주문서 — 반품 제한 고지(전자상거래법 제17조제6항)", () => {
  it("결제 버튼 위에 개봉·사용 후 단순 변심 반품 불가 + 배송·교환·환불 안내 링크", async () => {
    vi.clearAllMocks();
    searchParams.value = new URLSearchParams("qty=1");
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    expect(
      await screen.findByText(/밀봉을 뜯었거나 사용한 화장품은 단순 변심으로 반품할 수 없어요\./),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "배송·교환·환불 안내" })).toHaveAttribute(
      "href",
      "/legal/refund",
    );
  });
});

describe("주문서 — 이어가기 수량", () => {
  it("qty 쿼리가 없으면 pending.qty 로 — '적은 건 그대로'", async () => {
    sessionStorage.clear();
    vi.clearAllMocks();
    searchParams.value = new URLSearchParams();
    savePendingOrder({
      orderId: "o1",
      orderNo: "N",
      amount: 42800,
      idempotencyKey: "ik",
      qty: 2,
      addressId: "a1",
      memo: "문 앞에 놓아 주세요",
    });
    listAddresses.mockResolvedValue([ADDRESS]);
    await act(async () => {
      renderPage();
    });
    expect(await screen.findByRole("button", { name: "₩42,800 결제하기" })).toBeTruthy();
  });
});

describe("주문서 — 주문을 못 만들면", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    searchParams.value = new URLSearchParams("qty=1");
    payReady.value = true;
    listAddresses.mockResolvedValue([ADDRESS]);
  });

  async function pay() {
    await act(async () => {
      renderPage();
    });
    await screen.findByText(/서울 중구 세종대로 110/);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "₩22,900 결제하기" }));
    });
  }

  it("품절(OUT_OF_STOCK) → '품절된 상품이에요.', 결제창은 열지 않고 다시 누를 수 있다", async () => {
    createOrder.mockRejectedValueOnce(new ApiClientError("OUT_OF_STOCK", "재고가 부족합니다", 409));
    await pay();
    expect(screen.getByRole("alert").textContent).toBe("품절된 상품이에요.");
    expect(navigate).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("button", { name: "₩22,900 결제하기" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("화면의 가격이 옛 것(ORDER_TOTAL_MISMATCH) → 가격이 바뀌었다는 말과 새로고침 버튼, 다시 누르면 버튼은 사라진다", async () => {
    createOrder.mockRejectedValueOnce(new ApiClientError("ORDER_TOTAL_MISMATCH", "", 409));
    await pay();
    expect(screen.getByRole("alert").textContent).toBe(
      "가격이 바뀌었어요. 새로고침하면 지금 가격이 보여요.",
    );
    expect(screen.getByRole("button", { name: "새로고침" })).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    createOrder.mockRejectedValueOnce(new ApiClientError("OUT_OF_STOCK", "", 409));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "₩22,900 결제하기" }));
    });
    expect(screen.queryByRole("button", { name: "새로고침" })).toBeNull();
  });

  it("모르는 코드·네트워크 오류 → 일시적인 문제 한 줄", async () => {
    createOrder.mockRejectedValueOnce(new ApiClientError("SOMETHING_ELSE", "", 400));
    await pay();
    expect(screen.getByRole("alert").textContent).toBe(
      "일시적인 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",
    );
    createOrder.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "₩22,900 결제하기" }));
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "일시적인 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",
    );
    expect(recheckSession).not.toHaveBeenCalled();
  });

  it("로그인이 풀렸으면(AUTH_REQUIRED) → 안내 + 세션을 다시 확인한다(로그인으로 보내는 건 상태가 한다)", async () => {
    createOrder.mockRejectedValueOnce(new ApiClientError("AUTH_REQUIRED", "Unauthorized", 401));
    await pay();
    expect(screen.getByRole("alert").textContent).toBe(
      "로그인 시간이 지났어요. 다시 로그인해 주세요.",
    );
    expect(recheckSession).toHaveBeenCalledTimes(1);
  });
});
