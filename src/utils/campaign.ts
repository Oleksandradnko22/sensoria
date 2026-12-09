// Campaign tags (UTM) and short links, pure logic. Only visits that come from a tagged link (?utm_…) or a short
// address (/test, /trivoga…) are counted; organic visitors are not. Nothing identifies the person: no user id, no IP,
// no cookie — the server keeps only the tag and the step (visit → test → account).

export type Campaign = { source: string; medium: string; campaign: string; content: string };
// the author application (/author-signup) adds its own steps: opened → step 2 → step 3 → application saved;
// «Для авторів» (/for-authors) counts how far the page was read: what you get → what to know → the closing call
export type CampaignEvent = "visit" | "test_done" | "signup" | "apply_open" | "apply_step2" | "apply_step3" | "apply_sent" | "fa_perks" | "fa_facts" | "fa_end";
export const CAMPAIGN_EVENTS: readonly CampaignEvent[] = ["visit", "test_done", "signup", "apply_open", "apply_step2", "apply_step3", "apply_sent", "fa_perks", "fa_facts", "fa_end"];

const MAX = 60;

/** lower-case, only [a-z0-9._-], at most 60 chars; anything else (spaces, Cyrillic, emails) is dropped */
export function cleanTag(v: string | null | undefined): string {
  if (!v) return "";
  return v
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, MAX);
}

/**
 * The campaign this visit came from: utm_* tags win; otherwise a short address («/trivoga» → source "short",
 * campaign "trivoga"). null for an ordinary visit.
 */
export function campaignFromUrl(search: string, shortPath: string | null): Campaign | null {
  const q = new URLSearchParams(search);
  const tagged: Campaign = {
    source: cleanTag(q.get("utm_source")),
    medium: cleanTag(q.get("utm_medium")),
    campaign: cleanTag(q.get("utm_campaign")),
    content: cleanTag(q.get("utm_content")),
  };
  if (tagged.source || tagged.campaign) {
    if (!tagged.source) tagged.source = "unknown";
    return tagged;
  }
  if (shortPath) {
    const name = cleanTag(shortPath.replace(/^\/+/, ""));
    if (name) return { source: "short", medium: "", campaign: name, content: "" };
  }
  return null;
}

/** the address without utm_* (so a shared copy of the page does not carry someone else's tag) */
export function stripUtm(search: string): string {
  const q = new URLSearchParams(search);
  for (const k of [...q.keys()]) if (k.toLowerCase().startsWith("utm_")) q.delete(k);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function isCampaign(v: unknown): v is Campaign {
  if (!v || typeof v !== "object") return false;
  const c = v as Record<string, unknown>;
  return (["source", "medium", "campaign", "content"] as const).every((k) => typeof c[k] === "string" && cleanTag(c[k] as string) === c[k]) && !!c.source;
}

/** A ready tagged link for a post (marketing builds these; the site only reads them). */
export function buildCampaignLink(base: string, c: Partial<Campaign> & { source: string }): string {
  const url = new URL(base);
  url.searchParams.set("utm_source", cleanTag(c.source));
  if (c.medium) url.searchParams.set("utm_medium", cleanTag(c.medium));
  if (c.campaign) url.searchParams.set("utm_campaign", cleanTag(c.campaign));
  if (c.content) url.searchParams.set("utm_content", cleanTag(c.content));
  return url.toString();
}
