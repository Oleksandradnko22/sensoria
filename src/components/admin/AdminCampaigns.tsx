// «Переходи за мітками»: visits from tagged links (UTM) and short addresses, and how many of them took the test,
// created an account and how far they got in the author application (opened → step 2 → step 3 → sent). Counts only — no person behind a row (see supabase/campaign-events.sql).
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Row = {
  source: string; medium: string; campaign: string; content: string; visits: number; tests: number; signups: number;
  apply_open: number; apply_step2: number; apply_step3: number; apply_sent: number;
  fa_perks: number; fa_facts: number; fa_end: number;
};
const NUMS = ["visits", "tests", "signups", "apply_open", "apply_step2", "apply_step3", "apply_sent", "fa_perks", "fa_facts", "fa_end"] as const;

const SOURCE_LABEL: Record<string, string> = { short: "Коротка адреса" };

export default function AdminCampaigns({ days, periodLabel }: { days: number; periodLabel: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    if (!supabase) return;
    supabase
      .rpc("admin_campaign_stats", { p_days: days })
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) {
          setError(/admin_campaign_stats|function/i.test(e.message) ? "Виконайте SQL supabase/campaign-events.sql, щоб увімкнути лічильник." : e.message);
          return;
        }
        // before supabase/campaign-events-apply-steps-2026-12-08.sql the application columns are missing → 0
        setRows(((data ?? []) as Row[]).map((r) => ({ ...r, ...Object.fromEntries(NUMS.map((k) => [k, Number(r[k] ?? 0)])) }) as Row));
      });
    return () => {
      alive = false;
    };
  }, [days]);

  const pct = (a: number, b: number) => (b > 0 ? ` (${Math.round((a / b) * 100)}%)` : "");
  // the application columns appear once anyone from a tagged link has opened the author application
  const hasApply = (rows ?? []).some((r) => r.apply_open > 0);
  // how far «Для авторів» was read appears once anyone from a tagged link scrolled it
  const hasRead = (rows ?? []).some((r) => r.fa_perks > 0);

  return (
    <section aria-label="Переходи за мітками" className="rounded-2xl bg-white border border-black/5 p-4 sm:p-5">
      <h2 className="text-[16px] font-semibold">Переходи за мітками</h2>
      <p className="text-[13px] text-black/60 mt-1 mb-3">
        Лише переходи з посилань з UTM-мітками й коротких адрес ({periodLabel}). Без cookie й без даних про людей: один перехід — одна вкладка браузера.
        {hasRead && " «Переваги», «Умови», «Низ» — скільки людей на «Для авторів» догорнули до блоку «Що ви отримуєте», до «Що варто знати» і до кнопки внизу."}
        {hasApply && " «Анкета» — скільки відкрили анкету автора, далі — скільки дійшли до кроку 2 і 3 і скільки заявок збережено."}
      </p>
      {error ? (
        <p className="text-[14px] text-red-700">{error}</p>
      ) : rows == null ? (
        <p className="text-[14px] text-black/50">Завантаження…</p>
      ) : rows.length === 0 ? (
        <p className="text-[14px] text-black/60">Поки немає переходів за мітками.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] text-black/55">
                <th className="py-2 pr-3 font-medium">Джерело</th>
                <th className="py-2 pr-3 font-medium">Кампанія</th>
                <th className="py-2 pr-3 font-medium">Пост</th>
                <th className="py-2 pr-3 font-medium text-right">Переходи</th>
                <th className="py-2 pr-3 font-medium text-right">Пройшли тест</th>
                <th className={`py-2 font-medium text-right ${hasApply || hasRead ? "pr-3" : ""}`}>Акаунти</th>
                {hasRead && (
                  <>
                    <th className="py-2 pr-3 font-medium text-right">Переваги</th>
                    <th className="py-2 pr-3 font-medium text-right">Умови</th>
                    <th className={`py-2 font-medium text-right ${hasApply ? "pr-3" : ""}`}>Низ</th>
                  </>
                )}
                {hasApply && (
                  <>
                    <th className="py-2 pr-3 font-medium text-right">Анкета</th>
                    <th className="py-2 pr-3 font-medium text-right">Крок 2</th>
                    <th className="py-2 pr-3 font-medium text-right">Крок 3</th>
                    <th className="py-2 font-medium text-right">Заявки</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.source}|${r.medium}|${r.campaign}|${r.content}`} className="border-t border-black/5">
                  <td className="py-2 pr-3">
                    {SOURCE_LABEL[r.source] ?? r.source}
                    {r.medium && <span className="text-black/50"> · {r.medium}</span>}
                  </td>
                  <td className="py-2 pr-3">{r.source === "short" ? `/${r.campaign}` : r.campaign || "—"}</td>
                  <td className="py-2 pr-3">{r.content || "—"}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.visits}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.tests}{pct(r.tests, r.visits)}</td>
                  <td className={`py-2 text-right tabular-nums ${hasApply || hasRead ? "pr-3" : ""}`}>{r.signups}{pct(r.signups, r.visits)}</td>
                  {hasRead && (
                    <>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.fa_perks}{pct(r.fa_perks, r.visits)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.fa_facts}{pct(r.fa_facts, r.visits)}</td>
                      <td className={`py-2 text-right tabular-nums ${hasApply ? "pr-3" : ""}`}>{r.fa_end}{pct(r.fa_end, r.visits)}</td>
                    </>
                  )}
                  {hasApply && (
                    <>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.apply_open}{pct(r.apply_open, r.visits)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.apply_step2}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.apply_step3}</td>
                      <td className="py-2 text-right tabular-nums">{r.apply_sent}{pct(r.apply_sent, r.visits)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
