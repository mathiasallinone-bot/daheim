/**
 * Wie oft das Kätzchen zwischendurch erscheint (ausserhalb von Morgen-/Tagesabschluss).
 * Regel: höchstens einmal pro Tag und nicht an zwei Tagen hintereinander.
 * Immer erlaubt (zählen nicht): Abschlüsse, Wasser-Wecker, versteckte Belohnung,
 * Doppelstern, eingelöste Belohnung, Wochenhinweis, Tanz-Bonus.
 */
export const EXTRA_KEY = "daheim-kitten-extra";
/** Mindestabstand in Tagen zwischen zwei Auftritten (2 = frühestens übermorgen wieder). */
export const EXTRA_GAP_DAYS = 2;
/** Chance pro Gelegenheit, damit es nicht immer bei der ersten Aufgabe kommt. */
export const EXTRA_CHANCE = 0.4;

const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T12:00:00Z`) / 86_400_000);

export function extraAllowed(lastDay: string | null, today: string, gapDays = EXTRA_GAP_DAYS): boolean {
  if (!lastDay) return true;
  return dayNum(today) - dayNum(lastDay) >= gapDays;
}

function lastExtraDay(): string | null {
  try {
    return localStorage.getItem(EXTRA_KEY);
  } catch {
    return null;
  }
}

/**
 * Versucht einen Zwischendurch-Auftritt. `show` zeigt das Kätzchen und gibt zurück, ob es geklappt hat.
 * `random` in [0,1) – bei 1 (z. B. Begrüssung) ohne Zufall.
 */
export function tryExtraKitten(today: string, show: () => boolean, random = Math.random(), chance = EXTRA_CHANCE): boolean {
  if (!extraAllowed(lastExtraDay(), today) || random >= chance) return false;
  if (!show()) return false;
  try {
    localStorage.setItem(EXTRA_KEY, today);
  } catch {
    /* Gerätespeicher optional */
  }
  return true;
}
