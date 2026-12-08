# MEDPATH Daily Quiz — standalone module

This folder is an independent MEDPATH module. It is developed on `feature/daily-quiz-standalone` and is not linked from the live student website.

## Module boundary
- Reads the existing 19 subject question files and shared `../question-loader.js` as read-only inputs.
- Never modifies the Main Website, Digital Library, question files, PWA, exam flows, service worker, or main navigation.
- The agreed final folder layout and permanent history design are documented in [docs/architecture-and-history.md](docs/architecture-and-history.md).

## Agreed folder structure
- `index.html` — current Daily Quiz admin entry / Publishing Desk prototype.
- `assets/css/`, `assets/js/`, `assets/images/` — isolated module assets and future refactored code.
- `data/subject-rotation.json` — approved 19-subject sequence.
- `data/channels.json` — approved initial WhatsApp destinations.
- `data/schemas/` — permanent publication-record schema.
- `history/README.md` — permanent storage contract; live records are not committed to GitHub.
- `docs/` — architecture and implementation notes.

## Current prototype behavior
- Rotates through the agreed 19-subject sequence, beginning with Anatomy on 4 December 2026.
- Reads existing question bank files without editing them.
- Selects eligible four-option MCQs with a valid integer `correctIndex`.
- Requires admin approval before quiz text can be copied.
- Shows question images from the source `image` field and explanation images from `explanationImage`; multiple paths separated by `|` are supported. Image previews and open/download links are shown in the review and publishing workflow.
- Provides separate copy controls for the question, each option, correct answer, and explanation; question and explanation images have separate open/download controls.
- Includes an Admin Publication Register with question/date/status search, snapshot detail view, image references, per-channel morning/evening status, audit entries, and Excel-compatible CSV export.
- A question ID is excluded from future selection only after at least one channel's morning publication is confirmed; approval alone does not mark it as used.
- Target schedule: 08:00 IST quiz; 18:00 IST answer/explanation.
- WhatsApp Channel Quiz creation and publishing remain manual.

## Permanent history — core requirement
The permanent register must be held in authenticated central storage, not just browser localStorage or a static JSON file in GitHub. It must preserve the question snapshot and publication details, prevent reuse of a question ID after confirmed publication, and independently track morning quiz and evening explanation for each of the three channels. Records must not be routinely deleted; corrections are retained in an append-only audit trail. See the [history record schema](data/schemas/publication-record.schema.json) and [design document](docs/architecture-and-history.md).

## Current prototype limitations
- Current approval snapshots, publication register, audit entries and channel tracker are stored in browser localStorage only. This is temporary, device-specific test state, not a permanent shared register; it can be lost if browser data is cleared and does not synchronize across devices.
- The prototype now follows publication-based no-repeat behavior locally: approval creates a snapshot, while at least one confirmed morning publication adds the ID to the local no-repeat set. Production must enforce this rule server-side.
- There is no shared database/API, production admin authentication, server scheduler, or cross-device synchronization yet.
- The official WhatsApp Business API does not provide a supported endpoint for publishing native Channel Quiz posts. Do not request WhatsApp password, OTP or login QR; do not use unofficial automation.

## Run
Open `index.html` from a suitable web server. It loads the existing subject files from the MEDPATH project root and `question-loader.js`.

## WhatsApp distribution — Option B
The initial daily NEET PG-style quiz is intended for these three channels only:
1. MEDPATH STUDY HUB — https://whatsapp.com/channel/0029VbDwRk62UPB8pqPKOU2
2. NEET PG Study Hub — https://whatsapp.com/channel/0029Vb96FuM42DciWZPUGV35
3. INI-CET PG Study Hub — https://whatsapp.com/channel/0029Vb9jfRvD38CXt4Bo3k36

The five MBBS year-wise/internship channels are reserved for separate syllabus-appropriate quiz streams and are excluded from this initial distribution.

## Release protection
- Continue development and integration on `feature/daily-quiz-standalone`.
- Test with the real question files from the main branch through read-only loading.
- Do not merge into `main`, add a live navigation link, or change GitHub Pages deployment settings until a separately reviewed live-release approval is given.


## Central database implementation scaffold
- Added `backend/supabase-setup.sql`: PostgreSQL tables, admin allow-list, row-level security, append-only audit table, per-channel statuses, and a server-side publication confirmation RPC with a unique no-repeat guard.
- Added `assets/js/history-store.supabase.js`: Supabase JS v2 adapter for admin sign-in, history retrieval, approved snapshot storage, per-channel status updates, and published-question checks.
- Added `assets/js/supabase-config.example.js` and `.gitignore` for the local project configuration.
- Setup instructions: [Central storage setup](docs/central-storage-setup.md).

**Not yet live-connected:** the Supabase project, admin account and project URL/public key must be supplied/configured by the owner. Until then, the current HTML continues to use browser-local prototype storage. Do not treat the register as permanent or shared until the frontend is connected and verified against the live database.
