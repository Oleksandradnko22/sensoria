import { useEffect } from "react";
import { Icon } from "../components/ui/Icon";

// /for-authors/thanks — where the «Дякуємо» screen of the Meta lead form leads. The person has just left an application
// inside Facebook/Instagram, so this page only continues that: what happens next and what can be made. No form, no
// sign-in, no menu — the next step comes in our e-mail (lawyer: the form promises only the application).

const NEXT: [string, string][] = [
  ["Лист від нас", "Протягом доби напишемо вам — на пошту, у Telegram чи Viber — і надішлемо посилання на повну анкету."],
  ["Анкета й договір", "Про вас і ваші матеріали, потім договір з автором — підпис кодом з листа."],
  ["Кабінет і перший матеріал", "Відкриємо кабінет автора. Почати можна з одного гайда чи однієї медитації."],
];

const MAKE: { icon: "guide" | "meditation" | "program"; title: string; text: string }[] = [
  { icon: "guide", title: "Гайд", text: "Ваші вправи — з PDF чи з нуля: розділи, шкали, вибір із варіантів, нотатки. Без дизайнера." },
  { icon: "meditation", title: "Медитація", text: "Студія запису прямо з телефона: тишу студія прибирає сама, фон — в один дотик." },
  { icon: "program", title: "Програма", text: "Кілька уроків із завданнями — коли захочете зібрати більший формат." },
];

export default function AuthorLeadThanksPage() {
  // a thank-you page: keep it out of search results
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  return (
    <main className="wide-col mx-auto w-full max-w-[1160px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <section className="text-center">
        <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#3b55e0] shadow-[0_14px_40px_rgba(10,20,90,0.35)]">
          <Icon name="check" size={28} />
        </span>
        <h1 className="mt-6 text-[32px] font-bold leading-[1.12] text-white sm:text-[44px]">Заявку отримано</h1>
        <p className="mx-auto mt-4 max-w-[34em] text-[16px] leading-relaxed text-white/80 sm:text-[18px]">
          Дякуємо! Більше нічого заповнювати зараз не потрібно — далі все буде в нашому листі.
        </p>
      </section>

      <section aria-labelledby="next" className="mt-12 rounded-[28px] bg-white/10 p-6 ring-1 ring-white/15 backdrop-blur sm:p-8">
        <h2 id="next" className="text-center text-[24px] font-bold text-white sm:text-[28px]">Що буде далі</h2>
        <ol className="mt-6 grid gap-5 md:grid-cols-3 md:gap-8">
          {NEXT.map(([t, d], i) => (
            <li key={t} className="flex gap-4 md:flex-col md:items-center md:text-center">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[17px] font-bold text-[#3b55e0]">{i + 1}</span>
              <span>
                <span className="block text-[17px] font-semibold text-white">{t}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-white/75">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="make" className="mt-12">
        <h2 id="make" className="text-center text-[24px] font-bold text-white sm:text-[28px]">Що можна створити</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {MAKE.map((m) => (
            <li key={m.title} className="rounded-[24px] bg-white p-5 shadow-[0_18px_44px_-22px_rgba(10,20,90,0.6)]">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3b6df0] to-[#7c5cf0] text-white">
                <Icon name={m.icon} size={20} />
              </span>
              <span className="mt-3 block text-[17px] font-semibold text-[#12172b]">{m.title}</span>
              <span className="mt-1.5 block text-[15px] leading-relaxed text-[#5b6280]">{m.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 text-center">
        <p className="mx-auto max-w-[36em] text-[15px] leading-relaxed text-white/80">
          Ціну ставите ви, оплата — на ваш рахунок ФОП у monobank. Без абонплати, з покроковими відеоінструкціями в кабінеті.
        </p>
        <p className="mx-auto mt-3 max-w-[36em] text-[13px] leading-relaxed text-white/65">
          Тариф платформи — 30% за продажі з каталогу, 15% — за вашим посиланням. Комісію еквайрингу утримує банк.
        </p>
        <p className="mx-auto mt-6 max-w-[36em] text-[14px] leading-relaxed text-white/70">
          Якщо лист не прийде протягом доби — перевірте папку «Спам». Цю сторінку можна закрити.
        </p>
      </section>
    </main>
  );
}
