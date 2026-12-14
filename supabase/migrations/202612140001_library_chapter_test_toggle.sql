-- MEDPATH Digital Library: per-chapter student test availability
-- Apply this migration to the dedicated Digital Library Supabase project.
-- Existing chapters default to disabled so students do not unexpectedly see unfinished tests.

alter table public.book_chapters
  add column if not exists test_enabled boolean not null default false;

comment on column public.book_chapters.test_enabled is
  'Controls whether students may access the end-of-chapter MCQ test. Admins enable this only after reviewing topic mapping and available questions.';

-- Enforce the switch at the database boundary as well as in the reader UI.
-- Previously recorded attempts remain available to students even if the test is later disabled.
drop policy if exists "students insert own chapter tests" on public.chapter_test_attempts;
create policy "students insert own enabled chapter tests" on public.chapter_test_attempts
for insert to authenticated with check (
  user_id = (select auth.uid()) and public.is_medpath_active_user()
  and exists (
    select 1 from public.book_chapters c
    join public.books b on b.id = c.book_id
    where c.id = chapter_id and b.is_published and c.test_enabled
  )
);
