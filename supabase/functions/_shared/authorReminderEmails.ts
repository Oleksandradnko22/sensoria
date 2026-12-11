// Reminder letters to authors who stopped halfway (author-review, task «нагадування»). Each is sent once, only in the
// daytime (isReminderHour). Texts approved by the lawyer 09.12.2026 (docs/legal/author-reminders-review-2026-12-09.md);
// the login link is the brand button, as in the sign-up confirmation letter.
import { renderBrandEmail } from "./brandEmail.ts";
import { OPERATOR } from "./operator.ts";

/** «Вітаємо, Ім'я!» or just «Вітаємо!» when the profile has no name */
const hello = (name: string) => (name.trim() ? `Вітаємо, ${name.trim()}!` : "Вітаємо!");

const reason = "Ви отримали цей лист, бо зареєструвалися як автор на Sensoria. Таке нагадування ми надсилаємо лише один раз.";
const questions = `Питання — відповідайте на цей лист або пишіть ${OPERATOR.email}.`;

/** letters go out 10:00–18:59 Kyiv time, not at night */
export function isReminderHour(now: Date): boolean {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", hour: "2-digit", hour12: false }).format(now));
  return h >= 10 && h < 19;
}

/** registered as an author 3+ days ago and has not signed the offer */
export function signReminderEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const subject = "Лишився один крок до кабінету автора Sensoria";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Підпишіть договір автора кодом з листа — і ми розглянемо вашу анкету.",
      heading: "Лишився один крок",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Ви почали реєстрацію автора на Sensoria. Лишився один крок: підписати договір автора кодом з листа. Увійдіть — кабінет покаже, що зробити." },
        { type: "button", label: "Увійти в кабінет автора", url: `${site}/author-login` },
        { type: "text", text: "Після підпису ми розглянемо вашу анкету й відкриємо кабінет." },
        { type: "note", text: questions },
      ],
      reason,
    }),
  };
}

/** cabinet opened 14+ days ago and no material yet */
export function firstMaterialReminderEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const subject = "Ваш перший матеріал на Sensoria";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Почати можна з безкоштовного гайду чи медитації, ФОП не потрібен.",
      heading: "Ваш перший матеріал",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Ваш кабінет автора на Sensoria уже відкрито. Почати можна з безкоштовного гайду чи медитації, ФОП для цього не потрібен. У кабінеті є покрокові відеоінструкції." },
        { type: "button", label: "Увійти в кабінет автора", url: `${site}/author-login` },
        { type: "note", text: questions },
      ],
      reason,
    }),
  };
}

// ── супровід першого матеріалу (owner 12.12.2026): one letter each, the helper's task «супровід» ──
// lawyer 12.12.2026: the standard line of service letters under the agreement (no «unsubscribe» needed)
const onceReason = "Ви отримали цей лист, бо ви автор Sensoria.";

/** cabinet opened 7–10 days ago (lawyer: «минув тиждень» must be true) and no material yet. The platform never takes
 *  part in the content (the author is responsible for it): we only show the tools. */
export function whatStopsEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const subject = "Що заважає почати?";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Підкажемо, з чого почати, — просто відповідайте на цей лист.",
      heading: "Як вам кабінет автора?",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: "Минув тиждень, відколи ми відкрили ваш кабінет автора. Перший матеріал — найважчий крок: незрозуміло, з чого почати, або просто бракує часу." },
        { type: "text", text: "Напишіть у відповідь одним реченням, що заважає, — підкажемо. Якщо зручніше, домовимося про коротку онлайн-зустріч: покажемо, як працюють конструктор і студія, і з якого формату найлегше почати. Зміст матеріалу — ваш." },
        { type: "button", label: "Увійти в кабінет автора", url: `${site}/author-login` },
        { type: "note", text: questions },
      ],
      reason: onceReason,
    }),
  };
}

/** the author's first material is in the catalogue (lawyer: only when it really is there, not link-only) */
export function firstPublishedEmail(name: string, site: string, title: string, paid: boolean): { subject: string; html: string; text: string } {
  const subject = "Ваш перший матеріал опубліковано";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Вітаємо! Ваш матеріал уже в каталозі Sensoria.",
      heading: "Вітаємо з першою публікацією!",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: `Ваш матеріал «${title}» уже в каталозі Sensoria.` },
        { type: "text", text: paid
          ? "Порада: поділіться посиланням на матеріал зі своїми клієнтами — наприклад, як підтримкою між сесіями. За покупки за вашим посиланням тариф платформи — 15% замість 30%. Посилання — у кабінеті автора."
          : "Порада: поділіться посиланням на матеріал зі своїми клієнтами — наприклад, як підтримкою між сесіями. Посилання — у кабінеті автора." },
        { type: "button", label: "Відкрити кабінет автора", url: `${site}/author-login` },
        { type: "note", text: questions },
      ],
      reason: onceReason,
    }),
  };
}

/** the first paid purchase of the author's material */
export function firstSaleEmail(name: string, site: string, title: string): { subject: string; html: string; text: string } {
  const subject = "Ваш перший продаж на Sensoria";
  return {
    subject,
    ...renderBrandEmail({
      preheader: "Хтось придбав ваш матеріал — вітаємо!",
      heading: "Перший продаж!",
      blocks: [
        { type: "text", text: hello(name) },
        { type: "text", text: `Хтось придбав ваш матеріал «${title}». Вітаємо з першим продажем на Sensoria!` },
        { type: "text", text: "Оплата надходить на ваш рахунок ФОП у monobank. Деталі продажу — у кабінеті автора." },
        { type: "text", text: "Наступний крок: розкажіть про матеріал своїм клієнтам або почніть другий — у кабінеті все поруч." },
        { type: "button", label: "Відкрити кабінет автора", url: `${site}/author-login` },
        { type: "note", text: questions },
      ],
      reason: onceReason,
    }),
  };
}

/** which «супровід» letter is due for one author now, if any (plain rule, tested) */
export function nudgeDue(a: { approvedAt: string | null; hasContent: boolean; published: boolean; sold: boolean; sent: Set<string> }, now: Date):
  "what_stops" | "first_published" | "first_sale" | null {
  if (!a.approvedAt) return null;
  // publication first, the sale an hour later at the earliest
  if (a.published && !a.sent.has("first_published")) return "first_published";
  if (a.sold && !a.sent.has("first_sale")) return "first_sale";
  const open = now.getTime() - new Date(a.approvedAt).getTime();
  const day = 86_400_000;
  // days 7–10 only, so that «минув тиждень» is true (no backlog of older authors); day 14 has its own reminder
  if (!a.hasContent && open >= 7 * day && open < 11 * day && !a.sent.has("what_stops") && !a.sent.has("first_material")) return "what_stops";
  return null;
}
