/* MEDPATH Digital Library browser configuration.
   The publishable/anon key is designed for browser use; database access is protected by RLS.
   NEVER paste an sb_secret_ key or service_role key here. */
window.MEDPATH_LIBRARY_CONFIG = {
  supabaseUrl: "https://jzhxnhncluxijbipecdn.supabase.co",
  supabasePublishableKey: "sb_publishable_W0MExCCJkGUVNfhXA8Mm4g_nTdR6Rne",
  // Backblaze is intentionally disabled. Supabase Storage is active for new uploads.
  // Retain legacy B2 handlers only for records that already use storage_provider = "b2".
  enableB2Storage: false
};
