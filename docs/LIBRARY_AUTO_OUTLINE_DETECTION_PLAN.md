# MEDPATH Library — Automatic Chapter / Topic Detection

Status: design and schema-safety review on feature/smart-reader-phase1.
Production: unchanged. No database writes or migrations are performed by this document.

## Existing implementation discovered

- Library Admin currently manages chapter rows manually in `book_chapters`.
- The current chapter workflow reads and writes: `book_id`, `title`, `start_page`, `end_page`, `subject`, `topic`, and `sort_order`.
- The Reader already uses PDF.js and can read embedded PDF outlines/bookmarks.
- The current table shape exposed by the application does not include a dedicated nested topic/subtopic structure or an approval-status field.
- Chapter progress and test attempts refer to chapter IDs. Deleting/replacing existing chapter rows can therefore affect student history.

## Safe first implementation

1. Read the selected shared PDF from the existing Supabase Storage bucket using a short-lived signed URL.
2. Prefer the PDF's embedded outline / table of contents. If absent, inspect selectable page text for likely headings using conservative typography and text-length heuristics.
3. Keep all detected entries as an in-browser draft. Never write a detected row automatically.
4. Show source type (PDF bookmark vs. heuristic heading), proposed title, start/end page, and editable MEDPATH subject/topic fields.
5. Require Super Admin to inspect the entire proposal and explicitly select entries to save.
6. Validate page ranges and required subject/topic mapping before saving.
7. Check for matching existing title + start-page entries to avoid accidental duplicates.
8. Insert only newly selected rows into the existing `book_chapters` table. Never delete, overwrite, or reorder existing chapter rows as part of detection.
9. If the PDF is scanned/image-only or no reliable headings are found, explain that OCR/manual entry is required; do not fabricate a contents list.

## Topic and subtopic limitation

The current application schema stores one chapter title and one MEDPATH subject/topic mapping per chapter. It does not expose a safe, verified way to persist an arbitrary nested topic/subtopic tree or an approval workflow state.

Therefore:
- First release should detect and review chapter headings, then map each chapter to an existing MEDPATH subject and exact topic.
- Subtopic extraction should initially be shown as non-persistent suggestions only, or deferred.
- Persistent nested topic/subtopic mapping requires a separate schema audit, backward-compatible migration, and rollback plan. It must not be improvised by concatenating multiple topics into the existing `topic` field.

## Acceptance tests before preview approval

- Test a PDF with a valid embedded outline.
- Test a PDF with no outline but clear heading typography.
- Test a scanned/image-only PDF.
- Test duplicate detection against existing chapters.
- Confirm unselected suggestions are not saved.
- Confirm existing chapter rows, student progress and test history remain unchanged.
- Confirm non-admin users cannot invoke the scan or save workflow.
- Confirm no paid AI/OCR provider, new Storage bucket, or production migration is used.

## Out of scope

- AI-generated topic/subtopic classification.
- OCR for image-only PDFs.
- AI question generation or changes to the main question bank.
- Any changes to NEET PG / INI-CET exam flows, PWA/APK, or existing question files.
