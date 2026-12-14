# MEDPATH Digital Library reader and chapter-test update

## Included changes
- Refines the reading workspace so the PDF remains the primary study area, with clearer spacing and responsive desktop/tablet/mobile layouts.
- Adds an administrator-controlled test setting to every indexed chapter.
- New chapters default to test-disabled.
- Admins can enable/disable a chapter test from the chapter list or while editing a chapter.
- Students only see the chapter test when enabled, and can start it after reaching the end of the chapter.
- Existing reading progress and historical test attempts are retained when a test is disabled.
- The database insert policy also checks the chapter's test_enabled flag.

## Required Supabase migration
After merging this update, open the SQL Editor in the dedicated MEDPATH Digital Library Supabase project and run the complete contents of:

`supabase/migrations/202612140001_library_chapter_test_toggle.sql`

This adds `book_chapters.test_enabled` with a safe default of `false` and updates the student test-attempt insert policy. Existing chapter tests will therefore remain disabled until an administrator reviews and enables them.

Do not run this migration in the Daily Quiz Supabase project. It belongs to the dedicated Digital Library Supabase project.

## Manual verification checklist
1. Sign in to the Digital Library as an administrator.
2. Open Library Admin and manage chapters for a shared book.
3. Confirm each chapter shows Test: Disabled by default.
4. Enable a chapter test and confirm the status changes to Enabled after refresh.
5. Open that book as a student. Confirm the test is not available before chapter completion.
6. Navigate to the chapter's final page and confirm the test becomes available.
7. Disable the test again as admin; refresh the student reader and confirm the test is hidden.
8. Confirm old reading progress and saved test results remain visible.
9. Repeat on a narrow mobile screen to check reader layout and scrolling.

The feature branch does not change the main question bank, exam flows, or Daily Quiz module.
