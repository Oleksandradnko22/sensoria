import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

// The screen of an author who signed the offer but is not approved yet. If the application was sent without
// «Освіта й кваліфікація» or «Плани» (allowed since 09.12.2026), the author adds them here: without both the
// application is not approved (lawyer, docs/legal/author-signup-simplify-2026-12-09.md). Saved into the same
// application (complete_my_author_application), so the hourly review reads it.
type Gaps = { education_missing: boolean; plan_missing: boolean };

export default function AuthorPendingScreen({ email, onLogout }: { email: string; onLogout: () => void }) {
  const [gaps, setGaps] = useState<Gaps | null>(null);
  const [education, setEducation] = useState("");
  const [plan, setPlan] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc("my_author_application_gaps").then(({ data }) => {
      const g = (Array.isArray(data) ? data[0] : data) as Gaps | undefined;
      if (g && (g.education_missing || g.plan_missing)) setGaps(g);
    }, () => undefined);
  }, []);

  const save = async () => {
    if (!supabase || !gaps) return;
    const e = education.trim(), p = plan.trim();
    if (gaps.education_missing && e.length < 5) return setError("Коротко опишіть освіту чи кваліфікацію.");
    if (gaps.plan_missing && p.length < 10) return setError("Опишіть плани трохи докладніше (від 10 символів).");
    setError(null);
    setState("saving");
    const { error: err } = await supabase.rpc("complete_my_author_application", {
      p_education: gaps.education_missing ? e.slice(0, 1000) : null,
      p_plan: gaps.plan_missing ? p.slice(0, 2000) : null,
    });
    if (err) {
      setState("idle");
      return setError("Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.");
    }
    setState("saved");
  };

  const needs = gaps && state !== "saved";
  const input = "w-full rounded-2xl border border-white/25 bg-white/95 px-4 py-3 text-left text-[15px] text-[#12172b] placeholder:text-[#9aa1c0] focus:outline-none focus:ring-2 focus:ring-white";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1e3a8a] via-[#2563eb] to-[#8b5cf6] px-5 py-10 text-white">
      <div className="w-full max-w-[520px] rounded-[28px] border border-white/20 bg-white/10 p-7 text-center backdrop-blur-2xl sm:p-10">
        {needs ? (
          <>
            <h1 className="text-[26px] font-bold leading-tight sm:text-[32px]">Допишіть анкету</h1>
            <p className="mt-4 leading-relaxed text-white/80">Договір підписано. Щоб ми розглянули заявку, додайте {gaps.education_missing && gaps.plan_missing ? "освіту й плани" : gaps.education_missing ? "освіту" : "плани"} — це кілька речень.</p>
            <div className="mt-6 grid gap-4 text-left">
              {gaps.education_missing && (
                <label className="block">
                  <span className="text-[14px] font-semibold">Освіта й кваліфікація</span>
                  <span className="mt-0.5 block text-[13px] text-white/70">Заклад, спеціальність, курси, сертифікати. Немає профільної освіти — так і напишіть.</span>
                  <textarea value={education} onChange={(e) => setEducation(e.target.value)} rows={3} className={`${input} mt-2 resize-y`} />
                </label>
              )}
              {gaps.plan_missing && (
                <label className="block">
                  <span className="text-[14px] font-semibold">Опишіть ваші плани</span>
                  <span className="mt-0.5 block text-[13px] text-white/70">Теми, для кого, формат.</span>
                  <textarea value={plan} onChange={(e) => setPlan(e.target.value)} rows={4} placeholder="Наприклад: 4-тижнева програма про вигорання для освітян, кілька медитацій для сну" className={`${input} mt-2 resize-y`} />
                </label>
              )}
            </div>
            {error && <p role="alert" className="mt-4 text-[14px] text-rose-100">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={save} disabled={state === "saving"} className="min-h-[52px] rounded-2xl bg-white px-6 font-bold text-[#1e2a78] disabled:opacity-60">{state === "saving" ? "Зберігаємо…" : "Зберегти"}</button>
              <button type="button" onClick={onLogout} className="min-h-[52px] rounded-2xl px-5 font-semibold text-white/90 ring-1 ring-white/30">Вийти</button>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-[26px] font-bold leading-tight sm:text-[32px]">Ваш запит на модерації</h1>
            <p className="mt-4 leading-relaxed text-white/80">{state === "saved" ? "Дякуємо, анкету доповнено." : "Дякуємо, договір підписано."} Ми розглянемо вашу анкету й зв'яжемося з вами на {email}, щоб повідомити про подальший доступ до кабінету.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => window.location.reload()} className="min-h-[52px] rounded-2xl bg-white px-6 font-bold text-[#1e2a78]">Перевірити ще раз</button>
              <button type="button" onClick={onLogout} className="min-h-[52px] rounded-2xl px-5 font-semibold text-white/90 ring-1 ring-white/30">Вийти</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
