# MEDPATH Daily Quiz — standalone module

This folder is intentionally isolated from the live student website. The module is developed on the `feature/daily-quiz-standalone` branch and is not linked from the main navigation.

## Current prototype
- Reads the existing 19 subject question files and shared question loader without modifying them.
- Rotates through the agreed 19-subject sequence, beginning with Anatomy on 4 December 2026.
- Selects four-option MCQs with a valid `correctIndex`.
- Requires admin approval before quiz text can be copied.
- Provides answer and explanation text after approval.
- Quiz time target: 08:00 IST; explanation target: 18:00 IST.
- WhatsApp Channel Quiz creation and publishing remain manual.

## Important prototype limitations
- This is a browser-side preparation/review prototype, not a server scheduler.
- Approval and used-question history are stored in the current browser's local storage only. They are not shared across admins/devices and can be lost if browser data is cleared.
- The official WhatsApp Business API does not provide a supported endpoint for publishing native Channel Quiz posts.
- Do not treat this prototype as production-ready until shared history/storage, admin authentication, robust question validation, schedule/time-zone handling, and cross-device testing are implemented.

## Run
Open `index.html` from the deployed site at `/daily-quiz/`, or serve the repository root with a local web server and open `/daily-quiz/`. It loads the existing `../questions/*.js` files and `../question-loader.js` read-only.

## Protected boundary
No existing live-site HTML, CSS, JavaScript, question files, PWA files, service worker, or navigation is changed by this module.

## WhatsApp distribution — Option B

The initial daily NEET PG-style quiz is intended for these three channels:
- MEDPATH STUDY HUB: https://whatsapp.com/channel/0029VbDwRk62UPB8pqPKOU2
- NEET PG Study Hub: https://whatsapp.com/channel/0029Vb96FuM42DciWZPUGV35
- INI-CET PG Study Hub: https://whatsapp.com/channel/0029Vb9jfRvD38CXt4Bo3k36

The five MBBS year-wise/internship channels are reserved for separate syllabus-appropriate quiz streams and are excluded from this initial distribution. WhatsApp publishing remains manual after admin review; adding channel links does not connect the module to WhatsApp or grant channel-management access.
