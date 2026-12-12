// URL <-> page mapping. The app keeps its page in state (App.tsx); this only
// mirrors that state into the address bar so the browser's Back button and
// direct links work. Pages that need a session or in-memory funnel data
// (dashboards, the test funnel) share generic paths and open at a safe entry
// point on a direct visit.

export type Page =
  | "home"
  | "state-selection"
  | "test"
  | "result"
  | "registration"
  | "login"
  | "preparing"
  | "recommendation"
  | "program"
  | "catalog"
  | "program-detail"
  | "cart"
  | "guides"
  | "meditations"
  | "author-dashboard"
  | "participant-dashboard"
  | "author-auth"
  | "participant-auth"
  | "admin-dashboard"
  | "author-profile"
  | "contacts"
  | "terms"
  | "privacy"
  | "refunds"
  | "author-agreement"
  | "participant-agreement"
  | "crisis-help"
  | "for-authors"
  | "author-apply"
  | "author-lead-thanks"
  | "author-lead-stop"
  | "payment-result"
  | "articles"
  | "collection"
  | "article";

const FUNNEL: Page[] = ["state-selection", "test", "result", "registration", "login", "preparing", "recommendation", "program"];
const ACCOUNT: Page[] = ["author-dashboard", "participant-dashboard", "author-auth", "participant-auth", "admin-dashboard"];

// `entityId` is the author id for "author-profile" and the program id for "program-detail".
export function pathForPage(page: Page, entityId?: string | null): string {
  const authorId = entityId;
  if (page === "home") return "/";
  if (page === "program-detail") return entityId ? `/programs/${encodeURIComponent(entityId)}` : "/programs";
  if (page === "catalog") return "/programs";
  if (page === "cart") return "/cart";
  // a guide / meditation opened from its catalog has an address of its own (search engines index each one)
  if (page === "guides") return entityId ? `/guides/${encodeURIComponent(entityId)}` : "/guides";
  if (page === "meditations") return entityId ? `/meditations/${encodeURIComponent(entityId)}` : "/meditations";
  if (page === "articles") return "/articles";
  if (page === "collection") return entityId ? `/collections/${encodeURIComponent(entityId)}` : "/";
  if (page === "article") return entityId ? `/articles/${encodeURIComponent(entityId)}` : "/articles";
  if (page === "contacts") return "/contacts";
  if (page === "terms") return "/terms";
  if (page === "privacy") return "/privacy";
  if (page === "refunds") return "/refunds";
  if (page === "author-agreement") return "/author-agreement";
  if (page === "participant-agreement") return "/participant-agreement";
  if (page === "crisis-help") return "/crisis-help";
  if (page === "for-authors") return "/for-authors";
  if (page === "author-apply") return "/author-signup";
  // the «Дякуємо» screen of the Meta lead form for authors links here (no form, no sign-in)
  if (page === "author-lead-thanks") return "/for-authors/thanks";
  if (page === "author-lead-stop") return "/for-authors/stop";
  if (page === "payment-result") return "/payment-result";
  // the owner's own entrance (AdminGate): not linked anywhere, needs password + 2FA
  if (page === "admin-dashboard") return "/admin";
  if (page === "author-profile") return authorId ? `/authors/${encodeURIComponent(authorId)}` : "/";
  if (FUNNEL.includes(page)) return "/start";
  if (ACCOUNT.includes(page)) return "/account";
  return "/";
}

export function pageForPath(pathname: string): { page: Page; authorId: string | null; programId: string | null } {
  const r = pageForPathBase(pathname);
  return { ...r, programId: r.page === "program-detail" ? r.authorId : null, authorId: r.page === "program-detail" ? null : r.authorId };
}

/** the guide / meditation / article id in «/guides/<id>», «/meditations/<id>», «/articles/<slug>» (else null) */
export function itemIdForPath(pathname: string): string | null {
  const m = /^\/(?:guides|meditations|articles)\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** false for an address the app does not know: it still opens the home page, but must not be indexed as one */
export function isKnownPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/" || path === "/account" || pageForPathBase(path).page !== "home";
}

// Short addresses for social media videos. «/trivoga» opens the test with «Тривога» already picked; «/son» opens the
// meditations (there is no «сон» state in the test). The address bar then shows the page's usual address.
export const SHORT_LINKS: Record<string, { page: Page; state?: string }> = {
  "/test": { page: "state-selection" },
  "/trivoga": { page: "state-selection", state: "anxiety" },
  "/son": { page: "state-selection", state: "sleep" },
  // for captions under videos about anxiety and sleep (lawyer, 03.12.2026)
  "/crisis": { page: "crisis-help" },
  // the bio of @sensoria.authors (12.12.2026): a short address instead of a long UTM link; counted as campaign
  // «dlia-avtoriv». «/avtoram» was the first try (read as Russian) and stays working.
  "/dlia-avtoriv": { page: "for-authors" },
  "/avtoram": { page: "for-authors" },
};

function pageForPathBase(pathname: string): { page: Page; authorId: string | null } {
  const path = pathname.replace(/\/+$/, "") || "/";
  const pm = /^\/programs\/([^/]+)$/.exec(path);
  if (pm) {
    try {
      return { page: "program-detail", authorId: decodeURIComponent(pm[1]) };
    } catch {
      return { page: "catalog", authorId: null };
    }
  }
  if (path === "/programs") return { page: "catalog", authorId: null };
  if (path === "/cart") return { page: "cart", authorId: null };
  if (path === "/guides") return { page: "guides", authorId: null };
  if (path === "/meditations") return { page: "meditations", authorId: null };
  if (path === "/articles") return { page: "articles", authorId: null };
  // a collection by state: the state id travels in authorId, like the author id of «author-profile»
  const cm = /^\/collections\/([A-Za-z]+)$/.exec(path);
  if (cm) return { page: "collection", authorId: cm[1] };
  // the item itself: itemIdForPath()
  if (/^\/guides\/[^/]+$/.test(path) && itemIdForPath(path)) return { page: "guides", authorId: null };
  if (/^\/meditations\/[^/]+$/.test(path) && itemIdForPath(path)) return { page: "meditations", authorId: null };
  if (/^\/articles\/[^/]+$/.test(path) && itemIdForPath(path)) return { page: "article", authorId: null };
  if (path === "/contacts") return { page: "contacts", authorId: null };
  if (path === "/terms") return { page: "terms", authorId: null };
  if (path === "/privacy") return { page: "privacy", authorId: null };
  if (path === "/refunds") return { page: "refunds", authorId: null };
  if (path === "/author-agreement") return { page: "author-agreement", authorId: null };
  if (path === "/participant-agreement") return { page: "participant-agreement", authorId: null };
  if (path === "/crisis-help") return { page: "crisis-help", authorId: null };
  if (path === "/for-authors") return { page: "for-authors", authorId: null };
  if (path === "/for-authors/thanks") return { page: "author-lead-thanks", authorId: null };
  if (path === "/for-authors/stop") return { page: "author-lead-stop", authorId: null };
  // the invitation e-mail for authors opens the author sign-up directly
  // the author application (a form with the account and the documents)
  if (path === "/author-signup") return { page: "author-apply", authorId: null };
  // the author sign-in (the link in the «кабінет відкрито» e-mail)
  if (path === "/author-login") return { page: "author-auth", authorId: null };
  if (path === "/payment-result") return { page: "payment-result", authorId: null };
  if (path === "/admin") return { page: "admin-dashboard", authorId: null };
  if (path === "/start") return { page: "state-selection", authorId: null };
  // short addresses for social media (easy to read off a video): see SHORT_LINKS
  const short = SHORT_LINKS[path];
  if (short) return { page: short.page, authorId: null };
  const m = /^\/authors\/([^/]+)$/.exec(path);
  if (m) {
    try {
      return { page: "author-profile", authorId: decodeURIComponent(m[1]) };
    } catch {
      return { page: "home", authorId: null };
    }
  }
  // "/", "/account" (needs a session) and anything unknown open the home page.
  return { page: "home", authorId: null };
}
