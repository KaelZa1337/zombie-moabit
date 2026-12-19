-- Zombie Moabit · Spieler-Statistik (Supabase nur als Statistik-Speicher, kein Gameserver)
-- Einmal komplett im Supabase SQL Editor ausführen. Mehrfaches Ausführen schadet nicht.
-- Danach: Authentication → Users → "Add user" (E-Mail/Passwort) für den Admin anlegen und
-- unter Authentication → Sign In / Providers "Allow new users to sign up" AUSSCHALTEN,
-- damit niemand sonst ein Konto (= Leserecht) bekommt.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.spieler (
  geraet_id      uuid primary key,
  schluessel     text not null,                 -- sha256 des geheimen Geräteschlüssels (nur der Spieler kennt den Klartext)
  name           text not null default 'Spieler',
  zuerst_gesehen timestamptz not null default now(),
  zuletzt_gesehen timestamptz not null default now(),
  sitzungen      integer not null default 0,
  spielzeit_s    bigint not null default 0,     -- Gesamtspielzeit in Sekunden (nur sichtbare Spielzeit)
  sitzung_seit   timestamptz,
  modus          text not null default 'solo',  -- 'solo' oder 'mp'
  raum           text,
  schwierigkeit  text not null default 'normal'
);

alter table public.spieler enable row level security;
alter table public.spieler force row level security;

-- Direkter Tabellenzugriff: anon gar nicht, angemeldeter Admin nur lesen.
revoke all on public.spieler from anon, authenticated;
grant select on public.spieler to authenticated;

drop policy if exists "admin liest" on public.spieler;
create policy "admin liest" on public.spieler for select to authenticated using (true);

-- Spieler schreiben nur über diese Funktionen. Ein Eintrag lässt sich nur mit dem passenden
-- Geräteschlüssel ändern oder löschen: Jeder kann nur seinen eigenen Eintrag anlegen/ändern.
drop function if exists public.stat_ping(uuid, text, text, text, text, boolean, integer);
create or replace function public.stat_ping(
  p_geraet uuid, p_schluessel text, p_name text, p_modus text, p_raum text,
  p_neu boolean, p_sekunden integer, p_schwierigkeit text default 'normal')
returns void language plpgsql security definer set search_path = public, extensions as $$
declare h text := encode(digest(coalesce(p_schluessel, ''), 'sha256'), 'hex');
        n text := left(coalesce(nullif(trim(p_name), ''), 'Spieler'), 16);
        m text := case when p_modus = 'mp' then 'mp' else 'solo' end;
        r text := left(nullif(p_raum, ''), 12);
        s integer := greatest(0, least(coalesce(p_sekunden, 0), 120));
        d text := case when p_schwierigkeit in ('leicht', 'normal', 'schwer') then p_schwierigkeit else 'normal' end;
begin
  if p_geraet is null or length(coalesce(p_schluessel, '')) < 16 then return; end if;
  insert into spieler as t (geraet_id, schluessel, name, sitzungen, spielzeit_s, sitzung_seit, modus, raum, schwierigkeit)
  values (p_geraet, h, n, case when p_neu then 1 else 0 end, s, now(), m, r, d)
  on conflict (geraet_id) do update set
    name = excluded.name, modus = excluded.modus, raum = excluded.raum, schwierigkeit = excluded.schwierigkeit,
    zuletzt_gesehen = now(),
    sitzungen = t.sitzungen + case when p_neu then 1 else 0 end,
    spielzeit_s = t.spielzeit_s + s,
    sitzung_seit = case when p_neu or t.sitzung_seit is null then now() else t.sitzung_seit end
  where t.schluessel = h;
end $$;

create or replace function public.stat_forget(p_geraet uuid, p_schluessel text)
returns void language sql security definer set search_path = public, extensions as $$
  delete from spieler where geraet_id = p_geraet
    and schluessel = encode(digest(coalesce(p_schluessel, ''), 'sha256'), 'hex');
$$;

revoke all on function public.stat_ping(uuid, text, text, text, text, boolean, integer, text) from public;
revoke all on function public.stat_forget(uuid, text) from public;
grant execute on function public.stat_ping(uuid, text, text, text, text, boolean, integer, text) to anon, authenticated;
grant execute on function public.stat_forget(uuid, text) to anon, authenticated;

