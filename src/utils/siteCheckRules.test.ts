import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikeSitePage, siteVerdict } from "../../supabase/functions/_shared/siteCheckRules.ts";

const ok = { path: "/", ok: true, detail: "" };
const bad = { path: "/", ok: false, detail: "відповідь 502" };

test("one failed run is not a letter, the second in a row is", () => {
  const first = siteVerdict([bad], {});
  assert.equal(first.down.length, 0);
  const second = siteVerdict([bad], first.streaks);
  assert.equal(second.down.length, 1);
  const third = siteVerdict([bad], second.streaks);
  assert.equal(third.down.length, 0); // told once
});

test("recovery is told only after a letter about the failure", () => {
  assert.deepEqual(siteVerdict([ok], { "/": 1 }).recovered, []);
  assert.deepEqual(siteVerdict([ok], { "/": 2 }).recovered, ["/"]);
});

test("a real page of the site has the root and the script", () => {
  assert.equal(looksLikeSitePage('<div id="root"></div><script type="module" crossorigin src="/assets/index-C7.js"></script>'), true);
  assert.equal(looksLikeSitePage("<html><body>Error 1016</body></html>"), false);
});
