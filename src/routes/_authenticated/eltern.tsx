import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { TaskCalendarDialog } from "@/components/TaskCalendarDialog";
import { friendlyError, useInvalidate } from "@/lib/data";
import { useFamily } from "@/lib/family-context";
import { formatCH, todayZurich } from "@/lib/plan";
import {
  DEFAULT_REWARD_CONFIG, TASK_GROUPS, TASK_LABELS, useRewardConfig, useSaveRewardConfig, validateRewardConfig,
  type RewardConfig, type TaskRule,
} from "@/lib/reward-config";

export const Route = createFileRoute("/_authenticated/eltern")({
  head: () => ({
    meta: [
      { title: "Eltern-Bereich – Daheim" },
      { name: "description", content: "Sterne pro Aufgabe, Kontrollzeiten, versteckte Belohnungen und Verlauf einstellen." },
    ],
  }),
  component: ParentsPage,
});

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl bg-card p-5 shadow-card">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

function Num({ label, value, onChange, min = 0, max = 50, step = 1, suffix }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1">
        <Input type="number" inputMode="numeric" min={min} max={max} step={step} value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} className="h-11 w-20 text-base" />
        {suffix && <span className="text-muted-foreground">{suffix}</span>}
      </span>
    </label>
  );
}

function Time({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input type="time" value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-32 text-base" />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 accent-[var(--primary)]" />
      {label}
    </label>
  );
}

function ParentsPage() {
  const fam = useFamily();
  const cfgQ = useRewardConfig(fam.id);
  const save = useSaveRewardConfig(fam.id);
  const inv = useInvalidate();
  const [cfg, setCfg] = useState<RewardConfig | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (cfgQ.data && !dirty) setCfg(cfgQ.data.config);
  }, [cfgQ.data, dirty]);

  const edit = (fn: (c: RewardConfig) => RewardConfig) => {
    setCfg((c) => (c ? fn(structuredClone(c)) : c));
    setDirty(true);
  };
  const setTask = (key: string, patch: Partial<TaskRule>) =>
    edit((c) => ({ ...c, tasks: { ...c.tasks, [key]: { ...c.tasks[key]!, ...patch } } }));

  const errors = cfg ? validateRewardConfig(cfg) : [];

  async function onSave() {
    if (!cfg || errors.length) return;
    try {
      await save.mutateAsync(cfg);
      setDirty(false);
      await inv("reward-config", "completions");
      toast.success("Einstellungen gespeichert – gelten ab sofort");
    } catch (e) {
      toast.error("Nicht gespeichert", { description: friendlyError(e) });
    }
  }

  return (
    <div className="space-y-5 pb-28">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="lg" className="h-12 rounded-xl">
          <Link to="/sterne"><ArrowLeft className="size-5" /> Sterne</Link>
        </Button>
        <h1 className="text-2xl font-semibold sm:text-3xl">Eltern-Bereich</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Hier stellt ihr ein, wofür es Sterne gibt. Siana sieht diese Regeln nicht – in «Heute» stehen keine Sterne mehr bei den Aufgaben.
      </p>

      <RewardsEditor familyId={fam.id} />

      {cfgQ.isPending || !cfg ? <LoadingState /> : cfgQ.isError ? <ErrorState error={cfgQ.error} onRetry={() => cfgQ.refetch()} /> : (
        <>
          <Section title="⭐ Sterne pro Aufgabe" sub="«Sterne» gibt es bei jedem x. Mal. 0 = keine Sterne. «ab» = erst ab diesem Datum (leer = sofort).">
            {TASK_GROUPS.map((g) => (
              <div key={g.title} className="space-y-2">
                <h3 className="font-semibold text-muted-foreground">{g.title}</h3>
                <ul className="divide-y rounded-2xl border">
                  {g.keys.map((k) => {
                    const r = cfg.tasks[k] ?? DEFAULT_REWARD_CONFIG.tasks[k]!;
                    return (
                      <li key={k} className="flex flex-wrap items-end gap-x-4 gap-y-2 p-3">
                        <span className="min-w-40 flex-1 self-center font-medium">{TASK_LABELS[k] ?? k}</span>
                        <Num label="Sterne" value={r.stars} onChange={(v) => setTask(k, { stars: v })} />
                        <Num label="jedes x. Mal" value={r.every} min={1} max={100} onChange={(v) => setTask(k, { every: v })} />
                        <label className="flex flex-col gap-1 text-sm">
                          <span className="text-muted-foreground">ab</span>
                          <Input type="date" value={r.from ?? ""} onChange={(e) => setTask(k, { from: e.target.value || null })} className="h-11 w-40 text-base" />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-4 rounded-2xl bg-muted/60 p-3">
              <Toggle label="📖 Doppelstern beim Lesen" checked={cfg.double_star.active} onChange={(v) => edit((c) => ({ ...c, double_star: { ...c.double_star, active: v } }))} />
              <Num label="Chance" value={Math.round(cfg.double_star.chance * 100)} max={100} suffix="%" onChange={(v) => edit((c) => ({ ...c, double_star: { ...c.double_star, chance: v / 100 } }))} />
            </div>
          </Section>

          <Section title="🤫 Versteckte Belohnungen" sub="Werden still gutgeschrieben. Siana merkt es nur am Sternestand – und am Kätzchen.">
            <div className="space-y-3 rounded-2xl border p-3">
              <Toggle label="⏰ Pünktlicher Tag" checked={cfg.punctual_day.active} onChange={(v) => edit((c) => ({ ...c, punctual_day: { ...c.punctual_day, active: v } }))} />
              <p className="text-sm text-muted-foreground">Alle Morgenaufgaben bis zur Morgenfrist und alle übrigen täglichen Aufgaben bis zur Abendfrist abgehakt → Stern für den Tag. Weihnachtsferien zählen wie Wochenende.</p>
              <div className="flex flex-wrap gap-4">
                <Time label="Morgen Mo–Fr bis" value={cfg.punctual_day.morning_weekday} onChange={(v) => edit((c) => ({ ...c, punctual_day: { ...c.punctual_day, morning_weekday: v } }))} />
                <Time label="Morgen Sa/So bis" value={cfg.punctual_day.morning_weekend} onChange={(v) => edit((c) => ({ ...c, punctual_day: { ...c.punctual_day, morning_weekend: v } }))} />
                <Time label="Abend bis" value={cfg.punctual_day.evening} onChange={(v) => edit((c) => ({ ...c, punctual_day: { ...c.punctual_day, evening: v } }))} />
                <Num label="Sterne" value={cfg.punctual_day.stars} onChange={(v) => edit((c) => ({ ...c, punctual_day: { ...c.punctual_day, stars: v } }))} />
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border p-3">
              <Toggle label="💧 Wasser pünktlich" checked={cfg.water_punctual.active} onChange={(v) => edit((c) => ({ ...c, water_punctual: { ...c.water_punctual, active: v } }))} />
              <p className="text-sm text-muted-foreground">Jede Wasser-Erinnerung des Tages innerhalb der Frist abgehakt (z. B. 9:00 → bis 9:30) → Stern für den Tag.</p>
              <div className="flex flex-wrap gap-4">
                <Num label="Frist" value={cfg.water_punctual.window_min} min={5} max={180} suffix="Min." onChange={(v) => edit((c) => ({ ...c, water_punctual: { ...c.water_punctual, window_min: v } }))} />
                <Num label="Sterne" value={cfg.water_punctual.stars} onChange={(v) => edit((c) => ({ ...c, water_punctual: { ...c.water_punctual, stars: v } }))} />
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-4 rounded-2xl border p-3">
              <Toggle label="📝 Hausaufgaben schon am Montag" checked={cfg.homework_monday.active} onChange={(v) => edit((c) => ({ ...c, homework_monday: { ...c.homework_monday, active: v } }))} />
              <Num label="Sterne" value={cfg.homework_monday.stars} onChange={(v) => edit((c) => ({ ...c, homework_monday: { ...c.homework_monday, stars: v } }))} />
            </div>
            <div className="flex flex-wrap items-end gap-4 rounded-2xl bg-star-soft p-3">
              <span className="min-w-40 flex-1 self-center font-semibold">🐱 Kätzchen verrät die versteckte Belohnung</span>
              <Num label="bei jeder x." value={cfg.hidden_reveal_every} min={1} max={100} suffix="." onChange={(v) => edit((c) => ({ ...c, hidden_reveal_every: v }))} />
            </div>
          </Section>

          <Section title="🏆 Wochenbonus und Abzug">
            <div className="flex flex-wrap items-end gap-4 rounded-2xl border p-3">
              <Toggle label="Wochenbonus (alle täglichen Aufgaben Mo–So)" checked={cfg.week_bonus.active} onChange={(v) => edit((c) => ({ ...c, week_bonus: { ...c.week_bonus, active: v } }))} />
              <Num label="Sterne" value={cfg.week_bonus.stars} onChange={(v) => edit((c) => ({ ...c, week_bonus: { ...c.week_bonus, stars: v } }))} />
            </div>
            <div className="flex flex-wrap items-end gap-4 rounded-2xl border p-3">
              <Toggle label="Abzug für vergessene Abschlüsse" checked={cfg.closure_penalty.active} onChange={(v) => edit((c) => ({ ...c, closure_penalty: { ...c.closure_penalty, active: v } }))} />
              <Num label="nach x vergessenen" value={cfg.closure_penalty.limit} min={1} onChange={(v) => edit((c) => ({ ...c, closure_penalty: { ...c.closure_penalty, limit: v } }))} />
              <Num label="Sterne Abzug" value={cfg.closure_penalty.stars} onChange={(v) => edit((c) => ({ ...c, closure_penalty: { ...c.closure_penalty, stars: v } }))} />
            </div>
          </Section>

          <Section title="🎁 Aktionen" sub="Extra-Sterne pro Mal für eine Aufgabe in einem Zeitraum, z. B. Katzenklo-Woche.">
            {cfg.actions.length === 0 && <p className="text-sm text-muted-foreground">Keine Aktionen.</p>}
            <ul className="space-y-2">
              {cfg.actions.map((a, i) => (
                <li key={i} className="flex flex-wrap items-end gap-3 rounded-2xl border p-3">
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">Aufgabe</span>
                    <select value={a.task} onChange={(e) => edit((c) => { c.actions[i]!.task = e.target.value; return c; })}
                      className="h-11 rounded-md border bg-background px-2 text-base">
                      {Object.keys(cfg.tasks).map((k) => <option key={k} value={k}>{TASK_LABELS[k] ?? k}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">von</span>
                    <Input type="date" value={a.from} onChange={(e) => edit((c) => { c.actions[i]!.from = e.target.value; return c; })} className="h-11 w-40 text-base" />
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">bis</span>
                    <Input type="date" value={a.to} onChange={(e) => edit((c) => { c.actions[i]!.to = e.target.value; return c; })} className="h-11 w-40 text-base" />
                  </label>
                  <Num label="Extra-Sterne" value={a.stars} min={-50} onChange={(v) => edit((c) => { c.actions[i]!.stars = v; return c; })} />
                  <Button variant="ghost" size="icon" className="size-11" aria-label="Aktion entfernen"
                    onClick={() => edit((c) => ({ ...c, actions: c.actions.filter((_, j) => j !== i) }))}>
                    <Trash2 className="size-5" />
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant="secondary" className="h-11 rounded-xl"
              onClick={() => edit((c) => ({ ...c, actions: [...c.actions, { task: "buch-lesen", from: todayZurich(), to: todayZurich(), stars: 1 }] }))}>
              <Plus className="size-5" /> Aktion hinzufügen
            </Button>
          </Section>

          <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 border-t bg-card/95 p-3 backdrop-blur">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3">
              {errors.length > 0 ? (
                <p role="alert" className="flex-1 text-sm text-holiday">{errors[0]}{errors.length > 1 ? ` (+${errors.length - 1} weitere)` : ""}</p>
              ) : (
                <p className="flex-1 text-sm text-muted-foreground">
                  {dirty ? "Ungespeicherte Änderungen" : cfgQ.data?.updatedAt ? `Gespeichert am ${formatCH(cfgQ.data.updatedAt.slice(0, 10))}` : "Standardwerte"}
                </p>
              )}
              {dirty && <Button variant="ghost" className="h-12 rounded-xl" onClick={() => { setDirty(false); setCfg(cfgQ.data!.config); }}>Verwerfen</Button>}
              <Button className="h-12 rounded-xl" disabled={!dirty || errors.length > 0 || save.isPending} onClick={() => void onSave()}>Speichern</Button>
            </div>
          </div>
        </>
      )}

      <History familyId={fam.id} />

      <section className="space-y-2 rounded-3xl bg-muted p-5">
        <h2 className="text-lg font-semibold">Familie «{fam.name}» · weitere Geräte</h2>
        <p className="text-sm text-muted-foreground">Ein zweiter Elternteil registriert sich selbst und tritt mit diesem Einladungscode bei:</p>
        <p className="font-mono text-2xl tracking-widest">{fam.invite_code}</p>
      </section>
    </div>
  );
}

/** Belohnungen anlegen und löschen (einlösen geht auf der Sterne-Seite). */
function RewardsEditor({ familyId }: { familyId: string }) {
  const inv = useInvalidate();
  const rewards = useQuery({
    queryKey: ["rewards", familyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("rewards").select("*").eq("family_id", familyId).order("stars_required");
      if (error) throw error;
      return data;
    },
  });
  const [name, setName] = useState("");
  const [stars, setStars] = useState("20");
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("rewards").insert({ family_id: familyId, name: name.trim(), stars_required: Number(stars) });
      if (error) throw error;
    },
    onSuccess: () => { inv("rewards"); setName(""); toast.success("Belohnung gespeichert"); },
    onError: (e) => toast.error("Nicht gespeichert", { description: friendlyError(e) }),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rewards").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => inv("rewards"),
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <Section title="🎁 Belohnungen" sub="Ab wie vielen Sternen es welche Belohnung gibt.">
      {rewards.isPending ? <LoadingState /> : rewards.isError ? <ErrorState error={rewards.error} onRetry={() => rewards.refetch()} /> : rewards.data.length === 0 ? (
        <EmptyState>Noch keine Belohnungen.</EmptyState>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {rewards.data.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-3">
              <span><span className="font-semibold">{r.name}</span> · {r.stars_required} ⭐</span>
              <ConfirmDelete what={r.name} label="Belohnung löschen" disabled={del.isPending} onConfirm={() => del.mutate(r.id)} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Input placeholder="Name der Belohnung" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="h-12 text-base" />
        <Input type="number" inputMode="numeric" min={1} value={stars} onChange={(e) => setStars(e.target.value)} className="h-12 text-base" aria-label="Benötigte Sterne" />
      </div>
      <Button size="lg" className="h-12 w-full rounded-2xl" disabled={!name.trim() || !(Number(stars) > 0) || add.isPending} onClick={() => add.mutate()}>
        Belohnung speichern
      </Button>
    </Section>
  );
}

/** Verlauf: welche Aufgabe wie viele Sterne gebracht hat (nur für Eltern). */
function History({ familyId }: { familyId: string }) {
  const history = useQuery({
    queryKey: ["history", familyId],
    queryFn: async () => {
      const [c, r, f] = await Promise.all([
        supabase.from("task_completions").select("day,task_key,stars,created_at").eq("family_id", familyId).order("day"),
        supabase.from("reward_redemptions").select("id,reward_name,stars,created_at").eq("family_id", familyId).order("created_at", { ascending: false }).limit(30),
        supabase.from("families").select("stars_reset_at").eq("id", familyId).single(),
      ]);
      const resetAt = f.data?.stars_reset_at ?? "";
      if (c.error) throw c.error;
      if (r.error) throw r.error;
      const groups = new Map<string, { key: string; count: number; stars: number; days: Set<string> }>();
      for (const x of c.data) {
        if (["tagesabschluss", "morgenabschluss", "abendabschluss"].includes(x.task_key)) continue;
        if (x.created_at < resetAt) x.stars = 0;
        const g = groups.get(x.task_key) ?? { key: x.task_key, count: 0, stars: 0, days: new Set<string>() };
        g.count++; g.stars += x.stars; g.days.add(x.day);
        groups.set(x.task_key, g);
      }
      return {
        since: c.data[0]?.day ?? "9999-12-31",
        tasks: [...groups.values()].sort((a, b) => b.stars - a.stars || b.count - a.count),
        redemptions: r.data.filter((x) => x.created_at >= resetAt),
      };
    },
  });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openGroup = history.data?.tasks.find((t) => t.key === openKey);
  return (
    <Section title="📜 Verlauf" sub="Zeile antippen, um im Kalender zu sehen, wann die Aufgabe erledigt war.">
      {history.isPending ? <LoadingState /> : history.isError ? <ErrorState error={history.error} onRetry={() => history.refetch()} /> : history.data.tasks.length === 0 && history.data.redemptions.length === 0 ? (
        <EmptyState>Noch keine Sterne gesammelt.</EmptyState>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {history.data.tasks.map((t) => (
            <li key={t.key}>
              <button type="button" onClick={() => setOpenKey(t.key)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left active:bg-muted">
                <span>
                  <span className="block font-semibold">{TASK_LABELS[t.key] ?? t.key}</span>
                  <span className="block text-sm text-muted-foreground">{t.count}× erledigt</span>
                </span>
                <span className={`font-bold ${t.stars < 0 ? "text-holiday" : "text-done"}`}>{t.stars > 0 ? `+${t.stars} ⭐` : t.stars < 0 ? `−${-t.stars} ⭐` : "0 ⭐"}</span>
              </button>
            </li>
          ))}
          {history.data.redemptions.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2">
              <span>Eingelöst: {x.reward_name} · {formatCH(x.created_at.slice(0, 10))}</span>
              <span className="font-bold text-holiday">-{x.stars} ⭐</span>
            </li>
          ))}
        </ul>
      )}
      {openGroup && history.data && (
        <TaskCalendarDialog open onOpenChange={(o) => !o && setOpenKey(null)} title={TASK_LABELS[openGroup.key] ?? openGroup.key}
          taskKey={openGroup.key} doneDays={openGroup.days} since={history.data.since} />
      )}
    </Section>
  );
}
