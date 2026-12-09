import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMaterialReminderEmail, signReminderEmail } from "../../supabase/functions/_shared/authorReminderEmails.ts";

test("greeting with and without a name", () => {
  assert.match(signReminderEmail("Олена", "https://s").text, /Вітаємо, Олена!/);
  assert.match(signReminderEmail("  ", "https://s").text, /\nВітаємо!\n/);
  assert.doesNotMatch(firstMaterialReminderEmail("", "https://s").text, /Вітаємо, !/);
});

test("the first-material letter does not name a number of days (lawyer, 09.12)", () => {
  const t = firstMaterialReminderEmail("Олена", "https://s").text;
  assert.match(t, /уже відкрито/);
  assert.doesNotMatch(t, /тижн|днів/);
});

test("the login link is the brand button, not a bare link in the text", () => {
  const { html } = signReminderEmail("Олена", "https://sensoria.courses");
  assert.match(html, /Увійти в кабінет автора/);
  assert.match(html, /href="https:\/\/sensoria\.courses\/author-login"/);
});

test("letters only 10:00–18:59 Kyiv", async () => {
  const { isReminderHour } = await import("../../supabase/functions/_shared/authorReminderEmails.ts");
  assert.equal(isReminderHour(new Date("2026-12-09T08:15:00Z")), true);  // 10:15 Kyiv (UTC+2)
  assert.equal(isReminderHour(new Date("2026-12-09T16:15:00Z")), true);  // 18:15
  assert.equal(isReminderHour(new Date("2026-12-09T17:15:00Z")), false); // 19:15
  assert.equal(isReminderHour(new Date("2026-12-09T01:15:00Z")), false); // 03:15
  assert.equal(isReminderHour(new Date("2026-07-09T07:15:00Z")), true);  // 10:15 summer time (UTC+3)
});
