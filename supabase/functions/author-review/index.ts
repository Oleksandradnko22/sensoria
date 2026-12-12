// Sensoria — author-review Edge Function: the site's helper, run every hour by pg_cron (supabase/author-auto-review.sql,
// supabase/robot-tasks-2026-12-09.sql, supabase/robot-report-2026-12-09.sql). Plain rules, no AI. One letter to the
// owner per run, only with what is important (needs her decision or is broken), plus the evening report — a PDF in the
// admin panel at 20:00 Kyiv (task 7). Tasks:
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
// 5. Сайт: the main pages and the site script open (_shared/siteCheckRules.ts); a letter after 2 failed runs in a row.
// 6. Що чекає: authors and materials the helper handed to the owner, undecided after 24 h — one reminder each.
// 8. Ліди з форми Meta — ВИМКНЕНО НАЗАВЖДИ (власниця, 11.12.2026, після блокування акаунта розробника Meta).
//    The task is out of the run list: the helper never reads leads from Meta and never writes to leads, whatever the
//    secrets say. Do not put metaLeads back into the list without the owner's explicit decision.
// 8а. Листи лідам (leadLetters): leads the owner adds by hand in the admin panel («Додати ліда») get the series of three
//    letters from our own e-mail. No Meta involved. Secret LEAD_LETTERS=on sends.
//
// BOUNDARIES of the helper (owner, 11.12.2026): it works only with Sensoria's own data — author applications that
// people filled on the site, registered authors, materials, scheduled jobs, the site itself — and writes only to
// registered authors (reminders), to leads the owner added by hand (the series of 3 letters) and to the owner. It does NOT: contact Meta leads or any person who did not register
// on the site, call Meta / Facebook / Instagram / Threads APIs, send messages in social networks, publish anything.
// 9. Юристка (_shared/legalCheckRules.ts): authors' published materials (when their text changed) and posts/comments of
//    authors and official Sensoria posts in «Публікації» — promises of a cure, medicine, «замість психолога», test scales.
//    A letter only when something is found. Our own texts (site, letters, social drafts) are checked on every push by
//    scripts/legal-check.mjs in GitHub Actions.
// 7. Вечірній звіт о 20:00 за Києвом: a PDF in storage (robot-reports) + a row in robot_reports; the owner opens it on
//    «Головна» in the admin panel and «Переглянуто» deletes it. Counts of the helper's own work only, no names.
//
// Deploy: npx --yes supabase functions deploy author-review --no-verify-jwt
// Secrets (already set): CRON_SECRET, RESEND_API_KEY, RESEND_FROM, SITE_URL. Task 8's META_* / LEAD_LETTERS are unused.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { renderBrandEmail, type EmailBlock } from "../_shared/brandEmail.ts";
import { authorApprovedEmail } from "../_shared/authorApprovedEmail.ts";
import { reviewReasons, type ReviewApplication } from "../_shared/authorReviewRules.ts";
import { checkMaterial, textsOf, type MaterialPart } from "../_shared/materialCheckRules.ts";
import { AUTHOR_POST_RULES, checkText } from "../_shared/legalCheckRules.ts";
import { watchdogProblems, type FailedRunRow, type HttpResponseRow } from "../_shared/watchdogRules.ts";
import { firstMaterialReminderEmail, firstPublishedEmail, firstSaleEmail, isReminderHour, nudgeDue, signReminderEmail, whatStopsEmail } from "../_shared/authorReminderEmails.ts";
import { looksLikeSitePage, SITE_PAGES, siteVerdict, type PageResult } from "../_shared/siteCheckRules.ts";
import { leadInviteEmail, leadLastEmail, leadLetterDue, leadReminderEmail, leadToApplication, type MetaLead } from "../_shared/authorLeads.ts";
import { buildReportPdf, type ReportRow } from "../_shared/robotReportPdf.ts";
import * as pdfLib from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

type Line = { label: string; value: string };
type Mail = { subject: string; html: string; text: string };
/** a part of the owner's letter; `done` records the work once the letter has gone out */
/** important = goes to the owner by e-mail at once; the rest only into the evening report */
type Section = { title: string; text: string; rows: Line[]; important?: boolean; done?: () => PromiseLike<unknown> };
type Ctx = { admin: SupabaseClient; site: string; send: (to: string | string[], mail: Mail) => Promise<Response | null> };

const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

/** a counter for the daily report (what happened today), no personal data */
async function log(admin: SupabaseClient, task: string, n = 1) {
  try { await admin.from("robot_log").insert({ task, n }); } catch { /* the report is best-effort */ }
}
const getState = async (admin: SupabaseClient, key: string) =>
  ((await admin.from("robot_state").select("value").eq("key", key).maybeSingle()).data?.value as string | undefined) ?? null;
const setState = (admin: SupabaseClient, key: string, value: string) => admin.from("robot_state").upsert({ key, value });
const kyivHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", hour: "2-digit", hour12: false }).format(d));
const kyivDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(d);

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
    // education or plans left for later (allowed since 09.12.2026): wait until the author adds them in the cabinet —
    // complete_my_author_application then lets this run look again (author-applications-later-2026-12-09.sql)
    if (app && (!String(app.education ?? "").trim() || !String(app.plan ?? "").trim())) continue;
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
  if (ask.length) out.push({ important: true, title: "Анкети: потрібне ваше рішення", text: `${ask.length}. Схваліть або відхиліть в адмін-панелі: «Заявки авторів → Чекають схвалення».`, rows: ask });
  if (approved.length) out.push({ title: "Анкети: схвалено автоматично", text: `${approved.length}. Кабінет відкрито, лист автору надіслано.`, rows: approved });
  if (would.length) out.push({ important: true, title: "Анкети: пройшли б правила", text: `${would.length}. Автосхвалення вимкнене, тож ніхто не схвалений — схваліть самі, якщо згодні.`, rows: would });
  if (out.length) out[0].done = save;
  else if (record.length) await save();
  return out;
}

/** every text of a material: title, description, modules, lessons, guide and meditation bodies */
async function materialParts(admin: SupabaseClient, it: { id: string; title?: unknown; description?: unknown }): Promise<MaterialPart[]> {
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
  return parts;
}

// ── 2. матеріали на модерації ──
async function checkMaterials({ admin }: Ctx): Promise<Section[]> {
  const { data: items, error } = await admin.from("content").select("id, kind, title, description, updated_at").eq("status", "review").limit(50);
  if (error) throw new Error(`матеріали: ${error.message}`);
  if (!items?.length) return [];
  const { data: checked } = await admin.from("material_checks").select("content_id, checked_version").in("content_id", items.map((i) => i.id));
  const versionOf = new Map((checked ?? []).map((c) => [c.content_id as string, c.checked_version as string]));
  const kindName: Record<string, string> = { program: "програма", guide: "гайд", meditation: "медитація" };
  const rows: Line[] = [], clean: Line[] = [];
  const record: { content_id: string; checked_version: string; hits: number }[] = [];
  for (const it of items) {
    const version = String(it.updated_at ?? "");
    if (versionOf.get(it.id) === version) continue;
    const parts = await materialParts(admin, it);
    const hits = checkMaterial(parts);
    const name = `«${it.title}» (${kindName[it.kind as string] ?? it.kind})`;
    if (!hits.length) clean.push({ label: name, value: "нічого з переліку не знайдено" });
    for (const h of hits) rows.push({ label: `${name} · ${h.where}`, value: `${h.label}: ${h.snippet}` });
    record.push({ content_id: it.id, checked_version: version, hits: hits.length });
  }
  if (!record.length) return [];
  const save = () => admin.from("material_checks").upsert(record.map((x) => ({ ...x, checked_at: new Date().toISOString() })));
  if (!rows.length) return [{ title: "Матеріали: перевірено, нічого не знайдено", text: "", rows: clean, done: save }];
  return [{
    important: true,
    title: "Матеріали на модерації: що перевірити",
    text: "Знайдено за переліком слів, без ШІ. Це лише підказка: читайте в контексті, рішення ухвалюєте ви в «Модерації».",
    rows: [...rows, ...clean],
    done: save,
  }];
}

// ── 9. юристка: опубліковані матеріали й публікації авторів ──
// The lawyer's wording rules (_shared/legalCheckRules.ts), no AI. Published materials: the whole text is hashed and
// checked again only when it changed (an author can edit after approval). Posts and comments in «Публікації»: only by
// authors and Sensoria's official posts, written or edited since the last run — participants speak about themselves,
// and crisis words, contacts and ads are the site filter's job. A letter only when something needs fixing; each
// version of a material and each post once.
const sha1 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text))))
  .map((b) => b.toString(16).padStart(2, "0")).join("");

async function legalWatch({ admin, site }: Ctx): Promise<Section[]> {
  const since = await getState(admin, "legal_checked_at");
  const now = new Date().toISOString();
  const rows: Line[] = [];
  const marks: (() => PromiseLike<unknown>)[] = [];

  const { data: published, error } = await admin.from("content").select("id, kind, title, description, slug").eq("status", "published").limit(500);
  if (error) throw new Error(`юристка: ${error.message}`);
  const kindName: Record<string, string> = { program: "програма", guide: "гайд", meditation: "медитація" };
  for (const it of published ?? []) {
    const parts = await materialParts(admin, it);
    const hash = await sha1(parts.map((x) => x.text).join("\n"));
    const key = `legal:content:${it.id}`;
    if (await getState(admin, key) === hash) continue;
    const name = `«${it.title}» (${kindName[it.kind as string] ?? it.kind})`;
    for (const part of parts) for (const h of checkText(part.text, part.where, AUTHOR_POST_RULES, 10)) rows.push({ label: `${name} · ${h.where}`, value: `${h.label}: ${h.snippet}` });
    marks.push(() => setState(admin, key, hash));
  }

  const { data: authors } = await admin.from("profiles").select("id, name").eq("role", "author");
  const authorName = new Map((authors ?? []).map((a) => [a.id as string, String(a.name ?? "автор")]));
  const ids = [...authorName.keys()];
  let posts = admin.from("author_posts").select("id, author_id, body, official, updated_at").is("hidden_at", null).limit(500);
  if (since) posts = posts.gt("updated_at", since);
  const { data: postRows, error: postError } = await posts;
  if (postError) throw new Error(`юристка, публікації: ${postError.message}`);
  for (const p of postRows ?? []) {
    if (!p.official && !authorName.has(p.author_id as string)) continue;
    const who = p.official ? "офіційна публікація Sensoria" : `публікація автора ${authorName.get(p.author_id as string)}`;
    for (const h of checkText(String(p.body ?? ""), who, AUTHOR_POST_RULES, 10)) rows.push({ label: h.where, value: `${h.label}: ${h.snippet}` });
  }
  if (ids.length) {
    let comments = admin.from("author_post_comments").select("id, user_id, body").in("user_id", ids).limit(500);
    if (since) comments = comments.gt("updated_at", since);
    const { data: commentRows } = await comments;
    for (const c of commentRows ?? []) {
      for (const h of checkText(String(c.body ?? ""), `коментар автора ${authorName.get(c.user_id as string)}`, AUTHOR_POST_RULES, 10)) rows.push({ label: h.where, value: `${h.label}: ${h.snippet}` });
    }
  }

  const done = async () => { for (const m of marks) await m(); await setState(admin, "legal_checked_at", now); };
  if (!rows.length) { await done(); return []; }
  await log(admin, "юристка: знахідки", rows.length);
  return [{
    important: true,
    title: "Юристка: що варто виправити",
    text: `Знайдено за правилами юриста, без ШІ. Перевірте в контексті: якщо це справді обіцянка результату, медицина чи заміна фахівця — попросіть автора виправити або приховайте публікацію. ${site}`,
    rows: rows.slice(0, 40),
    done,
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
  await log(admin, "сторож", lines.length);
  return [{ important: true, title: "Сторож: автоматичні задачі з помилками", text: "Помилки з минулої перевірки. Якщо повторюються — напишіть у чат Claude Code, що прийшов такий лист.", rows: lines.map((l, i) => ({ label: `${i + 1}`, value: l })), done: save }];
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
    // the 14-day reminder is skipped for whoever already got «Що заважає почати?» (no two similar letters in a row)
    if (a.author_approved_at && !withContent.has(id) && modeOf.get(`${id}:what_stops`) !== "sent") {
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

// ── 7а. супровід першого матеріалу (owner 12.12.2026) ──
// One letter each to an approved author: «Що заважає почати?» on days 7–10 without a material, congratulations on the
// first publication, on the first paid sale. The row in author_reminders is written BEFORE sending, so a letter can
// never repeat (if author-nudges-2026-12-12.sql is not run yet, the insert fails and nothing is sent).
// Secret AUTHOR_NUDGES=on sends; otherwise the owner sees whom they would go to.
async function nudgeAuthors({ admin, site, send }: Ctx): Promise<Section[]> {
  const live = Deno.env.get("AUTHOR_NUDGES") === "on";
  if (live && !isReminderHour(new Date())) return [];
  const { data: authors, error } = await admin.from("profiles")
    .select("id, name, email, author_approved_at, is_banned")
    .eq("role", "author").not("author_approved_at", "is", null).is("deletion_requested_at", null).is("left_platform_at", null).limit(500);
  if (error) throw new Error(`супровід: ${error.message}`);
  const ids = (authors ?? []).map((a) => a.id as string);
  if (!ids.length) return [];
  const [{ data: content, error: e1 }, { data: done, error: e2 }] = await Promise.all([
    admin.from("content").select("id, author_id, title, status, sale_status, access_restricted_at, price").in("author_id", ids),
    admin.from("author_reminders").select("profile_id, kind, mode").in("profile_id", ids),
  ]);
  if (e1 || e2) throw new Error(`супровід: ${(e1 ?? e2)!.message}`);
  const contentIds = (content ?? []).map((c) => c.id as string);
  const { data: sales, error: e3 } = contentIds.length
    ? await admin.from("purchases").select("content_id").in("content_id", contentIds).eq("status", "completed").gt("amount", 0).gte("purchased_at", ago(30 * DAY))
    : { data: [], error: null };
  if (e3) throw new Error(`супровід: ${e3.message}`);
  const soldIds = new Set((sales ?? []).map((p) => p.content_id as string));
  const sentOf = new Map<string, Set<string>>();
  for (const r of done ?? []) {
    if (!live && r.mode === "would") (sentOf.get(r.profile_id) ?? sentOf.set(r.profile_id, new Set()).get(r.profile_id)!).add(r.kind);
    if (r.mode === "sent") (sentOf.get(r.profile_id) ?? sentOf.set(r.profile_id, new Set()).get(r.profile_id)!).add(r.kind);
  }
  const names = { what_stops: "7 днів без матеріалу: «Що заважає почати?»", first_published: "перша публікація", first_sale: "перший продаж" };
  const sent: Line[] = [], would: Line[] = [];
  const record: { profile_id: string; kind: string; mode: string }[] = [];
  for (const a of authors ?? []) {
    const id = a.id as string, email = String(a.email ?? "");
    if (!email || a.is_banned) continue;
    const mine = (content ?? []).filter((c) => c.author_id === id);
    // in the catalogue right now (lawyer 12.12: not link-only, not hidden by a complaint or a restriction)
    const pub = mine.find((c) => c.status === "published" && ["published", "restored"].includes(String(c.sale_status)) && !c.access_restricted_at);
    const sold = mine.find((c) => soldIds.has(c.id as string));
    const kind = nudgeDue({ approvedAt: a.author_approved_at as string, hasContent: mine.length > 0, published: !!pub, sold: !!sold, sent: sentOf.get(id) ?? new Set() }, new Date());
    if (!kind) continue;
    const who = `${a.name ?? "Без імені"} (${email})`;
    if (!live) { would.push({ label: who, value: names[kind] }); record.push({ profile_id: id, kind, mode: "would" }); continue; }
    // the mark first: a failed insert (e.g. the SQL not run yet) means no letter at all, never a repeated one
    const { error: markError } = await admin.from("author_reminders").upsert({ profile_id: id, kind, mode: "sent", at: new Date().toISOString() });
    if (markError) throw new Error(`супровід: ${markError.message}`);
    const name = String(a.name ?? "");
    const mail = kind === "what_stops" ? whatStopsEmail(name, site)
      : kind === "first_published" ? firstPublishedEmail(name, site, String(pub!.title ?? ""), Number(pub!.price ?? 0) > 0)
      : firstSaleEmail(name, site, String(sold!.title ?? ""));
    const res = await send(email, mail);
    if (!res?.ok) { await admin.from("author_reminders").delete().eq("profile_id", id).eq("kind", kind); continue; } // next hour again
    await log(admin, "супровід автора");
    sent.push({ label: who, value: names[kind] });
  }
  const out: Section[] = [];
  if (sent.length) out.push({ title: "Супровід авторів: надіслано", text: `${sent.length}.`, rows: sent });
  if (would.length) out.push({
    title: "Супровід авторів: кому надіслали б",
    text: `${would.length}. Листи вимкнені, доки власниця не погодить тексти (секрет AUTHOR_NUDGES=on).`,
    rows: would,
    done: () => admin.from("author_reminders").upsert(record.map((x) => ({ ...x, at: new Date().toISOString() }))),
  });
  return out;
}

// ── 8. ліди з форми Meta (_shared/authorLeads.ts, supabase/author-leads-2026-12-10.sql) ──
// New leads come from the Graph API (secrets META_LEADS_TOKEN + META_LEAD_FORM_IDS) and are saved as author applications;
// then the series of letters. Secret LEAD_LETTERS=on sends the letters (after the lawyer approves the texts); otherwise
// the owner only sees whom they would go to.
// kept only for history; NOT in the run list (see the boundaries at the top)
// deno-lint-ignore no-unused-vars
async function metaLeads({ admin, site, send }: Ctx): Promise<Section[]> {
  const out: Section[] = [];
  // secret META_LEADS_IMPORT=off switches the import off without touching the token (11.12.2026: Meta blocked the
  // developer account; the owner gets lead e-mails from Meta itself). Letters to leads already saved keep going.
  let token = Deno.env.get("META_LEADS_IMPORT") === "off" ? "" : Deno.env.get("META_LEADS_TOKEN") ?? "";
  const forms = (Deno.env.get("META_LEAD_FORM_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  // leads are read with the Page's token: taken from the system user's token when META_PAGE_ID is set
  const pageId = Deno.env.get("META_PAGE_ID") ?? "";
  if (token && pageId) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}?fields=access_token&access_token=${encodeURIComponent(token)}`);
    const b = await r.json().catch(() => ({})) as { access_token?: string; error?: { message?: string } };
    if (!r.ok || !b.access_token) throw new Error(`Meta (сторінка): ${b.error?.message ?? r.status}`);
    token = b.access_token;
  }
  if (token && forms.length) {
    const sinceKey = "meta_leads_since";
    // the first run takes everything from the start of the ads (10.12.2026)
    const since = Number(await getState(admin, sinceKey) ?? Math.floor(Date.parse("2026-12-10T00:00:00+02:00") / 1000));
    const startedAt = Math.floor(Date.now() / 1000);
    const fresh: Line[] = [];
    for (const form of forms) {
      const filtering = JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since - 600 }]);
      let url: string | null = `https://graph.facebook.com/v21.0/${encodeURIComponent(form)}/leads?fields=id,created_time,field_data&limit=100&filtering=${encodeURIComponent(filtering)}&access_token=${encodeURIComponent(token)}`;
      for (let page = 0; url && page < 10; page++) {
        const res = await fetch(url);
        const body = await res.json().catch(() => ({})) as { data?: MetaLead[]; paging?: { next?: string }; error?: { message?: string } };
        if (!res.ok) throw new Error(`Meta: ${body.error?.message ?? res.status}`);
        for (const lead of body.data ?? []) {
          const app = leadToApplication(lead);
          if (!app) continue;
          const { error } = await admin.from("author_applications").insert({
            ...app, source: "meta", status: "invited", invited_at: new Date().toISOString(), lead_token: crypto.randomUUID(),
          });
          if (error) { if (error.code === "23505") continue; throw new Error(`ліди: ${error.message}`); } // already here
          await log(admin, "лід з Meta");
          fresh.push({ label: app.name, value: [app.profession, app.experience, app.phone].filter(Boolean).join(" · ") });
        }
        url = body.paging?.next ?? null;
      }
    }
    await setState(admin, sinceKey, String(startedAt));
    if (fresh.length) out.push({ important: true, title: "Нові ліди з реклами", text: `${fresh.length}. Заявку збережено, лист ліду піде автоматично. Телефон — щоб написати в Telegram чи Viber.`, rows: fresh });
  }

  return out;
}

// ── 8а. листи лідам ──
// Leads the owner added by hand in the admin panel («Додати ліда», source meta). Only our own e-mail via Resend:
// no Meta, no Facebook. The series: invitation → reminder (day 2) → last letter (day 5), stops on an account, the
// «Більше не писати» link or the owner's «Зупинити листи». Secret LEAD_LETTERS=on sends.
async function leadLetters({ admin, site, send }: Ctx): Promise<Section[]> {
  const out: Section[] = [];
  const live = Deno.env.get("LEAD_LETTERS") === "on";
  if (live && !isReminderHour(new Date())) return out;
  const { data: leads, error } = await admin.from("author_applications")
    .select("id, name, email, lead_token, lead_letters, lead_last_letter_at")
    .eq("source", "meta").eq("with_account", false).eq("status", "invited").is("lead_stopped_at", null)
    .lt("lead_letters", 3).limit(200);
  if (error) throw new Error(`листи лідам: ${error.message}`);
  const emails = (leads ?? []).map((l) => String(l.email).toLowerCase());
  // registered through the ordinary page meanwhile → no more letters
  const { data: accounts } = emails.length ? await admin.from("profiles").select("email").in("email", emails) : { data: [] };
  const hasAccount = new Set((accounts ?? []).map((p) => String(p.email ?? "").toLowerCase()));
  const sent: Line[] = [], would: Line[] = [];
  const names = ["запрошення", "нагадування", "останній лист"];
  for (const l of leads ?? []) {
    if (hasAccount.has(String(l.email).toLowerCase()) || !l.lead_token) continue;
    const due = leadLetterDue(Number(l.lead_letters), l.lead_last_letter_at as string | null, new Date());
    if (due === null) continue;
    const row = { label: String(l.name), value: names[due] };
    if (!live) { would.push(row); continue; }
    const mail = [leadInviteEmail, leadReminderEmail, leadLastEmail][due](String(l.name), site, String(l.lead_token));
    const res = await send(String(l.email), mail);
    if (!res?.ok) continue; // next hour again
    await admin.from("author_applications").update({ lead_letters: due + 1, lead_last_letter_at: new Date().toISOString() }).eq("id", l.id);
    await log(admin, "лист ліду");
    sent.push(row);
  }
  if (sent.length) out.push({ title: "Листи лідам: надіслано", text: `${sent.length}.`, rows: sent });
  // shown once a day at most, not every hour
  if (would.length && kyivHour(new Date()) === 10) out.push({ title: "Листи лідам: кому надіслали б", text: `${would.length}. Листи вимкнені (секрет LEAD_LETTERS=on вмикає).`, rows: would });
  return out;
}

// ── 5. сайт відкривається ──
async function checkSite({ admin, site }: Ctx): Promise<Section[]> {
  const results: PageResult[] = [];
  for (const pg of SITE_PAGES) {
    try {
      const res = await fetch(`${site}${pg.path}`, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
      const html = await res.text();
      if (!res.ok) { results.push({ path: pg.path, ok: false, detail: `відповідь ${res.status}` }); continue; }
      if (!looksLikeSitePage(html)) { results.push({ path: pg.path, ok: false, detail: "сторінка відкрилась, але це не сторінка сайту" }); continue; }
      // the page's script must load too, else visitors see a blank screen
      const js = /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
      const jsRes = js ? await fetch(`${site}${js}`, { method: "HEAD", signal: AbortSignal.timeout(15_000) }) : null;
      results.push(jsRes && !jsRes.ok ? { path: pg.path, ok: false, detail: `не вантажиться скрипт сайту (${jsRes.status})` } : { path: pg.path, ok: true, detail: "" });
    } catch (e) {
      results.push({ path: pg.path, ok: false, detail: e instanceof Error && e.name === "TimeoutError" ? "не відповідає 15 секунд" : "не вдалося відкрити" });
    }
  }
  const prev = JSON.parse((await getState(admin, "site_fail_streaks")) ?? "{}") as Record<string, number>;
  const v = siteVerdict(results, prev);
  await setState(admin, "site_fail_streaks", JSON.stringify(v.streaks));
  await log(admin, "сайт: перевірок", 1);
  const failedNow = results.filter((r) => !r.ok).length;
  if (failedNow) await log(admin, "сайт: сторінок з помилкою", failedNow);
  const nameOf = (path: string) => SITE_PAGES.find((x) => x.path === path)?.name ?? path;
  const out: Section[] = [];
  if (v.down.length) out.push({ important: true, title: "Сайт: сторінки не відкриваються", text: "Дві перевірки поспіль (2 години). Перевірте сайт і Cloudflare.", rows: v.down.map((r) => ({ label: `${nameOf(r.path)} (${site}${r.path})`, value: r.detail })) });
  if (v.recovered.length) await log(admin, "сайт: відновлено", v.recovered.length);
  if (v.recovered.length) out.push({ title: "Сайт: знову відкривається", text: "Сторінки, що не відкривались, знову працюють.", rows: v.recovered.map((p) => ({ label: nameOf(p), value: `${site}${p}` })) });
  return out;
}

// ── 6. нагадування власниці про те, що чекає її рішення (лише справи помічника) ──
async function remindOwner({ admin }: Ctx): Promise<Section[]> {
  const dayAgo = ago(DAY);
  const rows: Line[] = [];
  const marks: (() => PromiseLike<unknown>)[] = [];
  // authors the helper passed to the owner (or would approve) and still not decided after 24 h
  const { data: waiting } = await admin.from("author_auto_review").select("profile_id, outcome, reasons")
    .in("outcome", ["owner", "would_approve"]).lt("reviewed_at", dayAgo).is("owner_reminded_at", null);
  if (waiting?.length) {
    const { data: profs } = await admin.from("profiles").select("id, name, email, author_approved_at").in("id", waiting.map((w) => w.profile_id));
    const emails = (profs ?? []).map((p) => String(p.email ?? "").toLowerCase());
    const { data: declined } = emails.length ? await admin.from("author_applications").select("email").in("email", emails).eq("status", "declined") : { data: [] };
    const dec = new Set((declined ?? []).map((d) => String(d.email).toLowerCase()));
    const still = (profs ?? []).filter((p) => !p.author_approved_at && !dec.has(String(p.email ?? "").toLowerCase()));
    for (const p of still) {
      const w = waiting.find((x) => x.profile_id === p.id)!;
      rows.push({ label: `Анкета: ${p.name ?? "Без імені"} (${p.email})`, value: w.outcome === "owner" ? `чекає понад добу: ${(w.reasons as string[]).join("; ")}` : "пройшла б правила, чекає вашого «Схвалити» понад добу" });
    }
    const ids = waiting.map((w) => w.profile_id as string);
    marks.push(() => admin.from("author_auto_review").update({ owner_reminded_at: new Date().toISOString() }).in("profile_id", ids));
  }
  // materials the helper checked that are still on moderation after 24 h
  const { data: checks } = await admin.from("material_checks").select("content_id, hits").lt("checked_at", dayAgo).is("owner_reminded_at", null);
  if (checks?.length) {
    const { data: items } = await admin.from("content").select("id, title, status").in("id", checks.map((c) => c.content_id));
    for (const it of (items ?? []).filter((i) => i.status === "review")) {
      const c = checks.find((x) => x.content_id === it.id)!;
      rows.push({ label: `Матеріал «${it.title}»`, value: `на модерації понад добу${c.hits ? `, знайдено місць для перевірки: ${c.hits}` : ""}` });
    }
    const ids = checks.map((c) => c.content_id as string);
    marks.push(() => admin.from("material_checks").update({ owner_reminded_at: new Date().toISOString() }).in("content_id", ids));
  }
  if (!rows.length) { for (const m of marks) await m(); return []; }
  return [{ important: true, title: "Чекає вашого рішення понад добу", text: "Нагадую один раз. Деталі — в адмін-панелі: «Заявки авторів» і «Модерація».", rows, done: async () => { for (const m of marks) await m(); } }];
}

// ── 7. вечірній звіт о 20:00 за Києвом: PDF в адмінці («Головна»), не на пошту. Лише справи помічника, цифрами ──
const FONT = "https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSans/hinted/ttf/NotoSans-";
// force (a manual check after a deploy): builds today's report now and does not move the schedule — the 20:00 run
// still replaces it with the full day (20:00)
async function eveningReport({ admin }: Ctx, force = false): Promise<boolean> {
  const now = new Date();
  if (!force && (kyivHour(now) < 20 || (await getState(admin, "daily_report_date")) === kyivDate(now))) return false;
  const since = (await getState(admin, "daily_report_at")) ?? ago(DAY);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact" as const, head: true };
  const [apps, regs, signed, autoOk, ownerOk, toOwner, waitingNow, checked, flagged, inReview, remSign, remFirst] = await Promise.all([
    count(admin.from("author_applications").select("id", head).gt("created_at", since)),
    count(admin.from("profiles").select("id", head).eq("role", "author").gt("member_since", since)),
    count(admin.from("legal_consents").select("id", head).eq("document", "author_agreement").gt("accepted_at", since)),
    count(admin.from("admin_actions").select("id", head).eq("action", "author_approved").is("actor_id", null).gt("created_at", since)),
    count(admin.from("admin_actions").select("id", head).eq("action", "author_approved").not("actor_id", "is", null).gt("created_at", since)),
    count(admin.from("author_auto_review").select("profile_id", head).in("outcome", ["owner", "would_approve"]).gt("reviewed_at", since)),
    count(admin.from("profiles").select("id", head).eq("role", "author").is("author_approved_at", null)),
    count(admin.from("material_checks").select("content_id", head).gt("checked_at", since)),
    count(admin.from("material_checks").select("content_id", head).gt("checked_at", since).gt("hits", 0)),
    count(admin.from("content").select("id", head).eq("status", "review")),
    count(admin.from("author_reminders").select("profile_id", head).eq("kind", "sign").eq("mode", "sent").gt("at", since)),
    count(admin.from("author_reminders").select("profile_id", head).eq("kind", "first_material").eq("mode", "sent").gt("at", since)),
  ]);
  const { data: logs } = await admin.from("robot_log").select("task, n").gt("at", since);
  const sum = (task: string) => (logs ?? []).filter((l) => l.task === task).reduce((a, l) => a + (l.n as number), 0);
  const siteRuns = sum("сайт: перевірок"), siteFails = sum("сайт: сторінок з помилкою"), jobErrors = sum("сторож"), taskErrors = sum("помилка завдання");
  const n = (x: number, wait = false): ReportRow["mark"] => (x > 0 ? (wait ? "wait" : "bad") : "ok");
  const fmt = (d: Date) => new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(d);
  const day = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long" }).format(now);
  const [regular, bold] = await Promise.all(["Regular", "Bold"].map(async (w) => new Uint8Array(await (await fetch(`${FONT}${w}.ttf`)).arrayBuffer())));
  const pdf = await buildReportPdf(pdfLib, fontkit, { regular, bold }, {
    heading: `Звіт помічника за ${day}`,
    period: `З ${fmt(new Date(since))} до ${fmt(now)} (Київ)`,
    sections: [
      { title: "Анкети авторів", rows: [
        { label: "Нових анкет", value: String(apps) },
        { label: "Зареєструвалось авторів", value: String(regs) },
        { label: "Підписали договір", value: String(signed) },
        { label: "Схвалено автоматично", value: String(autoOk) },
        { label: "Схвалено вами", value: String(ownerOk) },
        { label: "Передано вам на рішення", value: String(toOwner) },
        { label: "Зараз чекають схвалення", value: String(waitingNow), mark: n(waitingNow, true) },
      ] },
      { title: "Матеріали", rows: [
        { label: "Перевірено помічником", value: String(checked) },
        { label: "З них є що перевірити", value: String(flagged), mark: n(flagged, true) },
        { label: "Зараз на модерації", value: String(inReview), mark: n(inReview, true) },
      ] },
      { title: "Нагадування авторам", rows: [
        { label: "Підписати договір", value: String(remSign) },
        { label: "Перший матеріал", value: String(remFirst) },
      ] },
      { title: "Сайт і автоматичні задачі", rows: [
        { label: "Перевірок сайту", value: siteFails ? `${siteRuns}, сторінок з помилкою: ${siteFails}` : `${siteRuns}, усе відкривалось`, mark: n(siteFails) },
        { label: "Помилок автоматичних задач", value: jobErrors ? String(jobErrors) : "немає", mark: n(jobErrors) },
        { label: "Збоїв самого помічника", value: taskErrors ? String(taskErrors) : "немає", mark: n(taskErrors) },
      ] },
    ],
    note: "Лише цифри, без імен. Важливе (що чекає вашого рішення, поломки) помічник надсилає на пошту одразу. Після перегляду натисніть «Переглянуто» в адмінці — звіт видалиться.",
  });
  const date = kyivDate(now);
  const path = `${date}.pdf`;
  const up = await admin.storage.from("robot-reports").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error(`звіт: ${up.error.message}`);
  const { error } = await admin.from("robot_reports").upsert({ agent: "marta", day: date, path, created_at: now.toISOString() }, { onConflict: "agent,day" });
  if (error) throw new Error(`звіт: ${error.message}`);
  if (force) return true;
  await setState(admin, "daily_report_date", date);
  await setState(admin, "daily_report_at", now.toISOString());
  await admin.from("robot_log").delete().lt("at", ago(14 * DAY));
  return true;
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
    for (const [name, task] of [["анкети", reviewAuthors], ["матеріали", checkMaterials], ["сторож", watchdog], ["нагадування", remindAuthors], ["супровід", nudgeAuthors], ["листи лідам", leadLetters], ["сайт", checkSite], ["що чекає", remindOwner], ["юристка", legalWatch]] as const) {
      try { sections.push(...await task(ctx)); } catch (e) { errors.push({ label: name, value: e instanceof Error ? e.message : String(e) }); }
    }
    if (errors.length) await log(admin, "помилка завдання", errors.length);
    if (errors.length) sections.push({ important: true, title: "Помічник: завдання з помилкою", text: "Ці завдання цього разу не виконались. Наступна спроба — за годину.", rows: errors });

    // who receives: every admin with the owner role (support helpers get no mail)
    const { data: admins } = await admin.from("profiles").select("id, admin_role").eq("is_admin", true);
    const to = new Set<string>();
    for (const a of admins ?? []) {
      if ((a as { admin_role?: string | null }).admin_role === "support") continue;
      const { data } = await admin.auth.admin.getUserById(a.id as string);
      if (data?.user?.email) to.add(data.user.email);
    }
    if (!to.size) return json({ error: "no admin e-mail" }, 500);

    // only the important goes by e-mail; the rest is recorded at once and shows in the evening report
    const important = sections.filter((x) => x.important);
    for (const x of sections.filter((y) => !y.important)) if (x.done) await x.done();
    let sent = false;
    if (important.length) {
      const heading = important.length === 1 ? important[0].title : `Помічник Sensoria: ${important.length} важливі новини`;
      const blocks: EmailBlock[] = important.flatMap((x) => [
        { type: "text" as const, text: `${x.title}. ${x.text}` },
        { type: "details" as const, rows: x.rows },
      ]);
      blocks.push({ type: "button", label: "Відкрити адмін-панель", url: site });
      const res = await send([...to], { subject: `Sensoria: ${heading}`, ...renderBrandEmail({ preheader: important.map((x) => x.title).join(" · ").slice(0, 140), heading, blocks, reason: "Ви отримали цей лист як адміністратор Sensoria." }) });
      // what the owner was told is recorded only now: a failed letter is repeated next hour
      if (res?.ok) { sent = true; for (const x of important) if (x.done) await x.done(); }
    }
    let report = false;
    const body = await req.json().catch(() => ({})) as { report?: string };
    try { report = await eveningReport(ctx, body.report === "now"); } catch (e) { await log(admin, "помилка завдання"); console.error(e); }
    return json({ sent, sections: sections.map((s) => s.title), report });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "error" }, 500);
  }
});
