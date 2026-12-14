/* MEDPATH Daily Quiz — Supabase central history adapter.
 * Browser-safe: uses only the Supabase publishable/anon key.
 * RLS and the admin allow-list are the security boundary.
 */
(function () {
  "use strict";
  const cfg = window.MEDPATH_DAILY_QUIZ_SUPABASE;
  if (!window.supabase || !cfg || !cfg.url || !cfg.anonKey) {
    window.MEDPATHDailyQuizStore = {
      configured: false,
      error: "Supabase client/configuration is missing."
    };
    return;
  }

  const client = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const lastStatus = new Map();
  const channels = [
    { id: "medpath-study-hub", name: "MEDPATH STUDY HUB" },
    { id: "neet-pg-study-hub", name: "NEET PG Study Hub" },
    { id: "ini-cet-pg-study-hub", name: "INI-CET PG Study Hub" }
  ];
  const statusKey = (publicationId, channelId, kind) =>
    publicationId + "|" + channelId + "|" + kind;

  async function getSession() {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async function signIn(email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.session;
  }

  async function sendPasswordReset(email, redirectTo) {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async function updatePassword(password) {
    const { data, error } = await client.auth.updateUser({ password });
    if (error) throw error;
    return data.user;
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  async function requireAdmin() {
    const session = await getSession();
    if (!session || !session.user) throw new Error("Please sign in with your Daily Quiz administrator account.");
    const { data, error } = await client
      .from("daily_quiz_admins")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("This login is not authorised as a Daily Quiz administrator. Check daily_quiz_admins.");
    return session.user;
  }

  async function loadHistory() {
    const user = await requireAdmin();
    const [pubRes, channelRes, auditRes] = await Promise.all([
      client.from("daily_quiz_publications")
        .select("id,publication_id,quiz_date,question_id,subject,topic,snapshot,approval_status,approved_at,published_at,created_at,updated_at")
        .order("quiz_date", { ascending: false }),
      client.from("daily_quiz_channel_status")
        .select("publication_id,channel_id,morning_quiz_status,morning_published_at,evening_explanation_status,evening_published_at,notes,updated_at"),
      client.from("daily_quiz_audit")
        .select("publication_id,event,channel_id,details,actor,created_at")
        .order("created_at", { ascending: true })
    ]);
    if (pubRes.error) throw pubRes.error;
    if (channelRes.error) throw channelRes.error;
    if (auditRes.error) throw auditRes.error;

    const channelsByPub = new Map();
    channelRes.data.forEach(row => {
      const arr = channelsByPub.get(row.publication_id) || [];
      arr.push({
        channel_id: row.channel_id,
        morning_quiz_status: row.morning_quiz_status,
        morning_published_at: row.morning_published_at,
        evening_explanation_status: row.evening_explanation_status,
        evening_published_at: row.evening_published_at
      });
      channelsByPub.set(row.publication_id, arr);
      lastStatus.set(statusKey(row.publication_id, row.channel_id, "morning"), row.morning_quiz_status);
      lastStatus.set(statusKey(row.publication_id, row.channel_id, "evening"), row.evening_explanation_status);
    });
    const auditByPub = new Map();
    auditRes.data.forEach(row => {
      const arr = auditByPub.get(row.publication_id) || [];
      arr.push({
        at: row.created_at,
        event: row.event,
        channel: row.channel_id || "",
        note: row.details && row.details.note ? row.details.note : ""
      });
      auditByPub.set(row.publication_id, arr);
    });

    const records = pubRes.data.map(row => {
      const s = row.snapshot || {};
      const channelRows = channelsByPub.get(row.id) || [];
      const byId = new Map(channelRows.map(c => [c.channel_id, c]));
      return {
        db_id: row.id,
        publication_id: row.publication_id,
        quiz_date: row.quiz_date,
        question_id: row.question_id,
        subject: row.subject,
        topic: row.topic || "",
        question_text: s.question_text || "",
        options: Array.isArray(s.options) ? s.options : [],
        correct_option_index: Number.isInteger(s.correct_option_index) ? s.correct_option_index : 0,
        explanation: s.explanation || "",
        references: s.references || "",
        question_images: Array.isArray(s.question_images) ? s.question_images : [],
        explanation_images: Array.isArray(s.explanation_images) ? s.explanation_images : [],
        approval_status: row.approval_status,
        approved_at: row.approved_at,
        published_at: row.published_at,
        created_at: row.created_at,
        channels: channels.map(ch => {
          const c = byId.get(ch.id) || {};
          return {
            channel_id: ch.id,
            morning_quiz_status: c.morning_quiz_status || "not_published",
            morning_published_at: c.morning_published_at || null,
            evening_explanation_status: c.evening_explanation_status || "not_published",
            evening_published_at: c.evening_published_at || null
          };
        }),
        audit: auditByPub.get(row.id) || []
      };
    });
    return { records, audit: [] };
  }

  async function syncHistory(history) {
    const user = await requireAdmin();
    const records = (history && history.records) || [];
    for (const record of records) {
      if (record.approval_status !== "approved") continue;
      const qid = String(record.question_id || "");
      const quizDate = record.quiz_date;
      if (!qid || !quizDate) throw new Error("A publication record is missing its question ID or quiz date.");

      const { data: alreadyPublished, error: duplicateError } = await client
        .from("daily_quiz_publications")
        .select("id,quiz_date")
        .eq("question_id", qid)
        .not("published_at", "is", null)
        .limit(2);
      if (duplicateError) throw duplicateError;
      if ((alreadyPublished || []).some(x => x.quiz_date !== quizDate)) {
        throw new Error("Question " + qid + " has already been published. The permanent no-repeat rule blocks it.");
      }

      const snapshot = {
        question_text: record.question_text || "",
        options: Array.isArray(record.options) ? record.options : [],
        correct_option_index: Number(record.correct_option_index || 0),
        explanation: record.explanation || "",
        references: record.references || "",
        question_images: Array.isArray(record.question_images) ? record.question_images : [],
        explanation_images: Array.isArray(record.explanation_images) ? record.explanation_images : []
      };
      const row = {
        publication_id: record.publication_id || (quizDate + "-" + qid),
        quiz_date: quizDate,
        question_id: qid,
        subject: record.subject || "",
        topic: record.topic || "",
        snapshot,
        approval_status: "approved",
        approved_at: record.approved_at || new Date().toISOString(),
        created_by: user.id
      };
      // Update only editable columns on an existing row. In particular, never
      // overwrite published_at with a null default during a later sync.
      const { data: existingRow, error: existingError } = await client
        .from("daily_quiz_publications")
        .select("id,publication_id,published_at")
        .eq("quiz_date", quizDate)
        .eq("question_id", qid)
        .maybeSingle();
      if (existingError) throw existingError;
      let saved, saveError;
      if (existingRow) {
        const updateResult = await client
          .from("daily_quiz_publications")
          .update({
            subject: row.subject,
            topic: row.topic,
            snapshot: row.snapshot,
            approval_status: row.approval_status,
            approved_at: row.approved_at,
            updated_at: new Date().toISOString()
          })
          .eq("id", existingRow.id)
          .select("id,publication_id,published_at")
          .single();
        saved = updateResult.data;
        saveError = updateResult.error;
      } else {
        const insertResult = await client
          .from("daily_quiz_publications")
          .insert(row)
          .select("id,publication_id,published_at")
          .single();
        saved = insertResult.data;
        saveError = insertResult.error;
      }
      if (saveError) throw saveError;
      record.db_id = saved.id;
      record.publication_id = saved.publication_id;
      record.published_at = saved.published_at;

      const initialRows = channels.map(ch => ({
        publication_id: saved.id,
        channel_id: ch.id,
        updated_by: user.id
      }));
      const { error: initError } = await client
        .from("daily_quiz_channel_status")
        .upsert(initialRows, { onConflict: "publication_id,channel_id", ignoreDuplicates: true });
      if (initError) throw initError;

      const { data: existingAudit, error: auditReadError } = await client
        .from("daily_quiz_audit")
        .select("id")
        .eq("publication_id", saved.id)
        .eq("event", "approved")
        .limit(1);
      if (auditReadError) throw auditReadError;
      if (!existingAudit || existingAudit.length === 0) {
        const { error: auditInsertError } = await client.from("daily_quiz_audit").insert({
          publication_id: saved.id,
          event: "approved",
          details: { note: "Question approved in MEDPATH Daily Quiz Admin." },
          actor: user.id
        });
        if (auditInsertError) throw auditInsertError;
      }

      for (const ch of channels) {
        const local = (record.channels || []).find(x => x.channel_id === ch.id) || {};
        for (const kind of ["morning", "evening"]) {
          const field = kind === "morning" ? "morning_quiz_status" : "evening_explanation_status";
          const wanted = local[field] || "not_published";
          const k = statusKey(saved.id, ch.id, kind);
          const previous = lastStatus.has(k) ? lastStatus.get(k) : "not_published";
          if (wanted !== previous) {
            const { error: rpcError } = await client.rpc("daily_quiz_set_channel_status", {
              p_publication_id: saved.id,
              p_channel_id: ch.id,
              p_kind: kind,
              p_status: wanted
            });
            if (rpcError) throw rpcError;
            lastStatus.set(k, wanted);
            if (kind === "morning" && wanted === "published" && !record.published_at) record.published_at = new Date().toISOString();
          }
        }
      }
    }
    return true;
  }

  window.MEDPATHDailyQuizStore = {
    configured: true,
    client,
    channels,
    getSession,
    signIn,
    sendPasswordReset,
    updatePassword,
    signOut,
    requireAdmin,
    loadHistory,
    syncHistory
  };
})();