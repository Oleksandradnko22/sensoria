// «Добірка за станом» (/collections/<state>): programs, guides and meditations of different authors that carry the
// state's tag, gathered on one page. Prices are the catalog prices: a collection is not a bundle and has no discount.
import { emotionalStates } from "../data/states";
import { guides, type Guide } from "../data/guides";
import { meditations, type Meditation } from "../data/meditations";
import { stateAccentColors } from "../data/stateAccentColors";
import type { PrimaryStateId } from "../store/funnelStore";
import type { Program } from "../data/programs";
import { materialsReady, useMaterialsVersion } from "../lib/materialsStore";
import { DEFAULT_FILTERS, filterAndSortPrograms } from "../utils/catalogFilters";
import CatalogProgramCard from "../components/catalog/CatalogProgramCard";
import CatalogGuideCard from "../components/catalog/CatalogGuideCard";
import CatalogMeditationCard from "../components/catalog/CatalogMeditationCard";
import CatalogComingSoon from "../components/catalog/CatalogComingSoon";
import { ONE_TIME_ACCESS } from "../data/accessCopy";

export type CollectionItems = { programs: Program[]; guides: Guide[]; meditations: Meditation[] };

/** the materials of one collection (shared with the home block, which shows the counts) */
export function collectionItems(stateId: string, programs: Program[]): CollectionItems {
  return {
    // a neutral order (newest first), never a hand-picked «top» (lawyer, 03.12.2026)
    programs: filterAndSortPrograms(programs, { ...DEFAULT_FILTERS, sort: "new", categories: [stateId] }),
    guides: newestFirst(guides.filter((g) => g.tags.includes(stateId))),
    meditations: meditations.filter((m) => m.tags.includes(stateId)), // no date on meditations: the database order
  };
}

function newestFirst<T extends { publishedAt?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (Date.parse(b.publishedAt ?? "") || 0) - (Date.parse(a.publishedAt ?? "") || 0));
}

export function isCollectionState(id: string | null | undefined): id is PrimaryStateId {
  return !!id && emotionalStates.some((s) => s.id === id);
}

type Props = {
  stateId: PrimaryStateId;
  programs: Program[];
  programsLoaded: boolean;
  onOpenProgram: (id: string) => void;
  onOpenGuide: (id: string) => void;
  onOpenMeditation: (id: string) => void;
  onOpenTest: () => void;
  onOpenCollection: (id: PrimaryStateId) => void;
};

export default function CollectionPage({ stateId, programs, programsLoaded, onOpenProgram, onOpenGuide, onOpenMeditation, onOpenTest, onOpenCollection }: Props) {
  useMaterialsVersion();
  const state = emotionalStates.find((s) => s.id === stateId)!;
  const items = collectionItems(stateId, programs);
  const total = items.programs.length + items.guides.length + items.meditations.length;
  const authors = new Set([
    ...items.programs.map((p) => p.author),
    ...items.guides.map((g) => g.author),
    ...items.meditations.map((m) => m.author),
  ].filter(Boolean)).size;
  const ready = materialsReady() && programsLoaded;
  const accent = stateAccentColors[stateId].hex;

  return (
    <main className="min-h-screen pt-[112px] text-white sm:pt-[132px] lg:pt-[150px]">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="mb-8">
          <p className="mb-3 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/75">
            <span className="h-2 w-2 rounded-full" style={{ background: accent }} aria-hidden="true" />
            Добірка за станом
          </p>
          <h1 className="mb-2 text-[32px] font-bold leading-tight sm:text-[40px]">{state.title}</h1>
          <p className="max-w-[44em] text-[16px] text-white/80">{state.description} Матеріали різних авторів на цю тему — в одному місці. Матеріал потрапляє в добірку автоматично за темою, яку вказав автор. Sensoria не оцінює й не перевіряє зміст матеріалів.</p>
          <p className="mt-2 max-w-[44em] text-[14px] font-medium text-white/85">
            Ціни — як у каталозі: добірка не дає окремої знижки й не продається пакетом, обирайте лише те, що відгукується. {ONE_TIME_ACCESS}
          </p>
          {total > 0 && authors > 1 && <p className="mt-2 text-[14px] text-white/70">{total} матеріалів від {authors} авторів</p>}
        </div>

        {total === 0 ? (
          ready ? <CatalogComingSoon what="матеріали" onOpenTest={onOpenTest} accent="#1e3a8a" /> : null
        ) : (
          <div className="flex flex-col gap-10">
            {items.programs.length > 0 && (
              <Group title="Програми">
                {items.programs.map((p) => <CatalogProgramCard key={p.id} program={p} onOpen={() => onOpenProgram(p.id)} />)}
              </Group>
            )}
            {items.guides.length > 0 && (
              <Group title="Гайди">
                {items.guides.map((g) => <CatalogGuideCard key={g.id} guide={g} onOpen={() => onOpenGuide(g.id)} />)}
              </Group>
            )}
            {items.meditations.length > 0 && (
              <Group title="Медитації">
                {items.meditations.map((m) => <CatalogMeditationCard key={m.id} meditation={m} onOpen={() => onOpenMeditation(m.id)} />)}
              </Group>
            )}
          </div>
        )}

        <nav aria-label="Інші добірки" className="mt-12 pb-16">
          <h2 className="mb-3 text-[18px] font-semibold">Інші добірки</h2>
          <div className="flex flex-wrap gap-2">
            {emotionalStates.filter((s) => s.id !== stateId).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenCollection(s.id as PrimaryStateId)}
                className="min-h-[44px] rounded-full border border-white/25 bg-white/10 px-4 text-[14px] font-semibold text-white hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {s.title}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </main>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-[22px] font-bold">{title}</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}
