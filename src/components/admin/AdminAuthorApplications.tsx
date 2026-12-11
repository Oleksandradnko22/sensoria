// Admin → «Заявки авторів» (/for-authors): read the application, send the invitation (an e-mail with the author sign-up
// link) or decline. Owner only (admin-data refuses support).
import { useEffect, useState } from "react";
import { addLead, approveAuthor, fetchAuthorProgress, type AuthorProgress, type LeadStats, declineAuthor, decideAuthorApplication, fetchAuthorApplications, fetchPendingAuthors, stopLeadLetters, type AuthorApplication, type PendingAuthor } from "../../lib/admin";

const STATUS: Record<AuthorApplication["status"], [string, string]> = {
  new: ["Нова", "bg-amber-100 text-amber-800"],
  invited: ["Запрошено", "bg-emerald-100 text-emerald-800"],
  declined: ["Відхилено", "bg-black/5 text-black/55"],
};

// the same options as «Ваш фах» in the Meta form
const PROFESSIONS = ["Психолог", "Психотерапевт", "Психосоматолог", "Арт- чи тілесний терапевт", "Викладач медитацій чи дихальних практик", "Коуч", "Інше"];

// «Додати ліда»: a lead from the Meta form, copied by hand from Meta's notice. Letter 1 goes at once from our e-mail,
// letters 2 and 3 — the helper. Nothing here talks to Meta.
function AddLead({ onAdded }: { onAdded: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [profession, setProfession] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await addLead(name, email, profession);
      setMsg({ ok: true, text: r.sent ? `Додано. Лист 1 надіслано на ${email.trim()}. Нагадування через 2 дні, останній лист ще через 3.` : "Додано. Лист 1 надішле помічник протягом години (10:00–19:00)." });
      setName(""); setEmail(""); setProfession("");
      await onAdded();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Не вдалося." });
    } finally {
      setBusy(false);
    }
  };
  const field = "min-h-[44px] w-full rounded-xl border border-black/10 bg-white px-3 text-[15px] outline-none focus:border-[#6d5cf0]";
  return (
    <div className="mb-8 rounded-2xl border border-[#e4ddff] bg-[#faf9ff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-semibold">Лід з реклами Meta</h3>
          <p className="text-[13px] text-black/60">Скопіюйте ім'я та email з листа Meta. Людина одразу отримає лист із посиланням на анкету.</p>
        </div>
        {!open && <button type="button" onClick={() => { setOpen(true); setMsg(null); }} className="min-h-[44px] rounded-xl bg-[#4a2fd0] px-4 text-[14px] font-semibold text-white">Додати ліда</button>}
      </div>
      {open && (
        <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-3">
          <input className={field} placeholder="Ім'я" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <input className={field} placeholder="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          <select className={field} value={profession} onChange={(e) => setProfession(e.target.value)}>
            <option value="">Фах (необов'язково)</option>
            {PROFESSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="submit" disabled={busy || !email.trim()} className="min-h-[44px] rounded-xl bg-[#4a2fd0] px-5 text-[14px] font-semibold text-white disabled:opacity-40">{busy ? "Надсилаємо…" : "Додати й надіслати лист"}</button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] rounded-xl px-4 text-[14px] text-black/60">Закрити</button>
          </div>
        </form>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 rounded-xl px-3 py-2 text-[14px] ${msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800"}`}>{msg.text}</p>}
    </div>
  );
}

// «Перший матеріал» (owner 12.12.2026): the goal is a published material within 30 days of approval; the bottleneck
// is between «registered» and «published», so each approved author is shown with how far they got.
const LETTER_NAMES: Record<string, string> = {
  what_stops: "«Що заважає?» (7 днів)", first_material: "нагадування (14 днів)", first_published: "вітання з публікацією", first_sale: "вітання з продажем",
};
function FirstMaterial() {
  const [rows, setRows] = useState<AuthorProgress[] | null>(null);
  const [leads, setLeads] = useState<LeadStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { fetchAuthorProgress().then((r) => { setRows(r.authors); setLeads(r.leads); }).catch((e) => setError(e instanceof Error ? e.message : "Не вдалося завантажити.")); }, []);
  if (error) return <p className="mb-8 text-[14px] text-rose-700">{error}</p>;
  if (!rows) return null;
  const days = (iso: string | null) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : null);
  const published = rows.filter((r) => r.published > 0).length;
  return (
    <div className="mb-8">
      <h3 className="mb-1 text-[16px] font-semibold">Перший матеріал ({published} з {rows.length})</h3>
      <p className="mb-3 text-[14px] text-black/60">Ціль: перший опублікований матеріал за 30 днів після схвалення. Найкраще допомагає особисте повідомлення від вас.</p>
      {/* the step before: leads from the ads → registered (goal 25%+) */}
      {leads && leads.total > 0 && (
        <p className="mb-3 rounded-xl bg-[#f6f4ff] px-3 py-2 text-[14px] text-black/75">
          Ліди з реклами → реєстрація: <b>{leads.registered} з {leads.total}</b> ({Math.round((leads.registered / leads.total) * 100)}%). Ціль — від 25%. Незареєстровані ліди видаляються через 30 днів, тож це приблизно останній місяць.
        </p>
      )}
      {rows.length === 0 && <p className="text-[14px] text-black/50">Схвалених авторів ще немає.</p>}
      <div className="flex flex-col gap-2">
        {rows.map((r) => {
          const d = days(r.approvedAt) ?? 0;
          const login = days(r.lastLogin);
          const late = r.published === 0 && d > 30;
          const [label, tone] = r.sales > 0 ? ["є продажі", "bg-emerald-100 text-emerald-800"]
            : r.published > 0 ? [`опубліковано: ${r.published}`, "bg-emerald-100 text-emerald-800"]
            : r.drafts > 0 ? [`чернетки: ${r.drafts}`, "bg-amber-100 text-amber-800"]
            : ["немає матеріалів", late ? "bg-rose-100 text-rose-800" : "bg-black/5 text-black/60"];
          return (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/5 bg-white px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{r.name ?? "Без імені"}</div>
                <div className="break-words text-[13px] text-black/55">
                  {r.email} · схвалено {d} дн. тому · {login === null ? "ще не входив(-ла)" : login === 0 ? "заходив(-ла) сьогодні" : `останній вхід ${login} дн. тому`}
                </div>
                {r.letters.length > 0 && <div className="mt-1 text-[13px] text-black/55">Листи: {r.letters.map((k) => LETTER_NAMES[k] ?? k).join(", ")}</div>}
              </div>
              <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${tone}`}>{label}{late && r.drafts === 0 ? " · понад 30 днів" : ""}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminAuthorApplications() {
  const [rows, setRows] = useState<AuthorApplication[] | null>(null);
  const [pending, setPending] = useState<PendingAuthor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () =>
    Promise.all([fetchAuthorApplications().then(setRows), fetchPendingAuthors().then(setPending).catch(() => setPending([]))])
      .catch((e) => setError(e instanceof Error ? e.message : "Не вдалося завантажити."));
  const approve = async (a: PendingAuthor) => {
    if (!window.confirm(`Відкрити кабінет автора для ${a.name} (${a.email})?`)) return;
    setBusy(a.id);
    setError(null);
    try {
      await approveAuthor(a.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося.");
    } finally {
      setBusy(null);
    }
  };
  // decline a registered author: an optional reason goes into the letter to the author
  const decline = async (a: PendingAuthor) => {
    const reason = window.prompt(`Відхилити анкету ${a.name}? Автор отримає лист.\n\nЯкщо хочете, напишіть причину — її буде в листі (можна лишити порожнім):`, "");
    if (reason === null) return;
    setBusy(a.id);
    setError(null);
    try {
      await declineAuthor(a.id, reason);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося.");
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => { void load(); }, []);

  const decide = async (a: AuthorApplication, d: "invited" | "declined") => {
    if (d === "invited" && !window.confirm(`Надіслати запрошення на ${a.email}?`)) return;
    setBusy(a.id);
    setError(null);
    try {
      await decideAuthorApplication(a.id, d);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося.");
    } finally {
      setBusy(null);
    }
  };

  const stopLetters = async (a: AuthorApplication) => {
    if (!window.confirm(`Більше не надсилати листи ${a.name}?`)) return;
    setBusy(a.id);
    setError(null);
    try {
      await stopLeadLetters(a.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося.");
    } finally {
      setBusy(null);
    }
  };

  if (error && !rows) return <p className="text-[14px] text-rose-700">{error}</p>;
  if (!rows) return <p className="text-[14px] text-black/50">Завантажуємо…</p>;
  const fresh = rows.filter((r) => r.status === "new").length;

  return (
    <section>
      <AddLead onAdded={load} />
      <FirstMaterial />
      {/* registered by the link and signed the documents — waiting for approval */}
      <h3 className="mb-2 text-[16px] font-semibold">Чекають схвалення ({pending.length})</h3>
      <p className="mb-3 text-[14px] text-black/60">Зареєструвалися за посиланням. Одразу після підписання договору автор отримує лист із запрошенням до Telegram-спільноти авторів. «Схвалити» відкриває кабінет автора й надсилає лист.</p>
      {pending.length === 0 && <p className="mb-6 text-[14px] text-black/50">Нікого немає.</p>}
      <div className="mb-8 flex flex-col gap-2">
        {pending.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/5 bg-white px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{a.name}</div>
              <div className="break-words text-[13px] text-black/55">{a.email} · {new Date(a.member_since).toLocaleDateString("uk-UA")} · {a.signed ? "оферту підписано" : "оферту ще не підписано"}</div>
              {a.application ? (
                <details className="mt-2 text-[14px]">
                  <summary className="cursor-pointer font-semibold text-[#4338ca]">Анкета{(!a.application.education?.trim() || !a.application.plan?.trim()) && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-semibold text-amber-800">чекає освіти чи планів від автора</span>}</summary>
                  <div className="mt-2 space-y-1 text-black/75">
                    {a.application.phone && <p><b className="text-black">Телефон:</b> {a.application.phone}</p>}
                    <p><b className="text-black">Фах:</b> {a.application.profession}</p>
                    {a.application.education && <p className="whitespace-pre-line"><b className="text-black">Освіта:</b> {a.application.education}</p>}
                    {a.application.experience && <p><b className="text-black">Досвід:</b> {a.application.experience}</p>}
                    {a.application.formats && a.application.formats.length > 0 && <p><b className="text-black">Формати:</b> {a.application.formats.map((x) => ({ program: "програма", guide: "гайд", meditation: "медитація" } as Record<string, string>)[x] ?? x).join(", ")}</p>}
                    {a.application.topics.length > 0 && <p><b className="text-black">Напрями:</b> {a.application.topics.join(", ")}</p>}
                    <p className="whitespace-pre-line"><b className="text-black">Планує:</b> {a.application.plan || "ще не заповнено"}</p>
                    {a.application.ready && <p><b className="text-black">Готові матеріали:</b> {({ yes: "так", partly: "частково", no: "ні" } as Record<string, string>)[a.application.ready] ?? a.application.ready}</p>}
                    {a.application.links && <p className="break-words"><b className="text-black">Посилання:</b> {a.application.links}</p>}
                  </div>
                </details>
              ) : (
                <p className="mt-1 text-[13px] text-black/45">Анкети немає (зареєструвався без неї).</p>
              )}
            </div>
            <button type="button" disabled={busy === a.id || !a.signed} onClick={() => void approve(a)} title={a.signed ? undefined : "Спершу автор має підписати оферту"} className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-4 text-[14px] font-semibold text-white disabled:opacity-40">Схвалити</button>
            <button type="button" disabled={busy === a.id} onClick={() => void decline(a)} className="min-h-[44px] rounded-xl border border-black/10 bg-white px-4 text-[14px] font-semibold text-[#b42318] disabled:opacity-40">Відхилити</button>
          </div>
        ))}
      </div>

      <h3 className="mb-2 text-[16px] font-semibold">Заявки з анкети</h3>
      <p className="mb-4 text-[14px] text-black/60">Заявки зі сторінки «Для авторів» і з форми в рекламі Meta · нових: {fresh}. «Запросити» надсилає автору лист із посиланням на реєстрацію автора. Лідам з реклами помічник пише сам: запрошення, нагадування на 2-й день і останній лист на 5-й.</p>
      {error && <p role="alert" className="mb-3 text-[14px] text-rose-700">{error}</p>}
      {rows.length === 0 && <p className="text-[14px] text-black/50">Заявок поки немає.</p>}
      <div className="flex flex-col gap-3">
        {rows.map((a) => {
          const [label, cls] = STATUS[a.status];
          return (
            <article key={a.id} className="rounded-2xl border border-black/5 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold">{a.name}</div>
                  <div className="text-[13px] text-black/55 break-words">{a.email}{a.phone ? ` · ${a.phone}` : ""} · {new Date(a.created_at).toLocaleDateString("uk-UA")}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${cls}`}>{label}</span>
              </div>
              {a.source === "meta" && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 font-semibold text-[#4338ca]">З реклами Meta</span>
                  <span className="text-black/55">{a.lead_stopped_at ? "листи зупинено" : `листів надіслано: ${a.lead_letters ?? 0} з 3`}{a.experience ? ` · досвід: ${a.experience}` : ""}</span>
                  {!a.lead_stopped_at && (a.lead_letters ?? 0) < 3 && (
                    <button type="button" disabled={busy === a.id} onClick={() => void stopLetters(a)} className="min-h-[36px] rounded-xl border border-black/10 px-3 text-[13px] font-medium disabled:opacity-50">Зупинити листи</button>
                  )}
                </div>
              )}
              <p className="mt-3 text-[14px]"><b>Фах:</b> {a.profession}</p>
              {a.topics.length > 0 && <p className="mt-1 text-[14px]"><b>Напрями:</b> {a.topics.join(", ")}</p>}
              {a.plan && <p className="mt-1 whitespace-pre-line text-[14px] text-black/75"><b className="text-black">Планує:</b> {a.plan}</p>}
              {a.links && <p className="mt-1 break-words text-[14px]"><b>Посилання:</b> {a.links}</p>}
              {a.status === "new" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={busy === a.id} onClick={() => void decide(a, "invited")} className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-4 text-[14px] font-semibold text-white disabled:opacity-50">Запросити</button>
                  <button type="button" disabled={busy === a.id} onClick={() => void decide(a, "declined")} className="min-h-[44px] rounded-xl border border-black/10 px-4 text-[14px] font-medium disabled:opacity-50">Відхилити</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

