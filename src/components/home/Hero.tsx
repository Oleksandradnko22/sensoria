// Home hero: message + the two CTAs on the left, a testimonial card (real
// reviews, see HeroTestimonial) and — only when verified — platform numbers on
// the right. Primary CTA opens the existing emotional-state flow, the
// secondary one the existing author sign-in.
import { useEffect, useState } from "react";
import { ONE_TIME_ACCESS } from "../../data/accessCopy";
import { Icon, type IconName } from "../ui/Icon";
import ScrollHintArrow from "../ScrollHintArrow";
import HeroTestimonial from "./HeroTestimonial";
import { fetchLandingData, type LandingData } from "../../lib/landing";

// What is on the platform, in plain words: the three formats and the pick by state (the test).
const BENEFITS: { icon: IconName; title: string }[] = [
  { icon: "program", title: "Програми від авторів" },
  { icon: "guide", title: "Гайди й вправи" },
  { icon: "headphones", title: "Аудіомедитації" },
  { icon: "compass", title: "Підбір під ваш стан" },
];

const STAT_ICONS: Record<string, IconName> = { participants: "heart", materials: "guide", rating: "star" };

export default function Hero({ onOpenTest, onBecomeAuthor }: { onOpenTest: () => void; onBecomeAuthor: () => void }) {
  const [data, setData] = useState<LandingData | null>(null);
  const [realCard, setRealCard] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLandingData().then((d) => !cancelled && setData(d));
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = data?.stats ?? [];

  return (
    <section aria-labelledby="hero-title" className="relative">
      {/* phones and tablets: soft light behind the text (desktop has the review card on the right instead) */}
      <div aria-hidden="true" className="lg:hidden pointer-events-none absolute inset-0 overflow-hidden">
        {/* gradients fade out inside the block, so nothing is cut off at its edges */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 88% 16%, rgba(124,92,240,0.42), transparent 42%), radial-gradient(circle at 8% 58%, rgba(79,182,216,0.20), transparent 34%)",
          }}
        />
        <svg className="absolute -right-20 top-20 w-[300px] h-[300px] text-white/[0.09]" viewBox="0 0 300 300" fill="none" stroke="currentColor">
          <circle cx="150" cy="150" r="70" />
          <circle cx="150" cy="150" r="105" />
          <circle cx="150" cy="150" r="140" />
        </svg>
      </div>
      <div className="page-container relative pt-28 pb-16 lg:pt-32 lg:pb-28 lg:min-h-[min(100vh,820px)] min-[1440px]:min-h-[calc(100svh/var(--page-zoom,1))] flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-12 lg:gap-24 items-center w-full">
          {/* LEFT — reading order: headline → one sentence → ONE main action → quiet extras */}
          <div className="flex flex-col min-w-0">
            <p aria-hidden="true" className="lg:hidden self-start inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/90 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9be7ff] shadow-[0_0_10px_#9be7ff]" />
              Психологічна платформа
            </p>
            <h1 id="hero-title" className="fluid-h1 max-lg:text-[34px] max-lg:min-[400px]:text-[38px] max-lg:sm:text-[46px] max-lg:md:text-[52px] max-lg:leading-[1.08] max-lg:tracking-[-0.02em] font-bold max-w-[16ch] sm:max-lg:max-w-[20ch]">
              Простір для розвитку, підтримки та{" "}
              <span className="max-lg:bg-gradient-to-r max-lg:from-[#e4ddff] max-lg:to-[#a8e8ff] max-lg:bg-clip-text max-lg:text-transparent">глибоких змін</span>
            </h1>

            <p className="fluid-lead max-lg:text-[16px] max-lg:leading-[1.55] text-white/85 lg:text-white/90 max-w-[30em] sm:max-lg:max-w-[36em] mt-4 lg:mt-6">
              Проходьте психологічні програми, відкривайте практичні інструменти та рухайтесь до внутрішнього балансу у власному темпі.
            </p>

            <div className="mt-8 lg:mt-12 flex flex-col items-start gap-3">
              {/* the one dominant action on the page */}
              <button
                onClick={onOpenTest}
                className="cta-primary max-sm:w-full justify-center whitespace-nowrap inline-flex items-center gap-2.5 min-h-[56px] px-5 sm:px-9 rounded-2xl bg-white text-[#1e2a78] text-[16px] sm:text-[17px] font-bold shadow-[0_14px_40px_rgba(10,20,90,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#2563eb]"
              >
                Пройти тест <span aria-hidden="true" className="cta-arrow">→</span>
              </button>
              <p className="text-[14px] font-medium text-white/85">{ONE_TIME_ACCESS}</p>
            </div>

            <ul className="max-[374px]:hidden mt-6 lg:mt-8 flex flex-wrap items-center gap-2 lg:gap-x-8 lg:gap-y-3">
              {BENEFITS.map((b) => (
                <li key={b.title} className="flex items-center gap-2 lg:gap-2.5 t-small max-lg:text-[13px] font-semibold text-white whitespace-nowrap max-lg:rounded-full max-lg:border max-lg:border-white/15 max-lg:bg-white/10 max-lg:px-3 max-lg:py-1.5">
                  <span aria-hidden="true" className="shrink-0 text-white/75">
                    <Icon name={b.icon} size={18} />
                  </span>
                  {b.title}
                </li>
              ))}
            </ul>

            {/* for specialists: a quiet text link, the test stays the main action */}
            <p className="mt-6 lg:mt-8 text-[14px] text-white/75">
              Ви психолог чи коуч?{" "}
              <button
                type="button"
                onClick={onBecomeAuthor}
                className="cta-ghost inline rounded font-semibold text-white/90 underline underline-offset-4 decoration-white/40 hover:decoration-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Станьте автором
              </button>
            </p>
          </div>

          {/* RIGHT */}
          <div className={`min-w-0 w-full max-w-[600px] min-[2200px]:max-w-[700px] lg:ml-auto flex-col gap-4 ${realCard ? "flex sm:max-lg:hidden" : "hidden lg:flex"}`}>
            <HeroTestimonial testimonials={data?.testimonials ?? []} onRealChange={setRealCard} />

            {stats.length > 0 && (
              <ul className="grid gap-3" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
                {stats.map((s) => (
                  <li key={s.key} className="rounded-2xl border border-white/20 bg-white/10 px-3 sm:px-4 py-3 flex items-center gap-3 min-w-0">
                    <span aria-hidden="true" className="hidden sm:flex shrink-0 w-9 h-9 rounded-full bg-white/15 items-center justify-center">
                      <Icon name={STAT_ICONS[s.key] ?? "star"} size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block t-stat leading-none">{s.value}</span>
                      <span className="block t-caption text-white/85 mt-1">{s.label}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* only on desktop, where the first screen is tall; on phones and tablets it sat on the pills */}
        <div className="hidden lg:block">
          <ScrollHintArrow />
        </div>
      </div>

      {/* quiet organic edge into the next section */}
      <svg
        aria-hidden="true"
        className="absolute -bottom-[clamp(60px,9vw,150px)] left-0 w-full h-[clamp(100px,15vw,240px)] pointer-events-none"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
      >
        <defs><linearGradient id="hero-edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stopColor="#fff" stopOpacity="0.08" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
        <path d="M0 64 C240 20 480 20 720 52 C960 84 1200 84 1440 40 L1440 240 L0 240 Z" fill="url(#hero-edge)" />
      </svg>
    </section>
  );
}
