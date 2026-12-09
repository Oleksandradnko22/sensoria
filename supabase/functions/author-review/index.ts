// Sensoria — author-review Edge Function: the automatic review of new authors, run every hour by pg_cron
// (supabase/author-auto-review.sql). Plain rules, no AI (supabase/functions/_shared/authorReviewRules.ts).
//
// Looks at authors who signed the offer and wait for approval («Адмін → Заявки авторів → Чекають схвалення»):
//   - passes every rule → the same as the «Схвалити» button: the cabinet opens, the author gets the letter, the action
//     goes to the admin log (reason «автоматично за правилами»);
//   - anything else → the owner gets a letter with the reasons and decides herself in the admin panel.
// Nobody is declined automatically. Each author is reported to the owner once (table author_auto_review).
//
// Mode (secret AUTHOR_AUTO_APPROVE): "on" approves; anything else (default) approves NOBODY and only writes to the owner
// whom it would approve — to check the rules on real applications first.
//
// Deploy: npx --yes supabase functions deploy author-review --no-verify-jwt
// Secrets (already set for other functions): CRON_SECRET, RESEND_API_KEY, RESEND_FROM, SITE_URL.
import { createClient } from "npm:@supabase/supabase-js@2";
import { renderBrandEmail } from "../_shared/brandEmail.ts";
import { authorApprovedEmail } from "../_shared/authorApprovedEmail.ts";
import { reviewReasons, type ReviewApplication } from "../_shared/authorReviewRules.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

type Line = { label: string; value: string };

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  if (req.method !== "POST" || !cronSecret || req.headers.get("x-cron-secret") !== cronSecret) return json({ error: "forbidden" }, 403);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) return json({ error: "RESEND_API_KEY is not set" }, 500);
    const from = Deno.env.get("RESEND_FROM") ?? "Sensoria <onboarding@resend.dev>";
    const site = Deno.env.get("SITE_URL") ?? "https://sensoria.courses";
    const live = Deno.env.get("AUTHOR_AUTO_APPROVE") === "on";
    const send = (to: string | string[], mail: { subject: string; html: string; text: string }) =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, ...mail }),
      });

    // authors waiting for approval who signed the offer
    const { data: rows, error } = await admin.from("profiles")
      .select("id, name, email").eq("role", "author").is("author_approved_at", null).limit(200);
    if (error) return json({ error: error.message }, 500);
    const ids = (rows ?? []).map((r) => r.id as string);
    if (ids.length === 0) return json({ reviewed: 0 });
    const { data: signed } = await admin.from("legal_consents").select("user_id")
      .in("user_id", ids).eq("document", "author_agreement").is("withdrawn_at", null);
    const signedIds = new Set((signed ?? []).map((c) => c.user_id as string));
    // already reported to the owner (or, in the check mode, already listed as «would approve»)
    const { data: seen } = await admin.from("author_auto_review").select("profile_id, outcome").in("profile_id", ids);
    const seenOf = new Map((seen ?? []).map((s) => [s.profile_id as string, s.outcome as string]));
    const emails = (rows ?? []).map((r) => String(r.email ?? "").toLowerCase()).filter(Boolean);
    const { data: apps } = emails.length ? await admin.from("author_applications").select("*").in("email", emails) : { data: [] };
    const appOf = (email: string) => (apps ?? []).find((a) => String(a.email).toLowerCase() === email.toLowerCase()) ?? null;

    const approved: Line[] = [];
    const wouldApprove: Line[] = [];
    const ask: Line[] = [];
    const record: { profile_id: string; outcome: string; reasons: string[] }[] = [];

    for (const r of rows ?? []) {
      const id = r.id as string;
      const email = String(r.email ?? "");
      if (!signedIds.has(id)) continue; // reviewed once the offer is signed
      const app = appOf(email) as (ReviewApplication & { profession?: string; status?: string }) | null;
      if (app?.status === "declined") continue; // the owner already declined
      const before = seenOf.get(id);
      if (before === "owner" || (before === "would_approve" && !live)) continue;
      const reasons = reviewReasons(app);
      const who = `${r.name ?? "Без імені"} (${email})`;
      if (reasons.length) {
        ask.push({ label: who, value: reasons.join("; ") });
        record.push({ profile_id: id, outcome: "owner", reasons });
        continue;
      }
      if (!live) {
        wouldApprove.push({ label: who, value: `фах: ${app?.profession ?? ""}` });
        record.push({ profile_id: id, outcome: "would_approve", reasons: [] });
        continue;
      }
      // the same as the «Схвалити» button; only if nobody approved meanwhile
      const { data: p } = await admin.from("profiles").update({ author_approved_at: new Date().toISOString() })
        .eq("id", id).eq("role", "author").is("author_approved_at", null).select("name, email").maybeSingle();
      if (!p) continue;
      try {
        await admin.from("admin_actions").insert({ actor_id: null, action: "author_approved", target_id: id, details: { auto: true }, reason: "автоматично за правилами" });
      } catch { /* the log is best-effort, as in admin-data */ }
      if (p.email) await send(p.email, authorApprovedEmail(p.name, site)).catch(() => {});
      approved.push({ label: who, value: `фах: ${app?.profession ?? ""}` });
      record.push({ profile_id: id, outcome: "approved", reasons: [] });
    }

    if (record.length === 0) return json({ reviewed: 0 });

    // one letter to the owner(s) about this run
    const { data: admins } = await admin.from("profiles").select("id, admin_role").eq("is_admin", true);
    const to = new Set<string>();
    for (const a of admins ?? []) {
      if ((a as { admin_role?: string | null }).admin_role === "support") continue;
      const { data } = await admin.auth.admin.getUserById(a.id as string);
      if (data?.user?.email) to.add(data.user.email);
    }
    const blocks = [
      ...(ask.length ? [{ type: "text" as const, text: `Потрібне ваше рішення (${ask.length}). Схваліть або відхиліть в адмін-панелі: «Заявки авторів → Чекають схвалення».` }, { type: "details" as const, rows: ask }] : []),
      ...(approved.length ? [{ type: "text" as const, text: `Схвалено автоматично (${approved.length}): кабінет відкрито, лист автору надіслано.` }, { type: "details" as const, rows: approved }] : []),
      ...(wouldApprove.length ? [{ type: "text" as const, text: `Режим перевірки: автосхвалення вимкнене, тож ніхто не схвалений. Ці автори пройшли б правила (${wouldApprove.length}) — схваліть їх самі, якщо згодні.` }, { type: "details" as const, rows: wouldApprove }] : []),
      { type: "button" as const, label: "Відкрити адмін-панель", url: site },
    ];
    const heading = ask.length ? "Анкети авторів: потрібне ваше рішення" : "Анкети авторів: автоматична перевірка";
    let ownerSent = false;
    if (to.size) {
      const res = await send([...to], { subject: `Sensoria: ${heading}`, ...renderBrandEmail({ preheader: heading, heading, blocks, reason: "Ви отримали цей лист як адміністратор Sensoria." }) }).catch(() => null);
      ownerSent = !!res?.ok;
    }
    // an approval is recorded anyway (it already happened); the rest — only if the owner got the letter, else next hour again
    const keep = record.filter((x) => x.outcome === "approved" || ownerSent);
    if (keep.length) await admin.from("author_auto_review").upsert(keep.map((x) => ({ ...x, reviewed_at: new Date().toISOString() })));
    return json({ reviewed: record.length, approved: approved.length, ask: ask.length, wouldApprove: wouldApprove.length, live, ownerSent });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "error" }, 500);
  }
});
