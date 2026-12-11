import { test } from "node:test";
import assert from "node:assert/strict";
import { accountProblem, capShare, isPaidMeta, leadsFrom, parseBase, placementName, rankByLeadPrice, sinceRestart, stopVerdict } from "../../supabase/functions/_shared/metaWatchRules.ts";

test("lead counts: the same leads under several names are not added up", () => {
  assert.equal(leadsFrom([{ action_type: "link_click", value: "40" }, { action_type: "lead", value: "3" }, { action_type: "onsite_conversion.lead_grouped", value: "3" }]), 3);
  assert.equal(leadsFrom([{ action_type: "leadgen_grouped", value: "2" }]), 2);
  assert.equal(leadsFrom(undefined), 0);
  assert.equal(leadsFrom([{ action_type: "link_click", value: "9" }]), 0);
});

test("below 150 ₴ nothing stops, even an expensive first lead", () => {
  assert.equal(stopVerdict(149.99, 0).stop, false);
  assert.equal(stopVerdict(90, 1).stop, false);
});

test("150 ₴ without leads stops", () => {
  const v = stopVerdict(150, 0);
  assert.equal(v.stop, true);
  assert.match(v.reason, /без жодного ліда/);
});

test("the lead price is judged only after 300 ₴: dearer than 150 ₴ stops, 150 ₴ or cheaper keeps going", () => {
  assert.equal(stopVerdict(159, 1).stop, false);
  assert.equal(stopVerdict(299, 1).stop, false);
  assert.equal(stopVerdict(301.78, 2).stop, true);
  assert.match(stopVerdict(301.78, 2).reason, /дорожче за 150/);
  assert.equal(stopVerdict(450, 3).stop, false);
  assert.equal(stopVerdict(400, 6).stop, false);
  assert.equal(stopVerdict(400, 6).leadPrice, 66.67);
});


test("account problems: active is fine, debt and disabled are named", () => {
  assert.equal(accountProblem(1), null);
  assert.match(accountProblem(3)!, /оплата/);
  assert.match(accountProblem(2)!, /вимкнено/);
  assert.match(accountProblem(42)!, /42/);
});

test("spending limit share, none without a limit", () => {
  assert.equal(capShare("120000", "96000"), 0.8);
  assert.equal(capShare("0", "5000"), null);
  assert.equal(capShare(undefined, "5000"), null);
});

test("ranking: cheapest lead first, then the biggest waste", () => {
  const r = rankByLeadPrice([{ name: "a", spend: 100, leads: 1 }, { name: "b", spend: 90, leads: 3 }, { name: "c", spend: 60, leads: 0 }, { name: "d", spend: 120, leads: 0 }, { name: "e", spend: 0, leads: 0 }]);
  assert.deepEqual(r.map((x) => x.name), ["b", "a", "d", "c"]);
});

test("placement names and paid Meta tags", () => {
  assert.equal(placementName("instagram", "instagram_reels"), "Instagram · Reels");
  assert.equal(placementName("facebook", "feed"), "Facebook · стрічка");
  assert.equal(isPaidMeta("instagram", "ads"), true);
  assert.equal(isPaidMeta("ig", "social"), false);
  assert.equal(isPaidMeta("qa", "check"), false);
});

test("after the owner switches a paused campaign on again, only the new spend and leads are judged", () => {
  const base = parseBase(JSON.stringify({ spend: 305.28, leads: 2 }));
  const now = sinceRestart(320, 2, base);
  assert.deepEqual(now, { spend: 14.72, leads: 0 });
  assert.equal(stopVerdict(now.spend, now.leads).stop, false);
  assert.deepEqual(sinceRestart(500, 4, null), { spend: 500, leads: 4 });
  assert.equal(parseBase("not json"), null);
  assert.equal(parseBase(null), null);
});
