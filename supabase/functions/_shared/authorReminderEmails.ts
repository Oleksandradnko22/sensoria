// Reminder letters to authors who stopped halfway (author-review, task «нагадування»). Each is sent once.
// Sent only when the secret AUTHOR_REMINDERS=on: the texts must be approved by the lawyer first.
import { brandFromText } from "./brandEmail.ts";
import { OPERATOR } from "./operator.ts";

/** «Вітаємо, Ім'я!» or just «Вітаємо!» when the profile has no name */
const hello = (name: string) => (name.trim() ? `Вітаємо, ${name.trim()}!` : "Вітаємо!");

const reason = "Ви отримали цей лист, бо зареєструвалися як автор на Sensoria. Таке нагадування ми надсилаємо лише один раз.";

/** registered as an author 3+ days ago and has not signed the offer */
export function signReminderEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const text = `${hello(name)}\n\nВи почали реєстрацію автора на Sensoria. Лишився один крок: підписати договір автора кодом з листа. Увійдіть: ${site}/author-login — кабінет покаже, що зробити.\n\nПісля підпису ми розглянемо вашу анкету й відкриємо кабінет.\n\nПитання — відповідайте на цей лист або пишіть ${OPERATOR.email}.`;
  return { subject: "Лишився один крок до кабінету автора Sensoria", ...brandFromText("Лишився один крок", text, reason) };
}

/** cabinet opened 14+ days ago and no material yet */
export function firstMaterialReminderEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const text = `${hello(name)}\n\nВаш кабінет автора на Sensoria уже відкрито. Почати можна з безкоштовного гайду чи медитації, ФОП для цього не потрібен. У кабінеті є покрокові відеоінструкції. Увійдіть: ${site}/author-login\n\nПитання — відповідайте на цей лист або пишіть ${OPERATOR.email}.`;
  return { subject: "Ваш перший матеріал на Sensoria", ...brandFromText("Ваш перший матеріал", text, reason) };
}
