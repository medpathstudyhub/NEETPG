/* MEDPATH Daily Quiz central history adapter.
 * Requires Supabase JS v2 loaded as window.supabase and
 * window.MEDPATH_DAILY_QUIZ_SUPABASE configured.
 * This file contains no private/service-role credentials.
 */
(function () {
  "use strict";
  const cfg = window.MEDPATH_DAILY_QUIZ_SUPABASE || {};
  let client = null;

  function getClient() {
    if (!cfg.url || !cfg.anonKey || cfg.url.includes("YOUR-PROJECT")) {
      throw new Error("Central history is not configured. Add the Supabase Project URL and public anon/publishable key.");
    }
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("Supabase JS v2 has not been loaded.");
    }
    if (!client) client = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    return client;
  }

  async function requireAdmin() {
    const sb = getClient();
    const { data: { user }, error } = await sb.auth.getUser();
    if (error || !user) throw new Error("Please sign in with your Daily Quiz administrator account.");
    const { data, error: adminError } = await sb
      .from("daily_quiz_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (adminError || !data) throw new Error("This account is not authorised as a Daily Quiz administrator.");
    return { sb, user };
  }

  async function signIn(email, password) {
    const sb = getClient();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await requireAdmin();
    return data.user;
  }

  async function signOut() {
    const sb = getClient();
    const { error } = await sb.auth.signOut();
    if (error) throw error;
  }

  async function currentAdmin() {
    try { const { user } = await requireAdmin(); return user; }
    catch (_) { return null; }
  }

  async function listRecords(filters) {
    const { sb } = await requireAdmin();
    let query = sb.from("daily_quiz_publications")
      .select("*, daily_quiz_channel_status(*), daily_quiz_audit(*)")
      .order("quiz_date", { ascending: false });
    filters = filters || {};
    if (filters.from) query = query.gte("quiz_date", filters.from);
    if (filters.to) query = query.lte("quiz_date", filters.to);
    if (filters.subject) query = query.eq("subject", filters.subject);
    if (filters.questionId) query = query.eq("question_id", filters.questionId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function saveApprovedSnapshot(record) {
    const { sb, user } = await requireAdmin();
    const snapshot = {
      question_text: record.question_text,
      options: record.options,
      correct_option_index: record.correct_option_index,
      explanation: record.explanation,
      references: record.references || "",
      question_images: record.question_images || [],
      explanation_images: record.explanation_images || []
    };
    const payload = {
      publication_id: record.publication_id,
      quiz_date: record.quiz_date,
      question_id: record.question_id,
      subject: record.subject,
      topic: record.topic || "",
      snapshot,
      approval_status: "approved",
      approved_at: new Date().toISOString(),
      created_by: user.id
    };
    const { data, error } = await sb.from("daily_quiz_publications")
      .upsert(payload, { onConflict: "quiz_date,question_id" })
      .select().single();
    if (error) throw error;
    const channelRows = ["medpath-study-hub", "neet-pg-study-hub", "ini-cet-pg-study-hub"]
      .map(channel_id => ({ publication_id: data.id, channel_id, updated_by: user.id }));
    const { error: channelError } = await sb.from("daily_quiz_channel_status")
      .upsert(channelRows, { onConflict: "publication_id,channel_id", ignoreDuplicates: true });
    if (channelError) throw channelError;
    const { error: auditError } = await sb.from("daily_quiz_audit").insert({
      publication_id: data.id, event: "approved", details: { question_id: record.question_id }, actor: user.id
    });
    if (auditError) throw auditError;
    return data;
  }

  async function setChannelStatus(publicationUuid, channelId, kind, status) {
    const { sb } = await requireAdmin();
    const { error } = await sb.rpc("daily_quiz_set_channel_status", {
      p_publication_id: publicationUuid,
      p_channel_id: channelId,
      p_kind: kind,
      p_status: status
    });
    if (error) throw error;
  }

  async function isQuestionAlreadyPublished(questionId) {
    const { sb } = await requireAdmin();
    const { data, error } = await sb.from("daily_quiz_publications")
      .select("id").eq("question_id", questionId).not("published_at", "is", null).limit(1);
    if (error) throw error;
    return !!(data && data.length);
  }

  window.MEDPATHDailyQuizHistory = {
    signIn, signOut, currentAdmin, listRecords, saveApprovedSnapshot,
    setChannelStatus, isQuestionAlreadyPublished
  };
})();
