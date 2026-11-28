import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DEFAULT_IMAGE, PAGES, SITE, type SeoPage } from './src/seo/pages'
import { loadMaterialPages } from './scripts/seoMaterials'
import { articlePages } from './src/seo/articlePages'

// Search engines, Bing and link previews (Instagram, Telegram, Viber…) read only the HTML, never run the app. Every
// public page gets its own copy of index.html (the hosting serves /programs from programs.html): its own title,
// description, canonical, preview, JSON-LD, and a short static text inside #root that React replaces on start.
// The list is src/seo/pages.ts; published programs and their authors are added after the launch (docs/seo-plan.md).
const LAUNCH_AT = Date.parse('2026-12-01T10:00:00Z') // = src/data/launch.ts

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const jsonLd = (o: object) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`

// the static text looks like a calm page on the site's own background until the app replaces it
const STATIC_STYLE =
  '<style>.seo-static{max-width:42rem;margin:0 auto;padding:22vh 1.5rem 3rem;color:#fff;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
  '.seo-static h1{font-size:1.75rem;line-height:1.2;margin:0 0 1rem}.seo-static p{margin:0 0 .8rem;color:rgba(255,255,255,.85)}' +
  '.seo-static a{color:#fff}</style>'

function render(html: string, p: SeoPage, isFallback: boolean): string {
  const url = `${SITE}${p.path || '/'}`
  const ogTitle = p.ogTitle ?? p.title
  const ogDesc = p.ogDescription ?? p.description
  const image = p.image ?? DEFAULT_IMAGE
  // index.html is also what the hosting serves for every path without its own file (the SPA fallback), so it carries
  // no canonical: a static «canonical = /» there would contradict the one the app sets for /programs/<id> etc.
  const head = [isFallback ? '' : `<link rel="canonical" href="${url}" />`, ...(p.jsonLd ?? []).map(jsonLd), STATIC_STYLE]
    .filter(Boolean)
    .join('\n    ')
  const out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${text(p.title)}</title>`)
    .replace(/(name="description"\s+content=")[^"]*/, `$1${attr(p.description)}`)
    .replace(/(property="og:title" content=")[^"]*/, `$1${attr(ogTitle)}`)
    .replace(/(property="og:image:alt" content=")[^"]*/, `$1${attr(ogTitle)}`)
    .replace(/(property="og:description"\s+content=")[^"]*/, `$1${attr(ogDesc)}`)
    .replace(/(property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(property="og:image" content=")[^"]*/, `$1${image}`)
    .replace(/(name="twitter:image" content=")[^"]*/, `$1${image}`)
    .replace('</head>', `  ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"><main class="seo-static"><h1>${text(p.h1)}</h1>${p.body}</main></div>`)
  if (out.includes('<div id="root"></div>') || !out.includes(`<title>${text(p.title)}</title>`)) {
    throw new Error(`seo-pages: index.html did not take the tags for "${p.path || '/'}"`)
  }
  return out
}

function sitemap(pages: SeoPage[]): string {
  const today = new Date().toISOString().slice(0, 10)
  const urls = pages
    .filter((p) => p.sitemap !== false)
    .map((p) => `  <url><loc>${SITE}${p.path || '/'}</loc><lastmod>${p.lastmod ?? today}</lastmod></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

function seoPages(env: Record<string, string>): Plugin {
  return {
    name: 'seo-pages',
    apply: 'build',
    async closeBundle() {
      const html = readFileSync('dist/index.html', 'utf8')
      // before the launch the catalogue is closed to visitors, so no program / author pages yet
      const materials = Date.now() >= LAUNCH_AT ? await loadMaterialPages(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY) : []
      const all = [...PAGES, ...articlePages(), ...materials]
      for (const p of all) {
        const file = p.path ? `dist${p.path}.html` : 'dist/index.html'
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, render(html, p, !p.path))
      }
      writeFileSync('dist/sitemap.xml', sitemap(all))
      console.log(`seo-pages: ${all.length} pages (${materials.length} programs / authors), sitemap.xml`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), seoPages(loadEnv(mode, process.cwd(), 'VITE_'))],
}))
