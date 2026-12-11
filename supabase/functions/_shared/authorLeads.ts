// Leads from the Meta lead form «Автори — грудень 2026» (ads «Автори 2»). The helper (author-review) takes them from
// Meta every hour, saves each as an author application (source 'meta', no AI and no chat in between) and sends a short
// series: the invitation at once (in the daytime), a reminder on day 2, the last letter on day 5 — only while the person
// has not created the author account and has not asked us to stop. Texts: for the lawyer, see
// docs/legal/author-leads-emails-2026-12-10.md. Plain rules, tested in src/utils/authorLeads.test.ts.
import { renderBrandEmail } from "./brandEmail.ts";
import { OPERATOR } from "./operator.ts";

/** one answer of a Meta lead: field name and its values, as the Graph API returns them */
export type MetaField = { name: string; values?: string[] };
export type MetaLead = { id: string; created_time?: string; field_data?: MetaField[] };

/** what goes into author_applications */
export type LeadApplication = {
  meta_lead_id: string; name: string; email: string; phone: string | null; profession: string;
  experience: string | null; formats: string[]; ready: "yes" | "partly" | "no" | null;
};

// the answer options of the Meta form (marketing/meta-ads-launch-2026-12-09.md, этап 4)
const PROFESSIONS = ["Психолог", "Психотерапевт", "Психосоматолог", "Арт- чи тілесний терапевт", "Викладач медитацій чи дихальних практик", "Коуч", "Інше"];
const EXPERIENCE = ["До 1 року", "1–3 роки", "3–5 років", "Понад 5 років"];
const FORMATS: Record<string, string> = { "програма": "program", "гайд": "guide", "медитація": "meditation" };
const READY: Record<string, "yes" | "partly" | "no"> = { "так, є готові": "yes", "частково": "partly", "ні, створю на платформі": "no" };

/** Meta may send an option as its key («1–3_роки») — compare by plain words */
const norm = (s: string) => s.replace(/_/g, " ").replace(/[-‐-―]/g, "–").replace(/\s+/g, " ").trim().toLowerCase();
const same = (a: string, b: string) => norm(a) === norm(b) || norm(a).replace(/–/g, "-") === norm(b).replace(/–/g, "-");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** the options of «Ваш фах» in the Meta form — the owner picks the same in «Додати ліда» */
export const LEAD_PROFESSIONS = PROFESSIONS;

/** «Додати ліда» in the admin panel (11.12.2026: the robot no longer reads Meta): the owner copies the name and the
 *  e-mail from Meta's own notice. Returns the row to save, or the reason it can't be saved. */
export function manualLead(nameIn: string, emailIn: string, professionIn?: string):
  { ok: true; row: { name: string; email: string; profession: string } } | { ok: false; error: string } {
  const email = String(emailIn ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 160) return { ok: false, error: "Перевірте email." };
  let name = String(nameIn ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (name.length < 3) name = "Автор Sensoria";
  const p = PROFESSIONS.find((x) => same(x, String(professionIn ?? "")));
  return { ok: true, row: { name, email, profession: p ?? "Не вказано у формі" } };
}

/** a Meta lead → an application row; null when there is no usable e-mail (nobody to write to) */
export function leadToApplication(lead: MetaLead): LeadApplication | null {
  const fields = lead.field_data ?? [];
  const first = (...names: string[]) => {
    const f = fields.find((x) => names.includes(x.name.toLowerCase()));
    return String(f?.values?.[0] ?? "").trim();
  };
  const email = first("email", "e-mail").toLowerCase();
  if (!EMAIL.test(email) || email.length > 160) return null;
  let name = first("full_name", "name");
  if (!name) name = [first("first_name"), first("last_name")].filter(Boolean).join(" ");
  const phone = first("phone_number", "phone").slice(0, 30) || null;

  let profession = "", experience: string | null = null, ready: LeadApplication["ready"] = null;
  const formats: string[] = [];
  // the questions of our own: recognised by the answer, not by the question key (Meta builds the key from the text)
  for (const f of fields) {
    for (const raw of f.values ?? []) {
      const v = String(raw);
      const p = PROFESSIONS.find((x) => same(x, v));
      if (p && !profession) { profession = p; continue; }
      const e = EXPERIENCE.find((x) => same(x, v));
      if (e) { experience = e; continue; }
      const fm = Object.keys(FORMATS).find((x) => same(x, v));
      if (fm && !formats.includes(FORMATS[fm])) { formats.push(FORMATS[fm]); continue; }
      const r = Object.keys(READY).find((x) => same(x, v));
      if (r) ready = READY[r];
    }
  }
  return {
    meta_lead_id: String(lead.id),
    name: (name.length >= 3 ? name : "Автор Sensoria").slice(0, 120),
    email,
    phone,
    profession: profession || "Не вказано у формі",
    experience,
    formats,
    ready,
  };
}

// ── the letters ──
const hello = (name: string) => {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first && first !== "Автор" ? `Вітаємо, ${first}!` : "Вітаємо!";
};
const reason = "Ви отримали цей лист, бо залишили заявку автора Sensoria у формі в Facebook чи Instagram.";
const stop = `Питання — відповідайте на цей лист або пишіть ${OPERATOR.email}. Якщо ви передумали, відповідайте «ні» — і ми більше не писатимемо щодо цієї заявки.`;
// lawyer 10.12.2026: the cash register (ПРРО) is named before the contract — it is the author's own cost
const money =
  "Щоб продавати матеріали, потрібні ФОП з рахунком у monobank і власна каса ПРРО (наприклад, Checkbox) — через неї покупці отримують чеки. Підключення оплат — за анкетою банку, рішення ухвалює банк. Оплата надходить на ваш рахунок ФОП у monobank, а тариф Sensoria банк переказує окремим платежем за вашим дорученням. Безкоштовний матеріал можна опублікувати й без ФОП.";
const tariff = "Тариф платформи — 30% за продажі з каталогу, 15% — за вашим посиланням. Комісію еквайрингу утримує банк. Без абонплати.";
/** the personal link: a random code only, no name or e-mail in the address */
export const leadLink = (site: string, token: string) => `${site}/author-signup?lead=${encodeURIComponent(token)}`;
/** one click stops the series (lawyer 10.12.2026: a simple way to refuse is required by law) */
export const leadStopLink = (site: string, token: string) => `${site}/for-authors/stop?code=${encodeURIComponent(token)}`;
const stopLink = (site: string, token: string) => ({ type: "link" as const, label: "Більше не писати мені щодо заявки", url: leadStopLink(site, token) });

type Mail = { subject: string; html: string; text: string };

/** day 0: the invitation */
export function leadInviteEmail(name: string, site: string, token: string): Mail {
  const subject = "Ваша заявка автора Sensoria: наступний крок";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Ваші відповіді з форми збережені — лишилося створити акаунт автора.",
      heading: "Дякуємо за заявку!",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Ви залишили заявку автора Sensoria у формі в Facebook чи Instagram. Ваші відповіді з форми вже збережені — заповнювати їх ще раз не потрібно." },
        { type: "text", text: "Наступний крок — створити акаунт автора: обрати напрями, придумати пароль і ознайомитися з договором. Це займе кілька хвилин." },
        { type: "button", label: "Створити акаунт автора", url: leadLink(site, token) },
        { type: "text", text: "Потім ви підтвердите пошту, підпишете договір кодом з листа й допишете освіту та плани. Після цього ми розглянемо заявку й відкриємо кабінет — у ньому можна створити перший гайд, медитацію чи програму." },
        { type: "text", text: money },
        { type: "text", text: tariff },
        { type: "note", text: stop },
        stopLink(site, token),
      ],
      reason,
    }),
  };
}

/** day 2: a gentle reminder */
export function leadReminderEmail(name: string, site: string, token: string): Mail {
  const subject = "Ваша заявка автора Sensoria збережена";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Лишилося створити акаунт автора — відповіді з форми вже збережені.",
      heading: "Продовжимо?",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Кілька днів тому ви залишили заявку автора Sensoria. Ваші відповіді збережені — лишилося створити акаунт автора: обрати напрями й придумати пароль." },
        { type: "button", label: "Створити акаунт автора", url: leadLink(site, token) },
        { type: "text", text: "Є запитання чи зручніше поговорити? Відповідайте на цей лист — ми напишемо вам." },
        { type: "note", text: stop },
        stopLink(site, token),
      ],
      reason,
    }),
  };
}

/** day 5: the last letter about this application */
export function leadLastEmail(name: string, site: string, token: string): Mail {
  const subject = "Останній лист щодо вашої заявки автора Sensoria";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Не хочемо надокучати: це останній лист щодо вашої заявки.",
      heading: "Чи ще актуально?",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Не хочемо надокучати, тому це останній лист щодо вашої заявки автора Sensoria. Якщо ви ще хочете стати автором, посилання нижче працює." },
        { type: "button", label: "Створити акаунт автора", url: leadLink(site, token) },
        { type: "text", text: "Якщо ні — нічого робити не потрібно: листів щодо цієї заявки більше не буде. Дані заявки ми видалимо через 30 днів після її подання." },
        { type: "note", text: `Питання — відповідайте на цей лист або пишіть ${OPERATOR.email}.` },
      ],
      reason,
    }),
  };
}

/** which letter is due now: 0 → invitation, 1 → reminder (2+ days after the invitation), 2 → last (3+ days after the
 *  reminder); null → nothing (the series is over or not yet due) */
export function leadLetterDue(sent: number, lastSentAt: string | null, now: Date): 0 | 1 | 2 | null {
  if (sent <= 0) return 0;
  if (!lastSentAt) return null;
  const since = now.getTime() - new Date(lastSentAt).getTime();
  if (sent === 1 && since >= 2 * 86_400_000) return 1;
  if (sent === 2 && since >= 3 * 86_400_000) return 2;
  return null;
}
