import gutenMorgen from "@/assets/clip-01-guten-morgen.mp4.asset.json";
import freierTag from "@/assets/clip-02-freier-tag.mp4.asset.json";
import vergessen from "@/assets/clip-03-etwas-vergessen.mp4.asset.json";
import stern from "@/assets/clip-04-goldener-stern.mp4.asset.json";
import guteNacht from "@/assets/clip-05-gute-nacht.mp4.asset.json";
import woche from "@/assets/clip-06-erfolgreiche-woche.mp4.asset.json";
import erledigen from "@/assets/clip-07-aufgaben-erledigen.mp4.asset.json";
import tipMorgen from "@/assets/tip-01-guten-morgen.mp4.asset.json";
import tipZaehne from "@/assets/tip-02-zaehneputzen.mp4.asset.json";
import tipHaare from "@/assets/tip-03-haare-kaemmen.mp4.asset.json";
import tipAufgaben from "@/assets/tip-04-aufgaben-selbststaendig.mp4.asset.json";
import tipPause from "@/assets/tip-05-kleine-pause.mp4.asset.json";
import tipStolz from "@/assets/tip-07-stolz-sein.mp4.asset.json";
import spezialHinweis2 from "@/assets/spezial-hinweis-2.mp4.asset.json";
import extraStern from "@/assets/extra-stern.mp4.asset.json";
import doppelstern from "@/assets/doppelstern.mp4.asset.json";
import versteckt from "@/assets/versteckte-belohnung.mp4.asset.json";
import abzug from "@/assets/abzug.mp4.asset.json";
import wasserFlasche from "@/assets/wasser-flasche.mp4.asset.json";
import wasserTrinken from "@/assets/wasser-trinken.mp4.asset.json";


export type KittenClip = { mp4: string; phrase: string };

export const STAR_CLIP: KittenClip = { mp4: stern.url, phrase: "Gut gemacht Siana. Du hast dir einen Belohnungsstern verdient." };

/* Lippensynchrone Kling-Clips (Nov. 2026) für das neue Belohnungssystem. */
export const REWARD_HINT_CLIPS: KittenClip[] = [
  { mp4: spezialHinweis2.url, phrase: "Hallo Siana! Ich habe geheime Spezial-Sterne versteckt. Findest du sie?" },
];
const EXTRA_STAR_CLIP: KittenClip = { mp4: extraStern.url, phrase: "Überraschung, Siana! Ein geheimer Extra-Stern! Mach weiter so." };
const DOUBLE_STAR_CLIP: KittenClip = { mp4: doppelstern.url, phrase: "Wow, Siana! Heute gibt es zwei Sterne!" };

/* Stimme «Emma» (ElevenLabs), Bild Higgsfield – Dez. 2026. */
/** Kätzchen verrät jede x. versteckte Belohnung. */
export const HIDDEN_REVEAL_CLIP: KittenClip = { mp4: versteckt.url, phrase: "Psssst Siana, du hast gerade eine versteckte Belohnung erhalten. Mach weiter so." };
/** Abzug wegen zu oft vergessener Abschlüsse. */
export const PENALTY_CLIP: KittenClip = { mp4: abzug.url, phrase: "Oh nein, Siana. Du hast ein paar Mal vergessen abzuschliessen. Morgen klappt's bestimmt!" };
/** Wasser-Erinnerung: Flasche am Morgen, Trinken tagsüber. */
export const WATER_CLIPS: Record<"flasche" | "trinken", KittenClip> = {
  flasche: { mp4: wasserFlasche.url, phrase: "Hallo Siana! Ist deine Wasserflasche gefüllt und bereit?" },
  trinken: { mp4: wasserTrinken.url, phrase: "Hey Siana, Zeit für einen Schluck Wasser! Hast du schon getrunken?" },
};

/** Clip für die Stern-Übergabe: geheime Extras und Doppelstern haben eigene Sätze. */
export function starClip(key: string, stars: number): KittenClip {
  if (key === "fruehaufsteher" || key === "hausaufgaben-bonus") return EXTRA_STAR_CLIP;
  if (key === "buch-lesen" && stars === 2) return DOUBLE_STAR_CLIP;
  return STAR_CLIP;
}

/** Wählt den passenden Abschluss-Clip. */
export function kittenVideo(morning: boolean, done: boolean, opts: { schoolFree?: boolean; weekDone?: boolean } = {}): KittenClip {
  if (morning) {
    if (!done) return { mp4: vergessen.url, phrase: "Schau nochmals nach, Siana, ob du wirklich alles erledigt hast." };
    return opts.schoolFree
      ? { mp4: freierTag.url, phrase: "Guten Morgen Siana. Geniesse deinen freien Tag." }
      : { mp4: gutenMorgen.url, phrase: "Guten Morgen Siana. Du hast alles super erledigt. Ich wünsche dir einen schönen Tag." };
  }
  if (!done) return { mp4: erledigen.url, phrase: "Bist du sicher, dass du alles erledigt hast? Schaue nochmals, bevor du schlafen gehst." };
  if (opts.weekDone) return { mp4: woche.url, phrase: "Super Siana, du hast die ganze Woche alles geschafft!" };
  return { mp4: guteNacht.url, phrase: "Super, Siana. Du hast alles geschafft. Schlaf gut und träum was Schönes." };
}

/* Kurze Zusatz-Clips (ergänzen die Abschluss-Clips, ersetzen nichts). */
export const GREETING_CLIP: KittenClip = { mp4: tipMorgen.url, phrase: "Guten Morgen Siana, heute wartet ein schöner Tag auf dich. Du schaffst das." };
export const REDEEM_CLIP: KittenClip = { mp4: tipStolz.url, phrase: "Ich schick dir eine grosse Katzenumarmung. Miau!" };
const zaehne: KittenClip = { mp4: tipZaehne.url, phrase: "Zähne geputzt? Dein Lächeln strahlt ja wie die Sonne." };
const haare: KittenClip = { mp4: tipHaare.url, phrase: "Auch deine Haare sitzen prima. So kann der Tag beginnen." };
const TASK_CLIPS: Record<string, KittenClip> = {
  "zaehne-morgen": zaehne,
  "zaehne-abend": zaehne,
  "haare-morgen": haare,
  hausaufgaben: { mp4: tipAufgaben.url, phrase: "Wow, du hast deine Aufgaben ganz selbstständig erledigt. Pfote drauf!" },
  "rucksack-auspacken": { mp4: tipPause.url, phrase: "Super, wie du an alles denkst. Jetzt ab aufs Sofa und nach Sky." },
};

/** Clip nach dem Abhaken einer Aufgabe (nur für heute), sonst null. */
export function taskClip(key: string, isToday: boolean): KittenClip | null {
  return isToday ? TASK_CLIPS[key] ?? null : null;
}

/** Gemeinsame Anzeigegrenze für Zähneputzen und Haare kämmen. */
export function shouldShowRoutineClip(random: number, lastShownDay: string | null, today: string): boolean {
  return random < 1 / 3 && lastShownDay !== today;
}

export function isRoutineClipTask(key: string): boolean {
  return ["zaehne-morgen", "zaehne-abend", "haare-morgen", "haare-abend"].includes(key);
}

/** Begrüssung: nur bis 11:00 Uhr und höchstens einmal pro Tag. */
export function shouldGreet(zurichHour: number, lastGreetedDay: string | null, today: string): boolean {
  return zurichHour < 11 && lastGreetedDay !== today;
}

/* Abwechslung beim Morgen-/Tagesabschluss: gleiche Bilder, neue fertig vertonte Sätze. */
export type ClosureSituation = "morgen-schule" | "morgen-frei" | "morgen-offen" | "abend-offen" | "abend-fertig" | "woche-fertig";

export function closureSituation(morning: boolean, done: boolean, opts: { schoolFree?: boolean; weekDone?: boolean } = {}): ClosureSituation {
  if (morning) return !done ? "morgen-offen" : opts.schoolFree ? "morgen-frei" : "morgen-schule";
  if (!done) return "abend-offen";
  return opts.weekDone ? "woche-fertig" : "abend-fertig";
}

/* Die 18 nachvertonten Varianten (Nov. 2026) sind entfernt: Mundbewegung passte nicht zum Ton.
   Neue, lippensynchrone Clips (z. B. aus Kling) hier je Situation eintragen. */
const VARIANTS: Record<ClosureSituation, KittenClip[]> = {
  "morgen-schule": [],
  "morgen-frei": [],
  "morgen-offen": [],
  "abend-offen": [],
  "abend-fertig": [],
  "woche-fertig": [],
};

/** Original-Clip zuerst, danach die Varianten. */
export function closureClips(morning: boolean, done: boolean, opts: { schoolFree?: boolean; weekDone?: boolean } = {}): KittenClip[] {
  return [kittenVideo(morning, done, opts), ...VARIANTS[closureSituation(morning, done, opts)]];
}

/** Zufällige Wahl, nie zweimal hintereinander derselbe Clip. `random` in [0,1). */
export function pickClip(clips: KittenClip[], random: number, lastMp4: string | null): KittenClip {
  const pool = clips.length > 1 ? clips.filter((c) => c.mp4 !== lastMp4) : clips;
  return pool[Math.min(pool.length - 1, Math.floor(random * pool.length))]!;
}
