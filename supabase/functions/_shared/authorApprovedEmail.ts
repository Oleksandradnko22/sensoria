// The letter «Ваш кабінет автора на Sensoria відкрито» for the automatic review (author-review). The SAME text as the
// «Схвалити» button in admin-data → approveAuthor: change both together.
import { brandFromText } from "./brandEmail.ts";
import { OPERATOR } from "./operator.ts";

export function authorApprovedEmail(name: string, site: string): { subject: string; html: string; text: string } {
  const text = `Вітаємо, ${name}!\n\nВаш кабінет автора на Sensoria відкрито. Увійдіть: ${site}/author-login\n\nГотувати програми, гайди й медитації можна одразу, ФОП для цього не потрібен. Продавати — лише як ФОП з рахунком у monobank і касою ПРРО: так вимагає банк. Покрокова інструкція — у кабінеті, розділ «Фінанси».\n\nПитання — відповідайте на цей лист або пишіть ${OPERATOR.email}.`;
  return { subject: "Ваш кабінет автора на Sensoria відкрито", ...brandFromText("Кабінет автора відкрито", text, "Ви отримали цей лист, бо зареєструвалися як автор на Sensoria.") };
}
