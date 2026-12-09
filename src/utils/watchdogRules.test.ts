import { test } from "node:test";
import assert from "node:assert/strict";
import { watchdogProblems } from "../../supabase/functions/_shared/watchdogRules.ts";

const ok = { status_code: 200, content: "{}", timed_out: false };

test("all good → nothing to report", () => {
  assert.deepEqual(watchdogProblems([ok, ok, { status_code: null, content: null, timed_out: true }], []), []);
});

test("403 is reported with a hint about the key", () => {
  const [l] = watchdogProblems([{ status_code: 403, content: '{"error":"forbidden"}', timed_out: false }], []);
  assert.match(l, /403/);
  assert.match(l, /cron_secret/);
});

test("one or two 503 are noise, three are a problem", () => {
  const e = { status_code: 503, content: "upstream connect error", timed_out: false };
  assert.equal(watchdogProblems([e, e], []).length, 0);
  assert.equal(watchdogProblems([e, e, e], []).length, 1);
});

test("a failed job is reported by name", () => {
  const [l] = watchdogProblems([], [{ jobname: "purge-retention", return_message: "ERROR: boom" }]);
  assert.match(l, /purge-retention/);
});
