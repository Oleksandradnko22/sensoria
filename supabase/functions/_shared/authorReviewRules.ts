// The rules of the automatic author review (supabase/functions/author-review). Plain rules, no AI: an author who
// passes every one is approved automatically; anyone else waits for the owner, who gets a letter with the reasons.
// Nobody is ever declined automatically. Tested in src/utils/authorReviewRules.test.ts.

/** a profession that contains one of these (any case) is approved without the owner */
export const AUTO_PROFESSIONS = ["психолог", "психотерап", "психіатр", "психоаналіт"];

/** experience values from the application form that are enough (the form offers: До 1 року, 1–3 роки, 3–5 років, Понад 5 років) */
export const AUTO_EXPERIENCE = ["1–3 роки", "3–5 років", "Понад 5 років"];

/** words in the plan or profession that the owner should read herself (promises of a cure, medicines, diagnoses) */
const ASK_OWNER_WORDS = ["ліки", "лікув", "препарат", "діагноз", "гарант", "вилікув", "таблет", "медикамент"];

export type ReviewApplication = {
  profession?: string | null;
  education?: string | null;
  experience?: string | null;
  plan?: string | null;
  status?: string | null;
} | null;

/** empty list = approve automatically; otherwise the reasons why the owner has to decide. Only authors who already
 * signed the offer are reviewed (author-review skips the rest until they sign). */
export function reviewReasons(a: ReviewApplication): string[] {
  if (!a) return ["анкети немає (зареєструвався без неї)"];
  const reasons: string[] = [];
  const profession = (a.profession ?? "").toLowerCase();
  if (!AUTO_PROFESSIONS.some((p) => profession.includes(p))) reasons.push(`фах «${(a.profession ?? "").trim() || "не вказано"}» не зі списку для автосхвалення`);
  if ((a.education ?? "").trim().length < 10) reasons.push("освіту описано надто коротко");
  if (!AUTO_EXPERIENCE.includes(a.experience ?? "")) reasons.push(`досвід: ${a.experience || "не вказано"}`);
  if ((a.plan ?? "").trim().length < 20) reasons.push("план описано надто коротко");
  const text = `${profession} ${(a.plan ?? "").toLowerCase()}`;
  const words = ASK_OWNER_WORDS.filter((w) => text.includes(w));
  if (words.length) reasons.push(`у фаху чи плані є слова, які варто прочитати самій: ${words.join(", ")}`);
  return reasons;
}
