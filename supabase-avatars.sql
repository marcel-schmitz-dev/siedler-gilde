-- =========================================================
-- Gründer von Goldenau: Avatare (Siedler-Bild wählen oder eigenes Bild hochladen) und Online-Status
-- Im Supabase-Dashboard: SQL Editor -> New query -> einfügen -> Run
-- Voraussetzung: Tabelle public.profiles aus supabase-setup.sql existiert.
-- =========================================================

-- 1) Zwei neue Spalten im Profil
--    avatar: null = Initialen, 'game:a01' bis 'game:a99' = Siedler-Avatar, 'upload' = eigenes Bild im Bucket "avatars"
--    show_online: ob das Mitglied anderen als online angezeigt wird
alter table public.profiles
  add column avatar text
    check (avatar is null or avatar ~ '^(game:a[0-9]{2}|upload)$');

alter table public.profiles
  add column show_online boolean not null default true;

-- 2) Privater Bucket für eigene Bilder (höchstens 300 KB pro Datei, der Browser verkleinert vorher auf 256 x 256)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 307200, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lesen dürfen alle eingeloggten Mitglieder (die Bilder werden über befristete Links ausgeliefert)
create policy "Avatare lesen (eingeloggt)"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars');

-- Schreiben und löschen nur im eigenen Ordner (<user-id>/avatar.webp)
create policy "Avatar hochladen"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Avatar ersetzen"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Avatar löschen"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- =========================================================
-- Testabfragen (einzeln ausführen)
-- =========================================================

-- Spalten vorhanden? (soll 2 Zeilen liefern)
--   select column_name, data_type from information_schema.columns
--   where table_schema = 'public' and table_name = 'profiles' and column_name in ('avatar', 'show_online');

-- Bucket privat und mit Limit? (soll public = false und 307200 zeigen)
--   select id, public, file_size_limit from storage.buckets where id = 'avatars';

-- Vier Regeln für den Bucket? (soll 4 Zeilen liefern)
--   select policyname, cmd from pg_policies
--   where schemaname = 'storage' and tablename = 'objects' and policyname like 'Avatar%';

-- Die Prüfregel für die Spalte avatar lehnt Unsinn ab (soll einen Fehler wegen check constraint melden):
--   update public.profiles set avatar = 'http://evil.example' where id = auth.uid();

-- Aufräumen, falls du neu anfangen willst:
--   alter table public.profiles drop column avatar;
--   alter table public.profiles drop column show_online;
--   drop policy "Avatare lesen (eingeloggt)" on storage.objects;
--   drop policy "Avatar hochladen" on storage.objects;
--   drop policy "Avatar ersetzen" on storage.objects;
--   drop policy "Avatar löschen" on storage.objects;
