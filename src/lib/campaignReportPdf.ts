// «Переходи за мітками» as a PDF (2026-12-10): the owner keeps the full 30 days in a file while the table in the
// admin panel counts only from the moment she chose. Counts only, no people. Drawn on canvas → JPEG pages →
// utils/imagePdf (the same writer as the guides), so Cyrillic needs no embedded font.
import { buildImagePdf, type ImagePage } from "../utils/imagePdf";
import { canvasToJpeg } from "./pdfStamp";

export type CampaignRow = {
  source: string; medium: string; campaign: string; content: string; visits: number; tests: number; signups: number;
  apply_open: number; apply_step2: number; apply_step3: number; apply_sent: number;
  fa_perks: number; fa_facts: number; fa_end: number;
};

const W = 842, H = 595; // A4 landscape, points
const S = 2; // pixels per point
const M = 32;
const FONT = '"Inter","Helvetica Neue",Helvetica,Arial,sans-serif';
const COLS: { title: string; w: number; get: (r: CampaignRow) => string; right?: boolean }[] = [
  { title: "Джерело", w: 92, get: (r) => (r.source === "short" ? "Коротка адреса" : r.source) + (r.medium ? ` · ${r.medium}` : "") },
  { title: "Кампанія", w: 112, get: (r) => (r.source === "short" ? `/${r.campaign}` : r.campaign || "—") },
  { title: "Пост", w: 102, get: (r) => r.content || "—" },
  { title: "Переходи", w: 50, get: (r) => String(r.visits), right: true },
  { title: "Тест", w: 40, get: (r) => String(r.tests), right: true },
  { title: "Акаунти", w: 44, get: (r) => String(r.signups), right: true },
  { title: "Переваги", w: 48, get: (r) => String(r.fa_perks), right: true },
  { title: "Умови", w: 40, get: (r) => String(r.fa_facts), right: true },
  { title: "Низ", w: 34, get: (r) => String(r.fa_end), right: true },
  { title: "Анкета", w: 42, get: (r) => String(r.apply_open), right: true },
  { title: "Крок 2", w: 40, get: (r) => String(r.apply_step2), right: true },
  { title: "Крок 3", w: 40, get: (r) => String(r.apply_step3), right: true },
  { title: "Заявки", w: 42, get: (r) => String(r.apply_sent), right: true },
];
const ROW_H = 20;
const FIRST_TOP = 112, NEXT_TOP = 56;

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}

export async function buildCampaignReportPdf(rows: CampaignRow[], period: string, madeAt: Date): Promise<Uint8Array> {
  const perFirst = Math.floor((H - M - FIRST_TOP - ROW_H) / ROW_H), perNext = Math.floor((H - M - NEXT_TOP - ROW_H) / ROW_H);
  const chunks: CampaignRow[][] = [];
  let rest = rows.slice();
  chunks.push(rest.splice(0, perFirst));
  while (rest.length) chunks.push(rest.splice(0, perNext));
  const totals = COLS.slice(3).map((c) => rows.reduce((a, r) => a + Number(c.get(r)), 0));
  const made = madeAt.toLocaleString("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const pages: ImagePage[] = [];
  for (let p = 0; p < chunks.length; p++) {
    const canvas = document.createElement("canvas");
    canvas.width = W * S; canvas.height = H * S;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(S, S);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    let top = NEXT_TOP;
    if (p === 0) {
      ctx.fillStyle = "#4a3fc9"; ctx.fillRect(0, 0, W, 84);
      ctx.fillStyle = "#fff";
      ctx.font = `700 10px ${FONT}`; ctx.fillText("SENSORIA", M, 26);
      ctx.font = `700 20px ${FONT}`; ctx.fillText("Переходи за мітками", M, 52);
      ctx.font = `400 10px ${FONT}`; ctx.fillText(`${period} · зроблено ${made} (Київ)`, M, 70);
      ctx.fillStyle = "#5a6080"; ctx.font = `400 9px ${FONT}`;
      ctx.fillText("Лише переходи з посилань з UTM-мітками й коротких адрес. Без cookie й без даних про людей: один перехід — одна вкладка браузера.", M, 100);
      top = FIRST_TOP;
    }
    // header
    let x = M;
    ctx.fillStyle = "#f6f5ff"; ctx.fillRect(M, top, W - 2 * M, ROW_H);
    ctx.fillStyle = "#5a6080"; ctx.font = `600 9px ${FONT}`;
    for (const c of COLS) { ctx.textAlign = c.right ? "right" : "left"; ctx.fillText(c.title, c.right ? x + c.w - 6 : x + 6, top + 13); x += c.w; }
    let y = top + ROW_H;
    ctx.font = `400 9.5px ${FONT}`;
    for (const r of chunks[p]) {
      x = M;
      ctx.strokeStyle = "#ebe8ff"; ctx.beginPath(); ctx.moveTo(M, y + ROW_H); ctx.lineTo(W - M, y + ROW_H); ctx.stroke();
      ctx.fillStyle = "#12172b";
      for (const c of COLS) { ctx.textAlign = c.right ? "right" : "left"; ctx.fillText(fit(ctx, c.get(r), c.w - 10), c.right ? x + c.w - 6 : x + 6, y + 13); x += c.w; }
      y += ROW_H;
    }
    if (p === chunks.length - 1) {
      x = M; ctx.font = `700 9.5px ${FONT}`; ctx.fillStyle = "#12172b";
      COLS.forEach((c, i) => {
        ctx.textAlign = c.right ? "right" : "left";
        if (i === 0) ctx.fillText(rows.length ? "Разом" : "Переходів за мітками немає", x + 6, y + 13);
        else if (i >= 3 && rows.length) ctx.fillText(String(totals[i - 3]), x + c.w - 6, y + 13);
        x += c.w;
      });
    }
    ctx.textAlign = "right"; ctx.fillStyle = "#8a8fa8"; ctx.font = `400 8px ${FONT}`;
    ctx.fillText(`${p + 1} / ${chunks.length}`, W - M, H - 16);
    ctx.textAlign = "left";
    pages.push({ jpeg: await canvasToJpeg(canvas), pxWidth: canvas.width, pxHeight: canvas.height });
  }
  return buildImagePdf(pages, { pageWidth: W, pageHeight: H, title: "Переходи за мітками", producer: "Sensoria" });
}
