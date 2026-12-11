import { test } from "node:test";
import assert from "node:assert/strict";
import { leadInviteEmail, leadLastEmail, leadLetterDue, leadLink, leadReminderEmail, leadToApplication, manualLead } from "../../supabase/functions/_shared/authorLeads.ts";

const lead = (fields: Record<string, string>) => ({ id: "L1", field_data: Object.entries(fields).map(([name, v]) => ({ name, values: [v] })) });

test("a Meta lead becomes an application: answers recognised by their text", () => {
  const a = leadToApplication(lead({
    email: " Olena@Example.com ", full_name: "Олена Коваль", phone_number: "+380501112233",
    "хто_ви_за_фахом?": "Психотерапевт", "досвід_роботи": "1–3_роки", "скільки_у_вас_зараз_постійних_клієнтів?": "5–20",
    "що_плануєте_створювати": "Гайд", "чи_є_готові_матеріали?": "Частково",
  }));
  assert.deepEqual(a, {
    meta_lead_id: "L1", name: "Олена Коваль", email: "olena@example.com", phone: "+380501112233",
    profession: "Психотерапевт", experience: "1–3 роки", formats: ["guide"], ready: "partly",
  });
});

test("the number of clients is not taken for the experience; «Ще не знаю» leaves no format", () => {
  const a = leadToApplication(lead({ email: "a@b.co", full_name: "Ірина Мельник", q1: "Коуч", q2: "Понад 5 років", q3: "1–5", q4: "Ще не знаю", q5: "Так, є готові" }));
  assert.equal(a?.experience, "Понад 5 років");
  assert.deepEqual(a?.formats, []);
  assert.equal(a?.ready, "yes");
});

test("no e-mail → nothing to save; no profession → a plain mark", () => {
  assert.equal(leadToApplication(lead({ full_name: "Без Пошти" })), null);
  assert.equal(leadToApplication(lead({ email: "not-an-email", full_name: "Хтось Там" })), null);
  const a = leadToApplication(lead({ email: "x@y.ua", full_name: "Я" }));
  assert.equal(a?.profession, "Не вказано у формі");
  assert.equal(a?.name, "Автор Sensoria");
});

test("the personal link carries only the random code", () => {
  const url = leadLink("https://sensoria.courses", "0b8f8a3e-1b2c-4d5e-8f90-123456789abc");
  assert.equal(url, "https://sensoria.courses/author-signup?lead=0b8f8a3e-1b2c-4d5e-8f90-123456789abc");
  const { html } = leadInviteEmail("Олена Коваль", "https://sensoria.courses", "0b8f8a3e-1b2c-4d5e-8f90-123456789abc");
  assert.match(html, /href="https:\/\/sensoria\.courses\/author-signup\?lead=0b8f8a3e/);
  assert.doesNotMatch(html, /olena|Коваль<\/a>/i);
});

test("letters greet by first name and keep the approved wording", () => {
  const inv = leadInviteEmail("Олена Коваль", "https://s", "t").text;
  assert.match(inv, /Вітаємо, Олена!/);
  assert.match(inv, /Тариф платформи — 30% за продажі з каталогу, 15% — за вашим посиланням\. Комісію еквайрингу утримує банк\./);
  assert.match(inv, /Оплата надходить на ваш рахунок ФОП у monobank/);
  assert.match(inv, /власна каса ПРРО \(наприклад, Checkbox\)/);
  assert.match(leadInviteEmail("Автор Sensoria", "https://s", "t").text, /\nВітаємо!\n/);
  for (const t of [inv, leadReminderEmail("Олена", "https://s", "t").text, leadLastEmail("Олена", "https://s", "t").text]) {
    assert.doesNotMatch(t, /ділит|лікуван|терапі[яю] |діагноз|гарантован|замість психолога|одразу/i);
  }
  assert.match(leadLastEmail("Олена", "https://s", "t").text, /останній лист/);
  assert.match(leadLastEmail("Олена", "https://s", "t").text, /видалимо через 30 днів після її подання/);
});

test("letters 1 and 2 have the one-click «stop» link with the same code; the last one does not need it", () => {
  for (const f of [leadInviteEmail, leadReminderEmail]) {
    const { html, text } = f("Олена", "https://sensoria.courses", "abc-123");
    assert.match(html, /<a href="https:\/\/sensoria\.courses\/for-authors\/stop\?code=abc-123"[^>]*>Більше не писати мені щодо заявки<\/a>/);
    assert.match(text, /Більше не писати мені щодо заявки: https:\/\/sensoria\.courses\/for-authors\/stop\?code=abc-123/);
  }
  assert.doesNotMatch(leadLastEmail("Олена", "https://s", "t").html, /for-authors\/stop/);
});

test("the series: invitation, day 2, day 5, then nothing", () => {
  const now = new Date("2026-12-15T10:00:00Z");
  const at = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  assert.equal(leadLetterDue(0, null, now), 0);
  assert.equal(leadLetterDue(1, at(1), now), null);
  assert.equal(leadLetterDue(1, at(2), now), 1);
  assert.equal(leadLetterDue(2, at(2), now), null);
  assert.equal(leadLetterDue(2, at(3), now), 2);
  assert.equal(leadLetterDue(3, at(30), now), null);
});

test("«Додати ліда»: email checked, short name replaced, profession only from the form's list", () => {
  assert.deepEqual(manualLead("  Олена   Коваль ", " Olena@Example.com ", "Психотерапевт"), { ok: true, row: { name: "Олена Коваль", email: "olena@example.com", profession: "Психотерапевт" } });
  assert.equal(manualLead("Оля", "not-an-email").ok, false);
  const r = manualLead("Я", "a@b.ua", "щось своє");
  assert.ok(r.ok && r.row.name === "Автор Sensoria" && r.row.profession === "Не вказано у формі");
});
