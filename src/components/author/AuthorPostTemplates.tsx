// «Шаблони постів» in «Просування»: ready texts the author copies, edits in their own words and posts. The author's
// link is filled in. Wording follows the rules for descriptions: no promised result, no «лікує», no scale references.
import { useState } from "react";

type Template = { id: string; title: string; where: string; text: (link: string) => string };

const TEMPLATES: Template[] = [
  {
    id: "launch",
    title: "Мої матеріали тепер на Sensoria",
    where: "Instagram, Facebook, Telegram-канал",
    text: (link) =>
      `Тепер мої матеріали можна пройти на Sensoria — українській платформі психологічних програм, гайдів і медитацій.\n\nУ своєму темпі, коли вам зручно. Оплата один раз, без підписки.\n\nУсе, що я там публікую, — тут: ${link}`,
  },
  {
    id: "new",
    title: "Новий матеріал",
    where: "Пост або сторіз",
    text: (link) =>
      `Новий матеріал уже на Sensoria: [назва].\n\nКому він: [для кого, у кількох словах].\nЩо всередині: [модулі, вправи чи тривалість].\n\nДетальніше й опис: ${link}`,
  },
  {
    id: "practice",
    title: "Після ефіру чи корисного посту",
    where: "Під постом або в коментарях",
    text: (link) =>
      `Дякую всім, хто був на ефірі. Ця вправа — частина мого матеріалу [назва] на Sensoria. Якщо хочете пройти тему глибше й крок за кроком — посилання тут: ${link}`,
  },
  {
    id: "free",
    title: "Безкоштовний матеріал",
    where: "Telegram-канал, сторіз",
    text: (link) =>
      `Безкоштовний матеріал на Sensoria: [назва]. Потрібен лише безкоштовний акаунт на Sensoria — і проходьте, коли буде час.\n\n${link}`,
  },
  {
    id: "bio",
    title: "Текст для біо",
    where: "Instagram, TikTok, Threads",
    text: (link) => `Мої програми й практики на Sensoria ↓\n${link}`,
  },
];

export default function AuthorPostTemplates({ link }: { link: string }) {
  const [openId, setOpenId] = useState<string>(TEMPLATES[0].id);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(id); } catch { setCopied(`fail:${id}`); }
  };
  return (
    <section className="rounded-[26px] bg-white p-5 ring-1 ring-[#ece8fb] sm:p-6">
      <h2 className="text-[18px] font-bold text-[#12172b]">Шаблони постів</h2>
      <p className="mt-1 text-[14px] text-black/55">
        Скопіюйте, замініть текст у [дужках] і перепишіть своїми словами. Ваше посилання вже вставлене.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {TEMPLATES.map((t) => {
          const open = openId === t.id;
          const body = t.text(link);
          return (
            <li key={t.id} className="rounded-2xl ring-1 ring-[#ece8fb]">
              <button
                type="button"
                onClick={() => setOpenId(open ? "" : t.id)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-[#12172b]">{t.title}</span>
                  <span className="block text-[12px] text-black/45">{t.where}</span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-[#4338ca]">{open ? "Згорнути" : "Показати"}</span>
              </button>
              {open && (
                <div className="px-4 pb-4">
                  <p className="whitespace-pre-line break-words rounded-xl bg-[#faf9ff] px-4 py-3 text-[14px] leading-relaxed text-[#2d2a5c]">{body}</p>
                  <button
                    type="button"
                    onClick={() => void copy(t.id, body)}
                    className="mt-3 min-h-[44px] rounded-xl bg-[#f1eeff] px-4 text-[14px] font-semibold text-[#4338ca] hover:bg-[#e7e1ff]"
                  >
                    Копіювати текст
                  </button>
                  {copied === t.id && <p role="status" className="mt-2 text-[13px] text-emerald-800">Скопійовано. Замініть [дужки] й допишіть своїми словами.</p>}
                  {copied === `fail:${t.id}` && <p role="status" className="mt-2 text-[13px] text-amber-800">Не вдалося скопіювати — виділіть текст і скопіюйте вручну.</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
