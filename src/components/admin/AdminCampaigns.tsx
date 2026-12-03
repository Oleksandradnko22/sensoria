// «Переходи за мітками»: visits from tagged links (UTM) and short addresses, and how many of them took the test and
// created an account. Counts only — no person behind a row (see supabase/campaign-events.sql).
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Row = { source: string; medium: string; campaign: string; content: string; visits: number; tests: number; signups: number };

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
        setRows(((data ?? []) as Row[]).map((r) => ({ ...r, visits: Number(r.visits), tests: Number(r.tests), signups: Number(r.signups) })));
      });
    return () => {
      alive = false;
    };
  }, [days]);

  const pct = (a: number, b: number) => (b > 0 ? ` (${Math.round((a / b) * 100)}%)` : "");

  return (
    <section aria-label="Переходи за мітками" className="rounded-2xl bg-white border border-black/5 p-4 sm:p-5">
      <h2 className="text-[16px] font-semibold">Переходи за мітками</h2>
      <p className="text-[13px] text-black/60 mt-1 mb-3">
        Лише переходи з посилань з UTM-мітками й коротких адрес ({periodLabel}). Без cookie й без даних про людей: один перехід — одна вкладка браузера.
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
                <th className="py-2 font-medium text-right">Акаунти</th>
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
                  <td className="py-2 text-right tabular-nums">{r.signups}{pct(r.signups, r.visits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
