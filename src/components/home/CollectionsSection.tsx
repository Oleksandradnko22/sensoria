// Home: «Добірки за станом» — one tile per state; each opens /collections/<state> with materials of different authors.
import { emotionalStates } from "../../data/states";
import { stateAccentColors } from "../../data/stateAccentColors";
import type { PrimaryStateId } from "../../store/funnelStore";
import type { Program } from "../../data/programs";
import { useMaterialsVersion } from "../../lib/materialsStore";
import { collectionItems } from "../../pages/CollectionPage";

function countLabel(n: number): string {
  const m10 = n % 10, m100 = n % 100;
  const word = m10 === 1 && m100 !== 11 ? "матеріал" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "матеріали" : "матеріалів";
  return `${n} ${word}`;
}

export default function CollectionsSection({ programs, onOpen }: { programs: Program[]; onOpen: (id: PrimaryStateId) => void }) {
  useMaterialsVersion();
  return (
    <section id="collections" className="page-container pt-6 pb-12 sm:pt-10 sm:pb-16 text-white relative">
      <h2 className="fluid-h2 font-bold">Добірки за станом</h2>
      <p className="text-white/80 fluid-lead mt-2 max-w-[40em]">Програми, гайди й медитації різних авторів на одну тему. Ціни — як у каталозі: добірка не дає окремої знижки й не продається пакетом.</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {emotionalStates.map((s) => {
          const id = s.id as PrimaryStateId;
          const items = collectionItems(id, programs);
          const n = items.programs.length + items.guides.length + items.meditations.length;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onOpen(id)}
                className="group flex h-full w-full flex-col items-start gap-1.5 rounded-2xl border border-white/20 bg-white/10 p-4 text-left backdrop-blur-xl transition hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:p-5"
              >
                <span className="flex items-center gap-2 text-[17px] font-semibold sm:text-[19px]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: stateAccentColors[id].hex }} aria-hidden="true" />
                  {s.title}
                </span>
                <span className="text-[13px] text-white/75 sm:text-[14px]">{n > 0 ? countLabel(n) : "Перші матеріали скоро"}</span>
                <span className="mt-auto pt-1 text-[13px] font-semibold text-white/90">Відкрити <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-0.5">→</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
