// THE list of public pages for search engines and link previews (docs/seo-plan.md). The build plugin in vite.config.ts
// writes dist/<path>.html from it (own title / description / canonical / preview / JSON-LD and a short static text
// inside #root that React replaces) and dist/sitemap.xml; App.tsx reads the same titles and descriptions so the tab
// and the meta tags stay identical after the app starts. No imports: vite.config.ts loads this file in Node.
//
// Rules: no promises of treatment or results; the wellbeing test is never «clinical» or «based on» GAD-7 / PSS / MBI.
// Legal pages keep the metaTitle / metaDescription their own components set (LegalLayout).

export const SITE = "https://sensoria.courses";
export const DEFAULT_IMAGE = `${SITE}/og-image.png?v=3`;
export const AUTHORS_IMAGE = `${SITE}/og-authors.png?v=1`;

export type SeoPage = {
  /** "" = the home page */
  path: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  image?: string;
  /** H1 of the static text inside #root (what crawlers and link previews see before JS) */
  h1: string;
  /** static HTML after the H1: short, no scripts, only what the page itself says */
  body: string;
  jsonLd?: object[];
  /** false — a page of its own HTML that stays out of sitemap.xml */
  sitemap?: boolean;
  /** YYYY-MM-DD, when the page's content last changed (Google ignores a lastmod that changes on every build) */
  lastmod?: string;
};

export const breadcrumbs = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE}${path}` })),
});

const ORG_ID = `${SITE}/#org`;
const orgAndSite = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: "Sensoria",
    url: `${SITE}/`,
    logo: `${SITE}/logo.png`,
    description: "Онлайн-платформа психологічних матеріалів: програми, практичні гайди й аудіомедитації українською.",
    // sameAs: add the official social profiles here once they exist
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE}/#website`,
    url: `${SITE}/`,
    name: "Sensoria",
    inLanguage: "uk",
    publisher: { "@id": ORG_ID },
  },
];

const nav =
  '<p><a href="/programs">Програми</a> · <a href="/guides">Гайди</a> · <a href="/meditations">Медитації</a> · ' +
  '<a href="/start">Тест самопочуття</a> · <a href="/articles">Статті</a> · <a href="/for-authors">Для авторів</a> · <a href="/crisis-help">Допомога в кризі</a></p>';
const notMedical = "<p>Sensoria — освітня платформа. Матеріали не є медичною послугою й не замінюють консультацію фахівця.</p>";
const crumbs = (name: string, path: string) => [breadcrumbs([["Головна", "/"], [name, path]])];

const LAUNCH_DAY = "2026-12-01";

// «Добірки за станом» (/collections/<state>): materials of different authors gathered by the tag the author chose.
// Lawyer (03.12.2026): automatic, no «найкраще» / «рекомендовано Sensoria», Sensoria does not evaluate the content.
const COLLECTIONS: [id: string, title: string, about: string, line: string][] = [
  ["anxiety", "Тривога", "тривоги", "Внутрішня напруга та складність відчути спокій."],
  ["stress", "Стрес", "стресу", "Високе навантаження та відчуття перевантаження."],
  ["burnout", "Вигорання", "вигорання", "Емоційна та фізична втома після тривалого навантаження."],
  ["selfEsteem", "Самооцінка", "самооцінки", "Невпевненість у собі та залежність від оцінки інших."],
  ["relationships", "Стосунки", "стосунків", "Складнощі у близькості чи взаєморозумінні."],
  ["motivation", "Мотивація", "мотивації", "Втрата енергії, бажання діяти або рухатись вперед."],
  ["sleep", "Сон", "сну", "Складно заснути, або сон не дає відчуття відпочинку."],
  ["parenting", "Батьківство", "батьківства", "Втома, провина чи напруга в ролі батьків."],
];
const collectionPages: SeoPage[] = COLLECTIONS.map(([id, title, about, line]) => ({
  path: `/collections/${id}`,
  title: `${title}: програми, гайди й медитації — Sensoria`,
  description: `Добірка матеріалів різних авторів на тему ${about}: програми, практичні гайди й аудіомедитації українською. У власному темпі.`,
  ogTitle: `Добірка за станом: ${title.toLowerCase()}`,
  ogDescription: `Програми, гайди й медитації різних авторів на тему ${about}.`,
  h1: title,
  body: `<p>${line} Програми, гайди й медитації різних авторів на цю тему — в одному місці. Матеріал потрапляє в добірку автоматично за темою, яку вказав автор.</p>${notMedical}${nav}`,
  jsonLd: [breadcrumbs([["Головна", "/"], [`Добірка: ${title}`, `/collections/${id}`]])],
  lastmod: "2026-12-03",
}));

export const PAGES: SeoPage[] = [
  {
    path: "",
    title: "Sensoria — психологічні програми, гайди й медитації",
    description: "Програми від психологів і психотерапевтів, практичні гайди та аудіомедитації українською. У власному темпі. Почніть із короткого тесту самопочуття.",
    ogTitle: "Sensoria — психологічні програми, гайди та медитації",
    ogDescription: "Підтримка у власному темпі: програми від психологів, практичні гайди й медитації українською.",
    h1: "Психологічні програми, гайди й медитації українською",
    body: `<p>Програми з модулями, практичні гайди й аудіомедитації від психологів, психотерапевтів і коучів. Проходьте у власному темпі або почніть із короткого тесту самопочуття — і отримайте добірку матеріалів під ваші відповіді.</p>${notMedical}${nav}`,
    jsonLd: orgAndSite,
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/programs",
    title: "Психологічні програми онлайн українською — Sensoria",
    description: "Програми з модулями від психологів і коучів: тривога, стрес, вигорання, сон, стосунки, самооцінка. Проходьте у власному темпі, з будь-якого пристрою.",
    ogTitle: "Психологічні програми Sensoria",
    ogDescription: "Тривога, стрес, вигорання, сон, стосунки — програми з модулями від перевірених авторів.",
    h1: "Психологічні програми",
    body: `<p>Програми з модулями на теми тривоги, стресу, вигорання, сну, стосунків і самооцінки. Проходьте у власному темпі, з телефона чи комп'ютера.</p>${nav}`,
    jsonLd: crumbs("Програми", "/programs"),
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/guides",
    title: "Практичні психологічні гайди з вправами — Sensoria",
    description: "Короткі гайди з вправами для самодопомоги: як помічати стрес, працювати з тривожними думками, підтримати себе після перевтоми.",
    ogTitle: "Практичні гайди Sensoria",
    ogDescription: "Короткі вправи для самодопомоги, які можна виконати сьогодні.",
    h1: "Практичні гайди",
    body: `<p>Короткі гайди з вправами від авторів Sensoria: як помічати стрес, працювати з тривожними думками й підтримати себе після перевтоми.</p>${nav}`,
    jsonLd: crumbs("Гайди", "/guides"),
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/meditations",
    title: "Медитації українською: сон, дихання, спокій — Sensoria",
    description: "Аудіомедитації та дихальні практики українською від авторів Sensoria: для засинання, зниження напруги й відновлення. Слухайте в будь-який час.",
    ogTitle: "Медитації українською",
    ogDescription: "Аудіомедитації й дихальні практики для сну, спокою та відновлення.",
    h1: "Медитації та дихальні практики",
    body: `<p>Аудіомедитації й дихальні практики українською: для засинання, зниження напруги й відновлення. Слухайте в будь-який час.</p>${nav}`,
    jsonLd: crumbs("Медитації", "/meditations"),
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/start",
    title: "Короткий тест самопочуття онлайн — Sensoria",
    description: "Кілька питань про стрес, втому, сон і настрій — і добірка програм, гайдів і медитацій під ваші відповіді. Безкоштовно. Це не діагноз.",
    ogTitle: "Короткий тест самопочуття",
    ogDescription: "Кілька питань про стрес, втому й сон — і добірка матеріалів під ваші відповіді. Це не діагноз.",
    h1: "Короткий тест самопочуття",
    body: `<p>Кілька питань про стрес, втому, сон і настрій — і добірка програм, гайдів і медитацій під ваші відповіді. Безкоштовно. Тест не є діагнозом і не замінює консультацію фахівця.</p>${nav}`,
    jsonLd: crumbs("Тест самопочуття", "/start"),
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/articles",
    title: "Статті про тривогу, стрес, сон і вигорання — Sensoria",
    description: "Прості пояснення й вправи для самодопомоги від авторів Sensoria: тривога, стрес, сон, вигорання, самооцінка, дихальні практики.",
    ogTitle: "Статті Sensoria",
    h1: "Статті",
    body: `<p>Прості пояснення й вправи для самодопомоги від авторів Sensoria: тривога, стрес, сон, вигорання, самооцінка.</p>${nav}`,
    jsonLd: crumbs("Статті", "/articles"),
    lastmod: LAUNCH_DAY,
  },
  {
    path: "/contacts",
    title: "Контакти — Sensoria",
    description: "Контакти Sensoria: електронна пошта, допомога в кабінеті, відповіді на часті запитання, співпраця та зворотний зв’язок.",
    h1: "Контакти",
    body: `<p>Як зв'язатися з командою Sensoria: питання щодо матеріалів, оплати, повернення коштів і співпраці з авторами.</p>${nav}`,
    jsonLd: crumbs("Контакти", "/contacts"),
    lastmod: "2026-11-28",
  },
  {
    path: "/crisis-help",
    title: "Допомога в кризі: куди звернутися зараз — Sensoria",
    description: "Якщо вам зараз дуже важко або з'явилися думки про самоушкодження — номери безкоштовних ліній підтримки й екстрених служб. Ви не самі.",
    ogTitle: "Допомога в кризі",
    ogDescription: "Якщо зараз дуже важко — куди звернутися просто зараз.",
    h1: "Допомога в кризі",
    // only the state emergency numbers here: the support lines live in src/data/crisisLines.ts and are re-checked there
    body: '<p>Якщо вам зараз важко чи небезпечно — зателефонуйте. Дзвінки безкоштовні.</p><p>Загроза життю, думки про самоушкодження, небезпека для вас чи інших — <a href="tel:112">112</a>. Швидка медична допомога — <a href="tel:103">103</a>.</p><p>Ви за кордоном — телефонуйте на місцевий екстрений номер країни, де ви зараз.</p>',
    jsonLd: crumbs("Допомога в кризі", "/crisis-help"),
    lastmod: "2026-11-28",
  },
  {
    path: "/for-authors",
    title: "Платформа для психологів і коучів — Sensoria",
    description: "Створюйте психологічні програми, гайди й медитації та пропонуйте їх учасникам Sensoria. Конструктор матеріалів і кабінет автора. Заповніть анкету.",
    ogTitle: "Станьте автором Sensoria",
    ogDescription: "Створюйте психологічні програми, гайди й медитації для тих, кому потрібна підтримка. Заповніть анкету автора — ми розглянемо її й відкриємо вам кабінет.",
    image: AUTHORS_IMAGE,
    h1: "Станьте автором Sensoria",
    body: '<p>Створюйте психологічні програми, гайди й медитації та діліться ними з людьми, яким вони потрібні.</p><p><a href="/author-signup">Заповнити анкету</a></p>',
    jsonLd: crumbs("Для авторів", "/for-authors"),
    lastmod: "2026-11-28",
  },
  {
    path: "/author-signup",
    title: "Анкета автора — Sensoria",
    description: "Створюйте психологічні програми, гайди й медитації для тих, кому потрібна підтримка. Заповніть анкету автора — ми розглянемо її й відкриємо вам кабінет.",
    ogTitle: "Станьте автором Sensoria",
    image: AUTHORS_IMAGE,
    h1: "Анкета автора",
    body: '<p>Заповніть анкету автора — ми розглянемо її й відкриємо вам кабінет.</p><p><a href="/for-authors">Для авторів</a></p>',
    sitemap: false,
  },
  {
    path: "/terms",
    title: "Умови використання — Sensoria",
    description: "Умови використання Sensoria: акаунти, контент, покупка та повернення коштів, правила спілкування й модерація.",
    h1: "Умови використання",
    body: nav,
    lastmod: "2026-11-28",
  },
  {
    path: "/privacy",
    title: "Політика конфіденційності — Sensoria",
    description: "Політика конфіденційності Sensoria: які дані обробляються, хто має доступ, строки зберігання та права користувачів.",
    h1: "Політика конфіденційності",
    body: nav,
    lastmod: "2026-11-28",
  },
  {
    path: "/refunds",
    title: "Правила повернення коштів — Sensoria",
    description: "Правила повернення коштів Sensoria: випадки, порядок подання запиту, строки розгляду та виплата.",
    h1: "Правила повернення коштів",
    body: nav,
    lastmod: "2026-11-28",
  },
  {
    path: "/participant-agreement",
    title: "Угода учасника — Sensoria",
    description: "Угода учасника Sensoria: освітній характер матеріалів, вік, доступ і заборона копіювання, продавець і оплата через monobank, повернення коштів, персональні дані.",
    h1: "Угода учасника",
    body: nav,
    lastmod: "2026-11-28",
  },
  {
    path: "/author-agreement",
    title: "Публічний договір про надання послуг технічного характеру — Sensoria",
    description: "Публічний договір (оферта) Sensoria з авторами: предмет договору, тариф, приймання оплати, розрахунки, повернення коштів та припинення співпраці.",
    h1: "Публічний договір про надання послуг технічного характеру (оферта для авторів)",
    body: nav,
    lastmod: "2026-11-28",
  },
  ...collectionPages,
];

/** the page entry for a URL path ("/programs/" and "/programs" are the same page) */
export function seoPageFor(pathname: string): SeoPage | undefined {
  const p = pathname.replace(/\/+$/, "");
  return PAGES.find((x) => x.path === p);
}
