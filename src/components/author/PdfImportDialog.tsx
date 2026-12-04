// «Імпорт з PDF» in the guide builder: the author picks their PDF, it is read right in the browser (lib/pdfImport.ts),
// they see what was found, tick which exercise-like places become interactive, and the blocks are added to the guide.
// Pictures are cut from the pages and uploaded like any picture added in the builder.
import { useEffect, useRef, useState } from "react";
import type { GuideBlockV2 } from "../../data/guideContent";
import { readPdfForImport, PDF_IMPORT_MAX_MB, PDF_IMPORT_MAX_PAGES, type PdfImportSession } from "../../lib/pdfImport";
import { applySuggestions, type PdfSuggestion } from "../../utils/pdfImport";

type Props = {
  /** how many blocks still fit in the guide */
  room: number;
  /** the guide already has blocks (the import is added after them) */
  hasContent: boolean;
  upload: (file: File, blockId: string) => Promise<string>;
  onDone: (blocks: GuideBlockV2[]) => void;
  onClose: () => void;
};

const KIND_LABEL: Record<PdfSuggestion["kind"], string> = {
  reflection: "Нотатка",
  scale: "Шкала",
  checklist: "Вибір із варіантів",
};

const PRIMARY = "min-h-[44px] rounded-xl bg-gradient-to-r from-[#5232f4] to-[#774eff] px-5 text-[14px] font-semibold text-white transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#582edd] focus-visible:ring-offset-2 disabled:opacity-50";
const SECONDARY = "inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#d9d4f5] bg-white px-4 text-[14px] font-medium text-[#2d2a5c] transition hover:bg-[#f3efff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3df5]/50 disabled:opacity-40";

export default function PdfImportDialog({ room, hasContent, upload, onDone, onClose }: Props) {
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "adding">("pick");
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState("");
  const [session, setSession] = useState<PdfImportSession | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const sessionRef = useRef<PdfImportSession | null>(null);
  useEffect(() => () => sessionRef.current?.close(), []);

  const busy = stage === "reading" || stage === "adding";
  const close = () => {
    if (!busy) onClose();
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr("");
    setStage("reading");
    setProgress("Відкриваємо файл…");
    try {
      const s = await readPdfForImport(file, (n, total) => setProgress(`Читаємо сторінку ${n} з ${total}…`));
      sessionRef.current?.close();
      sessionRef.current = s;
      if (s.result.blocks.length === 0) {
        setErr("У цьому PDF не знайшлося ні тексту, ні зображень, які можна перенести.");
        setStage("pick");
        return;
      }
      setSession(s);
      setChosen(new Set(s.result.suggestions.map((x) => x.blockId)));
      setStage("review");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Не вдалося прочитати PDF.");
      setStage("pick");
    }
  };

  const add = async () => {
    if (!session) return;
    setStage("adding");
    setProgress("Додаємо блоки…");
    let blocks = applySuggestions(session.result, chosen).slice(0, room);
    const fit = new Set(blocks.map((b) => b.id));
    const refs = session.result.images.filter((r) => fit.has(r.blockId));
    const urls = new Map<string, string>();
    for (let i = 0; i < refs.length; i += 1) {
      setProgress(`Додаємо зображення ${i + 1} з ${refs.length}…`);
      const file = await session.cut(refs[i]);
      if (!file) continue;
      try {
        urls.set(refs[i].blockId, await upload(file, refs[i].blockId));
      } catch {
        // this picture is left out; the rest goes on
      }
    }
    blocks = blocks.flatMap((b): GuideBlockV2[] => (b.type !== "media" ? [b] : urls.has(b.id) ? [{ ...b, url: urls.get(b.id)! }] : []));
    onDone(blocks);
  };

  const r = session?.result;
  const count = (t: GuideBlockV2["type"]) => r?.blocks.filter((b) => b.type === t).length ?? 0;
  const over = r ? Math.max(0, r.blocks.length - room) + r.droppedBlocks : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1f1b4d]/40 p-4" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="pdf-import-title" className="flex max-h-[90vh] w-full max-w-[640px] flex-col rounded-[24px] border border-[#e4def9] bg-white shadow-[0_24px_60px_-24px_rgba(70,40,170,0.6)]">
        <div className="overflow-y-auto p-6">
          <h2 id="pdf-import-title" className="text-[20px] font-semibold text-[#1f1b4d]">Імпорт з PDF</h2>

          {(stage === "pick" || stage === "reading") && (
            <>
              <p className="mt-2 text-[15px] leading-relaxed text-black/70">
                Конструктор розбере ваш PDF на блоки: великі заголовки стануть розділами, текст — абзацами, ілюстрації — зображеннями. Місця, схожі на вправи, можна одразу зробити інтерактивними.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-black/65">
                <li>Файл читається у вашому браузері й нікуди не надсилається. На сайт потрапляють лише ілюстрації, які ви додасте в гайд.</li>
                <li>Шрифти, кольори й розташування не переносяться: гайд матиме вигляд, як усі гайди Sensoria.</li>
                <li>Скани й фото сторінок текстом не розпізнаються. Малюнки, намальовані лініями, можуть не перенестися.</li>
                <li>Після імпорту перегляньте кожен розділ: складні макети (колонки, таблиці) інколи розбираються неточно.</li>
              </ul>
              {hasContent && <p className="mt-3 rounded-xl bg-[#f6f4ff] px-3 py-2 text-[14px] text-[#2d2a5c]">У гайді вже є блоки. Імпортоване додасться в кінець, наявне не зміниться.</p>}
              {err && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[14px] text-rose-800">{err}</p>}
              {stage === "reading" ? (
                <p role="status" className="mt-5 text-[15px] font-medium text-[#4a2fd0]">{progress}</p>
              ) : (
                <label className={`${PRIMARY} mt-5 inline-flex cursor-pointer items-center focus-within:ring-2 focus-within:ring-[#582edd] focus-within:ring-offset-2`}>
                  Обрати PDF
                  <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              )}
              <p className="mt-2 text-[13px] text-black/55">До {PDF_IMPORT_MAX_MB} МБ і {PDF_IMPORT_MAX_PAGES} сторінок.</p>
            </>
          )}

          {(stage === "review" || stage === "adding") && r && session && (
            <>
              <p className="mt-2 text-[15px] leading-relaxed text-black/70">
                Сторінок: {session.pages}. Знайдено розділів: {count("heading")}, текстових блоків: {count("rich_text") - r.suggestions.length}, зображень: {r.images.length}.
              </p>
              {r.scannedPages > 0 && (
                <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[14px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
                  Сторінок без тексту: {r.scannedPages}. Схоже, це скан або сторінки, збережені як картинки. Вони додадуться як зображення, а текст на них доведеться набрати вручну.
                </p>
              )}
              {over > 0 && (
                <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[14px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
                  Не вмістилося блоків: {over}. У гайді може бути не більше 120 блоків, тож кінець PDF не додасться. Можна розділити матеріал на кілька гайдів.
                </p>
              )}
              {r.suggestions.length > 0 && (
                <fieldset className="mt-5">
                  <legend className="text-[16px] font-semibold text-[#1f1b4d]">Зробити інтерактивними</legend>
                  <p className="mt-1 text-[14px] text-black/60">Ці місця схожі на вправи. Зніміть позначку, якщо місце має лишитися звичайним текстом.</p>
                  <ul className="mt-3 flex flex-col gap-2">
                    {r.suggestions.map((s) => (
                      <li key={s.blockId}>
                        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e4def9] bg-[#faf8ff] px-3 py-3">
                          <input
                            type="checkbox"
                            disabled={stage === "adding"}
                            checked={chosen.has(s.blockId)}
                            onChange={(e) => setChosen((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(s.blockId);
                              else next.delete(s.blockId);
                              return next;
                            })}
                            className="mt-1 h-5 w-5 shrink-0 accent-[#5b3df5]"
                          />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-[#4a2fd0]">{KIND_LABEL[s.kind]}</span>
                            <span className="block break-words text-[14px] leading-snug text-[#1f1b4d]">{s.preview}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              )}
              <p className="mt-4 text-[14px] leading-relaxed text-black/60">
                Далі перевірте блоки, позначені як незаповнені: зображенням треба додати опис словами, а деяким вправам — питання.
              </p>
              {stage === "adding" && <p role="status" className="mt-4 text-[15px] font-medium text-[#4a2fd0]">{progress}</p>}
            </>
          )}
        </div>
        <div className="flex flex-col gap-3 border-t border-[#efeafc] p-4 sm:flex-row sm:justify-end">
          {stage === "review" && (
            <button type="button" onClick={() => { sessionRef.current?.close(); sessionRef.current = null; setSession(null); setStage("pick"); }} className={SECONDARY}>Інший файл</button>
          )}
          <button type="button" disabled={busy} onClick={close} className={SECONDARY}>Скасувати</button>
          {(stage === "review" || stage === "adding") && (
            <button type="button" autoFocus disabled={stage === "adding" || room <= 0} onClick={() => void add()} className={PRIMARY}>Додати в гайд</button>
          )}
        </div>
      </div>
    </div>
  );
}
