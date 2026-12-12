// Юристка — checks our own texts against the lawyer's wording rules (supabase/functions/_shared/legalCheckRules.ts).
// Runs on every push in GitHub Actions (.github/workflows/legal-check.yml); a finding fails the run and GitHub e-mails
// the owner. No AI, no Claude credits. Locally: node --experimental-strip-types scripts/legal-check.mjs
//
// What is checked: the public site (pages, components, data, SEO), the e-mail letters, social drafts in marketing/.
// Not checked: the admin panel (only the owner sees it), legal documents (the lawyer's own wording), rule files and
// tests (they quote the forbidden words on purpose), strategy notes. A line with the comment `legal-ok` is a deliberate
// exception — it shows in the diff, so the owner sees every one. Markdown drafts list their exceptions in
// scripts/legal-check-allow.txt instead (a comment would end up in the copied post).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { checkText, OWN_TEXT_RULES, SITE_EXTRA_RULES } from "../supabase/functions/_shared/legalCheckRules.ts";

const root = new URL("..", import.meta.url).pathname;

const walk = (dir) => !existsSync(join(root, dir)) ? [] : readdirSync(join(root, dir)).flatMap((name) => {
  const rel = join(dir, name);
  return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
});

const SKIP = [
  /\.test\.tsx?$/, /(^|\/)admin\//i, /Admin[A-Z]\w*\.tsx$/, /Rules\.ts$/,
  /(Privacy|Offer|Terms|Legal|Agreement|Consent|Cookie|Disclaimer)\w*\.tsx$/i, /(^|\/)legal\//, /demo/i,
];
const site = ["src/pages", "src/components", "src/data", "src/seo"].flatMap(walk)
  .filter((f) => /\.(tsx?|json)$/.test(f) && !SKIP.some((re) => re.test(f)));
// letters people get (letters only to the owner — admin-alerts, author-review — are not checked)
const emails = walk("supabase/functions/_shared").filter((f) => /(Email\w*|authorLeads)\.ts$/.test(f))
  .concat(walk("supabase/email-templates").filter((f) => f.endsWith(".html")))
  .concat(["legal-otp", "delete-account", "notify-new-content", "send-message", "send-notification-email"].map((n) => `supabase/functions/${n}/index.ts`))
  .concat(["scripts/finance-handler.ts"])
  .filter((f) => existsSync(join(root, f)));
const drafts = walk("marketing").filter((f) =>
  /\.(md|txt)$/.test(f) && (/^marketing\/viddil\/kontent\//.test(f) || /(posts|threads-december|voiceover|video-script|fb-ads)[^/]*$/.test(f)));

/** code comments are notes for developers, not text people read */
const dropComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
  .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => m.replace(/[^\n]/g, " "));

// deliberate exceptions the owner agreed to: «path :: piece of the line»
const allow = readFileSync(join(root, "scripts/legal-check-allow.txt"), "utf8").split("\n")
  .map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => l.split(" :: "));
const allowed = (file, text, line) => allow.some(([f, piece]) => f === file && text.split("\n")[line - 1]?.includes(piece));

const hits = [];
for (const [files, rules, code] of [[site, [...OWN_TEXT_RULES, ...SITE_EXTRA_RULES], true], [emails, [...OWN_TEXT_RULES, ...SITE_EXTRA_RULES], true], [drafts, OWN_TEXT_RULES, false]]) {
  for (const f of files) {
    const raw = readFileSync(join(root, f), "utf8");
    hits.push(...checkText(code && /\.tsx?$/.test(f) ? dropComments(raw) : raw, f, rules).filter((h) => !allowed(f, raw, h.line)));
  }
}

console.log(`Юристка: перевірено ${site.length} файлів сайту, ${emails.length} листів, ${drafts.length} чернеток.`);
if (!hits.length) { console.log("Нічого з переліку юриста не знайдено."); process.exit(0); }
console.log(`\nЗнайдено ${hits.length}:`);
for (const h of hits) console.log(`- ${h.where}:${h.line} — ${h.label}\n    ${h.snippet}`);
console.log("\nЩо робити: виправте фразу, або, якщо це свідомий виняток, допишіть у кінці рядка коментар legal-ok.");
process.exit(1);
