// Ліна — сторожиха реклами (supabase/functions/meta-watch). The owner's stop rule for Meta Ads campaigns, as plain
// code so it can be tested: a campaign is paused when it spent 150 ₴ without leads, or when a lead costs more than 150 ₴.
// The price of a lead is judged only once the campaign has spent 300 ₴ (owner, 11.12.2026): one or two early leads
// are chance, so a single lead at 82 ₴ after 159 ₴ no longer stops a campaign that has just started. The lead price
// limit was raised from 80 to 150 ₴ by the owner on 11.12.2026: an author is worth far more than one lead.

export const STOP_SPEND = 150; // ₴ without a single lead
export const MAX_LEAD_PRICE = 150; // ₴ per lead
export const PRICE_JUDGE_SPEND = 300; // ₴ spent before the lead price is judged

export type MetaAction = { action_type?: string; value?: string | number };

// Meta counts form leads under several names; they are the same leads, so the largest count is taken, never the sum
const LEAD_TYPES = ["lead", "onsite_conversion.lead_grouped", "leadgen_grouped", "offsite_conversion.fb_pixel_lead"];
export function leadsFrom(actions: MetaAction[] | undefined | null): number {
  let n = 0;
  for (const a of actions ?? []) if (a.action_type && LEAD_TYPES.includes(a.action_type)) n = Math.max(n, Number(a.value) || 0);
  return n;
}

export type Verdict = { stop: boolean; reason: string; leadPrice: number | null };
export function stopVerdict(spend: number, leads: number): Verdict {
  const leadPrice = leads > 0 ? Math.round((spend / leads) * 100) / 100 : null;
  if (spend < STOP_SPEND) return { stop: false, reason: "", leadPrice };
  if (leads === 0) return { stop: true, reason: `витрачено ${money(spend)} без жодного ліда`, leadPrice };
  if (spend >= PRICE_JUDGE_SPEND && leadPrice! > MAX_LEAD_PRICE) return { stop: true, reason: `лід коштує ${money(leadPrice!)}, дорожче за ${MAX_LEAD_PRICE} ₴`, leadPrice };
  return { stop: false, reason: "", leadPrice };
}

// After Ліна paused a campaign and the owner switched it on again, the old numbers must not stop it again at once:
// at the pause she saves the campaign's totals, and from then on only what came after them is judged.
export type Base = { spend: number; leads: number };
export function parseBase(raw: string | null | undefined): Base | null {
  if (!raw) return null;
  try { const b = JSON.parse(raw); return { spend: Number(b.spend) || 0, leads: Number(b.leads) || 0 }; } catch { return null; }
}
export function sinceRestart(spend: number, leads: number, base: Base | null): Base {
  if (!base) return { spend, leads };
  return { spend: Math.max(0, Math.round((spend - base.spend) * 100) / 100), leads: Math.max(0, leads - base.leads) };
}

export const money = (x: number) => `${(Math.round(x * 100) / 100).toLocaleString("uk-UA", { maximumFractionDigits: 2 })} ₴`;

// ── urgent: the ad account itself (account_status from the Graph API) ──
const ACCOUNT_PROBLEMS: Record<number, string> = {
  2: "кабінет вимкнено Meta",
  3: "не пройшла оплата, кабінет має борг",
  7: "кабінет на перевірці Meta",
  8: "кабінет чекає на розрахунок",
  9: "кабінет у пільговому періоді оплати",
  100: "кабінет закривається",
  101: "кабінет закрито",
};
export function accountProblem(status: number | undefined | null): string | null {
  if (status == null || status === 1) return null;
  return ACCOUNT_PROBLEMS[status] ?? `незвичний стан кабінету (${status})`;
}

/** share of the account spending limit already used; null when there is no limit. Both values come in kopecks */
export function capShare(spendCap: string | number | undefined, amountSpent: string | number | undefined): number | null {
  const cap = Number(spendCap) || 0;
  if (cap <= 0) return null;
  return (Number(amountSpent) || 0) / cap;
}
export const CAP_WARN = 0.8;

// ── report: what works better ──
export type Perf = { name: string; spend: number; leads: number };
/** cheapest lead first; then those without leads, the biggest spend first (they waste the most) */
export function rankByLeadPrice(rows: Perf[]): Perf[] {
  const withLeads = rows.filter((r) => r.leads > 0).sort((a, b) => a.spend / a.leads - b.spend / b.leads);
  const without = rows.filter((r) => r.leads === 0 && r.spend > 0).sort((a, b) => b.spend - a.spend);
  return [...withLeads, ...without];
}
const PLATFORM: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", audience_network: "Audience Network", messenger: "Messenger", threads: "Threads" };
const POSITION: Record<string, string> = {
  feed: "стрічка", profile_feed: "стрічка профілю", instagram_profile_feed: "стрічка профілю", facebook_reels: "Reels", instagram_reels: "Reels",
  story: "Stories", instagram_stories: "Stories", facebook_stories: "Stories", instagram_explore: "Explore", instagram_explore_grid_home: "Explore",
  video_feeds: "відео-стрічка", marketplace: "Marketplace", search: "пошук", facebook_reels_overlay: "банер у Reels", right_hand_column: "права колонка",
};
export const placementName = (platform = "", position = "") =>
  `${PLATFORM[platform] ?? platform} · ${POSITION[position] ?? position.replace(/_/g, " ")}`;
export const TIRED_FREQUENCY = 3; // a person saw the same ads more than 3 times in a week → the audience is tired

/** paid visits from Meta in campaign_events: the tags the owner uses in her ad links */
export const isPaidMeta = (source: string, medium: string) =>
  ["instagram", "facebook", "ig", "fb", "meta", "threads"].includes(source) && ["ads", "paid", "cpc"].includes(medium);
