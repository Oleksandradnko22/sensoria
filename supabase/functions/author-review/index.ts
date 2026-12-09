// Sensoria — author-review Edge Function: the site's helper, run every hour by pg_cron (supabase/author-auto-review.sql,
// supabase/robot-tasks-2026-12-09.sql). Plain rules, no AI. Four tasks, one letter to the owner per run (only if
// something happened):
//
// 1. Анкети авторів (_shared/authorReviewRules.ts). Authors who signed the offer and wait for approval:
//    passes every rule → the same as the «Схвалити» button; anything else → the owner decides. Nobody is declined.
//    Secret AUTHOR_AUTO_APPROVE=on approves; otherwise only reports whom it would approve.
// 2. Матеріали на модерації (_shared/materialCheckRules.ts). Highlights places to read: promises of a cure, medicines,
//    «замість психолога», test scales, crisis topics, emoji. Decides nothing. Each version of a material once.
// 3. Сторож (_shared/watchdogRules.ts). Errors of the scheduled jobs since the last run (net._http_response,
//    cron.job_run_details).
// 4. Нагадування авторам (_shared/authorReminderEmails.ts): registered 3+ days ago and not signed the offer; cabinet
//    opened 14+ days ago and no material. One letter each, only 10:00–19:00 Kyiv. Secret AUTHOR_REMINDERS=on sends (after the lawyer
//    approves the texts); otherwise only reports whom it would remind.
//
// Deploy: npx --yes supabase functions deploy author-review --no-verify-jwt
// Secrets (already set): CRON_SECRET, RESEND_API_KEY, RESEND_FROM, SITE_URL.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { renderBrandEmail, type EmailBlock } from "../_shared/brandEmail.ts";
import { authorApprovedEmail } from "../_shared/authorApprovedEmail.ts";
import { reviewReasons, type ReviewApplication } from "../_shared/authorReviewRules.ts";
import { checkMaterial, textsOf, type MaterialPart } from "../_shared/materialCheckRules.ts";
import { watchdogProblems, type FailedRunRow, type HttpResponseRow } from "../_shared/watchdogRules.ts";
import { firstMaterialReminderEmail, isReminderHour, signReminderEmail } from "../_shared/authorReminderEmails.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

type Line = { label: string; value: string };
type Mail = { subject: string; html: string; text: string };
/** a part of the owner's letter; `done` records the work once the letter has gone out */
type Section = { title: string; text: string; rows: Line[]; done?: () => PromiseLike<unknown> };
type Ctx = { admin: SupabaseClient; site: string; send: (to: string | string[], mail: Mail) => Promise<Response | null> };

const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

// ── 1. анкети авторів ──
async function reviewAuthors({ admin, site, send }: Ctx): Promise<Section[]> {
  const live = Deno.env.get("AUTHOR_AUTO_APPROVE") === "on";
  const { data: rows, error } = await admin.from("profiles")
    .select("id, name, email").eq("role", "author").is("author_approved_at", null).limit(200);
  if (error) throw new Error(`анкети: ${error.message}`);
  const ids = (rows ?? []).map((r) => r.id as string);
  if (ids.length === 0) return [];
  const { data: signed } = await admin.from("legal_consents").select("user_id")
    .in("user_id", ids).eq("document", "author_agreement").is("withdrawn_at", null);
  const signedIds = new Set((signed ?? []).map((c) => c.user_id as string));
  const { data: seen } = await admin.from("author_auto_review").select("profile_id, outcome").in("profile_id", ids);
  const seenOf = new Map((seen ?? []).map((s) => [s.profile_id as string, s.outcome as string]));
  const emails = (rows ?? []).map((r) => String(r.email ?? "").toLowerCase()).filter(Boolean);
  const { data: apps } = emails.length ? await admin.from("author_applications").select("*").in("email", emails) : { data: [] };
  const appOf = (email: string) => (apps ?? []).find((a) => String(a.email).toLowerCase() === email.toLowerCase()) ?? null;

  const approved: Line[] = [], would: Line[] = [], ask: Line[] = [];
  const record: { profile_id: string; outcome: string; reasons: string[] }[] = [];
  for (const r of rows ?? []) {
    const id = r.id as string, email = String(r.email ?? "");
    if (!signedIds.has(id)) continue; // reviewed once the offer is signed
    const app = appOf(email) as (ReviewApplication & { profession?: string; status?: string }) | null;
    if (app?.status === "declined") continue;
    const before = seenOf.get(id);
    if (before === "owner" || (before === "would_approve" && !live)) continue;
    const reasons = reviewReasons(app);
    const who = `${r.name ?? "Без імені"} (${email})`;
    if (reasons.length) { ask.push({ label: who, value: reasons.join("; ") }); record.push({ profile_id: id, outcome: "owner", reasons }); continue; }
    if (!live) { would.push({ label: who, value: `фах: ${app?.profession ?? ""}` }); record.push({ profile_id: id, outcome: "would_approve", reasons: [] }); continue; }
    const { data: p } = await admin.from("profiles").update({ author_approved_at: new Date().toISOString() })
      .eq("id", id).eq("role", "author").is("author_approved_at", null).select("name, email").maybeSingle();
    if (!p) continue;
    try {
      await admin.from("admin_actions").insert({ actor_id: null, action: "author_approved", target_id: id, details: { auto: true }, reason: "автоматично за правилами" });
    } catch { /* best-effort, as in admin-data */ }
    if (p.email) await send(p.email, authorApprovedEmail(p.name, site));
    approved.push({ label: who, value: `фах: ${app?.profession ?? ""}` });
    // an approval is recorded at once: it already happened
    await admin.from("author_auto_review").upsert({ profile_id: id, outcome: "approved", reasons: [], reviewed_at: new Date().toISOString() });
  }
  const save = () => record.length ? admin.from("author_auto_review").upsert(record.map((x) => ({ ...x, reviewed_at: new Date().toISOString() }))) : Promise.resolve();
  const out: Section[] = [];
  if (ask.length) out.push({ title: "Анкети: потрібне ваше рішення", text: `${ask.length}. Схваліть або відхиліть в адмін-панелі: «Заявки авторів → Чекають схвалення».`, rows: ask });
  if (approved.length) out.push({ title: "Анкети: схвалено автоматично", text: `${approved.length}. Кабінет відкрито, лист автору надіслано.`, rows: approved });
  if (would.length) out.push({ title: "Анкети: пройшли б правила", text: `${would.length}. Автосхвалення вимкнене, тож ніхто не схвалений — схваліть самі, якщо згодні.`, rows: would });
  if (out.length) out[0].done = save;
  else if (record.length) await save();
  return out;
}

// ── 2. матеріали на модерації ──
async function checkMaterials({ admin }: Ctx): Promise<Section[]> {
  const { data: items, error } = await admin.from("content").select("id, kind, title, description, updated_at").eq("status", "review").limit(50);
  if (error) throw new Error(`матеріали: ${error.message}`);
  if (!items?.length) return [];
  const { data: checked } = await admin.from("material_checks").select("content_id, checked_version").in("content_id", items.map((i) => i.id));
  const versionOf = new Map((checked ?? []).map((c) => [c.content_id as string, c.checked_version as string]));
  const kindName: Record<string, string> = { program: "програма", guide: "гайд", meditation: "медитація" };
  const rows: Line[] = [];
  const record: { content_id: string; checked_version: string; hits: number }[] = [];
  for (const it of items) {
    const version = String(it.updated_at ?? "");
    if (versionOf.get(it.id) === version) continue;
    const parts: MaterialPart[] = [
      { where: "назва", text: String(it.title ?? "") },
      { where: "опис", text: String(it.description ?? "") },
    ];
    const { data: modules } = await admin.from("content_modules").select("id, title").eq("content_id", it.id);
    for (const m of modules ?? []) parts.push({ where: `модуль «${m.title}»`, text: String(m.title ?? "") });
    if (modules?.length) {
      const { data: lessons } = await admin.from("content_items").select("title, body, transcript, practice, checklist, content_warning").in("module_id", modules.map((m) => m.id));
      for (const l of lessons ?? []) parts.push({ where: `урок «${l.title}»`, text: textsOf(l).join(" \n ") });
    }
    for (const [table, where] of [["content_guide_body", "текст гайду"], ["content_guide_meta", "опис гайду"], ["content_meditation_body", "текст медитації"], ["content_meditation_meta", "опис медитації"]] as const) {
      const { data } = await admin.from(table).select("*").eq("content_id", it.id).maybeSingle();
      if (data) parts.push({ where, text: textsOf(data).join(" \n ") });
    }
    const hits = checkMaterial(parts);
    const name = `«${it.title}» (${kindName[it.kind as string] ?? it.kind})`;
    if (!hits.length) rows.push({ label: name, value: "нічого з переліку не знайдено" });
    for (const h of hits) rows.push({ label: `${name} · ${h.where}`, value: `${h.label}: ${h.snippet}` });
    record.push({ content_id: it.id, checked_version: version, hits: hits.length });
  }
  if (!record.length) return [];
  return [{
    title: "Матеріали на модерації: що перевірити",
    text: "Знайдено за переліком слів, без ШІ. Це лише підказка: читайте в контексті, рішення ухвалюєте ви в «Модерації».",
    rows,
    done: () => admin.from("material_checks").upsert(record.map((x) => ({ ...x, checked_at: new Date().toISOString() }))),
  }];
}

// ── 3. сторож розкладу ──
async function watchdog({ admin }: Ctx): Promise<Section[]> {
  const now = new Date().toISOString();
  const { data: state } = await admin.from("robot_state").select("value").eq("key", "watchdog_checked_at").maybeSingle();
  const since = (state?.value as string | undefined) ?? ago(3_600_000);
  const { data, error } = await admin.rpc("robot_job_failures", { p_since: since });
  if (error) throw new Error(`сторож: ${error.message}`);
  const d = (data ?? {}) as { responses?: HttpResponseRow[]; failed?: FailedRunRow[] };
  const lines = watchdogProblems(d.responses ?? [], d.failed ?? []);
  const save = () => admin.from("robot_state").upsert({ key: "watchdog_checked_at", value: now });
  if (!lines.length) { await save(); return []; }
  return [{ title: "Сторож: автоматичні задачі з помилками", text: "Помилки з минулої перевірки. Якщо повторюються — напишіть у чат Claude Code, що прийшов такий лист.", rows: lines.map((l, i) => ({ label: `${i + 1}`, value: l })), done: save }];
}

// ── 4. нагадування авторам ──
async function remindAuthors({ admin, site, send }: Ctx): Promise<Section[]> {
  const live = Deno.env.get("AUTHOR_REMINDERS") === "on";
  // letters only in the daytime (Kyiv): whoever became due at night gets it at 10:15
  if (live && !isReminderHour(new Date())) return [];
  const { data: authors, error } = await admin.from("profiles")
    .select("id, name, email, member_since, author_approved_at, is_banned")
    .eq("role", "author").is("deletion_requested_at", null).is("left_platform_at", null)
    .gte("member_since", ago(90 * DAY)).limit(500);
  if (error) throw new Error(`нагадування: ${error.message}`);
  const ids = (authors ?? []).map((a) => a.id as string);
  if (!ids.length) return [];
  const [{ data: signed }, { data: done }, { data: content }] = await Promise.all([
    admin.from("legal_consents").select("user_id").in("user_id", ids).eq("document", "author_agreement").is("withdrawn_at", null),
    admin.from("author_reminders").select("profile_id, kind, mode").in("profile_id", ids),
    admin.from("content").select("author_id").in("author_id", ids),
  ]);
  const emails = (authors ?? []).map((a) => String(a.email ?? "").toLowerCase()).filter(Boolean);
  const { data: declined } = emails.length ? await admin.from("author_applications").select("email").in("email", emails).eq("status", "declined") : { data: [] };
  const declinedSet = new Set((declined ?? []).map((x) => String(x.email).toLowerCase()));
  const signedSet = new Set((signed ?? []).map((s) => s.user_id as string));
  const withContent = new Set((content ?? []).map((c) => c.author_id as string));
  const modeOf = new Map((done ?? []).map((r) => [`${r.profile_id}:${r.kind}`, r.mode as string]));

  const sent: Line[] = [], would: Line[] = [];
  const record: { profile_id: string; kind: string; mode: string }[] = [];
  for (const a of authors ?? []) {
    const id = a.id as string, email = String(a.email ?? "");
    if (!email || a.is_banned || declinedSet.has(email.toLowerCase())) continue;
    let kind: "sign" | "first_material" | null = null;
    const since = Date.now() - new Date(a.member_since as string).getTime();
    if (!a.author_approved_at && !signedSet.has(id) && since >= 3 * DAY && since <= 30 * DAY) kind = "sign";
    if (a.author_approved_at && !withContent.has(id)) {
      const open = Date.now() - new Date(a.author_approved_at as string).getTime();
      if (open >= 14 * DAY && open <= 60 * DAY) kind = "first_material";
    }
    if (!kind) continue;
    const before = modeOf.get(`${id}:${kind}`);
    if (before === "sent" || (before === "would" && !live)) continue;
    const what = kind === "sign" ? "не підписав договір 3+ дні" : "немає матеріалів 14+ днів після схвалення";
    const who = `${a.name ?? "Без імені"} (${email})`;
    if (!live) { would.push({ label: who, value: what }); record.push({ profile_id: id, kind, mode: "would" }); continue; }
    const mail = kind === "sign" ? signReminderEmail(String(a.name ?? ""), site) : firstMaterialReminderEmail(String(a.name ?? ""), site);
    const res = await send(email, mail);
    if (!res?.ok) continue; // next hour again
    await admin.from("author_reminders").upsert({ profile_id: id, kind, mode: "sent", at: new Date().toISOString() });
    sent.push({ label: who, value: what });
  }
  const out: Section[] = [];
  if (sent.length) out.push({ title: "Нагадування авторам: надіслано", text: `${sent.length}.`, rows: sent });
  if (would.length) out.push({
    title: "Нагадування авторам: кому надіслали б",
    text: `${would.length}. Нагадування вимкнені, доки юрист не погодить тексти (секрет AUTHOR_REMINDERS=on).`,
    rows: would,
    done: () => admin.from("author_reminders").upsert(record.map((x) => ({ ...x, at: new Date().toISOString() }))),
  });
  return out;
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  if (req.method !== "POST" || !cronSecret || req.headers.get("x-cron-secret") !== cronSecret) return json({ error: "forbidden" }, 403);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) return json({ error: "RESEND_API_KEY is not set" }, 500);
    const from = Deno.env.get("RESEND_FROM") ?? "Sensoria <onboarding@resend.dev>";
    const site = Deno.env.get("SITE_URL") ?? "https://sensoria.courses";
    const send = (to: string | string[], mail: Mail) =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, ...mail }),
      }).catch(() => null);
    const ctx: Ctx = { admin, site, send };

    // each task on its own: one failing does not stop the others; its error goes into the letter
    const sections: Section[] = [];
    const errors: Line[] = [];
    for (const [name, task] of [["анкети", reviewAuthors], ["матеріали", checkMaterials], ["сторож", watchdog], ["нагадування", remindAuthors]] as const) {
      try { sections.push(...await task(ctx)); } catch (e) { errors.push({ label: name, value: e instanceof Error ? e.message : String(e) }); }
    }
    if (errors.length) sections.push({ title: "Помічник: завдання з помилкою", text: "Ці завдання цього разу не виконались. Наступна спроба — за годину.", rows: errors });
    if (!sections.length) return json({ sent: false });

    const { data: admins } = await admin.from("profiles").select("id, admin_role").eq("is_admin", true);
    const to = new Set<string>();
    for (const a of admins ?? []) {
      if ((a as { admin_role?: string | null }).admin_role === "support") continue;
      const { data } = await admin.auth.admin.getUserById(a.id as string);
      if (data?.user?.email) to.add(data.user.email);
    }
    if (!to.size) return json({ error: "no admin e-mail" }, 500);
    const heading = sections.length === 1 ? sections[0].title : `Помічник Sensoria: ${sections.length} новини`;
    const blocks: EmailBlock[] = sections.flatMap((s) => [
      { type: "text" as const, text: `${s.title}. ${s.text}` },
      { type: "details" as const, rows: s.rows },
    ]);
    blocks.push({ type: "button", label: "Відкрити адмін-панель", url: site });
    const res = await send([...to], { subject: `Sensoria: ${heading}`, ...renderBrandEmail({ preheader: sections.map((s) => s.title).join(" · ").slice(0, 140), heading, blocks, reason: "Ви отримали цей лист як адміністратор Sensoria." }) });
    if (!res?.ok) return json({ error: "owner letter not sent, will retry" }, 502);
    // what the owner was told is recorded only now: a failed letter is repeated next hour
    for (const s of sections) if (s.done) await s.done();
    return json({ sent: true, sections: sections.map((s) => s.title) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "error" }, 500);
  }
});
