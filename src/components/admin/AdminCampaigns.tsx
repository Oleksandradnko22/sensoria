// «Переходи за мітками»: visits from tagged links (UTM) and short addresses, and how many of them took the test,
// created an account and how far they got in the author application (opened → step 2 → step 3 → sent). Counts only — no person behind a row (see supabase/campaign-events.sql).
// Since 10.12.2026 the table counts from a moment the owner chose («Почати відлік заново»; first: 10.12, 08:00 Kyiv, the
// start of «Автори 2») — supabase/campaign-stats-since-2026-12-10.sql. Nothing is deleted: «PDF за 30 днів» keeps the rest.
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import type { CampaignRow as Row } from "../../lib/campaignReportPdf";

const SINCE_KEY = "sensoria_admin_campaign_since";
const FIRST_SINCE = "2026-12-10T06:00:00.000Z"; // 10.12.2026, 08:00 Kyiv
const sinceLabel = (iso: string) =>
  new Date(iso).toLocaleString("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const NUMS = ["visits", "tests", "signups", "apply_open", "apply_step2", "apply_step3", "apply_sent", "fa_perks", "fa_facts", "fa_end"] as const;

const SOURCE_LABEL: Record<string, string> = { short: "Коротка адреса" };

const toRows = (data: unknown) =>
  // before supabase/campaign-events-apply-steps-2026-12-08.sql the application columns are missing → 0
  ((data ?? []) as Row[]).map((r) => ({ ...r, ...Object.fromEntries(NUMS.map((k) => [k, Number(r[k] ?? 0)])) }) as Row);

export default function AdminCampaigns() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [since, setSince] = useState(() => {
    try { return localStorage.getItem(SINCE_KEY) || FIRST_SINCE; } catch { return FIRST_SINCE; }
  });
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const restart = () => {
    const now = new Date().toISOString();
    try { localStorage.setItem(SINCE_KEY, now); } catch { /* the choice lives for this tab only */ }
    setRows(null);
    setSince(now);
  };

  // the full last 30 days as a file; the table above keeps counting from `since`
  const downloadPdf = async () => {
    if (!supabase || pdfBusy) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      const { data, error: e } = await supabase.rpc("admin_campaign_stats", { p_days: 30 });
      if (e) throw e;
      const { buildCampaignReportPdf } = await import("../../lib/campaignReportPdf");
      const now = new Date();
      const bytes = await buildCampaignReportPdf(toRows(data), "Останні 30 днів", now);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `sensoria-mitky-30-dniv-${now.toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setPdfError("Не вдалося зробити PDF. Спробуйте ще раз.");
    } finally {
      setPdfBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    setError(null);
    if (!supabase) return;
    supabase
      .rpc("admin_campaign_stats_since", { p_since: since })
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) {
          setError(/admin_campaign_stats|function/i.test(e.message) ? "Виконайте SQL supabase/campaign-stats-since-2026-12-10.sql, щоб увімкнути лічильник." : e.message);
          return;
        }
        setRows(toRows(data));
      });
    return () => {
      alive = false;
    };
  }, [since]);

  const pct = (a: number, b: number) => (b > 0 ? ` (${Math.round((a / b) * 100)}%)` : "");
  // the application columns appear once anyone from a tagged link has opened the author application
  const hasApply = (rows ?? []).some((r) => r.apply_open > 0);
  // how far «Для авторів» was read appears once anyone from a tagged link scrolled it
  const hasRead = (rows ?? []).some((r) => r.fa_perks > 0);

  return (
    <section aria-label="Переходи за мітками" className="rounded-2xl bg-white border border-black/5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[16px] font-semibold">Переходи за мітками</h2>
        <button type="button" onClick={() => void downloadPdf()} disabled={pdfBusy} className="min-h-[40px] rounded-xl border border-[#d9d4f5] bg-white px-3 text-[13px] font-semibold text-[#4338ca] disabled:opacity-50">
          {pdfBusy ? "Готую PDF…" : "PDF за 30 днів"}
        </button>
        <button type="button" onClick={restart} className="min-h-[40px] rounded-xl border border-black/10 bg-white px-3 text-[13px] font-semibold text-black/70">
          Почати відлік заново
        </button>
      </div>
      {pdfError && <p role="alert" className="mt-2 text-[13px] text-red-700">{pdfError}</p>}
      <p className="text-[13px] text-black/60 mt-1 mb-3">
        Лише переходи з посилань з UTM-мітками й коротких адрес — з {sinceLabel(since)}. Усе, що раніше, — у «PDF за 30 днів». Без cookie й без даних про людей: один перехід — одна вкладка браузера.
        {hasRead && " «Переваги», «Умови», «Низ» — скільки людей на «Для авторів» догорнули до блоку «Що ви отримуєте», до «Що варто знати» і до кнопки внизу."}
        {hasApply && " «Анкета» — скільки відкрили анкету автора, далі — скільки дійшли до кроку 2 і 3 і скільки заявок збережено."}
      </p>
      {error ? (
        <p className="text-[14px] text-red-700">{error}</p>
      ) : rows == null ? (
        <p className="text-[14px] text-black/50">Завантаження…</p>
      ) : rows.length === 0 ? (
        <p className="text-[14px] text-black/60">З {sinceLabel(since)} ще немає переходів за мітками.</p>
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
