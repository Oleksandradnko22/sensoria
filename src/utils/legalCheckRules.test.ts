import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTHOR_POST_RULES, checkText, OWN_TEXT_RULES, SITE_EXTRA_RULES } from "../../supabase/functions/_shared/legalCheckRules.ts";

const site = [...OWN_TEXT_RULES, ...SITE_EXTRA_RULES];
const labels = (text: string, rules = site) => checkText(text, "t", rules).map((h) => h.label);

test("forbidden claims are found", () => {
  assert.deepEqual(labels("Ця програма вилікує тривогу"), ["обіцянка результату"]);
  assert.deepEqual(labels("Тест визначить ваш діагноз"), ["медицина (ліки, діагноз, лікування)"]);
  assert.deepEqual(labels("Медитація замість психолога"), ["заміна фахівця"]);
  assert.deepEqual(labels("Дешевше, ніж сесія у психолога"), ["заміна фахівця"]);
  assert.deepEqual(labels("Тест засновано на GAD-7"), ["шкали тестів (GAD-7, PSS, MBI) чи «науково доведено»"]);
  assert.deepEqual(labels("Sensoria — психологічна допомога онлайн"), ["«психологічна допомога онлайн» — Sensoria так себе не називає"]);
  assert.deepEqual(labels("monobank ділить оплату між автором і платформою"), ["«ділить» про оплату"]);
  assert.deepEqual(labels("Готово 🎉"), ["емодзі"]);
});

test("the required wording passes", () => {
  assert.deepEqual(labels("Короткий тест-орієнтир, не діагноз."), []);
  assert.deepEqual(labels("Матеріал не замінює консультацію фахівця і не є медичною діагностикою."), []);
  assert.deepEqual(labels("Оплата надходить на ваш рахунок ФОП у monobank. Тариф Sensoria банк переказує окремим платежем за вашим дорученням."), []);
  assert.deepEqual(labels("Немає обіцянок «вилікувати» чи гарантованого результату"), []);
});

test("lines explaining the rules, quotes, plain signs and marked exceptions pass", () => {
  assert.deepEqual(labels("Не пишіть «вилікує», «діагноз» чи GAD-7."), []);
  assert.deepEqual(labels("Оцінка 4.8 ★ · ♡ Зберегти · ▶ Почати"), []);
  assert.deepEqual(labels("Тест визначить ваш діагноз // legal-ok"), []);
});

test("social drafts may have emoji, the site may not", () => {
  assert.deepEqual(labels("Нова добірка 🌿", OWN_TEXT_RULES), []);
  assert.deepEqual(labels("Нова добірка 🌿"), ["емодзі"]);
});

test("author posts: claims are found, emoji and crisis words are left to the site filter", () => {
  assert.deepEqual(labels("За 10 днів вилікуєте безсоння 💜", AUTHOR_POST_RULES), ["обіцянка результату"]);
  assert.deepEqual(labels("Пишу про досвід, без ліків і діагнозів 💜", AUTHOR_POST_RULES), []);
});

test("a hit points to the line", () => {
  const [h] = checkText("перший рядок\nдругий: вилікує", "f.md", OWN_TEXT_RULES);
  assert.equal(h.line, 2);
  assert.match(h.snippet, /вилікує/);
});
