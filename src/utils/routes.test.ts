import test from "node:test";
import assert from "node:assert/strict";
import { SHORT_LINKS, isKnownPath, itemIdForPath, pageForPath, pathForPage } from "./routes.ts";

test("page -> path", () => {
  assert.equal(pathForPage("home"), "/");
  assert.equal(pathForPage("catalog"), "/programs");
  assert.equal(pathForPage("test"), "/start");
  assert.equal(pathForPage("contacts"), "/contacts");
  assert.equal(pathForPage("terms"), "/terms");
  assert.equal(pathForPage("privacy"), "/privacy");
  assert.equal(pathForPage("refunds"), "/refunds");
  assert.equal(pathForPage("author-agreement"), "/author-agreement");
  assert.equal(pathForPage("payment-result"), "/payment-result");
  assert.equal(pathForPage("admin-dashboard"), "/admin");
  assert.equal(pathForPage("author-profile", "a b"), "/authors/a%20b");
  assert.equal(pathForPage("author-profile", null), "/");
});

test("path -> page", () => {
  assert.deepEqual(pageForPath("/programs/"), { page: "catalog", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/privacy"), { page: "privacy", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/author-agreement"), { page: "author-agreement", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/payment-result"), { page: "payment-result", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/refunds"), { page: "refunds", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/terms"), { page: "terms", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/contacts"), { page: "contacts", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/start"), { page: "state-selection", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/authors/a%20b"), { page: "author-profile", authorId: "a b", programId: null });
  assert.deepEqual(pageForPath("/account"), { page: "home", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/nope"), { page: "home", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/authors/%E0%A4%A"), { page: "home", authorId: null, programId: null });
});

test("unknown addresses are not indexed as the home page", () => {
  for (const p of ["/", "/account", "/programs", "/programs/", "/programs/x", "/authors/x", "/start", "/admin", "/author-login", "/crisis-help"]) {
    assert.equal(isKnownPath(p), true, p);
  }
  for (const p of ["/nope", "/programs/x/y", "/authors/%E0%A4%A", "/index.php"]) assert.equal(isKnownPath(p), false, p);
});

test("guides, meditations and articles have addresses of their own", () => {
  assert.equal(pathForPage("guides", "anxiety-basics"), "/guides/anxiety-basics");
  assert.equal(pathForPage("guides"), "/guides");
  assert.equal(pathForPage("meditations", "a b"), "/meditations/a%20b");
  assert.equal(pathForPage("article", "yak-zasnuty"), "/articles/yak-zasnuty");
  assert.equal(pathForPage("articles"), "/articles");
  assert.deepEqual(pageForPath("/guides/x"), { page: "guides", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/meditations/x/"), { page: "meditations", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/articles/x"), { page: "article", authorId: null, programId: null });
  assert.deepEqual(pageForPath("/articles"), { page: "articles", authorId: null, programId: null });
  assert.equal(itemIdForPath("/meditations/a%20b"), "a b");
  assert.equal(itemIdForPath("/guides/%E0%A4%A"), null);
  assert.equal(itemIdForPath("/programs/x"), null);
  assert.equal(isKnownPath("/guides/%E0%A4%A"), false);
  assert.equal(isKnownPath("/articles/x"), true);
});

test("short addresses for social media", () => {
  assert.equal(pageForPath("/test").page, "state-selection");
  assert.equal(pageForPath("/trivoga/").page, "state-selection");
  assert.equal(pageForPath("/son").page, "state-selection");
  assert.equal(SHORT_LINKS["/son"].state, "sleep");
  assert.equal(SHORT_LINKS["/trivoga"].state, "anxiety");
  assert.equal(isKnownPath("/son"), true);
});

test("short link for the authors' Instagram bio", () => {
  assert.equal(SHORT_LINKS["/dlia-avtoriv"].page, "for-authors");
  assert.equal(pageForPath("/dlia-avtoriv").page, "for-authors");
  assert.equal(SHORT_LINKS["/avtoram"].page, "for-authors");
  assert.equal(pageForPath("/avtoram").page, "for-authors");
  assert.ok(isKnownPath("/avtoram"));
});
