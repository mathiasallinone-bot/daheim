import { useEffect, useState } from "react";
import { toast } from "sonner";
import kitten from "@/assets/kitten.png";
import { Button } from "@/components/ui/button";
import { showKittenClip, showStarKitten } from "@/components/StarKitten";
import { HIDDEN_REVEAL_CLIP, PENALTY_CLIP, REWARD_HINT_CLIPS } from "@/lib/kitten-video";
import { HIDDEN_REVEAL_REASON, useClosureStatus, useHiddenRewards, useInvalidate, usePenalties } from "@/lib/data";
import { CLOSURE_LIMIT, mondayOf, todayZurich } from "@/lib/plan";

const HINT_KEY = "daheim-reward-hint-week";
const SEEN_KEY = "daheim-special-seen";

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return new Set();
  }
}
function writeSeen(ids: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-60)));
  } catch {
    /* Gerätespeicher optional */
  }
}

/** Einmal pro Woche: Hinweis auf geheime Spezial-Belohnungen (ohne die Regeln zu verraten). */
export function RewardHint() {
  // Schlüssel = Montag der laufenden Woche → höchstens einmal pro Woche
  const week = mondayOf(todayZurich());
  const [show, setShow] = useState(false);
  const [clip] = useState(() => REWARD_HINT_CLIPS[Math.floor(Math.random() * REWARD_HINT_CLIPS.length)]!);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(HINT_KEY) !== week);
    } catch {
      setShow(true);
    }
  }, [week]);
  // Kätzchen spricht den Hinweis einmal; wartet, falls gerade die Begrüssung läuft.
  useEffect(() => {
    if (!show) return;
    let tries = 0;
    const t = setInterval(() => {
      if (showKittenClip(clip) || ++tries > 20) clearInterval(t);
    }, 1500);
    return () => clearInterval(t);
  }, [show, clip]);
  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(HINT_KEY, week);
    } catch {
      /* optional */
    }
    setShow(false);
  };
  return (
    <section aria-live="polite" className="flex items-center gap-3 rounded-3xl bg-star-soft p-4 shadow-card sm:p-5">
      <img src={kitten} alt="" className="kitten-breathe w-16 shrink-0 sm:w-20" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-display text-lg font-semibold leading-snug sm:text-xl">
          Psst, Siana! ✨ Ich habe geheime Spezial-Sterne versteckt.
        </p>
        <p className="text-sm text-muted-foreground sm:text-base">
          Wer seine Aufgaben regelmässig und früh erledigt und jeden Morgen und Abend abschliesst, kann sie entdecken.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="h-11 rounded-xl" onClick={close}>🐾 Okay, ich bin dabei!</Button>
          <Button size="sm" variant="ghost" className="h-11 rounded-xl" onClick={() => showKittenClip(clip)}>▶️ Nochmals anhören</Button>
        </div>
      </div>
    </section>
  );
}

/** Zähler vergessener Abschlüsse – sichtbar für Siana. */
export function ClosureCounter({ familyId }: { familyId: string }) {
  const status = useClosureStatus(familyId);
  const inv = useInvalidate();
  const booked = status.data?.new_penalties ?? 0;
  useEffect(() => {
    if (booked > 0) void inv("balance", "history");
  }, [booked, inv]);
  if (!status.data || status.data.active === false) return null;
  const n = status.data.counter;
  const limit = status.data.limit || CLOSURE_LIMIT;
  return (
    <p className={`rounded-2xl px-4 py-3 text-sm sm:text-base ${n >= limit - 1 ? "bg-holiday-soft text-holiday" : "bg-muted text-muted-foreground"}`}>
      <span className="font-semibold">📋 Vergessene Abschlüsse: {n} von {limit}</span>
      <span className="block text-xs sm:text-sm">Morgen und Abend abschliessen nicht vergessen – bei {limit} gibt es einen Abzug.</span>
    </p>
  );
}

/** Neue versteckte Belohnungen und Abzüge, einmal pro Gerät.
 *  Versteckte Sterne bleiben still – nur jede x. (Eltern-Bereich) verrät das Kätzchen. */
export function SpecialRewardsWatcher({ familyId }: { familyId: string }) {
  const hidden = useHiddenRewards(familyId);
  const penalties = usePenalties(familyId);
  useEffect(() => {
    if (!hidden.data || !penalties.data) return;
    const all = [...hidden.data.map((r) => r.id), ...penalties.data.map((r) => r.id)];
    const seen = readSeen();
    if (seen === null) {
      // neues Gerät: Bisheriges nicht nachträglich zeigen
      writeSeen(new Set(all));
      return;
    }
    const freshHidden = hidden.data.filter((r) => !seen.has(r.id));
    const freshPen = penalties.data.filter((r) => !seen.has(r.id));
    if (freshHidden.length === 0 && freshPen.length === 0) return;
    for (const id of all) seen.add(id);
    writeSeen(seen);
    const reveal = freshHidden.some((r) => r.ordinal % Math.max(1, r.reveal_every) === 0);
    if (freshPen.length > 0) {
      const minus = `−${freshPen.reduce((n, r) => n - r.stars, 0)} ⭐`;
      toast.warning(`Oh nein! Zu oft vergessen abzuschliessen · ${minus}`, {
        description: "Denk an «Morgen abschliessen» und «Tag abschliessen». Der Zähler beginnt wieder bei 0.",
        duration: 10_000,
      });
      // Kätzchen tröstet (klein unten rechts); eine gleichzeitige versteckte Belohnung hat Vorrang.
      if (!reveal) showStarKitten(`📋 Abzug ${minus} · Der Zähler beginnt wieder bei 0.`, PENALTY_CLIP, true);
    }
    if (reveal) showStarKitten(HIDDEN_REVEAL_REASON, HIDDEN_REVEAL_CLIP);
  }, [hidden.data, penalties.data]);
  return null;
}
