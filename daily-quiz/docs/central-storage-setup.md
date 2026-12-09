# MEDPATH Daily Quiz — central Publication Register setup

## Why Supabase
The Admin page remains a single HTML page, while publication records live in a central PostgreSQL database. This provides shared date-wise history across authorised devices. GitHub Pages remains static hosting; it does not provide a database.

## Setup required from the account owner
1. Create a Supabase project at https://supabase.com/ and keep the project in a region suitable for your users.
2. Open **SQL Editor** and run `backend/supabase-setup.sql` from this repository.
3. In Supabase **Authentication → Users**, create your administrator login.
4. Copy that user's UUID. In SQL Editor run:
   ```sql
   insert into public.daily_quiz_admins(user_id)
   values ('PASTE-AUTH-USER-UUID-HERE');
   ```
5. From Project Settings → API, copy the Project URL and the publishable/anon key. Do not copy the service_role/secret key.
6. The development branch now includes `assets/js/supabase-config.js` with the Project URL and publishable key supplied by the project owner. A publishable key is designed for browser use; it is not a service-role secret. RLS and the admin allow-list must remain enabled.
7. The Admin page loads Supabase JS v2, the project config and the central history adapter. It requires administrator sign-in and checks the signed-in UUID against `daily_quiz_admins`.

## Database protections
- Publication snapshots are stored in `daily_quiz_publications.snapshot`.
- Morning/evening publication status is stored separately for each of the three approved WhatsApp channels.
- The partial unique index on `question_id` applies once `published_at` is set. It prevents a question from being marked as published twice, across dates.
- Once set, `published_at` is never cleared, even if a channel checkbox is later corrected. This preserves the permanent no-repeat rule.
- A database trigger also locks the published snapshot, question ID, quiz date and publication ID after first publication.
- The RPC `daily_quiz_set_channel_status` checks admin access, requires approval for morning publication, updates timestamps and appends an audit event in one transaction.
- Audit rows have no normal update/delete policy.
- Row Level Security is enabled. Only users explicitly listed in `daily_quiz_admins` can read or change records.
- Never expose a service_role key in browser code.

## Frontend connection status
The development branch now includes the Supabase browser adapter and an administrator sign-in gate. If you ran an earlier version of the SQL file, run the latest complete `backend/supabase-setup.sql` again so the permanent-marker and immutable-snapshot trigger are installed. After the SQL schema has been applied, an authorised administrator signs in; the page loads central publication records and saves approvals/channel status changes to Supabase. The browser keeps a local cache for the current session, but the central database is the source of truth. The module is still on the feature branch and has not been merged into the live website. Complete end-to-end testing before production use.

## Backup
Enable scheduled database backups in the Supabase project and periodically export the publication and audit tables. Test a restore before production use.
