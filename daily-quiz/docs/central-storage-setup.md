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
6. Copy `assets/js/supabase-config.example.js` to `assets/js/supabase-config.js`, fill in those two public values, and do not commit real credentials to a public repository. The config file should be excluded from Git.
7. Configure the Admin page to load Supabase JS v2, the local config file and the history-store adapter; require admin sign-in before showing or changing history.

## Database protections
- Publication snapshots are stored in `daily_quiz_publications.snapshot`.
- Morning/evening publication status is stored separately for each of the three approved WhatsApp channels.
- The partial unique index on `question_id` applies once `published_at` is set. It prevents a question from being marked as published twice, across dates.
- The RPC `daily_quiz_set_channel_status` checks admin access, requires approval for morning publication, updates timestamps and appends an audit event in one transaction.
- Audit rows have no normal update/delete policy.
- Row Level Security is enabled. Only users explicitly listed in `daily_quiz_admins` can read or change records.
- Never expose a service_role key in browser code.

## Important current status
This repository setup adds the central database schema and configuration template. The database is not live until you create the Supabase project, run the SQL, create the admin user and provide the Project URL and public anon/publishable key. The current Daily Quiz HTML still has its browser-local prototype behaviour until the frontend adapter is connected and tested against your project. Do not rely on local browser history as the permanent register before that final connection step.

## Backup
Enable scheduled database backups in the Supabase project and periodically export the publication and audit tables. Test a restore before production use.
