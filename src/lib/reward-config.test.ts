import { describe, expect, it } from "vitest";
import { DEFAULT_REWARD_CONFIG, mergeRewardConfig, validateRewardConfig } from "./reward-config";

describe("Belohnungs-Einstellungen", () => {
  it("Standardwerte sind gültig und entsprechen den bisherigen Regeln", () => {
    expect(validateRewardConfig(DEFAULT_REWARD_CONFIG)).toEqual([]);
    expect(DEFAULT_REWARD_CONFIG.tasks["buch-lesen"]).toEqual({ stars: 1, every: 5, from: null });
    expect(DEFAULT_REWARD_CONFIG.punctual_day).toMatchObject({ morning_weekday: "08:00", morning_weekend: "10:00", evening: "21:30" });
    expect(DEFAULT_REWARD_CONFIG.water_punctual.window_min).toBe(30);
    expect(DEFAULT_REWARD_CONFIG.hidden_reveal_every).toBe(5);
  });
  it("gespeicherte Werte überschreiben nur, was gespeichert ist", () => {
    const c = mergeRewardConfig({ tasks: { abfall: { stars: 3, every: 1, from: null } }, punctual_day: { evening: "21:00" } });
    expect(c.tasks["abfall"]!.stars).toBe(3);
    expect(c.tasks["buch-lesen"]!.every).toBe(5);
    expect(c.punctual_day.evening).toBe("21:00");
    expect(c.punctual_day.morning_weekday).toBe("08:00");
    expect(mergeRewardConfig(null)).toEqual(DEFAULT_REWARD_CONFIG);
  });
  it("findet ungültige Eingaben", () => {
    const c = mergeRewardConfig({ punctual_day: { evening: "25:00" }, actions: [{ task: "abfall", from: "2027-01-05", to: "2027-01-01", stars: 1 }] });
    c.tasks["abfall"] = { stars: -1, every: 0, from: null };
    const e = validateRewardConfig(c);
    expect(e.join(" | ")).toMatch(/Abend/);
    expect(e.join(" | ")).toMatch(/Zeitraum/);
    expect(e.join(" | ")).toMatch(/Abfall.*Sterne/);
    expect(e.join(" | ")).toMatch(/jedes x\. Mal/);
  });
});
