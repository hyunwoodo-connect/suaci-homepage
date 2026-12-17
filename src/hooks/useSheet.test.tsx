import { cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSheet } from "./useSheet";

describe("useSheet", () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("Esc → onClose", () => {
    const onClose = vi.fn();
    renderHook(() => useSheet(onClose));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("다른 키 → 닫지 않는다", () => {
    const onClose = vi.fn();
    renderHook(() => useSheet(onClose));
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("닫힌 뒤(언마운트) Esc → 더 부르지 않는다", () => {
    const onClose = vi.fn();
    const { unmount } = renderHook(() => useSheet(onClose));
    unmount();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
