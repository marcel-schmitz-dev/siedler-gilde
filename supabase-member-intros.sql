-- =========================================================
-- Gründer von Goldenau: Vorstellungsrunde (Mitglieder stellen sich vor, mit Links)
-- Im Supabase-Dashboard: SQL Editor -> New query -> einfügen -> Run
-- Voraussetzung: Tabelle public.profiles aus supabase-setup.sql existiert.
-- Pro Mitglied gibt es genau eine Vorstellung (user_id ist der Primärschlüssel).
-- =========================================================

-- Prüft die Links serverseitig (zusätzlich zur Prüfung im Browser):
--   Array mit höchstens 6 Einträgen, jeder Eintrag hat "title" (1 bis 40 Zeichen)
--   und "url" (nur https://, höchstens 300 Zeichen, keine Leerzeichen, < > oder ").
create or replace function public.intro_links_ok(p_links jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item  jsonb;
  v_title text;
  v_url   text;
begin
  if jsonb_typeof(p_links) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p_links) > 6 then
    return false;
  end if;

  for v_item in select value from jsonb_array_elements(p_links) loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      return false;
    end if;
    if jsonb_typeof(v_item -> 'title') is distinct from 'string'
       or jsonb_typeof(v_item -> 'url') is distinct from 'string' then
      return false;
    end if;

    v_title := v_item ->> 'title';
    v_url   := v_item ->> 'url';

    if char_length(btrim(v_title)) not between 1 and 40 then
      return false;
    end if;
    if char_length(v_url) > 300 then
      return false;
    end if;
    if v_url !~ '^https://[^[:space:]<>"]+$' then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

create table public.member_intros (
  -- Ersteller = eingeloggtes Mitglied; der Name kommt aus profiles.username
  user_id        uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  -- kurze Überschrift / Motto, darf leer sein
  headline       text not null default '' check (char_length(headline) <= 80),
  about          text not null check (char_length(btrim(about)) between 10 and 1500),
  -- Jahr, seit dem das Mitglied Die Siedler Online spielt (optional)
  playing_since  smallint check (playing_since between 2010 and 2100),
  -- Hobbys, mit Komma getrennt (der Browser teilt sie in höchstens 5 Schilder auf)
  hobbies        text not null default '' check (char_length(hobbies) <= 120),
  -- [{ "title": "Mein Modellbau-Blog", "url": "https://..." }, ...]
  links          jsonb not null default '[]'::jsonb check (public.intro_links_ok(links)),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create or replace function public.member_intros_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger member_intros_touch
  before update on public.member_intros
  for each row execute function public.member_intros_touch();

alter table public.member_intros enable row level security;

-- Alle eingeloggten Mitglieder dürfen alle Vorstellungen sehen
create policy "Vorstellungen lesen (eingeloggt)"
  on public.member_intros for select
  to authenticated
  using (true);

-- Anlegen, ändern und löschen nur die eigene
create policy "Eigene Vorstellung anlegen"
  on public.member_intros for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Eigene Vorstellung ändern"
  on public.member_intros for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Eigene Vorstellung löschen"
  on public.member_intros for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- =========================================================
-- Testabfragen (einzeln ausführen, jede zeigt ihr Ergebnis)
-- =========================================================

-- Soll true liefern:
--   select public.intro_links_ok('[]'::jsonb);
--   select public.intro_links_ok('[{"title":"Modellbau-Blog","url":"https://example.com/modellbau"}]'::jsonb);
-- Soll jeweils false liefern (http, Leerzeichen, fehlender Titel, kein Array):
--   select public.intro_links_ok('[{"title":"Blog","url":"http://example.com"}]'::jsonb);
--   select public.intro_links_ok('[{"title":"Blog","url":"https://exa mple.com"}]'::jsonb);
--   select public.intro_links_ok('[{"title":"","url":"https://example.com"}]'::jsonb);
--   select public.intro_links_ok('{"title":"Blog"}'::jsonb);
-- Mehr als 6 Links, soll false liefern:
--   select public.intro_links_ok((select jsonb_agg(jsonb_build_object('title','L'||g,'url','https://example.com/'||g)) from generate_series(1,7) g));

-- Prüfen, ob Tabelle und Regeln angelegt sind (soll 4 Zeilen liefern):
--   select policyname, cmd from pg_policies where tablename = 'member_intros';

-- Aufräumen, falls du neu anfangen willst:
--   drop table public.member_intros;
--   drop function public.member_intros_touch();
--   drop function public.intro_links_ok(jsonb);
