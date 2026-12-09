import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMaterialReminderEmail, signReminderEmail } from "../../supabase/functions/_shared/authorReminderEmails.ts";

test("greeting with and without a name", () => {
  assert.match(signReminderEmail("Олена", "https://s").text, /\nВітаємо, Олена!\n/);
  assert.match(signReminderEmail("  ", "https://s").text, /\nВітаємо!\n/);
  assert.doesNotMatch(firstMaterialReminderEmail("", "https://s").text, /Вітаємо, !/);
});

test("the first-material letter does not name a number of days (lawyer, 09.12)", () => {
  const t = firstMaterialReminderEmail("Олена", "https://s").text;
  assert.match(t, /уже відкрито/);
  assert.doesNotMatch(t, /тижн|днів/);
});
