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

-- Rückmeldung 01 · „Problem melden“ und automatische Fehlerberichte.
-- Spieler (anon) dürfen nur einfügen, nichts lesen oder ändern. Der angemeldete Admin darf lesen, löschen
-- und ausschließlich die Spalte "erledigt" umschalten.
create table if not exists public.meldungen (
  id          uuid primary key default gen_random_uuid(),   -- vom Spiel vergeben: nach einem Funkloch kommt nichts doppelt an
  erstellt    timestamptz not null default now(),
  zeit        timestamptz,                                  -- Uhrzeit auf dem Gerät (bei später gesendeten Meldungen früher)
  art         text not null check (art in ('meldung', 'auto')),
  kategorie   text not null check (kategorie in ('Fehler', 'Grafik', 'Steuerung', 'Idee')),
  text        text not null check (char_length(text) between 1 and 600),
  stelle      text check (char_length(stelle) <= 1000),
  schluessel  text check (char_length(schluessel) <= 400),  -- gleiche Fehler haben den gleichen Schlüssel
  anzahl      integer not null default 1 check (anzahl between 1 and 9999),
  name        text not null default 'Spieler' check (char_length(name) <= 16),
  version     text check (char_length(version) <= 60),
  geraet      text check (char_length(geraet) <= 80),
  bildschirm  text check (char_length(bildschirm) <= 60),
  fps         numeric(6,1),
  modus       text not null default 'solo' check (modus in ('solo', 'mp')),
  rolle       text check (rolle in ('host', 'gast')),
  position    text check (char_length(position) <= 80),
  warnungen   jsonb not null default '[]'::jsonb check (jsonb_typeof(warnungen) = 'array' and jsonb_array_length(warnungen) <= 20 and octet_length(warnungen::text) <= 16000),
  erledigt    boolean not null default false
);
create index if not exists meldungen_erstellt on public.meldungen (erstellt desc);

alter table public.meldungen enable row level security;
alter table public.meldungen force row level security;
revoke all on public.meldungen from anon, authenticated;
grant insert (id, zeit, art, kategorie, text, stelle, schluessel, anzahl, name, version, geraet, bildschirm, fps, modus, rolle, position, warnungen) on public.meldungen to anon;
grant select, delete on public.meldungen to authenticated;
grant update (erledigt) on public.meldungen to authenticated;

drop policy if exists "spieler meldet" on public.meldungen;
create policy "spieler meldet" on public.meldungen for insert to anon with check (erledigt = false);
drop policy if exists "admin liest meldungen" on public.meldungen;
create policy "admin liest meldungen" on public.meldungen for select to authenticated using (true);
drop policy if exists "admin löscht meldungen" on public.meldungen;
create policy "admin löscht meldungen" on public.meldungen for delete to authenticated using (true);
drop policy if exists "admin erledigt meldungen" on public.meldungen;
create policy "admin erledigt meldungen" on public.meldungen for update to authenticated using (true) with check (true);

-- Schutz vor Überflutung: höchstens 300 Meldungen pro Stunde insgesamt (das Spiel puffert und versucht es später erneut).
create or replace function public.meldung_bremse() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from meldungen where erstellt > now() - interval '1 hour') >= 300 then
    raise sqlstate 'PT429' using message = 'Zu viele Meldungen';
  end if;
  return new;
end $$;
revoke all on function public.meldung_bremse() from public, anon, authenticated;
drop trigger if exists meldung_bremse on public.meldungen;
create trigger meldung_bremse before insert on public.meldungen for each row execute function public.meldung_bremse();
