import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import kitten from "@/assets/kitten.png";
import { kittenBusy } from "@/components/StarKitten";
import { tryRunKitten } from "@/lib/kitten-quota";
import { todayZurich } from "@/lib/plan";

/** So lange dauert ein Lauf quer über den Bildschirm. */
export const ZOOMIE_MS = 6_000;
const FIRST_TRY_MS = [25_000, 70_000] as const;
const RETRY_MS = 20_000;
const MAX_TRIES = 4;

function reducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Ein Wollknäuel mit Fadenrest – rollt vor dem Kätzchen her. */
function Yarn() {
  return (
    <svg viewBox="0 0 64 64" className="zoomie-yarn size-12 sm:size-14" aria-hidden>
      <circle cx="32" cy="32" r="26" fill="#f472b6" />
      <g fill="none" stroke="#be185d" strokeWidth="3" strokeLinecap="round" opacity="0.75">
        <path d="M10 26 Q32 12 54 26" />
        <path d="M8 36 Q32 20 56 38" />
        <path d="M14 48 Q32 30 50 50" />
        <path d="M24 8 Q40 32 26 58" />
      </g>
      <circle cx="22" cy="22" r="5" fill="#fbcfe8" opacity="0.8" />
    </svg>
  );
}

/**
 * Ab und zu (höchstens alle 3 Tage) rennt das Kätzchen einem Wollknäuel hinterher quer durchs Bild.
 * Blockiert nichts, erscheint nie während eines anderen Kätzchen-Auftritts und nie bei «weniger Bewegung».
 */
export function KittenZoomie() {
  const [run, setRun] = useState<null | { dir: "ltr" | "rtl"; key: number }>(null);

  useEffect(() => {
    if (typeof window === "undefined" || reducedMotion()) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Zufall einmal pro App-Öffnung würfeln, nicht bei jedem Versuch neu
    const roll = Math.random();
    const attempt = () => {
      if (kittenBusy() || document.hidden) {
        if (++tries < MAX_TRIES) timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      tryRunKitten(todayZurich(), () => {
        setRun({ dir: Math.random() < 0.5 ? "ltr" : "rtl", key: Date.now() });
        return true;
      }, roll);
    };
    const [min, max] = FIRST_TRY_MS;
    timer = setTimeout(attempt, min + Math.random() * (max - min));
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => setRun(null), ZOOMIE_MS + 300);
    return () => clearTimeout(t);
  }, [run]);

  if (!run || typeof document === "undefined") return null;
  return createPortal(
    <div aria-hidden data-testid="kitten-zoomie"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[95] h-32 overflow-hidden">
      <div key={run.key} className={`zoomie-run ${run.dir === "rtl" ? "zoomie-rtl" : ""}`}
        style={{ animationDuration: `${ZOOMIE_MS}ms` }}>
        <div className="flex items-end gap-3">
          <img src={kitten} alt="" className="zoomie-hop w-24 sm:w-28" draggable={false} />
          <div className="zoomie-yarn-hop mb-1"><Yarn /></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
