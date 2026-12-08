# MEDPATH Daily Quiz — architecture and permanent history design

## 1. Module boundary

Daily Quiz is an independent module under `/daily-quiz/`. It reads the existing MEDPATH question bank and shared loader as read-only inputs:

- `../questions/*.js`
- `../question-loader.js`

It must never write to, rename, regenerate, or delete the main question files. It must not change the Main Website, Digital Library, PWA, service worker, exam flows, or main navigation as part of Daily Quiz development.

## 2. Final folder structure

```text
daily-quiz/
├── index.html                    # Daily Quiz admin entry / Publishing Desk
├── README.md
├── assets/
│   ├── css/                      # Module-only styles
│   ├── js/
│   │   ├── app.js                # Page orchestration
│   │   ├── question-bank-reader.js# Read-only question-bank adapter
│   │   ├── subject-rotation.js   # 19-subject date rotation
│   │   ├── history-store.js      # History API adapter; no direct DB secrets
│   │   └── publishing-desk.js   # Copy tools and manual channel tracking
│   └── images/                   # Daily Quiz-only artwork
├── data/
│   ├── subject-rotation.json     # Approved 19-subject sequence and start date
│   ├── channels.json             # Approved initial destinations (Option B)
│   └── schemas/
│       └── publication-record.schema.json
├── history/
│   └── README.md                 # Storage contract; live records are not committed here
└── docs/
    └── architecture-and-history.md
```

The current prototype remains in `index.html`; the JavaScript/CSS files above are the agreed separation target for the next refactoring. Empty asset folders are retained with `.gitkeep` files. The live history data itself must not be stored in a static JSON file committed to GitHub.

## 3. Question selection and duplicate prevention

- Read the existing question bank and validate that a candidate is a four-option MCQ with a valid answer index.
- Follow the agreed 19-subject rotation beginning with Anatomy on 2026-12-04.
- Before proposing a question, check the permanent history store by the stable question ID.
- A question whose ID already has a confirmed publication record is excluded from future selection, across all future cycles.
- Rejected or merely drafted questions are not treated as published and may be reconsidered according to admin choice.
- Approval alone does not mean publication. The question becomes permanently used only after at least one channel publication is manually confirmed. The record preserves the status of each of the three channels independently.
- If an approved quiz is not published anywhere, it remains approved/pending and does not enter the permanently-published exclusion set.

## 4. Permanent publication record

The canonical record is one record per daily quiz/question, keyed by a generated immutable `publication_id`. Store a snapshot of the question content as it appeared on publication day, so later edits to the source question do not rewrite history.

Required fields:

- Identity: `publication_id`, `quiz_date`, `question_id`.
- Classification: `subject`, `topic`.
- Snapshot: `question_text`, `options`, `correct_option_index`, `explanation`, `references`.
- Review: `approval_status`, `approved_by`, `approved_at`, `rejection_reason`.
- Per-channel publication: three destination records, each with `channel_id`, `morning_quiz_status`, `morning_published_at`, `evening_explanation_status`, `evening_published_at`, `confirmed_by`, and optional notes.
- Audit: `created_at`, `updated_at`, and append-only audit events for status changes/corrections.

Publication statuses: `not_published`, `pending`, `published`, `failed`, `not_applicable`. Review statuses: `draft`, `approved`, `rejected`.

A record is considered previously published if any approved destination has a confirmed morning quiz publication. The evening explanation is tracked separately and can remain pending after the morning quiz is published.

## 5. Permanent storage and access

GitHub Pages is static hosting; browser localStorage is device-specific and can be cleared. Neither is a reliable permanent shared register.

Production history therefore requires a central persistent database/API with:
- authenticated admin access and role checks;
- unique constraint on `question_id` for confirmed publications (or an equivalent server-side duplicate guard);
- append-only audit events and no normal delete operation;
- backups/export and restore procedure;
- server-side validation and timestamps;
- no database service-role key or private credential in browser JavaScript.

The frontend talks to a small history-store adapter. The database provider can be selected and configured separately; do not ship a fake "permanent" localStorage implementation as if it were shared storage.

## 6. WhatsApp workflow

Initial Option B destinations only:
1. MEDPATH STUDY HUB
2. NEET PG Study Hub
3. INI-CET PG Study Hub

The five MBBS year/internship channels remain reserved for future separate quiz streams. Admin manually creates and sends the native WhatsApp Channel Quiz at 08:00 IST and manually posts the answer/explanation at 18:00 IST. Copy buttons prepare text; they do not publish. Checkboxes are confirmations only and must update the persistent history service in production.

## 7. Release and testing policy

- Develop on `feature/daily-quiz-standalone`.
- Test with real question files from the main branch through read-only loading.
- Keep the module unlinked from the live main-site navigation until explicitly approved.
- Do not merge the feature into `main` or change GitHub Pages deployment settings until the owner explicitly approves a live-site release after review.
- Test rotation, question validation, no-repeat enforcement, approval/rejection, partial channel publication, evening follow-up, history search/filter/export, multi-device consistency, authentication, backups, and recovery before production use.

## 8. Current prototype limitation

The existing browser prototype stores approvals/used IDs and channel tracker state in localStorage. This is temporary test state only, not the permanent register defined above. In the next implementation, selection must consult the central history store and publication confirmation—not approval alone—must create the permanent published status.
