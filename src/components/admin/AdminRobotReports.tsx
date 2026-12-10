import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Icon } from "../ui/Icon";

// «Головна» → the evening reports, 20:00 Kyiv, PDFs with numbers only: Марта (supabase/functions/author-review) and
// Ліна, the Meta ads watcher (supabase/functions/meta-watch).
// «Відкрити PDF» opens it; «Переглянуто» deletes the file and the row. Only the owner with 2FA sees them
// (supabase/robot-morning-report-2026-12-09.sql, supabase/meta-watch-2026-12-10.sql). Nothing is shown when there is no report.
type Report = { agent: "marta" | "lina"; day: string; path: string };
const WHO: Record<Report["agent"], string> = { marta: "Марти", lina: "Ліни" };
const key = (r: Report) => `${r.agent}/${r.day}`;

const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("uk-UA", { day: "numeric", month: "long" });

export default function AdminRobotReports() {
  const [rows, setRows] = useState<Report[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!supabase) return;
    const { data } = await supabase.from("robot_reports").select("agent, day, path").order("day", { ascending: false }).order("agent").limit(28);
    setRows((data ?? []) as Report[]);
  };
  useEffect(() => { void load(); }, []);

  const open = async (r: Report) => {
    if (!supabase) return;
    setError(null);
    // the tab is opened at once (a click), the link comes a moment later — so the browser does not block it
    const tab = window.open("", "_blank");
    const { data, error: e } = await supabase.storage.from("robot-reports").createSignedUrl(r.path, 300);
    if (e || !data) { tab?.close(); return setError("Не вдалося відкрити звіт. Спробуйте ще раз."); }
    if (tab) tab.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };

  const seen = async (r: Report) => {
    if (!supabase) return;
    setBusy(key(r));
    setError(null);
    const { error: e1 } = await supabase.storage.from("robot-reports").remove([r.path]);
    const { error: e2 } = await supabase.from("robot_reports").delete().eq("agent", r.agent).eq("day", r.day);
    setBusy(null);
    if (e1 || e2) return setError("Не вдалося видалити звіт. Спробуйте ще раз.");
    setRows((x) => x.filter((y) => key(y) !== key(r)));
  };

  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="home-robot" className="rounded-2xl bg-white p-5 ring-1 ring-[#e6e3fb] sm:p-6">
      <h2 id="home-robot" className="text-[18px] font-semibold text-[#12172b]">Звіти Марти й Ліни</h2>
      <p className="mt-1 text-[14px] text-[#5a6080]">Щовечора о 20:00: що зробили за добу помічниця сайту Марта й таргетологиня Ліна, цифрами. Переглянули — натисніть «Переглянуто», і звіт видалиться.</p>
      {error && <p role="alert" className="mt-3 text-[14px] text-rose-700">{error}</p>}
      <div className="mt-4 grid gap-2">
        {rows.map((r) => (
          <div key={key(r)} className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f5ff] px-4 py-3">
            <div className="min-w-0 flex-1 text-[15px] font-semibold text-[#12172b]">Звіт {WHO[r.agent]} за {dayLabel(r.day)}</div>
            <button type="button" onClick={() => void open(r)} className="min-h-[44px] rounded-xl border border-[#d9d4f5] bg-white px-4 text-[14px] font-semibold text-[#4338ca]">Відкрити PDF</button>
            <button type="button" disabled={busy === key(r)} onClick={() => void seen(r)} aria-label={`Звіт ${WHO[r.agent]} за ${dayLabel(r.day)} переглянуто, видалити`} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-4 text-[14px] font-semibold text-white disabled:opacity-50"><Icon name="check" size={16} />Переглянуто</button>
          </div>
        ))}
      </div>
    </section>
  );
}
