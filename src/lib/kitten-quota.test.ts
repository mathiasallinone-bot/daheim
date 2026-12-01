import { afterEach, describe, expect, it } from "vitest";
import { EXTRA_KEY, extraAllowed, tryExtraKitten } from "./kitten-quota";

afterEach(() => localStorage.clear());

describe("Kätzchen zwischendurch: höchstens 1× pro Tag, nicht täglich", () => {
  it("Abstand mindestens 2 Tage", () => {
    expect(extraAllowed(null, "2026-12-01")).toBe(true);
    expect(extraAllowed("2026-12-01", "2026-12-01")).toBe(false);
    expect(extraAllowed("2026-11-30", "2026-12-01")).toBe(false);
    expect(extraAllowed("2026-11-29", "2026-12-01")).toBe(true);
  });
  it("zählt nur, wenn das Kätzchen wirklich erschienen ist", () => {
    expect(tryExtraKitten("2026-12-01", () => false, 0)).toBe(false);
    expect(localStorage.getItem(EXTRA_KEY)).toBeNull();
    expect(tryExtraKitten("2026-12-01", () => true, 0)).toBe(true);
    expect(localStorage.getItem(EXTRA_KEY)).toBe("2026-12-01");
    // gleicher Tag und nächster Tag: nicht mehr
    expect(tryExtraKitten("2026-12-01", () => true, 0)).toBe(false);
    expect(tryExtraKitten("2026-12-02", () => true, 0)).toBe(false);
    expect(tryExtraKitten("2026-12-03", () => true, 0)).toBe(true);
  });
  it("Zufall verteilt den Auftritt über die Aufgaben", () => {
    expect(tryExtraKitten("2026-12-01", () => true, 0.9)).toBe(false);
  });
});

describe("Kätzchen rennt durchs Bild: selten", () => {
  it("höchstens alle 3 Tage und nur wenn es wirklich rennt", async () => {
    const { RUN_KEY, tryRunKitten } = await import("./kitten-quota");
    expect(tryRunKitten("2026-12-01", () => false, 0)).toBe(false);
    expect(localStorage.getItem(RUN_KEY)).toBeNull();
    expect(tryRunKitten("2026-12-01", () => true, 0)).toBe(true);
    expect(tryRunKitten("2026-12-03", () => true, 0)).toBe(false);
    expect(tryRunKitten("2026-12-04", () => true, 0)).toBe(true);
  });
  it("Zufall: nicht bei jeder App-Öffnung", async () => {
    const { tryRunKitten } = await import("./kitten-quota");
    expect(tryRunKitten("2026-12-01", () => true, 0.7)).toBe(false);
  });
  it("zählt unabhängig von den Zwischendurch-Clips", async () => {
    const { tryRunKitten } = await import("./kitten-quota");
    expect(tryExtraKitten("2026-12-01", () => true, 0)).toBe(true);
    expect(tryRunKitten("2026-12-01", () => true, 0)).toBe(true);
  });
});
