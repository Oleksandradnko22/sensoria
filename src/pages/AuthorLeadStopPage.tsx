import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Icon } from "../components/ui/Icon";

// /for-authors/stop?code=… — «Більше не писати мені щодо заявки» from the letters to a Meta lead
// (_shared/authorLeads.ts). One click: opening the page stops the series at once (lawyer, 10.12.2026). The code is the
// random one from the letter; nothing about the person is shown.
export default function AuthorLeadStopPage() {
  const [state, setState] = useState<"working" | "done" | "unknown">("working");
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    const code = new URLSearchParams(window.location.search).get("code") ?? "";
    if (!supabase || !/^[0-9a-f-]{36}$/i.test(code)) setState("unknown");
    else void supabase.rpc("stop_author_lead", { p_token: code }).then(({ data, error }) => setState(!error && data === true ? "done" : "unknown"));
    return () => meta.remove();
  }, []);

  return (
    <main className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
      <section className="rounded-[28px] bg-white p-6 text-center text-[#12172b] shadow-[0_24px_60px_-24px_rgba(10,20,90,0.55)] sm:p-10">
        {state === "working" && <p className="text-[16px] text-[#4a5070]">Хвилинку…</p>}
        {state === "done" && (
          <>
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white"><Icon name="check" size={28} /></span>
            <h1 className="mt-5 text-[26px] font-bold leading-tight sm:text-[32px]">Більше не писатимемо</h1>
            <p className="mx-auto mt-3 max-w-[34em] text-[16px] leading-relaxed text-[#4a5070]">Листів щодо вашої заявки автора більше не буде. Дані заявки ми видалимо через 30 днів після її подання. Цю сторінку можна закрити.</p>
          </>
        )}
        {state === "unknown" && (
          <>
            <h1 className="text-[24px] font-bold leading-tight sm:text-[28px]">Посилання не спрацювало</h1>
            <p className="mx-auto mt-3 max-w-[34em] text-[16px] leading-relaxed text-[#4a5070]">Можливо, заявку вже видалено. Якщо листи все одно приходять, відповідайте на будь-який з них «ні» — і ми зупинимо їх вручну.</p>
          </>
        )}
      </section>
    </main>
  );
}
