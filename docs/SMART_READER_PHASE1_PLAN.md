# MEDPATH Smart PDF Reader — Phase 1 Implementation Plan

Status: development preparation on `feature/smart-reader-phase1`
Production status: unchanged; this document does not enable any paid provider or change Supabase data.

## 1. Required student reading modes

1. **English reading** — preserve the original English medical text and narrate in English.
2. **Gujarati explanation** — explain the meaning in clear Gujarati while retaining important English medical terms (for example, anatomical names, drug names, abbreviations and standard clinical terminology).
3. **Full Gujarati translation** — translate the source passage into Gujarati, with a separate Gujarati narration.

Original PDF content must remain available. Gujarati explanation/translation must be visually labelled as generated learning assistance and must never overwrite or be presented as the source author's original text.

## 2. Reader controls and learning continuity

- Play, pause, resume, stop and repeat current sentence/paragraph.
- Playback speed from 0.75x to 2x.
- Highlight the currently narrated sentence; word-level highlighting only where the selected speech provider returns reliable word timing.
- Page/chapter navigation while preserving the PDF canvas, diagrams, tables and labels.
- Bookmarks and last-reading-position resume, saved per signed-in student and book.
- Keep existing chapter progress and chapter test behaviour intact.
- Scanned/image-only PDF pages require OCR before text narration; do not claim that PDF.js text extraction can read image-only pages.

## 3. Translation and medical terminology safeguards

- Extract selectable PDF text in bounded sections; do not send an entire book in one request.
- Retain page and paragraph references so generated explanations can be traced to the source.
- Use a protected medical glossary and preserve standard English terms where translating them could create ambiguity.
- Clearly distinguish source text, Gujarati explanation and Gujarati translation.
- Show an explicit note that AI-generated explanations/translations may contain errors and should be checked against the source/authoritative references.
- Do not create or change clinical recommendations or dosages during translation.
- Add admin-configurable usage limits and request-size limits before enabling any paid AI feature.

## 4. Speech provider assessment (December 2026)

### Browser speech synthesis
- No provider account or API key required.
- No direct per-character vendor charge.
- Voice availability and quality depend on the student's device/browser and installed voices.
- Keep as the default free fallback for English and Gujarati where a suitable device voice exists.
- It cannot provide consistent voice quality across devices and does not translate text.

### Google Cloud Text-to-Speech
- Official voice list includes Gujarati (India, `gu-IN`) and English (India, `en-IN`) voices, including Chirp 3 HD voices.
- Published Chirp 3 HD pricing: first 1 million characters per month free, then US$30 per million characters. Standard/WaveNet tiers have lower rates but different voice quality.
- Billing must be enabled; usage above the free allowance can be charged automatically. Apply strict quota/budget alerts and server-side usage limits before enabling.
- This service synthesizes audio; it does not itself produce Gujarati explanations or translations.

### Azure AI Speech
- Official language support includes Gujarati (India, `gu-IN`) and English (India, `en-IN`) voices.
- Free tier lists 0.5 million neural TTS characters per month.
- Paid prices vary by region/offer and must be confirmed in the Azure pricing calculator before use.
- This service synthesizes audio; it does not itself produce Gujarati explanations or translations.

### Translation / explanation service
- Translation is a separate capability from TTS.
- Google Cloud Translation's published standard NMT allowance is 500,000 characters per month free, then US$20 per million characters. General translation is not sufficient by itself for nuanced medical teaching explanations.
- Gujarati explanation should use a medical-capable language model with strict prompts, bounded context, terminology preservation and server-side review safeguards. No model/provider is selected or enabled in this phase until cost, Gujarati quality and medical accuracy are evaluated.

## 5. Recommended staged implementation

1. Preserve current browser-based English narration as the fallback.
2. Add reader-mode and language controls with clear source/generated-content separation.
3. Add bookmark and resume persistence using Supabase database records; do not move or rewrite existing PDFs.
4. Add sentence-level highlighting for browser narration where event timing is reliable.
5. Build a server-side provider adapter (Supabase Edge Function) only after the owner approves a provider. Keep every secret key in Supabase Edge Function secrets; never place it in GitHub/browser code or chat.
6. Evaluate Gujarati explanation and translation against a small admin-selected medical sample before exposing it to students.
7. Add usage metering, per-user quotas, admin kill switch and budget alerts before any paid provider can be called.
8. Keep generated audio uncached by default to avoid unexpectedly consuming the project's 1 GB Supabase Storage allowance. Consider caching only after measuring real usage and getting approval.

## 6. Existing functionality and storage safety

- Keep Supabase Storage as the only active PDF storage system.
- `enableB2Storage` remains false. Do not route new uploads to B2.
- Do not delete B2-related source code, migrations, metadata columns, buckets, secrets or objects as part of this reader phase; first verify that no active records depend on them.
- Existing Supabase buckets, PDFs, book metadata, user records, chapter mappings and progress must remain untouched.
- Do not apply database migrations or deploy Edge Functions without explicit approval and a tested rollback plan.
- Do not change NEET PG, INI-CET, exam tags, question-bank files, admin import workflows or Android/PWA configuration.

## 7. Acceptance checks before production

- Existing library login, catalogue, private PDF access, central book access and downloads still work.
- PDF pages, figures, tables and labels remain visible.
- English reading works with browser voice fallback.
- Gujarati modes are not shown as fully available until translation quality and narration have been tested.
- Bookmark and resume persist correctly for the same student across sessions and devices.
- Sentence highlighting stays synchronized; if timing is unavailable, fall back to paragraph-level highlighting rather than misleading word tracking.
- No secret key appears in committed files or browser assets.
- No new paid API can run without a server-side quota and a clear admin enable/disable control.
- NEET PG and INI-CET exam workflows remain unchanged.

## 8. Official references checked

- Google Cloud TTS voices: https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types
- Google Cloud TTS pricing: https://cloud.google.com/text-to-speech/pricing
- Azure Speech language support: https://learn.microsoft.com/en-us/azure/ai-services/Speech-Service/language-support
- Azure Speech pricing: https://azure.microsoft.com/en-in/pricing/details/speech/
- Google Cloud Translation pricing: https://cloud.google.com/translate/pricing
