// Rules of the site check (author-review, task «сайт»): when a page that does not open is worth a letter.
// One failed check can be a short network blip, so the owner is told after two failed runs in a row (two hours),
// and once more when the page opens again. Tested in src/utils/siteCheckRules.test.ts.

export const SITE_PAGES: { path: string; name: string }[] = [
  { path: "/", name: "Головна" },
  { path: "/for-authors", name: "Для авторів" },
  { path: "/author-signup", name: "Анкета автора" },
  { path: "/test", name: "Тест" },
  { path: "/crisis", name: "Допомога в кризі" },
];

export type PageResult = { path: string; ok: boolean; detail: string };
export type SiteVerdict = { streaks: Record<string, number>; down: PageResult[]; recovered: string[] };

/** how many failed runs in a row before a letter */
export const SITE_FAIL_LIMIT = 2;

export function siteVerdict(results: PageResult[], prev: Record<string, number>): SiteVerdict {
  const streaks: Record<string, number> = {};
  const down: PageResult[] = [], recovered: string[] = [];
  for (const r of results) {
    const before = prev[r.path] ?? 0;
    if (r.ok) {
      streaks[r.path] = 0;
      if (before >= SITE_FAIL_LIMIT) recovered.push(r.path);
    } else {
      streaks[r.path] = before + 1;
      if (streaks[r.path] === SITE_FAIL_LIMIT) down.push(r);
    }
  }
  return { streaks, down, recovered };
}

/** the page HTML is a real page of the site (not an error page of the host) */
export function looksLikeSitePage(html: string): boolean {
  return /<div id="root"/.test(html) && /<script[^>]+src="\/assets\/[^"]+\.js"/.test(html);
}
