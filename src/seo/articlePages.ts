// Published articles (src/content/articles.ts) -> their own HTML pages for the build plugin (vite.config.ts).
import { ARTICLE_NOTE, ARTICLES, inlineParts, type ArticleBlock } from "../content/articles";
import { SITE, breadcrumbs, type SeoPage } from "./pages";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) => inlineParts(s).map((p) => (p.href ? `<a href="${esc(p.href)}">${esc(p.text)}</a>` : esc(p.text))).join("");

function block(b: ArticleBlock): string {
  if ("h2" in b) return `<h2>${esc(b.h2)}</h2>`;
  if ("p" in b) return `<p>${inline(b.p)}</p>`;
  if ("ul" in b) return `<ul>${b.ul.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`;
  if ("ol" in b) return `<ol>${b.ol.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`;
  if ("crisis" in b) return '<p><strong>Якщо зараз дуже важко</strong> — телефонуйте <a href="tel:112">112</a> або перегляньте <a href="/crisis-help">контакти допомоги в кризі</a>.</p>';
  return `<p>${b.more.map((l) => `<a href="${esc(l.path)}">${esc(l.label)}</a>`).join(" · ")}</p>`;
}

export function articlePages(): SeoPage[] {
  return ARTICLES.filter((a) => a.published).map((a) => {
    const path = `/articles/${a.slug}`;
    return {
      path,
      title: a.metaTitle,
      description: a.description,
      h1: a.title,
      body: `${a.blocks.map(block).join("")}<p>${esc(ARTICLE_NOTE)}</p>`,
      lastmod: a.updated ?? a.date,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: a.title,
          description: a.description,
          inLanguage: "uk",
          datePublished: a.date,
          dateModified: a.updated ?? a.date,
          mainEntityOfPage: `${SITE}${path}`,
          image: `${SITE}/og-image.png`,
          author: { "@type": "Organization", name: "Sensoria", url: `${SITE}/` },
          publisher: { "@type": "Organization", name: "Sensoria", logo: { "@type": "ImageObject", url: `${SITE}/logo.png` } },
        },
        breadcrumbs([["Головна", "/"], ["Статті", "/articles"], [a.title, path]]),
      ],
    };
  });
}
