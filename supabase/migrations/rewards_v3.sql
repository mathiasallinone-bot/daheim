-- Belohnungen v3: alle Sterne-Regeln pro Familie einstellbar (Eltern-Bereich in der App)
-- Neu versteckt: pünktlicher Tag (Morgen + Abend rechtzeitig), Wasser pünktlich (30 Min.)
-- Frühaufsteher-Wochenstern wird nicht mehr vergeben (ersetzt durch den Tagesstern).

create table if not exists public.reward_settings (
  family_id uuid primary key references public.families(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.reward_settings enable row level security;
create policy "fam select" on public.reward_settings for select using (public.is_family_member(family_id));
create policy "fam insert" on public.reward_settings for insert with check (public.is_family_member(family_id));
create policy "fam update" on public.reward_settings for update using (public.is_family_member(family_id)) with check (public.is_family_member(family_id));
grant select, insert, update on public.reward_settings to authenticated;

-- Standardwerte = bisheriges Verhalten (muss zu src/lib/reward-config.ts passen)
create or replace function public.reward_defaults()
returns jsonb language sql immutable set search_path = public as $$
  select '{
    "tasks": {
      "buch-lesen": {"stars": 1, "every": 5, "from": null},
      "katzenklo": {"stars": 1, "every": 5, "from": null},
      "kleider-zusammenlegen": {"stars": 1, "every": 10, "from": null},
      "abfall": {"stars": 1, "every": 1, "from": null},
      "trockenfutter": {"stars": 0, "every": 1, "from": null},
      "haarewaschen": {"stars": 1, "every": 1, "from": null},
      "zaehne-morgen": {"stars": 0, "every": 1, "from": null},
      "zaehne-abend": {"stars": 0, "every": 1, "from": null},
      "haare-morgen": {"stars": 0, "every": 1, "from": null},
      "haare-abend": {"stars": 0, "every": 1, "from": null},
      "rucksack": {"stars": 0, "every": 1, "from": null},
      "rucksack-auspacken": {"stars": 0, "every": 1, "from": null},
      "kleider-bereitlegen": {"stars": 0, "every": 1, "from": null},
      "schwimmsachen-bereit": {"stars": 0, "every": 1, "from": null},
      "schwimmsachen-einpacken": {"stars": 0, "every": 1, "from": null},
      "hausaufgaben": {"stars": 0, "every": 1, "from": null},
      "hausaufgaben-einpacken": {"stars": 0, "every": 1, "from": null}
    },
    "double_star": {"active": true, "chance": 0.33},
    "week_bonus": {"active": true, "stars": 1},
    "punctual_day": {"active": true, "stars": 1, "morning_weekday": "08:00", "morning_weekend": "10:00", "evening": "21:30"},
    "water_punctual": {"active": true, "stars": 1, "window_min": 30},
    "homework_monday": {"active": true, "stars": 1},
    "closure_penalty": {"active": true, "limit": 5, "stars": 1},
    "hidden_reveal_every": 5,
    "actions": []
  }'::jsonb
$$;

-- Gespeicherte Einstellungen über die Standardwerte legen (Aufgaben einzeln)
create or replace function public.reward_cfg(_family_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select x.d || coalesce(s.config, '{}'::jsonb)
         || jsonb_build_object('tasks', (x.d -> 'tasks') || coalesce(s.config -> 'tasks', '{}'::jsonb))
  from (select public.reward_defaults() as d) x
  left join public.reward_settings s on s.family_id = _family_id
$$;

-- Pünktlicher Tag: alle Morgenaufgaben vor der Morgenfrist, alle übrigen täglichen Aufgaben vor der Abendfrist
create or replace function public.punctual_ok(_family_id uuid, _d date)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare c jsonb := public.reward_cfg(_family_id) -> 'punctual_day'; wd int := extract(isodow from _d);
  mdl timestamp; edl timestamp; morning text[] := public.expected_morning(_d); evening text[];
begin
  if not coalesce((c ->> 'active')::boolean, false) then return false; end if;
  mdl := _d + (case when wd >= 6 or _d between date '2026-12-25' and date '2027-01-10'
                    then c ->> 'morning_weekend' else c ->> 'morning_weekday' end)::time;
  edl := _d + (c ->> 'evening')::time;
  select coalesce(array_agg(k), '{}') into evening from unnest(public.expected_routines(_d)) k where k <> all(morning);
  return not exists (
      select 1 from unnest(morning) k where not exists (
        select 1 from public.task_completions t where t.family_id = _family_id and t.day = _d and t.task_key = k
          and (t.created_at at time zone 'Europe/Zurich') < mdl))
    and not exists (
      select 1 from unnest(evening) k where not exists (
        select 1 from public.task_completions t where t.family_id = _family_id and t.day = _d and t.task_key = k
          and (t.created_at at time zone 'Europe/Zurich') < edl));
end $$;

-- Wasser pünktlich: jede Erinnerung des Tages innerhalb des Zeitfensters beantwortet
create or replace function public.water_punctual_ok(_family_id uuid, _d date)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare c jsonb := public.reward_cfg(_family_id) -> 'water_punctual'; slots int[] := public.water_slots(_d);
begin
  if not coalesce((c ->> 'active')::boolean, false) or coalesce(cardinality(slots), 0) = 0 then return false; end if;
  return not exists (
    select 1 from unnest(slots) h where not exists (
      select 1 from public.water_checks w where w.family_id = _family_id and w.day = _d and w.hour = h
        and (w.answered_at at time zone 'Europe/Zurich') < _d + make_interval(hours => h, mins => coalesce((c ->> 'window_min')::int, 30)))));
end $$;

create or replace function public.closure_penalties_due(_family_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when coalesce((c -> 'closure_penalty' ->> 'active')::boolean, false)
    then public.closure_misses(_family_id) / greatest(1, coalesce((c -> 'closure_penalty' ->> 'limit')::int, 5))
         - (select count(*) from public.task_completions where family_id = _family_id and task_key = 'abzug')::int
    else 0 end
  from (select public.reward_cfg(_family_id) c) x
$$;

create or replace function public.closure_status(_family_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare booked int; m int; lim int := greatest(1, coalesce((public.reward_cfg(_family_id) -> 'closure_penalty' ->> 'limit')::int, 5));
  active boolean := coalesce((public.reward_cfg(_family_id) -> 'closure_penalty' ->> 'active')::boolean, false);
begin
  if not public.is_family_member(_family_id) then raise exception 'Kein Zugriff'; end if;
  booked := public.apply_closure_penalties(_family_id);
  m := public.closure_misses(_family_id);
  return json_build_object('counter', m % lim, 'limit', lim, 'new_penalties', booked, 'active', active);
end $$;

CREATE OR REPLACE FUNCTION public.set_completion_stars()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d date; missing int; reset_at timestamptz; n int; today date := (now() AT TIME ZONE 'Europe/Zurich')::date;
  cfg jsonb; t jsonb; s int; every int; since timestamptz; a jsonb;
BEGIN
  new.completed_by := coalesce(auth.uid(), new.completed_by);
  cfg := public.reward_cfg(new.family_id);
  SELECT stars_reset_at INTO reset_at FROM public.families WHERE id = new.family_id;

  -- Prüfungen (unverändert)
  IF new.task_key = 'kleider-zusammenlegen' AND NOT EXISTS (SELECT 1 FROM public.laundry_requests WHERE family_id = new.family_id AND day = new.day) THEN
    RAISE EXCEPTION 'Keine offene Wäsche-Aufgabe für diesen Tag';
  END IF;
  IF new.task_key = 'tagesabschluss' AND public.homework_missing_for_close(new.family_id, new.day) THEN
    RAISE EXCEPTION 'Hausaufgaben noch nicht fertig – Tag kann nicht abgeschlossen werden';
  END IF;
  IF new.task_key IN ('morgenabschluss','abendabschluss') AND new.day <> today THEN RAISE EXCEPTION 'Abschluss nur am selben Tag'; END IF;
  IF new.task_key IN ('hausaufgaben','hausaufgaben-einpacken') THEN
    IF extract(isodow from new.day) <> 1 THEN RAISE EXCEPTION 'Hausaufgaben werden pro Woche (Montag) gespeichert'; END IF;
    IF new.task_key = 'hausaufgaben-einpacken' AND NOT EXISTS (
      SELECT 1 FROM public.task_completions WHERE family_id = new.family_id AND day = new.day AND task_key = 'hausaufgaben') THEN
      RAISE EXCEPTION 'Zuerst Hausaufgaben erledigen';
    END IF;
  END IF;

  IF new.task_key IN ('tagesabschluss','morgenabschluss','abendabschluss') THEN
    new.stars := 0;
  ELSIF new.task_key = 'fruehaufsteher' THEN
    RAISE EXCEPTION 'Frühaufsteher-Stern wird nicht mehr vergeben';
  ELSIF new.task_key = 'puenktlich' THEN
    IF NOT public.punctual_ok(new.family_id, new.day) THEN RAISE EXCEPTION 'Pünktlich-Stern nicht verdient'; END IF;
    new.stars := coalesce((cfg -> 'punctual_day' ->> 'stars')::int, 1);
  ELSIF new.task_key = 'wasser-puenktlich' THEN
    IF NOT public.water_punctual_ok(new.family_id, new.day) THEN RAISE EXCEPTION 'Wasser-Stern nicht verdient'; END IF;
    new.stars := coalesce((cfg -> 'water_punctual' ->> 'stars')::int, 1);
  ELSIF new.task_key = 'hausaufgaben-bonus' THEN
    IF NOT coalesce((cfg -> 'homework_monday' ->> 'active')::boolean, false) OR extract(isodow from new.day) <> 1 OR NOT EXISTS (
      SELECT 1 FROM public.task_completions c WHERE c.family_id = new.family_id AND c.day = new.day AND c.task_key = 'hausaufgaben'
        AND (c.created_at AT TIME ZONE 'Europe/Zurich')::date = new.day) THEN
      RAISE EXCEPTION 'Hausaufgaben-Bonus nicht verdient';
    END IF;
    new.stars := coalesce((cfg -> 'homework_monday' ->> 'stars')::int, 1);
  ELSIF new.task_key = 'abzug' THEN
    IF public.closure_penalties_due(new.family_id) <= 0 THEN RAISE EXCEPTION 'Kein Abzug fällig'; END IF;
    new.stars := -abs(coalesce((cfg -> 'closure_penalty' ->> 'stars')::int, 1));
  ELSIF new.task_key = 'wochenbonus' THEN
    IF NOT coalesce((cfg -> 'week_bonus' ->> 'active')::boolean, false) THEN RAISE EXCEPTION 'Wochenbonus ist ausgeschaltet'; END IF;
    IF extract(isodow from new.day) <> 7 THEN RAISE EXCEPTION 'Wochenbonus nur am Sonntag'; END IF;
    IF new.day > today THEN RAISE EXCEPTION 'Woche noch nicht vorbei'; END IF;
    missing := 0;
    FOR i IN 0..6 LOOP
      d := new.day - 6 + i;
      SELECT missing + count(*) INTO missing FROM unnest(public.expected_routines(d)) k
        WHERE NOT EXISTS (SELECT 1 FROM public.task_completions c WHERE c.family_id = new.family_id AND c.day = d AND c.task_key = k);
    END LOOP;
    IF missing > 0 THEN RAISE EXCEPTION 'Woche nicht vollständig (% offen)', missing; END IF;
    new.stars := coalesce((cfg -> 'week_bonus' ->> 'stars')::int, 1);
  ELSIF cfg -> 'tasks' ? new.task_key THEN
    t := cfg -> 'tasks' -> new.task_key;
    s := coalesce((t ->> 'stars')::int, 0);
    every := greatest(1, coalesce((t ->> 'every')::int, 1));
    since := greatest(reset_at, coalesce((t ->> 'from')::date::timestamp AT TIME ZONE 'Europe/Zurich', reset_at));
    IF new.task_key = 'haarewaschen' AND NOT coalesce(new.self_done, false) THEN s := 0; END IF;
    IF (t ->> 'from') IS NOT NULL AND new.day < (t ->> 'from')::date THEN s := 0; END IF;
    IF s > 0 AND every > 1 THEN
      PERFORM pg_advisory_xact_lock(hashtext(new.family_id::text || new.task_key));
      SELECT count(*) + 1 INTO n FROM public.task_completions
        WHERE family_id = new.family_id AND task_key = new.task_key AND created_at >= since;
      IF n % every <> 0 THEN s := 0; END IF;
    END IF;
    IF new.task_key = 'buch-lesen' AND s > 0 AND coalesce((cfg -> 'double_star' ->> 'active')::boolean, false)
       AND random() < coalesce((cfg -> 'double_star' ->> 'chance')::numeric, 0) THEN
      s := s * 2;
    END IF;
    -- Aktionen: Extra-Sterne pro Mal in einem Zeitraum
    FOR a IN SELECT value FROM jsonb_array_elements(coalesce(cfg -> 'actions', '[]'::jsonb)) LOOP
      IF a ->> 'task' = new.task_key AND new.day BETWEEN (a ->> 'from')::date AND (a ->> 'to')::date THEN
        s := s + coalesce((a ->> 'stars')::int, 0);
      END IF;
    END LOOP;
    new.stars := s;
  ELSE
    RAISE EXCEPTION 'Unbekannte Aufgabe';
  END IF;
  RETURN new;
END $$;

-- Alter Einzeltag-Bonus (9.11.2026) ist durch «Aktionen» ersetzt
create or replace function public.special_day_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  return new;
end $$;

create or replace function public.grant_hidden_bonuses()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.task_key = any(public.expected_routines(new.day)) and public.punctual_ok(new.family_id, new.day) then
    insert into public.task_completions(family_id, day, task_key, completed_by)
    values (new.family_id, new.day, 'puenktlich', new.completed_by) on conflict do nothing;
  end if;
  if new.task_key = 'hausaufgaben' and extract(isodow from new.day) = 1
     and (new.created_at at time zone 'Europe/Zurich')::date = new.day
     and coalesce((public.reward_cfg(new.family_id) -> 'homework_monday' ->> 'active')::boolean, false) then
    insert into public.task_completions(family_id, day, task_key, completed_by)
    values (new.family_id, new.day, 'hausaufgaben-bonus', new.completed_by) on conflict do nothing;
  end if;
  return null;
end $$;

create or replace function public.grant_water_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if public.water_punctual_ok(new.family_id, new.day) then
      insert into public.task_completions(family_id, day, task_key, completed_by)
      values (new.family_id, new.day, 'wasser-puenktlich', coalesce(new.answered_by, auth.uid())) on conflict do nothing;
    end if;
    return null;
  end if;
  if not public.water_punctual_ok(old.family_id, old.day) then
    delete from public.task_completions where family_id = old.family_id and day = old.day and task_key = 'wasser-puenktlich';
  end if;
  return null;
end $$;
create trigger trg_water_bonus after insert or delete on public.water_checks
  for each row execute function public.grant_water_bonus();

CREATE OR REPLACE FUNCTION public.undo_completion(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.task_completions; today date := (now() AT TIME ZONE 'Europe/Zurich')::date; target date; sun date; missing int; d date;
BEGIN
  SELECT * INTO r FROM public.task_completions WHERE id = _id;
  IF NOT FOUND OR NOT public.is_family_member(r.family_id) THEN RAISE EXCEPTION 'Nicht gefunden'; END IF;
  IF r.task_key IN ('wochenbonus','tagesabschluss','fruehaufsteher','hausaufgaben-bonus','abzug','morgenabschluss','abendabschluss','puenktlich','wasser-puenktlich') THEN
    RAISE EXCEPTION 'Kann nicht zurückgenommen werden';
  END IF;
  IF r.task_key IN ('hausaufgaben','hausaufgaben-einpacken') THEN
    IF r.day <> today - (extract(isodow from today)::int - 1) THEN RAISE EXCEPTION 'Nur für die laufende Woche'; END IF;
    IF r.task_key = 'hausaufgaben' AND EXISTS (SELECT 1 FROM public.task_completions WHERE family_id = r.family_id AND day = r.day AND task_key = 'hausaufgaben-einpacken') THEN
      RAISE EXCEPTION 'Zuerst «Hausaufgaben einpacken» zurücknehmen';
    END IF;
    target := today;
  ELSIF r.task_key = 'kleider-zusammenlegen' THEN
    IF (r.created_at AT TIME ZONE 'Europe/Zurich')::date <> today THEN RAISE EXCEPTION 'Nur heute zurücknehmbar'; END IF;
    target := today;
  ELSE
    IF r.day <> today THEN RAISE EXCEPTION 'Nur heute zurücknehmbar'; END IF;
    target := r.day;
  END IF;

  DELETE FROM public.task_completions WHERE id = _id;

  IF r.task_key = ANY(public.expected_routines(target)) OR r.task_key IN ('kleider-zusammenlegen','hausaufgaben','hausaufgaben-einpacken') THEN
    DELETE FROM public.task_completions WHERE family_id = r.family_id AND day = target AND task_key = 'tagesabschluss';
  END IF;

  sun := r.day + (7 - extract(isodow from r.day)::int);
  IF EXISTS (SELECT 1 FROM public.task_completions WHERE family_id = r.family_id AND day = sun AND task_key = 'wochenbonus') THEN
    missing := 0;
    FOR i IN 0..6 LOOP
      d := sun - 6 + i;
      SELECT missing + count(*) INTO missing FROM unnest(public.expected_routines(d)) k
        WHERE NOT EXISTS (SELECT 1 FROM public.task_completions c WHERE c.family_id = r.family_id AND c.day = d AND c.task_key = k);
    END LOOP;
    IF missing > 0 THEN
      DELETE FROM public.task_completions WHERE family_id = r.family_id AND day = sun AND task_key = 'wochenbonus';
    END IF;
  END IF;

  IF NOT public.punctual_ok(r.family_id, r.day) THEN
    DELETE FROM public.task_completions WHERE family_id = r.family_id AND day = r.day AND task_key = 'puenktlich';
  END IF;
  IF r.task_key = 'hausaufgaben' THEN
    DELETE FROM public.task_completions WHERE family_id = r.family_id AND day = r.day AND task_key = 'hausaufgaben-bonus';
  END IF;
END $$;

ALTER POLICY "fam delete" ON public.task_completions
  USING (public.is_family_member(family_id) AND task_key <> ALL (ARRAY['wochenbonus','tagesabschluss','fruehaufsteher','hausaufgaben-bonus','abzug','morgenabschluss','abendabschluss','puenktlich','wasser-puenktlich']));

-- Versteckte Belohnungen mit laufender Nummer (für «jede 5. → Kätzchen»)
create or replace function public.hidden_rewards(_family_id uuid, _since timestamptz)
returns table(id uuid, task_key text, stars int, created_at timestamptz, ordinal bigint, reveal_every int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_family_member(_family_id) then raise exception 'Kein Zugriff'; end if;
  return query
    select x.id, x.task_key, x.stars, x.created_at, x.ordinal,
           greatest(1, coalesce((public.reward_cfg(_family_id) ->> 'hidden_reveal_every')::int, 5))
    from (select c.id, c.task_key, c.stars, c.created_at, row_number() over (order by c.created_at, c.id) as ordinal
          from public.task_completions c
          where c.family_id = _family_id and c.task_key in ('puenktlich','wasser-puenktlich','hausaufgaben-bonus','fruehaufsteher')) x
    where x.created_at >= _since
    order by x.created_at;
end $$;

revoke execute on function public.reward_cfg(uuid), public.punctual_ok(uuid, date), public.water_punctual_ok(uuid, date),
  public.grant_water_bonus(), public.hidden_rewards(uuid, timestamptz) from anon, public;
grant execute on function public.reward_defaults(), public.hidden_rewards(uuid, timestamptz) to authenticated;
