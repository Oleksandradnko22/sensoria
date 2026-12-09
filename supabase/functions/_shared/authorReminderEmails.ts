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
