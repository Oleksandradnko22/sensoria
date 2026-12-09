// Rules for the check of a material sent to moderation (author-review, task «матеріали»). Plain word lists, no AI:
// it only highlights places for the owner; the decision stays with her. Lists follow the lawyer's rules
// (.claude/skills/viddil-marketynhu/references/sensoria.md). Tested in src/utils/materialCheckRules.test.ts.

export type MaterialRule = { label: string; re: RegExp };

export const MATERIAL_RULES: MaterialRule[] = [
  { label: "обіцянка результату", re: /вилікува\p{L}*|вилікує\p{L}*|позбуде\p{L}*|позбавит\p{L}*\s+назавжди|назавжди\s+позбав\p{L}*|гарантова\p{L}*|гарантую\p{L}*|100\s?%/giu },
  { label: "медицина (ліки, діагноз)", re: /(?<!не\s)діагно\p{L}*|(?<!\p{L})ліки?(?:в|ами)?(?!\p{L})|препарат\p{L}*|таблетк\p{L}*|антидепресант\p{L}*|медикамент\p{L}*|дозуванн\p{L}*/giu },
  { label: "заміна фахівця", re: /замість\s+(психолог|психотерап|терапі|лікар)\p{L}*|замін\p{L}*\s+(психолог|психотерап|терапі|лікар)\p{L}*|не\s+потрібен\s+(психолог|терапевт)\p{L}*/giu },
  { label: "шкали тестів (GAD-7, PSS, Maslach) чи «науково доведено»", re: /GAD[-\s]?7|\bPSS(?:[-\s]?10)?\b|Maslach|Маслач\p{L}*|\bMBI\b|валідова\p{L}*|науково\s+(доведен|перевірен|підтвердже)\p{L}*/giu },
  { label: "кризова тема — перевірте попередження й посилання на /crisis", re: /суїцид\p{L}*|самогубств\p{L}*|самоушкодж\p{L}*|покінчити\s+з\s+собою/giu },
  { label: "емодзі", re: /\p{Extended_Pictographic}/gu },
];

export type MaterialPart = { where: string; text: string };
export type MaterialHit = { label: string; where: string; snippet: string };

/** every hit with a short piece of text around it, at most `limit` (the letter stays readable) */
export function checkMaterial(parts: MaterialPart[], limit = 25): MaterialHit[] {
  const hits: MaterialHit[] = [];
  for (const part of parts) {
    const text = part.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    for (const rule of MATERIAL_RULES) {
      for (const m of text.matchAll(rule.re)) {
        const at = m.index ?? 0;
        const from = Math.max(0, at - 40), to = Math.min(text.length, at + m[0].length + 40);
        hits.push({ label: rule.label, where: part.where, snippet: `${from > 0 ? "…" : ""}${text.slice(from, to)}${to < text.length ? "…" : ""}` });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

/** all text from a stored value (jsonb blocks, arrays), without links and ids */
export function textsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    if (value.trim() && !/^(https?:|data:|\/)/.test(value.trim())) out.push(value);
  } else if (Array.isArray(value)) {
    for (const v of value) textsOf(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) if (!/(^id$|_id$|url$|Url$|^src$|^href$|^type$|^kind$)/.test(k)) textsOf(v, out);
  }
  return out;
}
