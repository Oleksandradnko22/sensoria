// Browser side of campaign counting (see utils/campaign.ts). The tag lives in sessionStorage only — it is gone when
// the tab is closed — and each step is sent at most once per visit. Never throws, never blocks the page.
import { supabase } from "./supabaseClient.ts";
import { campaignFromUrl, isCampaign, stripUtm, type Campaign, type CampaignEvent } from "../utils/campaign.ts";

const KEY = "sensoria_campaign";
type Stored = { c: Campaign; sent: CampaignEvent[] };

function read(): Stored | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Stored | null;
    return v && isCampaign(v.c) && Array.isArray(v.sent) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Call once on boot with the query the visit STARTED with (before any redirect) and the short address it came
 * through, if any.
 */
export function captureCampaign(initialSearch: string, shortPath: string | null): void {
  try {
    const c = campaignFromUrl(initialSearch, shortPath);
    if (window.location.search.toLowerCase().includes("utm_")) {
      window.history.replaceState(null, "", window.location.pathname + stripUtm(window.location.search) + window.location.hash);
    }
    if (!c) return;
    sessionStorage.setItem(KEY, JSON.stringify({ c, sent: [] } satisfies Stored));
    logCampaignEvent("visit");
  } catch {
    // storage blocked → not counted
  }
}

/** The visit came from a tagged link: count this step (once per visit). */
export function logCampaignEvent(event: CampaignEvent): void {
  try {
    const s = read();
    if (!s || s.sent.includes(event) || !supabase) return;
    s.sent.push(event);
    sessionStorage.setItem(KEY, JSON.stringify(s));
    void supabase
      .rpc("log_campaign_event", {
        p_event: event,
        p_source: s.c.source,
        p_medium: s.c.medium,
        p_campaign: s.c.campaign,
        p_content: s.c.content,
      })
      .then(undefined, () => undefined);
  } catch {
    // ignore: counting is best-effort
  }
}
