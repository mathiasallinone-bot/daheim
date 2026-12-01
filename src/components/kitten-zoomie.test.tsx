import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KittenZoomie, ZOOMIE_MS } from "./KittenZoomie";
import { RUN_KEY } from "@/lib/kitten-quota";

function mockMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduce && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0.1);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("Kätzchen rennt einem Wollknäuel hinterher", () => {
  it("erscheint nach einer Weile, blockiert nichts und verschwindet wieder", () => {
    mockMotion(false);
    render(<KittenZoomie />);
    expect(screen.queryByTestId("kitten-zoomie")).toBeNull();
    act(() => void vi.advanceTimersByTime(75_000));
    const el = screen.getByTestId("kitten-zoomie");
    expect(el.className).toContain("pointer-events-none");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(localStorage.getItem(RUN_KEY)).not.toBeNull();
    act(() => void vi.advanceTimersByTime(ZOOMIE_MS + 500));
    expect(screen.queryByTestId("kitten-zoomie")).toBeNull();
  });
  it("nie bei «weniger Bewegung»", () => {
    mockMotion(true);
    render(<KittenZoomie />);
    act(() => void vi.advanceTimersByTime(200_000));
    expect(screen.queryByTestId("kitten-zoomie")).toBeNull();
  });
  it("nicht zwei Tage hintereinander", () => {
    mockMotion(false);
    localStorage.setItem(RUN_KEY, new Date().toISOString().slice(0, 10));
    render(<KittenZoomie />);
    act(() => void vi.advanceTimersByTime(200_000));
    expect(screen.queryByTestId("kitten-zoomie")).toBeNull();
  });
});
