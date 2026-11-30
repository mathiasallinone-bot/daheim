import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/** Belohnungs-Einstellungen pro Familie. Gleicher Aufbau wie public.reward_defaults() in der Datenbank. */
export type TaskRule = { stars: number; every: number; from: string | null };
export type RewardAction = { task: string; from: string; to: string; stars: number };
export type RewardConfig = {
  tasks: Record<string, TaskRule>;
  double_star: { active: boolean; chance: number };
  week_bonus: { active: boolean; stars: number };
  punctual_day: { active: boolean; stars: number; morning_weekday: string; morning_weekend: string; evening: string };
  water_punctual: { active: boolean; stars: number; window_min: number };
  homework_monday: { active: boolean; stars: number };
  closure_penalty: { active: boolean; limit: number; stars: number };
  hidden_reveal_every: number;
  actions: RewardAction[];
};

const t = (stars: number, every = 1): TaskRule => ({ stars, every, from: null });

export const DEFAULT_REWARD_CONFIG: RewardConfig = {
  tasks: {
    "buch-lesen": t(1, 5),
    katzenklo: t(1, 5),
    "kleider-zusammenlegen": t(1, 10),
    abfall: t(1),
    trockenfutter: t(0),
    haarewaschen: t(1),
    "zaehne-morgen": t(0),
    "zaehne-abend": t(0),
    "haare-morgen": t(0),
    "haare-abend": t(0),
    rucksack: t(0),
    "rucksack-auspacken": t(0),
    "kleider-bereitlegen": t(0),
    "schwimmsachen-bereit": t(0),
    "schwimmsachen-einpacken": t(0),
    hausaufgaben: t(0),
    "hausaufgaben-einpacken": t(0),
  },
  double_star: { active: true, chance: 0.33 },
  week_bonus: { active: true, stars: 1 },
  punctual_day: { active: true, stars: 1, morning_weekday: "08:00", morning_weekend: "10:00", evening: "21:30" },
  water_punctual: { active: true, stars: 1, window_min: 30 },
  homework_monday: { active: true, stars: 1 },
  closure_penalty: { active: true, limit: 5, stars: 1 },
  hidden_reveal_every: 5,
  actions: [],
};

/** Namen der Aufgaben (Verlauf, Einstellungen). */
export const TASK_LABELS: Record<string, string> = {
  "zaehne-morgen": "Zähne putzen (Morgen)",
  "haare-morgen": "Haare kämmen (Morgen)",
  "schwimmsachen-bereit": "Schwimmsachen bereitmachen",
  "rucksack-auspacken": "Rucksack auspacken",
  hausaufgaben: "Hausaufgaben erledigen",
  "hausaufgaben-einpacken": "Hausaufgaben einpacken",
  rucksack: "Rucksack bereitmachen",
  "kleider-bereitlegen": "Kleider bereitlegen",
  "schwimmsachen-einpacken": "Schwimmsachen einpacken",
  haarewaschen: "Haare waschen (nur wenn selber gemacht)",
  "zaehne-abend": "Zähne putzen (Abend)",
  "haare-abend": "Haare kämmen (Abend)",
  "kleider-zusammenlegen": "Kleider zusammenlegen",
  "buch-lesen": "Buch lesen",
  katzenklo: "Katzentoiletten putzen",
  abfall: "Abfall runterbringen",
  trockenfutter: "Trockenfutter auffüllen",
  wochenbonus: "🏆 Wochenbonus – ganze Woche geschafft",
  fruehaufsteher: "🌅 Frühaufsteher-Woche (früher)",
  puenktlich: "⏰ Pünktlicher Tag (versteckt)",
  "wasser-puenktlich": "💧 Wasser pünktlich (versteckt)",
  "hausaufgaben-bonus": "📝 Hausaufgaben schon am Montag (versteckt)",
  abzug: "📋 Abzug – Abschlüsse vergessen",
};

/** Reihenfolge in den Einstellungen. */
export const TASK_GROUPS: { title: string; keys: string[] }[] = [
  { title: "Zusatzaufgaben", keys: ["buch-lesen", "katzenklo", "abfall", "trockenfutter", "kleider-zusammenlegen"] },
  { title: "Morgen", keys: ["zaehne-morgen", "haare-morgen", "schwimmsachen-bereit"] },
  { title: "Nachmittag & Abend", keys: ["rucksack-auspacken", "rucksack", "kleider-bereitlegen", "schwimmsachen-einpacken", "haarewaschen", "zaehne-abend", "haare-abend"] },
  { title: "Hausaufgaben", keys: ["hausaufgaben", "hausaufgaben-einpacken"] },
];

/** Gespeicherte Werte über die Standardwerte legen (wie public.reward_cfg). */
export function mergeRewardConfig(stored: unknown): RewardConfig {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<RewardConfig>;
  const d = DEFAULT_REWARD_CONFIG;
  return {
    ...d,
    ...s,
    tasks: { ...d.tasks, ...(s.tasks ?? {}) },
    double_star: { ...d.double_star, ...(s.double_star ?? {}) },
    week_bonus: { ...d.week_bonus, ...(s.week_bonus ?? {}) },
    punctual_day: { ...d.punctual_day, ...(s.punctual_day ?? {}) },
    water_punctual: { ...d.water_punctual, ...(s.water_punctual ?? {}) },
    homework_monday: { ...d.homework_monday, ...(s.homework_monday ?? {}) },
    closure_penalty: { ...d.closure_penalty, ...(s.closure_penalty ?? {}) },
    hidden_reveal_every: s.hidden_reveal_every ?? d.hidden_reveal_every,
    actions: Array.isArray(s.actions) ? s.actions : d.actions,
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Prüft die Eingaben; gibt eine Liste mit Fehlern zurück (leer = in Ordnung). */
export function validateRewardConfig(c: RewardConfig): string[] {
  const e: string[] = [];
  const int = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
  for (const [k, r] of Object.entries(c.tasks)) {
    const name = TASK_LABELS[k] ?? k;
    if (!int(r.stars, 0, 50)) e.push(`${name}: Sterne 0–50`);
    if (!int(r.every, 1, 100)) e.push(`${name}: «jedes x. Mal» 1–100`);
    if (r.from !== null && !ISO.test(r.from)) e.push(`${name}: Startdatum ungültig`);
  }
  const p = c.punctual_day;
  for (const [n, v] of [["Morgen (Mo–Fr)", p.morning_weekday], ["Morgen (Sa/So)", p.morning_weekend], ["Abend", p.evening]] as const)
    if (!TIME.test(v)) e.push(`Pünktlicher Tag: Zeit «${n}» als HH:MM`);
  if (!int(p.stars, 0, 50)) e.push("Pünktlicher Tag: Sterne 0–50");
  if (!int(c.water_punctual.stars, 0, 50)) e.push("Wasser pünktlich: Sterne 0–50");
  if (!int(c.water_punctual.window_min, 5, 180)) e.push("Wasser pünktlich: Minuten 5–180");
  if (!int(c.homework_monday.stars, 0, 50)) e.push("Hausaufgaben am Montag: Sterne 0–50");
  if (!int(c.week_bonus.stars, 0, 50)) e.push("Wochenbonus: Sterne 0–50");
  if (!(c.double_star.chance >= 0 && c.double_star.chance <= 1)) e.push("Doppelstern: Chance 0–100 %");
  if (!int(c.closure_penalty.limit, 1, 50)) e.push("Abzug: Anzahl vergessene Abschlüsse 1–50");
  if (!int(c.closure_penalty.stars, 0, 50)) e.push("Abzug: Sterne 0–50");
  if (!int(c.hidden_reveal_every, 1, 100)) e.push("Kätzchen-Hinweis: jede 1.–100. versteckte Belohnung");
  c.actions.forEach((a, i) => {
    if (!(a.task in c.tasks)) e.push(`Aktion ${i + 1}: Aufgabe wählen`);
    if (!ISO.test(a.from) || !ISO.test(a.to) || a.to < a.from) e.push(`Aktion ${i + 1}: Zeitraum ungültig`);
    if (!int(a.stars, -50, 50)) e.push(`Aktion ${i + 1}: Extra-Sterne −50 bis 50`);
  });
  return e;
}

export function useRewardConfig(familyId: string) {
  return useQuery({
    queryKey: ["reward-config", familyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("reward_settings").select("config,updated_at").eq("family_id", familyId).maybeSingle();
      if (error) throw error;
      return { config: mergeRewardConfig(data?.config), updatedAt: data?.updated_at ?? null };
    },
  });
}

export function useSaveRewardConfig(familyId: string) {
  return useMutation({
    mutationFn: async (config: RewardConfig) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("reward_settings").upsert({
        family_id: familyId,
        config: config as unknown as Json,
        updated_at: new Date().toISOString(),
        updated_by: u.user?.id ?? null,
      });
      if (error) throw error;
    },
  });
}
