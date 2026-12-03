// A catalog with nothing published yet (the first weeks after launch): instead of «немає», say that the first
// materials are on their way and offer the test, whose result shows matching materials first.
export default function CatalogComingSoon({ what, onOpenTest, accent }: { what: string; onOpenTest?: () => void; accent: string }) {
  return (
    <div className="rounded-3xl border border-white/20 bg-white/10 px-6 py-10 text-center backdrop-blur-xl sm:px-10 sm:py-12">
      <h2 className="text-[22px] font-bold leading-snug sm:text-[26px]">Перші {what} з'являються зараз</h2>
      <p className="mx-auto mt-3 max-w-[34em] text-[15px] leading-relaxed text-white/85 sm:text-[16px]">
        Пройдіть короткий тест і створіть акаунт: щойно матеріали з'являться, ви побачите в кабінеті ті, що підходять вашому стану, якщо дозволите персональні рекомендації.
      </p>
      {onOpenTest && (
        <button
          type="button"
          onClick={onOpenTest}
          className="mt-6 inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-white px-7 text-[16px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
          style={{ color: accent }}
        >
          Пройти тест <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
}
