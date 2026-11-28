// Build-time: published programs and their authors -> their own HTML pages (title, description, Course / Person
// JSON-LD) and sitemap entries. Reads the same public rows a visitor's browser reads (anon key, RLS), nothing personal:
// programs' title / description / price and the author's public name. Without env vars or on an error the build simply
// goes on without these pages. New programs reach search after the next build (push, or «Retry deployment» in Cloudflare).
import { SITE, breadcrumbs, type SeoPage } from "../src/seo/pages";

type Row = {
  id: string;
  title: string;
  description: string | null;
  price: number | string;
  author_id: string;
  updated_at: string | null;
  author: { name: string | null } | null;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}

export async function loadMaterialPages(url: string | undefined, key: string | undefined): Promise<SeoPage[]> {
  if (!url || !key) return [];
  let rows: Row[];
  try {
    const res = await fetch(
      `${url}/rest/v1/content?select=id,title,description,price,author_id,updated_at,author:profiles(name)&kind=eq.program&status=eq.published`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) {
      console.warn(`seo: published programs not loaded (${res.status})`);
      return [];
    }
    rows = (await res.json()) as Row[];
  } catch (e) {
    console.warn("seo: published programs not loaded", e);
    return [];
  }

  const pages: SeoPage[] = [];
  const authors = new Map<string, { name: string; lastmod?: string }>();
  for (const r of rows) {
    const path = `/programs/${encodeURIComponent(r.id)}`;
    const title = oneLine(r.title);
    const desc = clip(oneLine(r.description ?? ""), 155);
    const authorName = r.author?.name ? oneLine(r.author.name) : null;
    const lastmod = r.updated_at?.slice(0, 10);
    const price = Number(r.price) || 0;
    pages.push({
      path,
      title: clip(`${title} — Sensoria`, 60),
      description: desc || `Психологічна програма «${clip(title, 80)}» на Sensoria. Проходьте у власному темпі.`,
      h1: title,
      body: `${desc ? `<p>${esc(desc)}</p>` : ""}${authorName ? `<p>Автор: <a href="/authors/${encodeURIComponent(r.author_id)}">${esc(authorName)}</a></p>` : ""}<p><a href="/programs">Усі програми</a></p>`,
      lastmod,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Course",
          name: title,
          description: desc || title,
          url: `${SITE}${path}`,
          inLanguage: "uk",
          provider: { "@type": "Organization", name: "Sensoria", sameAs: `${SITE}/` },
          ...(authorName ? { author: { "@type": "Person", name: authorName, url: `${SITE}/authors/${encodeURIComponent(r.author_id)}` } } : {}),
          offers: { "@type": "Offer", price: price.toFixed(2), priceCurrency: "UAH", category: price > 0 ? "Paid" : "Free" },
          hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" },
        },
        breadcrumbs([["Головна", "/"], ["Програми", "/programs"], [title, path]]),
      ],
    });
    if (authorName) {
      const a = authors.get(r.author_id);
      if (!a || (lastmod && (!a.lastmod || lastmod > a.lastmod))) authors.set(r.author_id, { name: authorName, lastmod });
    }
  }

  pages.push(...(await loadGuideAndMeditationPages(url, key)));

  // an author gets a page of their own once they have a published program; only the public name goes into it
  for (const [id, a] of authors) {
    const path = `/authors/${encodeURIComponent(id)}`;
    pages.push({
      path,
      title: clip(`${a.name} — автор на Sensoria`, 60),
      description: clip(`${a.name} — автор психологічних програм, гайдів і медитацій на Sensoria. Опубліковані матеріали автора — на одній сторінці.`, 155),
      h1: a.name,
      body: '<p>Автор психологічних матеріалів на Sensoria.</p><p><a href="/programs">Усі програми</a></p>',
      lastmod: a.lastmod,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "Person", name: a.name, url: `${SITE}${path}` },
        breadcrumbs([["Головна", "/"], [a.name, path]]),
      ],
    });
  }
  return pages;
}

type ItemRow = {
  kind: "guide" | "meditation";
  slug: string;
  title: string;
  description: string | null;
  price: number | string;
  duration_minutes: number | null;
  updated_at: string | null;
  author: { name: string | null } | null;
};

// Guides and meditations open in their catalog at /guides/<slug> and /meditations/<slug> (the app's id is the slug).
// The audio / file address never goes into the page: paid files stay private.
async function loadGuideAndMeditationPages(url: string, key: string): Promise<SeoPage[]> {
  let rows: ItemRow[];
  try {
    const res = await fetch(
      `${url}/rest/v1/content?select=kind,slug,title,description,price,duration_minutes,updated_at,author:profiles(name)&kind=in.(guide,meditation)&status=eq.published&slug=not.is.null`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) {
      console.warn(`seo: published guides / meditations not loaded (${res.status})`);
      return [];
    }
    rows = (await res.json()) as ItemRow[];
  } catch (e) {
    console.warn("seo: published guides / meditations not loaded", e);
    return [];
  }
  return rows.map((r) => {
    const isGuide = r.kind === "guide";
    const base = isGuide ? "/guides" : "/meditations";
    const path = `${base}/${encodeURIComponent(r.slug)}`;
    const title = oneLine(r.title);
    const desc = clip(oneLine(r.description ?? ""), 155);
    const authorName = r.author?.name ? oneLine(r.author.name) : null;
    const price = Number(r.price) || 0;
    const fallback = isGuide ? `Практичний гайд «${clip(title, 80)}» на Sensoria.` : `Аудіомедитація «${clip(title, 80)}» українською на Sensoria.`;
    return {
      path,
      title: clip(`${title} — Sensoria`, 60),
      description: desc || fallback,
      h1: title,
      body: `${desc ? `<p>${esc(desc)}</p>` : ""}${authorName ? `<p>Автор: ${esc(authorName)}</p>` : ""}<p><a href="${base}">${isGuide ? "Усі гайди" : "Усі медитації"}</a></p>`,
      lastmod: r.updated_at?.slice(0, 10),
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": isGuide ? "CreativeWork" : "AudioObject",
          name: title,
          description: desc || title,
          url: `${SITE}${path}`,
          inLanguage: "uk",
          ...(isGuide ? { learningResourceType: "гайд" } : {}),
          ...(!isGuide && r.duration_minutes ? { duration: `PT${Math.round(r.duration_minutes)}M` } : {}),
          ...(authorName ? { creator: { "@type": "Person", name: authorName } } : {}),
          publisher: { "@type": "Organization", name: "Sensoria", url: `${SITE}/` },
          isAccessibleForFree: price <= 0,
          ...(price > 0 ? { offers: { "@type": "Offer", price: price.toFixed(2), priceCurrency: "UAH" } } : {}),
        },
        breadcrumbs([["Головна", "/"], [isGuide ? "Гайди" : "Медитації", base], [title, path]]),
      ],
    } satisfies SeoPage;
  });
}
