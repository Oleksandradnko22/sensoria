// Юристка — the lawyer's wording rules as plain word lists, no AI (owner, 12.12.2026). She does not judge meaning:
// she finds known forbidden phrases and tells the owner where they are. The real lawyer still decides new topics.
// Used by scripts/legal-check.mjs (our own texts: site, e-mails, social drafts — on every push, GitHub Actions) and by
// author-review task «юристка» (authors' published materials and their posts/comments in «Публікації», hourly).
// Sources: marketing rules 03.12.2026 (memory project-marketing-legal), .claude/skills/viddil-marketynhu/references/sensoria.md.
// Tested in src/utils/legalCheckRules.test.ts.

/** negatable: «не діагноз», «без ліків», «не замінює психолога» are the required wording, not a breach */
export type LegalRule = { label: string; re: RegExp; negatable?: boolean };
export type LegalHit = { label: string; where: string; line?: number; snippet: string };

const PROMISE = { label: "обіцянка результату", negatable: true, re: /вилікува\p{L}*|вилікує\p{L}*|(?<!не\s)позбуде\p{L}*|позбавит\p{L}*\s+назавжди|назавжди\s+позбав\p{L}*|гарантова\p{L}*\s+(результат|ефект)\p{L}*|гарантую\p{L}*|100\s?%\s+(результат|ефект)\p{L}*/giu };
// «не діагноз» / «це не діагноз» is the required wording, so a negated mention passes
const MEDICINE = { label: "медицина (ліки, діагноз, лікування)", negatable: true, re: /(?<!не\s|ні\s|не є\s)діагно(з|зу|зом|зи|зів|стик\p{L}*|стув\p{L}*)(?!\p{L})|(?<!\p{L})ліки(?!\p{L})|(?<!\p{L})ліків(?!\p{L})|антидепресант\p{L}*|медикамент\p{L}*|(?<!не\s|не є\s|не замінює\s)лікуванн\p{L}*/giu };
const REPLACE = { label: "заміна фахівця", negatable: true, re: /(?<!не\s)замість\s+(психолог|психотерап|терапі|лікар)\p{L}*|(?<!не\s)замін\p{L}*\s+(психолог|психотерап|терапі|лікар)\p{L}*|не\s+потрібен\s+(психолог|терапевт)\p{L}*|дешевш\p{L}*,?\s+(ніж|за)\s+(сесі|психолог|терапі)\p{L}*/giu };
const SCALES = { label: "шкали тестів (GAD-7, PSS, MBI) чи «науково доведено»", re: /GAD[-\s]?7|(?<![\p{L}\d])PSS(?:[-\s]?10)?(?![\p{L}\d])|Maslach|Маслач\p{L}*|(?<![\p{L}\d])MBI(?![\p{L}\d])|клінічно\s+(доведен|перевірен)\p{L}*|науково\s+(доведен|підтвердже)\p{L}*/giu };
const HELP = { label: "«психологічна допомога онлайн» — Sensoria так себе не називає", re: /психологічн\p{L}*\s+допомог\p{L}*\s+онлайн|онлайн[-\s]психологічн\p{L}*\s+допомог\p{L}*/giu };
const SHARE = { label: "«ділить» про оплату", re: /(?:діли(?:ть|мо|ться|те)|поділ\p{L}*|розподіля\p{L}*)\s+(?:\p{L}+\s+){0,3}(?:оплат|платіж|платеж|гроші|кошт|дохід|виручк|прибут)\p{L}*|(?:оплат|платіж|платеж|гроші|кошт|дохід|виручк)\p{L}*\s+(?:\p{L}+\s+){0,2}(?:діли(?:ть|ться)|поділ\p{L}*)/giu };
// colour emoji only: ★ ♡ ▶ © ↗ are plain typographic signs the site uses on purpose
const EMOJI = { label: "емодзі", re: /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu };

/** our own texts: site pages, e-mail letters, social drafts */
export const OWN_TEXT_RULES: LegalRule[] = [PROMISE, MEDICINE, REPLACE, SCALES, HELP, SHARE];
/** the site and letters additionally have no emoji (owner's rule); social drafts may have them */
export const SITE_EXTRA_RULES: LegalRule[] = [EMOJI];
/** what authors write in «Публікації»: crisis words and contacts the site filter already handles */
export const AUTHOR_POST_RULES: LegalRule[] = [PROMISE, MEDICINE, REPLACE, SCALES];

/** a line marked with this comment is a deliberate exception (e.g. a quoted rule), the owner sees it in the diff */
export const ALLOW_MARK = "legal-ok";

const around = (text: string, at: number, len: number) => {
  const from = Math.max(0, at - 40), to = Math.min(text.length, at + len + 40);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).replace(/\s+/g, " ").trim()}${to < text.length ? "…" : ""}`;
};

// a line that explains the rules quotes the forbidden words on purpose («не пишіть «вилікує»»)
const RULE_LINE = /не\s+пиш\p{L}*|не\s+обіця\p{L}*|не\s+вживай\p{L}*|немає\s+слів|без\s+слів|заборон\p{L}*|не\s+можна|уникай\p{L}*|не\s+використову\p{L}*/iu;
const NEGATION = /(?:^|[\s(«"])(?:не|ні|без|немає|жодн\p{L}*)\s+(?:[\p{L}«»"’,-]+\s+){0,4}$/iu;
/** inside «…» on this line: a quoted word, not our claim */
const quoted = (line: string, at: number) => {
  const before = line.slice(0, at);
  return (before.match(/«/g)?.length ?? 0) > (before.match(/»/g)?.length ?? 0);
};

/** every hit in a text, line by line; lines with ALLOW_MARK and lines explaining the rules are skipped */
export function checkText(text: string, where: string, rules: LegalRule[], limit = 50): LegalHit[] {
  const hits: LegalHit[] = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (hits.length >= limit || line.includes(ALLOW_MARK) || RULE_LINE.test(line)) return;
    for (const rule of rules) {
      for (const m of line.matchAll(rule.re)) {
        const at = m.index ?? 0;
        if (rule !== EMOJI && quoted(line, at)) continue;
        if (rule.negatable && NEGATION.test(line.slice(Math.max(0, at - 40), at))) continue;
        hits.push({ label: rule.label, where, line: i + 1, snippet: around(line, at, m[0].length) });
        if (hits.length >= limit) return;
      }
    }
  });
  return hits;
}

/** a short stable key of a hit, so the same finding is reported once */
export const hitKey = (h: LegalHit) => `${h.where}|${h.label}|${h.snippet}`;
