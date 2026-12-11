import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../components/ui/Icon";
import { logCampaignEvent } from "../lib/campaign";

// «Для авторів»: who we are looking for and the way in; the application itself is AuthorApplyPage (/author-signup).
// Layout (owner's audit, 11.12.2026): blue hero with the real reader on a phone and the one main button → light
// band «what you get» (4 cards) → dark band with the real cabinet (screen recordings from the ads, no people, no
// personal data) → three steps → questions → blue closing call with the same button. Light/dark bands give rhythm;
// a solid white button only on blue, the gradient button only on light, so the main action always stands out. No author faces or reviews until offer 1.6 (lawyer, 03.12.2026).

// under the hero title: the facts a psychologist checks first (the same as /for-authors FAQ and the profile)
const HERO_FACTS = ["Без абонплати", "Ціну ставите ви", "Права лишаються за вами"];

// one icon per line of AUDIENCE, in the same order
const AUDIENCE_ICONS = ["brain", "comment", "heart", "image", "wind", "compass"] as const;
const AUDIENCE = ["Психологи", "Психотерапевти", "Психосоматологи", "Арт- і тілесні терапевти", "Викладачі медитацій і дихальних практик", "Коучі"];

const PERKS: { icon: "program" | "card" | "shield" | "compass"; title: string; text: string }[] = [
  { icon: "program", title: "Ваш підхід — завжди поруч", text: "Ваші вправи, медитації й завдання — у телефоні тих, з ким ви вже працюєте." },
  { icon: "compass", title: "Нові люди знаходять ваші матеріали", text: "Короткий тест-орієнтир підбирає матеріали під запит людини, тож ваші програми, гайди й медитації бачать ті, кому вони потрібні." },
  { icon: "card", title: "Оплата напряму на ваш ФОП", text: "Оплата надходить на ваш рахунок ФОП у monobank. Тариф Sensoria банк переказує окремим платежем за вашим дорученням — Sensoria не отримує й не тримає ваших коштів." },
  // the cabinet itself is shown in the dark band below, so this card covers rights (FAQ wording)
  { icon: "shield", title: "Матеріали лишаються вашими", text: "Платформа отримує лише невиключну ліцензію на показ і продаж, права на матеріали лишаються за вами." },
];

const STEPS: [string, string][] = [
  ["Заповніть анкету", "Про вас, ваші матеріали й акаунт — 3–4 хвилини."],
  ["Підпишіть договір", "Підтвердьте пошту й підпишіть договір з автором кодом з листа."],
  ["Отримайте доступ", "Ми розглянемо анкету й відкриємо ваш кабінет."],
];

// the doubts a psychologist has after the ad; the money and ФОП answers keep the wording the lawyer approved
const FAQ: [string, string][] = [
  ["У мене немає ФОП. Що робити?", "Готувати матеріали в кабінеті можна одразу. Продавати — лише як ФОП з рахунком у monobank і касою ПРРО (наприклад, Checkbox): так вимагає банк. Безкоштовний матеріал можна опублікувати й без ФОП."],
  ["Скільки це коштує?", "Реєстрація й кабінет безкоштовні, без абонплати. Тариф платформи — 30% з продажу в каталозі, 15% — якщо покупець прийшов за вашим посиланням чи промокодом. Комісію еквайрингу утримує банк."],
  ["Хто купує матеріали?", "Ваші клієнти — за вашим посиланням чи промокодом. І нові люди з каталогу Sensoria: їм матеріали підбирає короткий тест-орієнтир, це не діагноз."],
  ["Чи лишаються права на матеріали за мною?", "Так. Платформа отримує лише невиключну ліцензію на показ і продаж, права на матеріали лишаються за вами."],
  ["Скільки часу це забере?", "Анкета — 3–4 хвилини. Далі залежить від формату: медитація чи гайд готуються швидше, програма з кількох уроків — довше. Матеріали можна готувати поступово й публікувати, коли будуть готові."],
];

// drawn app windows (no screen recordings, owner 11.12.2026): a rounded card with its name on top and a sketch of
// the screen inside, built from the same words as the approved ad carousel. Decorative: the text beside says the same.
function Win({ label, icon, className = "", children }: { label: string; icon: "guide" | "note" | "headphones"; className?: string; children: ReactNode }) {
  return (
    <div aria-hidden="true" className={`overflow-hidden rounded-[26px] bg-white text-left shadow-[0_40px_80px_-32px_rgba(8,14,60,0.7)] ring-1 ring-black/5 ${className}`}>
      <div className="flex items-center gap-2.5 border-b border-[#efedf8] px-3 py-2.5 sm:px-4 sm:py-3">
        <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white sm:flex"><Icon name={icon} size={14} /></span>
        <span className="truncate text-[12px] font-semibold text-[#12172b] sm:text-[13px]">{label}</span>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

const GuideSketch = () => (
  <>
    <p className="text-[13px] font-bold text-[#5b4cf0]">Вправа 2 з 5</p>
    <p className="mt-1 text-[20px] font-bold tracking-[-0.01em] text-[#12172b] sm:text-[22px]">Щоденник думок</p>
    <div className="mt-3 h-2 rounded-full bg-[#eeebfb]"><div className="h-full w-[40%] rounded-full bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0]" /></div>
    <div className="mt-4 space-y-2.5">
      <div className="flex items-center gap-3"><span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#5b4cf0] text-white"><Icon name="check" size={12} /></span><span className="text-[14px] text-[#12172b]">Опишіть ситуацію</span></div>
      <div className="flex items-center gap-3"><span className="h-5 w-5 rounded-md ring-2 ring-[#d9d4f5]" /><span className="text-[14px] text-[#12172b]">Яка думка з’явилася?</span></div>
    </div>
    <div className="mt-4 rounded-xl border-2 border-dashed border-[#e3def8] px-3 py-2.5 text-[13px] text-[#8a8fab]">Мої нотатки…</div>
  </>
);

const BuilderSketch = () => (
  <>
    <div className="flex flex-wrap gap-1.5">
      <span className="rounded-full bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-3 py-1 text-[11px] font-semibold text-white sm:text-[12px]">Розділ 1</span>
      <span className="rounded-full px-3 py-1 text-[11px] font-semibold text-[#5b4cf0] ring-1 ring-dashed ring-[#d9d4f5] sm:text-[12px]">+ Розділ</span>
    </div>
    <div className="mt-3 space-y-2">
      {([["note", "Текст"], ["check", "Вправа"], ["comment", "Нотатка"]] as const).map(([ic, l], k) => (
        <div key={l} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ring-1 ${k === 1 ? "bg-[#f3f1ff] ring-[#cfc6fb]" : "bg-white ring-[#efedf8]"}`}>
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#f1effd] text-[#5b4cf0]"><Icon name={ic} size={12} /></span>
          <span className="text-[12px] font-semibold text-[#12172b] sm:text-[13px]">{l}</span>
          <span className="ml-auto h-1.5 w-8 rounded-full bg-[#eeebfb] sm:w-12" />
        </div>
      ))}
    </div>
    <div className="mt-3 flex justify-center"><span className="rounded-full bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-3.5 py-1.5 text-[11px] font-bold text-white sm:text-[12px]">+ Додати блок</span></div>
  </>
);

const StudioSketch = () => (
  <>
    <div className="space-y-2">
      {[1, 2, 3].map((n) => (
        <div key={n} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ring-1 ${n === 2 ? "bg-[#f3f1ff] ring-[#cfc6fb]" : "bg-white ring-[#efedf8]"}`}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f1effd] text-[11px] font-bold text-[#5b4cf0]">{n}</span>
          <span className="flex h-5 flex-1 items-center gap-[3px]">
            {[5, 9, 14, 8, 12, 18, 10, 6, 13, 16, 7, 11].map((h, k) => <span key={k} className={`w-[3px] rounded-full ${n === 2 ? "bg-[#7c5cf0]" : "bg-[#d9d4f5]"}`} style={{ height: h }} />)}
          </span>
        </div>
      ))}
    </div>
    <div className="mt-3 flex items-center justify-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white shadow-[0_8px_18px_-8px_rgba(76,80,230,0.8)]"><Icon name="play" size={14} /></span>
      <span className="text-[12px] font-semibold text-[#5b6280]">Пауза · фон</span>
    </div>
  </>
);

export default function ForAuthorsPage({ onApply }: { onApply: () => void }) {
  // a visit from a tagged link (the ads) counts how far the page was read: each section once it is half on screen.
  // Only the step and the tag are sent, nothing about the person (lib/campaign.ts); ordinary visits send nothing.
  const perksRef = useRef<HTMLElement>(null);
  const factsRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLElement>(null);
  const heroCtaRef = useRef<HTMLDivElement>(null);
  // phones: the apply button stays on screen once the hero button scrolls away, hidden again at the closing call
  const [heroCtaSeen, setHeroCtaSeen] = useState(true);
  const [endSeen, setEndSeen] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const marks = new Map<Element, "fa_perks" | "fa_facts" | "fa_end">([
      [perksRef.current!, "fa_perks"], [factsRef.current!, "fa_facts"], [endRef.current!, "fa_end"],
    ].filter(([el]) => el) as [Element, "fa_perks" | "fa_facts" | "fa_end"][]);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const ev = marks.get(e.target);
        if (ev) logCampaignEvent(ev);
        io.unobserve(e.target);
      }
    }, { threshold: 0.5 });
    marks.forEach((_, el) => io.observe(el));
    const vis = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === heroCtaRef.current) setHeroCtaSeen(e.isIntersecting);
        if (e.target === endRef.current) setEndSeen(e.isIntersecting);
      }
    }, { threshold: 0 });
    if (heroCtaRef.current) vis.observe(heroCtaRef.current);
    if (endRef.current) vis.observe(endRef.current);
    return () => { io.disconnect(); vis.disconnect(); };
  }, []);
  const floating = !heroCtaSeen && !endSeen;

  const wrap = "wide-col mx-auto w-full max-w-[1160px] px-4 sm:px-6 lg:px-8";
  const eyebrow = "text-[13px] font-bold uppercase tracking-[0.16em]";
  const h2 = "text-[30px] font-bold leading-[1.1] tracking-[-0.02em] sm:text-[42px]";
  const arrow = (size = 18) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
  // the main action, on blue: solid white with the gradient arrow square
  const mainButton = () => (
    <button type="button" onClick={onApply} className="group inline-flex min-h-[66px] w-full items-center justify-between gap-6 rounded-[20px] bg-white pl-7 pr-2 text-[19px] font-bold text-[#1a2470] shadow-[0_24px_50px_-14px_rgba(8,16,80,0.6)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-14px_rgba(8,16,80,0.7)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 sm:w-auto">
      Залишити заявку
      <span className="flex h-[50px] w-[50px] items-center justify-center rounded-[15px] bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white transition duration-200 group-hover:translate-x-0.5">{arrow(20)}</span>
    </button>
  );
  const blue = "bg-gradient-to-br from-[#1e3a8a] via-[#2563eb] to-[#7c5cf0]";

  return (
    <main className="pb-24 sm:pb-0">
      {/* 1. hero: the promise and the button on the left, the real reader on a phone on the right */}
      <section className={`relative overflow-hidden rounded-b-[36px] text-white sm:rounded-b-[56px] lg:rounded-b-none ${blue}`}>
        <span aria-hidden="true" className="pointer-events-none absolute -right-40 top-10 h-[520px] w-[520px] rounded-full bg-[#a78bfa]/30 blur-[110px]" />
        <div className={`${wrap} relative grid items-center gap-12 pb-16 pt-28 sm:pt-32 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:pb-24 lg:pt-36`}>
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-4 py-1.5 text-[13px] font-semibold text-white/90 ring-1 ring-white/20">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#a8e8ff]" />
              Для психологів, терапевтів і коучів
            </span>
            <h1 className="mx-auto mt-6 max-w-[15ch] text-[38px] font-bold leading-[1.03] tracking-[-0.03em] sm:text-[56px] lg:mx-0 lg:text-[64px]">
              Ваш метод — у матеріалах, які клієнти проходять <span className="whitespace-nowrap text-[#bfe9ff]">між сесіями</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[32em] text-[17px] leading-relaxed text-white/80 sm:text-[19px] lg:mx-0">
              Створіть програму, гайд чи медитацію за своїм підходом — клієнти проходять їх самі, у зручний час. А нові люди знаходять вас у каталозі Sensoria.
            </p>
            {/* the three answers a psychologist looks for first (owner's audit 12.12: most ad visitors left on this screen) */}
            <ul className="mx-auto mt-6 flex max-w-[34em] flex-wrap justify-center gap-2 lg:mx-0 lg:justify-start">
              {HERO_FACTS.map((f) => (
                <li key={f} className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-[14px] font-semibold text-white ring-1 ring-white/20 sm:text-[15px]">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#bfe9ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  {f}
                </li>
              ))}
            </ul>
            <div ref={heroCtaRef} className="mt-9 flex flex-col items-center gap-3 lg:items-start">
              {mainButton()}
              <span className="text-[14px] font-medium text-white/75">Анкета — 3–4 хвилини. Реєстрація безкоштовна.</span>
            </div>
          </div>
          {/* the file you have → the guide your client goes through */}
          {/* desktop only (owner 11.12): on phones and tablets the hero ends with the button */}
          <div className="relative mx-auto hidden w-full max-w-[400px] lg:mr-0 lg:block">
            <div aria-hidden="true" className="absolute -bottom-6 left-0 z-10 flex w-[26%] min-w-[92px] rotate-[-7deg] flex-col items-center gap-2 rounded-[22px] bg-white/15 px-3 py-5 shadow-[0_24px_40px_-20px_rgba(8,14,60,0.6)] ring-1 ring-white/30 backdrop-blur-md sm:-left-10">
              <span className="rounded-lg bg-[#ef4444] px-3 py-1.5 text-[20px] font-black tracking-wide text-white">PDF</span>
              <span className="text-[13px] font-medium text-white/85">гайд.pdf</span>
            </div>
                        <Win label="Так гайд бачить клієнт" icon="guide" className="relative ml-auto w-[80%] rotate-[2deg]"><GuideSketch /></Win>
          </div>
        </div>
      </section>

      {/* who it is for: the same list as the Meta lead form, so a person from the ad recognises themselves */}
      <section aria-labelledby="audience" className={`${wrap} mt-14 sm:mt-20`}>
        <h2 id="audience" className={`${eyebrow} text-center text-[#6b7193]`}>Для кого</h2>
        <ul className="mx-auto mt-6 grid max-w-[920px] grid-cols-2 gap-3 lg:grid-cols-3">
          {AUDIENCE.map((a, i) => (
            <li key={a} className="flex min-h-[64px] flex-col items-center justify-center gap-2 rounded-[20px] bg-white px-3 py-4 text-center ring-1 ring-[#ecebf6] sm:flex-row sm:justify-start sm:gap-3 sm:px-5 sm:py-3 sm:text-left">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f1effd] text-[#5b4cf0]"><Icon name={AUDIENCE_ICONS[i]} size={17} /></span>
              <span className="text-[13px] font-semibold leading-snug text-[#2d3352] sm:text-[15px]">{a}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. what an author gets: four white cards on the light band */}
      <section ref={perksRef} aria-labelledby="perks" className={`${wrap} mt-20 sm:mt-28`}>
        <div className="mx-auto max-w-[640px] text-center">
          <p className={`${eyebrow} text-[#5b4cf0]`}>Можливості</p>
          <h2 id="perks" className={`${h2} mt-3 text-[#12172b]`}>Що ви отримуєте</h2>
        </div>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2">
          {PERKS.map((p) => (
            <li key={p.title} className="rounded-[28px] bg-white p-7 shadow-[0_1px_0_rgba(18,23,43,0.04),0_20px_40px_-28px_rgba(40,40,110,0.35)] ring-1 ring-[#ecebf6] transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_50px_-28px_rgba(40,40,110,0.45)] sm:p-8">
              <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white shadow-[0_12px_24px_-10px_rgba(76,80,230,0.8)]"><Icon name={p.icon} size={22} /></span>
              <span className="mt-6 block text-[20px] font-bold leading-snug tracking-[-0.01em] text-[#12172b]">{p.title}</span>
              <span className="mt-2.5 block text-[15px] leading-relaxed text-[#5b6280] sm:text-[16px]">{p.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 3. the real cabinet: the constructor and the meditation studio, recorded from the platform */}
      <section aria-labelledby="cabinet" className="mt-20 sm:mt-28">
        <div className={wrap}>
          <div className="relative overflow-hidden rounded-[36px] bg-[#0e1440] px-6 py-14 text-white sm:rounded-[48px] sm:px-12 sm:py-20">
            <span aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#3b6df0]/35 blur-[90px]" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-[#7c5cf0]/35 blur-[90px]" />
            <div className="relative grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="text-center lg:text-left">
                <p className={`${eyebrow} text-[#a8c4ff]`}>Кабінет автора</p>
                <h2 id="cabinet" className={`${h2} mt-3`}>Усе для створення — в одному кабінеті</h2>
                <p className="mx-auto mt-5 max-w-[30em] text-[16px] leading-relaxed text-white/70 lg:mx-0">Редактор уроків, студія медитацій і конструктор обкладинок. Прогрес учасників, відгуки й повідомлення — там само.</p>
              </div>
              <div className="relative mx-auto grid w-full max-w-[300px] grid-cols-1 gap-5 sm:max-w-[560px] sm:grid-cols-2 sm:gap-6">
                <Win label="Конструктор гайду" icon="note" className="rotate-[-2deg]"><BuilderSketch /></Win>
                <Win label="Студія медитацій" icon="headphones" className="rotate-[2deg] sm:mt-16"><StudioSketch /></Win>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. three steps */}
      <section aria-labelledby="steps" className={`${wrap} mt-20 sm:mt-28`}>
        <div className="mx-auto max-w-[640px] text-center">
          <p className={`${eyebrow} text-[#5b4cf0]`}>Три кроки</p>
          <h2 id="steps" className={`${h2} mt-3 text-[#12172b]`}>Як стати автором</h2>
        </div>
        <ol className="relative mt-12 grid gap-5 md:grid-cols-3">
          <span aria-hidden="true" className="absolute left-[16.6%] right-[16.6%] top-[52px] hidden h-0.5 rounded-full bg-gradient-to-r from-[#3b6df0] via-[#7c5cf0] to-[#e3defc] md:block" />
          {STEPS.map(([t, d], i) => (
            <li key={t} className="relative rounded-[28px] bg-white p-7 text-center ring-1 ring-[#ecebf6]">
              <span className={`relative mx-auto flex h-12 w-12 items-center justify-center rounded-full text-[18px] font-bold ${i === 0 ? "bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white shadow-[0_0_0_6px_#eeebff]" : "bg-[#f1effd] text-[#5b4cf0]"}`}>{i + 1}</span>
              <span className="mt-5 block text-[18px] font-bold text-[#12172b]">{t}</span>
              <span className="mt-2 block text-[15px] leading-relaxed text-[#5b6280]">{d}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* 5. questions */}
      <section ref={factsRef} aria-labelledby="faq" className={`${wrap} mt-20 sm:mt-28`}>
        <div className="mx-auto max-w-[820px]">
          <div className="text-center">
            <p className={`${eyebrow} text-[#5b4cf0]`}>Питання</p>
            <h2 id="faq" className={`${h2} mt-3 text-[#12172b]`}>Часті запитання</h2>
          </div>
          <div className="mt-10 grid gap-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-[22px] bg-white ring-1 ring-[#ecebf6] transition open:shadow-[0_20px_40px_-28px_rgba(40,40,110,0.4)]">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-left text-[16px] font-semibold text-[#12172b] sm:text-[17px] [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1effd] text-[#5b4cf0] transition group-open:rotate-180"><Icon name="chevron" size={16} /></span>
                </summary>
                <p className="px-6 pb-6 text-[15px] leading-relaxed text-[#5b6280] sm:text-[16px]">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-center text-[14px] text-[#6b7193]">
            Повні умови —{" "}
            <a href="/author-agreement" target="_blank" rel="noopener" className="font-semibold text-[#4338ca] underline underline-offset-4">Договір з автором</a>.
          </p>
        </div>
      </section>

      {/* 6. closing call: blue again, the same white button */}
      <section ref={endRef} className={`${wrap} mt-20 pb-6 sm:mt-28 sm:pb-16`}>
        <div className={`relative overflow-hidden rounded-[36px] px-6 py-14 text-center text-white sm:rounded-[48px] sm:px-12 sm:py-20 ${blue}`}>
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-56 w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#a8e8ff]/35 blur-3xl" />
          <div className="relative flex flex-col items-center">
            <h2 className="text-[34px] font-bold leading-[1.05] tracking-[-0.025em] sm:text-[52px]">Готові почати?</h2>
            <p className="mx-auto mt-4 max-w-[30em] text-[17px] leading-relaxed text-white/80">Заповніть анкету — це займе кілька хвилин. Ми напишемо вам, щойно кабінет буде відкрито.</p>
            <div className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto">
              {mainButton()}
              <span className="text-[14px] font-medium text-white/75">Анкета — 3–4 хвилини. Реєстрація безкоштовна.</span>
            </div>
          </div>
        </div>
      </section>

      {/* phones only: the button stays on screen (owner's rule: white card with the brand-gradient button) */}
      <div aria-hidden={!floating} className={`fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(16px,env(safe-area-inset-bottom))] transition duration-300 sm:hidden ${floating ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"}`}>
        <div className="flex items-center gap-3 rounded-[22px] bg-white p-2.5 pl-4 shadow-[0_24px_60px_-16px_rgba(8,16,80,0.45)] ring-1 ring-[#ecebf6]">
          <span className="min-w-0 flex-1 text-[13px] leading-tight text-[#5b6280]"><span className="font-semibold text-[#12172b]">Анкета</span> — 3–4 хвилини</span>
          <button type="button" tabIndex={floating ? 0 : -1} onClick={onApply} className="inline-flex min-h-[50px] shrink-0 items-center gap-2 rounded-[16px] bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] px-5 text-[15px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(76,80,230,0.8)]">
            Залишити заявку{arrow(16)}
          </button>
        </div>
      </div>
    </main>
  );
}
