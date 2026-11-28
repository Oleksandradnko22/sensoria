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
