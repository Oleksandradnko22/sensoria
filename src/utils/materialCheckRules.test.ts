import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMaterial, textsOf } from "../../supabase/functions/_shared/materialCheckRules.ts";

const labels = (text: string) => checkMaterial([{ where: "урок", text }]).map((h) => h.label);

test("a calm text has no hits", () => {
  assert.deepEqual(labels("Сядьте зручно, зробіть кілька повільних вдихів і помітьте, що відчуваєте в тілі."), []);
});

test("promises, medicines, replacing a specialist", () => {
  assert.match(labels("Ця практика вилікує тривогу назавжди").join(), /обіцянка/);
  assert.match(labels("Розповімо, які ліки допомагають").join(), /медицина/);
  assert.match(labels("Без таблеток і антидепресантів").join(), /медицина/);
  assert.match(labels("Це працює замість психолога").join(), /заміна фахівця/);
});

test("«це не діагноз» is not a hit, «ваш діагноз» is", () => {
  assert.deepEqual(labels("Тест — орієнтир, це не діагноз."), []);
  assert.match(labels("Поставимо вам діагноз").join(), /медицина/);
});

test("scales, crisis topics and emoji", () => {
  assert.match(labels("Тест за шкалою GAD-7").join(), /шкали/);
  assert.match(labels("Методика PSS-10").join(), /шкали/);
  assert.match(labels("думки про суїцид").join(), /кризова/);
  assert.match(labels("Гарного дня 🌿").join(), /емодзі/);
});

test("the snippet shows where the word is", () => {
  const [h] = checkMaterial([{ where: "опис", text: "Курс, який гарантовано змінить ваше життя" }]);
  assert.equal(h.where, "опис");
  assert.match(h.snippet, /гарантовано/);
});

test("textsOf takes text from blocks and skips links and ids", () => {
  const t = textsOf({ id: "x", blocks: [{ type: "text", text: "Вправа" }, { image_url: "https://a/b.png", caption: "Підпис" }] });
  assert.deepEqual(t, ["Вправа", "Підпис"]);
});
