import test from "node:test";
import assert from "node:assert/strict";
import { PAGES, seoPageFor } from "../seo/pages.ts";
import { isKnownPath } from "./routes.ts";

test("seo pages: lengths, unique titles, known addresses, no medical claims", () => {
  const titles = new Set<string>();
  for (const p of PAGES) {
    const where = p.path || "/";
    // the author agreement keeps the legal document's full name
    if (p.path !== "/author-agreement") assert.ok(p.title.length <= 60, `${where} title ${p.title.length}`);
    assert.ok(p.description.length <= 170, `${where} description ${p.description.length}`);
    assert.ok(!titles.has(p.title), `${where} duplicate title`);
    titles.add(p.title);
    assert.ok(isKnownPath(where), `${where} is not a route`);
    const all = `${p.title} ${p.description} ${p.ogDescription ?? ""} ${p.body}`;
    assert.doesNotMatch(all, /GAD|PSS|MBI|Маслач|клінічн|діагностик|вилікув|гарант/i, where);
  }
  assert.equal(seoPageFor("/programs/")?.path, "/programs");
  assert.equal(seoPageFor("/")?.path, "");
});

test("articles: unique slugs, lengths, crisis box, reviewed before publishing, links stay on the site", async () => {
  const { ARTICLES, inlineParts, plainText } = await import("../content/articles.ts");
  const slugs = new Set<string>();
  for (const a of ARTICLES) {
    assert.match(a.slug, /^[a-z0-9-]+$/, a.slug);
    assert.ok(!slugs.has(a.slug), `${a.slug} duplicate`);
    slugs.add(a.slug);
    assert.ok(a.metaTitle.length <= 60, `${a.slug} metaTitle ${a.metaTitle.length}`);
    assert.ok(a.description.length <= 160, `${a.slug} description ${a.description.length}`);
    if (a.published) assert.ok(a.reviewedBy, `${a.slug}: published without a specialist's check`);
    assert.ok(a.blocks.some((b) => "crisis" in b), `${a.slug}: no crisis box`);
    const text = a.blocks.map((b) => ("p" in b ? b.p : "h2" in b ? b.h2 : "ul" in b ? b.ul.join(" ") : "ol" in b ? b.ol.join(" ") : "")).join(" ");
    assert.doesNotMatch(`${a.title} ${a.description} ${plainText(text)}`, /GAD|PSS|MBI|Маслач|вилікув|гарантован|позбудет/i, a.slug);
    for (const part of inlineParts(text)) if (part.href) assert.ok(isKnownPath(part.href), `${a.slug}: ${part.href}`);
  }
  assert.deepEqual(inlineParts("a [b](/c) d"), [{ text: "a " }, { text: "b", href: "/c" }, { text: " d" }]);
  assert.deepEqual(inlineParts("[x](https://evil.example)"), [{ text: "[x](https://evil.example)" }]);
});
