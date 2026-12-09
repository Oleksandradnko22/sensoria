// Rules of the watchdog (author-review, task «сторож»): which scheduled-job problems are worth a letter to the owner.
// Tested in src/utils/watchdogRules.test.ts.

export type HttpResponseRow = { status_code: number | null; content: string | null; timed_out: boolean | null };
export type FailedRunRow = { jobname: string | null; return_message: string | null };

/** 502/503/504 happen now and then (the platform restarts a function): only a burst of them is a problem */
const FLAKY = new Set([502, 503, 504]);
const FLAKY_LIMIT = 3;

/** lines for the owner's letter; empty = all good. Timeouts are not failures: pg_net stops waiting after 5 s,
 *  the function itself keeps running. */
export function watchdogProblems(responses: HttpResponseRow[], failed: FailedRunRow[]): string[] {
  const lines: string[] = [];
  const byStatus = new Map<number, { n: number; sample: string }>();
  for (const r of responses) {
    if (r.timed_out || r.status_code == null || r.status_code < 400) continue;
    const cur = byStatus.get(r.status_code) ?? { n: 0, sample: (r.content ?? "").replace(/\s+/g, " ").slice(0, 160) };
    cur.n++;
    byStatus.set(r.status_code, cur);
  }
  for (const [status, { n, sample }] of [...byStatus].sort((a, b) => a[0] - b[0])) {
    if (FLAKY.has(status) && n < FLAKY_LIMIT) continue;
    const hint = status === 401 || status === 403 ? " — схоже на неправильний ключ запуску (cron_secret)" : status >= 500 ? " — помилка у функції, дивіться її журнал у Supabase" : "";
    lines.push(`Запит від розкладу отримав помилку ${status} (${n} раз)${hint}. Відповідь: ${sample || "порожня"}`);
  }
  const byJob = new Map<string, { n: number; msg: string }>();
  for (const f of failed) {
    const k = f.jobname ?? "без назви";
    const cur = byJob.get(k) ?? { n: 0, msg: (f.return_message ?? "").replace(/\s+/g, " ").slice(0, 160) };
    cur.n++;
    byJob.set(k, cur);
  }
  for (const [job, { n, msg }] of byJob) lines.push(`Задача «${job}» не виконалась (${n} раз): ${msg || "без пояснення"}`);
  return lines;
}
