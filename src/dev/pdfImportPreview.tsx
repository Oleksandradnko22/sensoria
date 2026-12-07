// Local preview of the guide builder with «Імпорт з PDF» (pdf-import.html, only under npm run dev).
// No account, nothing is saved: pictures stay in the browser, «Зберегти» does nothing. Not part of the site build.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import GuideBuilder from "../components/author/GuideBuilder";
import type { GuideContent } from "../data/guideContent";
import samplePdf from "./pdf-import-sample.pdf?url";
import "../index.css";
import "../styles/screens.css";

// ?clean hides the dark preview bar (for screen recordings)
const CLEAN = new URLSearchParams(window.location.search).has("clean");

function Preview() {
  const [blocks, setBlocks] = useState<GuideContent>([]);
  const [open, setOpen] = useState(true);
  const [key, setKey] = useState(0);
  const restart = () => {
    setBlocks([]);
    setKey((k) => k + 1);
    setOpen(true);
  };
  if (!open) {
    return (
      <main className="mx-auto max-w-[640px] p-8 text-[15px] text-[#1f1b4d]">
        <h1 className="text-[22px] font-semibold">Превʼю імпорту з PDF</h1>
        <p className="mt-2 text-black/70">Конструктор закрито. Блоків у гайді: {blocks.length}.</p>
        <button type="button" onClick={restart} className="mt-4 rounded-xl bg-[#5b3df5] px-5 py-3 font-semibold text-white">Почати знову</button>
      </main>
    );
  }
  return (
    <>
      {!CLEAN && <div className="fixed bottom-4 left-4 z-[999] flex flex-wrap gap-2 rounded-2xl bg-[#1f1b4d] p-2 text-[13px] text-white shadow-lg">
        <span className="px-2 py-2">Превʼю, нічого не зберігається</span>
        <a href={samplePdf} download="pryklad-gaid.pdf" className="rounded-xl bg-white/15 px-3 py-2 font-semibold hover:bg-white/25">Завантажити приклад PDF</a>
        <button type="button" onClick={restart} className="rounded-xl bg-white/15 px-3 py-2 font-semibold hover:bg-white/25">Очистити гайд</button>
      </div>}
      <GuideBuilder
        key={key}
        title="Пробний гайд"
        blocks={blocks}
        onChange={setBlocks}
        onClose={() => setOpen(false)}
        onDiscard={() => setOpen(false)}
        authorId="preview"
        contentId="preview"
        giftOptions={[]}
        onSave={async () => null}
        price={0}
        onImageUploaded={() => undefined}
        uploadImageOverride={async (file) => URL.createObjectURL(file)}
      />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
