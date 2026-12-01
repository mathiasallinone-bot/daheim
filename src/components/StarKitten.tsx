import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { STAR_PHRASE } from "@/lib/kitten";
import { STAR_CLIP, type KittenClip } from "@/lib/kitten-video";
import { DanceKitten } from "@/components/DanceKitten";

const SOUND_KEY = "daheim-kitten-sound";
type Show = { kind: "star"; reason: string; clip: KittenClip; warn?: boolean } | { kind: "tip"; clip: KittenClip } | { kind: "dance"; stars: number; title: string };
type Listener = (s: Show | null) => void;
const listeners = new Set<Listener>();
let current: Show | null = null;
let closureOpen = false;
const emit = (s: Show | null) => { current = s; listeners.forEach((l) => l(s)); };

/** Zeigt kurz das Kätzchen, das einen Belohnungsstern überbringt (hat Vorrang). */
export function showStarKitten(reason: string, clip: KittenClip = STAR_CLIP, warn = false) {
  emit({ kind: "star", reason, clip, warn });
}

/** Tanzendes Kätzchen mit Musik, das Siana die Sterne schickt (Extra-Bonus, hat Vorrang). */
export function showDanceKitten(stars: number, title: string) {
  emit({ kind: "dance", stars, title });
}

/** Kurzer Zusatz-Clip; wird übersprungen, wenn Stern- oder Abschluss-Clip läuft. */
export function showKittenClip(clip: KittenClip) {
  if (closureOpen || current) return false;
  emit({ kind: "tip", clip });
  return true;
}

/** Läuft gerade ein Kätzchen-Auftritt (Clip, Stern, Tanz oder Abschluss)? */
export function kittenBusy() {
  return closureOpen || current !== null;
}

/** Abschluss-Clips melden sich hier an; sie verdrängen einen laufenden Zusatz-Clip. */
export function setClosureOpen(open: boolean) {
  closureOpen = open;
  if (open && current?.kind === "tip") emit(null);
}

function soundOn() {
  try { return localStorage.getItem(SOUND_KEY) === "1"; } catch { return false; }
}

export function StarKittenHost() {
  const [show, setShow] = useState<Show | null>(current);
  useEffect(() => {
    listeners.add(setShow);
    setShow(current); // Kinder-Effekte laufen vor diesem Effekt
    return () => void listeners.delete(setShow);
  }, []);
  const close = () => emit(null);
  useEffect(() => {
    if (!show || show.kind === "dance") return;
    const t = setTimeout(close, 14000); // Sicherheitsnetz, falls das Video nicht endet
    return () => clearTimeout(t);
  }, [show]);

  if (!show || typeof document === "undefined") return null;
  if (show.kind === "dance") return <DanceKitten stars={show.stars} title={show.title} onClose={close} />;
  // Tipp und Stern: kleines Kätzchen unten rechts, blockiert nichts – Siana kann weiter abhaken.
  const phrase = show.clip === STAR_CLIP ? STAR_PHRASE : show.clip.phrase;
  return createPortal(
    <aside aria-live="polite" aria-label="Kätzchen"
      className="kitten-pop pointer-events-none fixed right-[max(0.75rem,env(safe-area-inset-right))] bottom-[calc(84px+env(safe-area-inset-bottom))] z-[105] w-[min(19rem,62vw)]">
      <div className="pointer-events-auto relative overflow-hidden rounded-3xl bg-card shadow-card ring-2 ring-star">
        <video key={show.clip.mp4} src={show.clip.mp4} autoPlay playsInline preload="auto" muted={!soundOn()}
          aria-label={phrase} className="block aspect-video w-full object-cover"
          onEnded={() => setTimeout(close, show.kind === "star" ? 2500 : 600)} onError={() => setTimeout(close, 4000)} />
        <div className="space-y-1 px-3 py-2">
          <p className="font-display text-base font-semibold leading-snug">{phrase}</p>
          {show.kind === "star" && <p className={`text-sm font-semibold ${show.warn ? "text-holiday" : "text-done"}`}>{show.reason}</p>}
        </div>
        <button type="button" onClick={close} aria-label="Kätzchen schliessen"
          className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-card/90 text-lg font-bold shadow">×</button>
      </div>
    </aside>,
    document.body,
  );
}
