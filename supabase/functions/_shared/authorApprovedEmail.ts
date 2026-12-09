// The letter «Ваш кабінет автора на Sensoria відкрито» for the automatic review (author-review). The same words as the
// «Схвалити» button in admin-data → approveAuthor; here the login link is the brand button, as in the confirmation letter.
import { renderBrandEmail } from "./brandEmail.ts";
import { OPERATOR } from "./operator.ts";

export function authorApprovedEmail(name: string, site: string): { subject: string; html: string; text: string } {
  return {
    subject: "Ваш кабінет автора на Sensoria відкрито",
    ...renderBrandEmail({
      preheader: "Готувати програми, гайди й медитації можна одразу.",
      heading: "Кабінет автора відкрито",
      blocks: [
        { type: "text", text: name.trim() ? `Вітаємо, ${name.trim()}!` : "Вітаємо!" },
        { type: "text", text: "Ваш кабінет автора на Sensoria відкрито." },
        { type: "button", label: "Увійти в кабінет автора", url: `${site}/author-login` },
        { type: "text", text: "Готувати програми, гайди й медитації можна одразу, ФОП для цього не потрібен. Продавати — лише як ФОП з рахунком у monobank і касою ПРРО: так вимагає банк. Покрокова інструкція — у кабінеті, розділ «Фінанси»." },
        { type: "note", text: `Питання — відповідайте на цей лист або пишіть ${OPERATOR.email}.` },
      ],
      reason: "Ви отримали цей лист, бо зареєструвалися як автор на Sensoria.",
    }),
  };
}
