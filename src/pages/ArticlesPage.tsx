import { useEffect, useRef } from "react";
import { ARTICLE_NOTE, inlineParts, visibleArticles, type Article, type ArticleBlock } from "../content/articles";
import { SUPPORT } from "../data/crisisLines";

// «Статті» (/articles) and one article (/articles/<slug>). The text lives in src/content/articles.ts; the build writes
// the same text into dist/articles/<slug>.html for search engines (vite.config.ts). Links inside the text stay on
// the site through `onNavigate` (no page reload); a link opened with Ctrl / ⌘ or the middle button works as usual.

const SHOW_DRAFTS = import.meta.env.DEV;

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
};

function useLinkHandler(onNavigate: (path: string) => void) {
  return (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = e.currentTarget.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    e.preventDefault();
    onNavigate(href);
  };
}

function Inline({ text, onLink }: { text: string; onLink: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <>
      {inlineParts(text).map((p, i) =>
        p.href ? (
          <a key={i} href={p.href} onClick={onLink} className="font-semibold text-[#3b4fd8] underline underline-offset-4 hover:text-[#5b3df5]">
            {p.text}
          </a>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

function Block({ b, onLink }: { b: ArticleBlock; onLink: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  if ("h2" in b) return <h2 className="mt-8 text-[21px] sm:text-[24px] font-bold leading-snug text-[#0f172a]">{b.h2}</h2>;
  if ("p" in b) return <p className="mt-4"><Inline text={b.p} onLink={onLink} /></p>;
  if ("ul" in b || "ol" in b) {
    const items = "ul" in b ? b.ul : b.ol;
    const List = "ul" in b ? "ul" : "ol";
    return (
      <List className={`mt-4 space-y-2 pl-6 ${"ul" in b ? "list-disc" : "list-decimal"} marker:text-[#7c5cf0]`}>
        {items.map((t, i) => (
          <li key={i}><Inline text={t} onLink={onLink} /></li>
        ))}
      </List>
    );
  }
  if ("crisis" in b) {
    return (
      <aside aria-label="Якщо зараз дуже важко" className="mt-8 rounded-[20px] bg-[#fff4f2] p-5 sm:p-6 ring-1 ring-[#ffd9d2]">
        <h2 className="text-[17px] font-bold text-[#9f1d0f]">Якщо зараз дуже важко</h2>
        <p className="mt-2 text-[15px] text-[#3b1d18]">
          Якщо є загроза життю або думки про самоушкодження — телефонуйте <a href="tel:112" className="font-bold underline">112</a>.
          Поговорити з психологом можна на безкоштовних лініях підтримки:
        </p>
        <ul className="mt-2 space-y-1 text-[15px] text-[#3b1d18]">
          {SUPPORT.flatMap((l) => l.phones.map((ph) => (
            <li key={ph.number}>
              <a href={`tel:${ph.number.replace(/\s/g, "")}`} className="font-bold tabular-nums underline underline-offset-2">{ph.number}</a> — {l.name}
            </li>
          )))}
        </ul>
        <p className="mt-3 text-[15px]">
          <a href="/crisis-help" onClick={onLink} className="font-semibold text-[#9f1d0f] underline underline-offset-4">Усі контакти допомоги в кризі</a>
        </p>
      </aside>
    );
  }
  return (
    <nav aria-label="Що є на Sensoria" className="mt-8 border-t border-[#eceef7] pt-6">
      <h2 className="text-[17px] font-bold text-[#0f172a]">Що є на Sensoria</h2>
      <ul className="mt-3 flex flex-wrap gap-2.5">
        {b.more.map((l) => (
          <li key={l.path}>
            <a href={l.path} onClick={onLink} className="inline-flex min-h-[40px] items-center rounded-full bg-[#eef0fd] px-4 text-[14px] font-semibold text-[#3b4fd8] hover:bg-[#e2e6fc]">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ArticlePage({ article, onNavigate }: { article: Article; onNavigate: (path: string) => void }) {
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const onLink = useLinkHandler(onNavigate);
  useEffect(() => {
    document.title = article.metaTitle;
    const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (desc) desc.content = article.description;
    h1Ref.current?.focus({ preventScroll: true });
  }, [article]);
  return (
    <main className="relative page-container pt-28 sm:pt-32 pb-10 sm:pb-14">
      <nav aria-label="Навігація" className="text-[14px] text-white/80">
        <a href="/articles" onClick={onLink} className="underline underline-offset-4 hover:text-white">Статті</a>
      </nav>
      <article className="mt-4 mx-auto max-w-[760px] rounded-[28px] bg-white px-5 py-7 sm:px-10 sm:py-10 text-[16px] sm:text-[17px] leading-[1.7] text-[#1f2540] shadow-[0_24px_60px_-30px_rgba(15,23,100,0.6)]">
        {!article.published && (
          <p className="mb-4 inline-flex rounded-full bg-[#fff3cd] px-3 py-1 text-[13px] font-semibold text-[#7a5a00]">Чернетка — видно лише на localhost, чекає перевірки фахівцем</p>
        )}
        <h1 ref={h1Ref} tabIndex={-1} className="text-[28px] sm:text-[36px] font-bold leading-tight text-[#0f172a] outline-none">{article.title}</h1>
        <p className="mt-3 text-[14px] text-[#6b7190]">
          {formatDate(article.updated ?? article.date)}
          {article.reviewedBy && <> · Перевірено: {article.reviewedBy}</>}
        </p>
        {article.blocks.map((b, i) => <Block key={i} b={b} onLink={onLink} />)}
        <p className="mt-8 text-[14px] text-[#6b7190]">{ARTICLE_NOTE}</p>
      </article>
    </main>
  );
}

export function ArticleNotFound({ onNavigate }: { onNavigate: (path: string) => void }) {
  const onLink = useLinkHandler(onNavigate);
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <main className="relative page-container pt-28 sm:pt-32 pb-14 text-white">
      <h1 className="fluid-h2 font-bold">Статтю не знайдено</h1>
      <p className="mt-3 text-white/85">Можливо, адреса змінилася. <a href="/articles" onClick={onLink} className="underline underline-offset-4">Усі статті</a></p>
    </main>
  );
}

export default function ArticlesPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const onLink = useLinkHandler(onNavigate);
  const list = visibleArticles(SHOW_DRAFTS);
  useEffect(() => {
    h1Ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <main className="relative page-container pt-28 sm:pt-32 pb-10 sm:pb-14 text-white">
      <h1 ref={h1Ref} tabIndex={-1} className="fluid-h2 font-bold outline-none">Статті</h1>
      <p className="mt-3 max-w-2xl text-white/90 fluid-lead">Прості пояснення й вправи для самодопомоги від авторів Sensoria: тривога, стрес, сон, вигорання, самооцінка.</p>
      {list.length === 0 ? (
        <p className="mt-8 text-white/85">Перші статті з'являться зовсім скоро.</p>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <li key={a.slug}>
              <a href={`/articles/${a.slug}`} onClick={onLink} className="flex h-full flex-col rounded-[24px] bg-white p-5 sm:p-6 text-[#0f172a] shadow-[0_20px_50px_-30px_rgba(15,23,100,0.55)] transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/70">
                {!a.published && <span className="mb-2 self-start rounded-full bg-[#fff3cd] px-2.5 py-0.5 text-[12px] font-semibold text-[#7a5a00]">Чернетка</span>}
                <h2 className="text-[18px] font-bold leading-snug">{a.title}</h2>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-slate-600">{a.description}</p>
                <span className="mt-4 text-[13px] text-slate-500">{formatDate(a.updated ?? a.date)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-8 text-[13px] text-white/70">{ARTICLE_NOTE}</p>
    </main>
  );
}
