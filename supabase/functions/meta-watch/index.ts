// Sensoria — meta-watch Edge Function: Ліна, сторожиха реклами Meta. Run every hour at :00 by pg_cron
// (supabase/meta-watch-2026-12-10.sql). Plain rules, no AI, so it spends no Claude credits.
//
// 1. Reads the active campaigns of the one ad account (META_AD_ACCOUNT_ID) and their lifetime spend and lead count.
//    Lead COUNTS only: names, phones and e-mails from the lead form are never requested.
// 2. Stop rule (_shared/metaWatchRules.ts): 150 ₴ without leads, or a lead dearer than 150 ₴ once 300 ₴ is spent →
//    pauses the campaign itself (the owner's decision, 10.12.2026) and e-mails the owner at once.
//    It only ever pauses. It never turns anything on, changes budgets, audiences or texts, or deletes.
//    Secret META_AUTO_PAUSE=off → only writes to the owner, pauses nothing.
// 3. Urgent letters, and only these (never an hourly letter): the account has a payment problem or is disabled
//    (once a day), 80% of the account spending limit is used (once per limit), Meta rejected an ad (once per ad),
//    Meta does not answer (once a day).
// 4. Evening report at 20:00 Kyiv: a PDF in storage (robot-reports/lina/…) + a row in robot_reports (agent «lina»);
//    the owner opens it on «Головна» in the admin panel and «Переглянуто» deletes it. Today, active campaigns,
//    ads and placements by lead price, audience fatigue (frequency), ads → site (UTM: visits, sign-ups, applications),
//    new leads to export and a Monday reminder to delete exported leads in Meta after 30 days.
//
// Deploy: npx --yes supabase functions deploy meta-watch --no-verify-jwt
// Secrets: CRON_SECRET, RESEND_API_KEY, RESEND_FROM (already set); META_ACCESS_TOKEN (system user token,
// ads_read + ads_management, set by the owner herself), META_AD_ACCOUNT_ID (act_…). Optional: META_API_VERSION.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { renderBrandEmail, type EmailBlock } from "../_shared/brandEmail.ts";
import { accountProblem, CAP_WARN, capShare, isPaidMeta, leadsFrom, money, parseBase, placementName, rankByLeadPrice, sinceRestart, stopVerdict, TIRED_FREQUENCY, type MetaAction } from "../_shared/metaWatchRules.ts";
import { buildReportPdf, type ReportRow } from "../_shared/robotReportPdf.ts";
import * as pdfLib from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const DAY = 86_400_000;
const kyivHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", hour: "2-digit", hour12: false }).format(d));
const kyivDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(d);
const getState = async (admin: SupabaseClient, key: string) =>
  ((await admin.from("robot_state").select("value").eq("key", key).maybeSingle()).data?.value as string | undefined) ?? null;
const setState = (admin: SupabaseClient, key: string, value: string) => admin.from("robot_state").upsert({ key, value });
const note = (admin: SupabaseClient, row: { kind: string; campaign?: string; spend?: number; leads?: number; note?: string }) =>
  admin.from("meta_watch_log").insert(row).then(() => undefined, () => undefined);

// ── Meta Graph API: the token goes in a header, never in a URL ──
type Graph = <T>(path: string, params?: Record<string, string>, post?: boolean) => Promise<T>;
function graph(token: string, version: string): Graph {
  return async <T>(path: string, params: Record<string, string> = {}, post = false) => {
    const qs = new URLSearchParams(params).toString();
    const url = `https://graph.facebook.com/${version}/${path}${!post && qs ? `?${qs}` : ""}`;
    const res = await fetch(url, {
      method: post ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(post ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
      body: post ? qs : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.error) throw new Error(`Meta ${res.status}: ${body?.error?.message ?? "невідома помилка"}`);
    return body as T;
  };
}
type Campaign = { id: string; name: string };
type Insight = { campaign_id?: string; campaign_name?: string; ad_name?: string; spend?: string; frequency?: string; actions?: MetaAction[]; publisher_platform?: string; platform_position?: string };

type Mail = { subject: string; html: string; text: string };
async function ownerEmails(admin: SupabaseClient): Promise<string[]> {
  const { data: admins } = await admin.from("profiles").select("id, admin_role").eq("is_admin", true);
  const to = new Set<string>();
  for (const a of admins ?? []) {
    if ((a as { admin_role?: string | null }).admin_role === "support") continue;
    const { data } = await admin.auth.admin.getUserById(a.id as string);
    if (data?.user?.email) to.add(data.user.email);
  }
  return [...to];
}

// ── 4. звіт о 20:00 за Києвом ──
const FONT = "https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSans/hinted/ttf/NotoSans-";
async function eveningReport(admin: SupabaseClient, g: Graph | null, account: string, force: boolean): Promise<boolean> {
  const now = new Date();
  const date = kyivDate(now);
  if (!force && (kyivHour(now) < 20 || (await getState(admin, "lina_report_date")) === date)) return false;
  const since = new Date(now.getTime() - DAY).toISOString();
  const { data: logs } = await admin.from("meta_watch_log").select("kind, campaign, note").gt("at", since);
  const count = (k: string) => (logs ?? []).filter((l) => l.kind === k).length;
  const sections: { title: string; rows: ReportRow[] }[] = [];

  // each part on its own: one failing Meta call does not empty the whole report
  const part = async (title: string, rows: () => Promise<ReportRow[]>) => {
    try { sections.push({ title, rows: await rows() }); }
    catch (e) { sections.push({ title, rows: [{ label: "Цифри з Meta", value: `не вдалося отримати: ${e instanceof Error ? e.message : e}`, mark: "bad" }] }); }
  };
  const priced = (spend: number, leads: number) => `${money(spend)}, лідів: ${leads}${leads ? `, лід ${money(spend / leads)}` : ""}`;
  let todayLeads = 0, weekSpend = 0;
  if (g) {
    await part("Сьогодні в рекламі", async () => {
      const today = await g<{ data: Insight[] }>(`${account}/insights`, { level: "campaign", fields: "campaign_name,spend,actions", date_preset: "today", limit: "50" });
      const rows: ReportRow[] = (today.data ?? []).map((r) => {
        const spend = Number(r.spend) || 0, leads = leadsFrom(r.actions);
        todayLeads += leads;
        return { label: r.campaign_name ?? "Кампанія", value: priced(spend, leads) };
      });
      return rows.length ? rows : [{ label: "Витрат сьогодні", value: "немає" }];
    });
    await part("Активні кампанії за весь час", async () => {
      const active = await g<{ data: Campaign[] }>(`${account}/campaigns`, { fields: "id,name", effective_status: '["ACTIVE"]', limit: "50" });
      const life: ReportRow[] = [];
      for (const c of active.data ?? []) {
        const ins = (await g<{ data: Insight[] }>(`${c.id}/insights`, { fields: "spend,actions,frequency", date_preset: "maximum" })).data?.[0];
        const spend = Number(ins?.spend) || 0, leads = leadsFrom(ins?.actions);
        life.push({ label: c.name, value: priced(spend, leads), mark: stopVerdict(spend, leads).stop ? "bad" : "ok" });
      }
      return life.length ? life : [{ label: "Активних кампаній", value: "немає" }];
    });
    // what works better: last 7 days, so a finished test still counts for a week
    await part("Оголошення: від найдешевшого ліда (7 днів)", async () => {
      const ads = await g<{ data: Insight[] }>(`${account}/insights`, { level: "ad", fields: "ad_name,spend,actions", date_preset: "last_7d", limit: "50" });
      const ranked = rankByLeadPrice((ads.data ?? []).map((r) => ({ name: r.ad_name ?? "Оголошення", spend: Number(r.spend) || 0, leads: leadsFrom(r.actions) })));
      return ranked.length ? ranked.slice(0, 8).map((r, i) => ({ label: r.name, value: priced(r.spend, r.leads), mark: r.leads === 0 ? "bad" : i === 0 ? "ok" : undefined })) : [{ label: "Показів за тиждень", value: "немає" }];
    });
    await part("Місця показу: від найдешевшого ліда (7 днів)", async () => {
      const pl = await g<{ data: Insight[] }>(`${account}/insights`, { fields: "spend,actions", breakdowns: "publisher_platform,platform_position", date_preset: "last_7d", limit: "50" });
      const ranked = rankByLeadPrice((pl.data ?? []).map((r) => ({ name: placementName(r.publisher_platform, r.platform_position), spend: Number(r.spend) || 0, leads: leadsFrom(r.actions) })));
      return ranked.length ? ranked.slice(0, 8).map((r, i) => ({ label: r.name, value: priced(r.spend, r.leads), mark: r.leads === 0 ? "bad" : i === 0 ? "ok" : undefined })) : [{ label: "Показів за тиждень", value: "немає" }];
    });
    await part("Втома аудиторії (7 днів)", async () => {
      const fr = await g<{ data: Insight[] }>(`${account}/insights`, { level: "campaign", fields: "campaign_name,frequency,spend", date_preset: "last_7d", limit: "50" });
      weekSpend = (fr.data ?? []).reduce((a, r) => a + (Number(r.spend) || 0), 0);
      const rows: ReportRow[] = (fr.data ?? []).map((r) => {
        const f = Number(r.frequency) || 0;
        return { label: r.campaign_name ?? "Кампанія", value: `${f.toLocaleString("uk-UA", { maximumFractionDigits: 1 })} показу на людину${f > TIRED_FREQUENCY ? " — аудиторія втомилась, час нового відео" : ""}`, mark: f > TIRED_FREQUENCY ? "wait" : "ok" };
      });
      return rows.length ? rows : [{ label: "Показів за тиждень", value: "немає" }];
    });
  } else {
    sections.push({ title: "Реклама", rows: [{ label: "Підключення до Meta", value: "ще не налаштоване", mark: "wait" }] });
  }

  // advertising → the site: the owner's UTM tags (campaign_events), counts only
  try {
    const { data: ev } = await admin.from("campaign_events").select("event, source, medium").gt("created_at", new Date(now.getTime() - 7 * DAY).toISOString()).in("event", ["visit", "apply_sent", "signup"]).limit(20000);
    const paid = (ev ?? []).filter((e) => isPaidMeta(e.source as string, e.medium as string));
    const n = (k: string) => paid.filter((e) => e.event === k).length;
    const visits = n("visit"), applied = n("apply_sent"), signups = n("signup");
    sections.push({ title: "Реклама → сайт (7 днів)", rows: [
      { label: "Переходів на сайт з реклами", value: String(visits) },
      { label: "Реєстрацій", value: String(signups) },
      { label: "Надісланих анкет автора", value: String(applied), mark: visits >= 30 && applied === 0 ? "wait" : undefined },
      { label: "Ціна однієї анкети з сайту", value: !g ? "без підключення до Meta не порахувати" : applied ? money(weekSpend / applied) : weekSpend ? `анкет немає, витрачено ${money(weekSpend)}` : "витрат немає" },
    ] });
  } catch { /* the report is best-effort */ }

  // the lead form: the lawyer's conditions (export, then delete in Meta within 30 days). Ліна never sees the leads
  const leadRows: ReportRow[] = [{ label: "Нових лідів сьогодні", value: g ? (todayLeads ? `${todayLeads} — вивантажте їх у Meta: «Форми для лідів»` : "немає") : "без підключення до Meta не видно", mark: todayLeads ? "wait" : undefined }];
  if (new Date(now.toLocaleString("en-US", { timeZone: "Europe/Kyiv" })).getDay() === 1)
    leadRows.push({ label: "Щотижневе нагадування", value: "Видаліть у Meta ліди, які ви вивантажили понад 30 днів тому (умова юриста).", mark: "wait" });
  sections.push({ title: "Ліди з форми", rows: leadRows });

  const paused = (logs ?? []).filter((l) => l.kind === "pause");
  const failed = count("pause_failed"), errors = count("error");
  sections.push({ title: "Що зробила Ліна", rows: [
    { label: "Перевірок кампаній за добу", value: String(count("check")) },
    { label: "Поставлено на паузу", value: paused.length ? paused.map((p) => `${p.campaign}: ${p.note}`).join("; ") : "нічого", mark: paused.length ? "wait" : "ok" },
    { label: "Не вдалося поставити на паузу", value: failed ? String(failed) : "немає", mark: failed ? "bad" : "ok" },
    { label: "Помилок перевірки", value: errors ? String(errors) : "немає", mark: errors ? "bad" : "ok" },
  ] });

  const fmt = (d: Date) => new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(d);
  const day = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long" }).format(now);
  const [regular, bold] = await Promise.all(["Regular", "Bold"].map(async (w) => new Uint8Array(await (await fetch(`${FONT}${w}.ttf`)).arrayBuffer())));
  const pdf = await buildReportPdf(pdfLib, fontkit, { regular, bold }, {
    heading: `Звіт Ліни за ${day}`,
    period: `З ${fmt(new Date(since))} до ${fmt(now)} (Київ)`,
    sections,
    note: "Лише цифри кабінету Meta, без даних із лід-форми. Ліна лише ставить на паузу за вашим правилом зупинки: 150 ₴ без лідів або, після 300 ₴, лід дорожчий за 150 ₴. Після перегляду натисніть «Переглянуто» в адмінці — звіт видалиться.",
  });
  const path = `lina/${date}.pdf`;
  const up = await admin.storage.from("robot-reports").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error(`звіт: ${up.error.message}`);
  const { error } = await admin.from("robot_reports").upsert({ agent: "lina", day: date, path, created_at: now.toISOString() }, { onConflict: "agent,day" });
  if (error) throw new Error(`звіт: ${error.message}`);
  if (force) return true;
  await setState(admin, "lina_report_date", date);
  await admin.from("meta_watch_log").delete().lt("at", new Date(now.getTime() - 30 * DAY).toISOString());
  return true;
}

const LINA_OFF = true;

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  if (req.method !== "POST" || !cronSecret || req.headers.get("x-cron-secret") !== cronSecret) return json({ error: "forbidden" }, 403);
  // ВИМКНЕНО (власниця, 11.12.2026): після блокування акаунта розробника Meta Ліна не звертається до Meta взагалі —
  // ні читання цифр, ні пауз, ні звітів. Увімкнути знову — лише рішенням власниці: прибрати цей рядок і задеплоїти.
  if (LINA_OFF) return json({ off: true });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({})) as { report?: string };
    const token = Deno.env.get("META_ACCESS_TOKEN") ?? "";
    const rawAccount = (Deno.env.get("META_AD_ACCOUNT_ID") ?? "").trim();
    const account = rawAccount ? (rawAccount.startsWith("act_") ? rawAccount : `act_${rawAccount}`) : "";
    const g = token && account ? graph(token, Deno.env.get("META_API_VERSION") ?? "v24.0") : null;
    const autoPause = (Deno.env.get("META_AUTO_PAUSE") ?? "on") !== "off";
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM") ?? "Sensoria <onboarding@resend.dev>";
    const send = async (mail: Mail) => {
      const to = await ownerEmails(admin);
      if (!resendKey || !to.length) return false;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, ...mail }),
      }).catch(() => null);
      return !!res?.ok;
    };
    const letter = (heading: string, text: string, rows: { label: string; value: string }[]) => {
      const blocks: EmailBlock[] = [{ type: "text", text }, { type: "details", rows }, { type: "button", label: "Відкрити Ads Manager", url: "https://adsmanager.facebook.com/" }];
      return { subject: `Sensoria: ${heading}`, ...renderBrandEmail({ preheader: heading, heading, blocks, reason: "Ви отримали цей лист як адміністратор Sensoria." }) };
    };

    const result: { checked: number; paused: string[]; report?: boolean; error?: string; configured: boolean } = { checked: 0, paused: [], configured: !!g };
    if (g && body.report !== "now") {
      try {
        const acct = await g<{ currency?: string; account_status?: number; spend_cap?: string; amount_spent?: string }>(account, { fields: "currency,account_status,spend_cap,amount_spent" });
        const currency = acct.currency;
        const today = kyivDate(new Date());
        // the urgent checks never block the stop rule below
        try {
          // urgent 1: the account itself (payment failed, disabled, under review) — one letter a day while it lasts
          const problem = accountProblem(acct.account_status);
          if (problem && (await getState(admin, "lina_account_date")) !== today &&
            await send(letter("Ліна: проблема з рекламним кабінетом", `Meta повідомляє: ${problem}. Поки це не вирішено, реклама може не показуватись. Перевірте «Оплата» і «Якість облікового запису» в Meta.`, [{ label: "Стан кабінету", value: problem }])))
            await setState(admin, "lina_account_date", today);
          // urgent 2: the account spending limit is 80% used — once per limit value
          const share = capShare(acct.spend_cap, acct.amount_spent);
          if (share != null && share >= CAP_WARN && (await getState(admin, "lina_cap_warned")) !== acct.spend_cap) {
            const cap = Number(acct.spend_cap) / 100, spent = Number(acct.amount_spent) / 100;
            if (await send(letter("Ліна: ліміт кабінету майже вичерпано", `Витрачено ${Math.round(share * 100)}% ліміту кабінету. Коли ліміт закінчиться, уся реклама зупиниться. Змінювати ліміт чи ні — вирішуєте ви, Ліна його не чіпає.`, [{ label: "Ліміт кабінету", value: money(cap) }, { label: "Уже витрачено", value: money(spent) }])))
              await setState(admin, "lina_cap_warned", acct.spend_cap!);
          }
          // urgent 3: an ad rejected by Meta or with issues — once per ad and state
          const flagged = await g<{ data: { id: string; name: string; effective_status: string; campaign?: { name?: string } }[] }>(`${account}/ads`, { fields: "id,name,effective_status,campaign{name}", effective_status: '["DISAPPROVED","WITH_ISSUES"]', limit: "50" });
          const fresh = [];
          for (const ad of flagged.data ?? []) if ((await getState(admin, `lina_ad_${ad.id}`)) !== ad.effective_status) fresh.push(ad);
          if (fresh.length && await send(letter(fresh.length === 1 ? "Ліна: Meta відхилила оголошення" : `Ліна: Meta відхилила оголошення (${fresh.length})`, "Ці оголошення не показуються або показуються з обмеженнями. Причину видно в Ads Manager біля оголошення. Ліна нічого в них не змінювала: тексти погоджував юрист, тож правки — лише з вашого рішення.",
            fresh.map((ad) => ({ label: `${ad.campaign?.name ?? "Кампанія"} · ${ad.name}`, value: ad.effective_status === "DISAPPROVED" ? "відхилено" : "є проблеми" })))))
            for (const ad of fresh) await setState(admin, `lina_ad_${ad.id}`, ad.effective_status);
        } catch (e) { await note(admin, { kind: "error", note: `сповіщення: ${e instanceof Error ? e.message : e}` }); }
        const active = await g<{ data: Campaign[] }>(`${account}/campaigns`, { fields: "id,name", effective_status: '["ACTIVE"]', limit: "50" });
        for (const c of active.data ?? []) {
          const ins = (await g<{ data: Insight[] }>(`${c.id}/insights`, { fields: "spend,actions", date_preset: "maximum" })).data?.[0];
          const total = Number(ins?.spend) || 0, totalLeads = leadsFrom(ins?.actions);
          // after an earlier pause the owner switched it on again: count only what came after that pause
          // (pauses made before 11.12.2026 left no saved totals — then the last pause in her own log is the start)
          let base = parseBase(await getState(admin, `lina_base_${c.id}`));
          if (!base) {
            const { data: last } = await admin.from("meta_watch_log").select("spend, leads").eq("kind", "pause").eq("campaign", c.name).order("at", { ascending: false }).limit(1).maybeSingle();
            if (last) base = { spend: Number(last.spend) || 0, leads: Number(last.leads) || 0 };
          }
          const { spend, leads } = sinceRestart(total, totalLeads, base);
          const v = stopVerdict(spend, leads);
          result.checked++;
          await note(admin, { kind: "check", campaign: c.name, spend, leads });
          if (!v.stop) continue;
          // the rule is in hryvnias: in another currency Ліна only writes, she does not pause
          const rows = [{ label: "Кампанія", value: c.name }, { label: base ? "Витрачено після останнього увімкнення" : "Витрачено за весь час", value: money(spend) }, { label: "Лідів", value: String(leads) }];
          if (!autoPause || currency !== "UAH") {
            const key = `lina_warned_${c.id}`;
            if ((await getState(admin, key)) === kyivDate(new Date())) continue;
            const why = currency !== "UAH" ? `Кабінет рахує в ${currency}, тому сама не зупиняла.` : "Автопаузу вимкнено, тому сама не зупиняла.";
            if (await send(letter("Ліна: спрацювало правило зупинки", `У кампанії «${c.name}» ${v.reason}. ${why} Рішення за вами.`, rows))) await setState(admin, key, kyivDate(new Date()));
            continue;
          }
          try {
            await g(c.id, { status: "PAUSED" }, true);
            result.paused.push(c.name);
            await note(admin, { kind: "pause", campaign: c.name, spend, leads, note: v.reason });
            await setState(admin, `lina_base_${c.id}`, JSON.stringify({ spend: total, leads: totalLeads }));
            await send(letter("Ліна поставила кампанію на паузу", `Кампанію «${c.name}» поставлено на паузу: ${v.reason}. Увімкнути знову можна в Ads Manager — тоді Ліна рахуватиме витрати й ліди з нуля. Більше нічого не змінено.`, rows));
          } catch (e) {
            await note(admin, { kind: "pause_failed", campaign: c.name, spend, leads, note: e instanceof Error ? e.message : String(e) });
            const key = `lina_pause_failed_${c.id}`;
            if ((await getState(admin, key)) !== kyivDate(new Date()) &&
              await send(letter("Ліна не змогла поставити кампанію на паузу", `У кампанії «${c.name}» ${v.reason}, але Meta не прийняла паузу. Зупиніть її, будь ласка, в Ads Manager.`, [...rows, { label: "Помилка", value: e instanceof Error ? e.message : String(e) }])))
              await setState(admin, key, kyivDate(new Date()));
          }
        }
      } catch (e) {
        // usually an expired token or lost access: one letter a day, not every hour
        const msg = e instanceof Error ? e.message : String(e);
        result.error = msg;
        await note(admin, { kind: "error", note: msg });
        if ((await getState(admin, "lina_error_date")) !== kyivDate(new Date()) &&
          await send(letter("Ліна не може перевірити рекламу", "Meta не відповіла на перевірку. Найчастіше це прострочений ключ доступу або знятий доступ до кабінету. Поки це не виправлено, правило зупинки не працює.", [{ label: "Помилка", value: msg }])))
          await setState(admin, "lina_error_date", kyivDate(new Date()));
      }
    }
    try { result.report = await eveningReport(admin, g, account, body.report === "now"); } catch (e) { await note(admin, { kind: "error", note: e instanceof Error ? e.message : String(e) }); console.error(e); }
    return json(result);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "error" }, 500);
  }
});
