-- MEDPATH Digital Library: per-chapter student test availability
-- Apply this migration to the dedicated Digital Library Supabase project.
-- Existing chapters default to disabled so students do not unexpectedly see unfinished tests.

alter table public.book_chapters
  add column if not exists test_enabled boolean not null default false;

comment on column public.book_chapters.test_enabled is
  'Controls whether students may access the end-of-chapter MCQ test. Admins enable this only after reviewing topic mapping and available questions.';
