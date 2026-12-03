import test from "node:test";
import assert from "node:assert/strict";
import { buildCampaignLink, campaignFromUrl, cleanTag, isCampaign, stripUtm } from "./campaign.ts";

test("reads utm tags and cleans them", () => {
  assert.deepEqual(campaignFromUrl("?utm_source=Instagram&utm_medium=reels&utm_campaign=Trivoga Dec&utm_content=v1", null), {
    source: "instagram",
    medium: "reels",
    campaign: "trivoga_dec",
    content: "v1",
  });
});

test("drops anything that could carry personal data", () => {
  assert.equal(cleanTag("ivan@mail.com"), "ivanmail.com");
  assert.equal(cleanTag("Тривога"), "");
  assert.equal(cleanTag("x".repeat(100)).length, 60);
});

test("a short address counts when there are no tags; tags win", () => {
  assert.deepEqual(campaignFromUrl("", "/trivoga"), { source: "short", medium: "", campaign: "trivoga", content: "" });
  assert.equal(campaignFromUrl("?utm_source=tiktok", "/trivoga")?.source, "tiktok");
});

test("an ordinary visit is not counted", () => {
  assert.equal(campaignFromUrl("", null), null);
  assert.equal(campaignFromUrl("?ref=abc&utm_medium=x", null), null);
});

test("removes only utm_* from the address", () => {
  assert.equal(stripUtm("?utm_source=a&ref=b&UTM_campaign=c"), "?ref=b");
  assert.equal(stripUtm("?utm_source=a"), "");
});

test("validates stored values", () => {
  assert.equal(isCampaign({ source: "tiktok", medium: "", campaign: "", content: "" }), true);
  assert.equal(isCampaign({ source: "Bad Tag", medium: "", campaign: "", content: "" }), false);
  assert.equal(isCampaign({ source: "", medium: "", campaign: "", content: "" }), false);
});

test("builds a link for a post", () => {
  assert.equal(buildCampaignLink("https://sensoria.courses/test", { source: "instagram", medium: "reels", campaign: "trivoga" }),
    "https://sensoria.courses/test?utm_source=instagram&utm_medium=reels&utm_campaign=trivoga"
  );
});
