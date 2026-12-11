import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMaterialReminderEmail, firstPublishedEmail, firstSaleEmail, nudgeDue, signReminderEmail, whatStopsEmail } from "../../supabase/functions/_shared/authorReminderEmails.ts";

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

test("супровід: which letter is due", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const base = { approvedAt: "2026-12-11T12:00:00Z", hasContent: false, published: false, sold: false, sent: new Set<string>() };
  assert.equal(nudgeDue(base, now), "what_stops"); // day 9
  assert.equal(nudgeDue({ ...base, approvedAt: "2026-12-09T13:00:00Z" }, now), "what_stops"); // day 10
  assert.equal(nudgeDue({ ...base, approvedAt: "2026-12-09T11:00:00Z" }, now), null); // day 11: «минув тиждень» no longer true
  assert.equal(nudgeDue({ ...base, approvedAt: "2026-12-16T12:00:00Z" }, now), null); // day 4
  assert.equal(nudgeDue({ ...base, approvedAt: "2026-12-01T12:00:00Z" }, now), null); // day 19: the 14-day reminder's turn
  assert.equal(nudgeDue({ ...base, sent: new Set(["what_stops"]) }, now), null);
  assert.equal(nudgeDue({ ...base, hasContent: true }, now), null); // a draft is enough
  assert.equal(nudgeDue({ ...base, approvedAt: null }, now), null);
  const pub = { ...base, hasContent: true, published: true, sold: true };
  assert.equal(nudgeDue(pub, now), "first_published");
  assert.equal(nudgeDue({ ...pub, sent: new Set(["first_published"]) }, now), "first_sale");
  assert.equal(nudgeDue({ ...pub, sent: new Set(["first_published", "first_sale"]) }, now), null);
});

test("супровід letters: wording", () => {
  const t = [whatStopsEmail("Олена Коваль", "https://s").text, firstPublishedEmail("Олена", "https://s", "Між сесіями", true).text, firstSaleEmail("Олена", "https://s", "Між сесіями").text];
  assert.match(t[0], /Що заважає|що заважає/);
  assert.match(t[1], /«Між сесіями» уже в каталозі/);
  assert.match(t[1], /15% замість 30%/);
  assert.doesNotMatch(firstPublishedEmail("О", "https://s", "X", false).text, /15%/);
  assert.match(t[0], /Зміст матеріалу — ваш/);
  assert.doesNotMatch(t[0], /складемо план|ми допоможемо/);
  for (const x of t) {
    assert.doesNotMatch(x, /ділит|гарантован|безкоштовн/i);
    assert.match(x, /Ви отримали цей лист, бо ви автор Sensoria\./);
  }
});
