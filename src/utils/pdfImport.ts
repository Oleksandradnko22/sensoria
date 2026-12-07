// Turns the text and pictures read from an author's PDF (lib/pdfImport.ts reads them in the browser, the file is
// never sent anywhere) into ordinary builder blocks: big lines → sections, the rest → text, pictures → image blocks.
// Places that look like an exercise (an answer line, «Запишіть…», «від 0 до 10», a list with boxes to tick) become
// suggestions the author can turn into interactive blocks with one tick. No AI: only the layout and a few word rules.
// The look of the PDF (fonts, colours, frames) is not copied — the guide uses Sensoria's own design.
import type { GuideBlockV2 } from "../data/guideContent.ts";
import { GUIDE_BUILDER_MAX_BLOCKS, newBlock, newId } from "./guideBuilder.ts";

/** One run of text; coordinates in PDF points, y measured from the TOP of the page to the baseline. */
export type PdfTextItem = { str: string; x: number; y: number; w: number; size: number; bold: boolean };
/** A picture's box on the page, from the top-left corner, in points. */
export type PdfBox = { x: number; y: number; w: number; h: number };
export type PdfPageData = { width: number; height: number; items: PdfTextItem[]; images: PdfBox[] };

export type PdfImageRef = { blockId: string; page: number; box: PdfBox };
export type PdfSuggestion = { blockId: string; kind: "reflection" | "scale" | "checklist"; block: GuideBlockV2; preview: string };
export type PdfImportResult = {
  blocks: GuideBlockV2[];
  /** media blocks (url still empty) and where to cut their picture from */
  images: PdfImageRef[];
  /** text blocks that can be swapped for an interactive block */
  suggestions: PdfSuggestion[];
  /** pages with a picture but no text: a scan or a page saved as an image */
  scannedPages: number;
  /** blocks that did not fit under the builder limit */
  droppedBlocks: number;
};

type Line = { text: string; x: number; y: number; right: number; size: number; bold: boolean; page: number; pageW: number };
type Piece =
  | { t: "heading"; text: string; page: number; top: number }
  | { t: "para"; text: string; size: number; page: number; top: number; list: "bullet" | "box" | "number" | null; field: boolean }
  | { t: "image"; page: number; box: PdfBox; top: number };

const BULLET = /^\s*([•●▪◦‣∙·*–—-])\s+/;
const BOX = /^\s*([☐□■▢◻◯○❍✓✔☑✗✘])\s*/;
const NUMBER = /^\s*(\d{1,2})[.)]\s+/;
// a line that is only a place to write: ______ or ......... or …… (a fill-in line)
const FIELD = /^[\s_.…·-]*$/;
const isField = (s: string) => s.trim().length >= 5 && FIELD.test(s) && /[_.…]{5,}/.test(s.replace(/\s/g, ""));
const WRITE_VERBS = /^(запишіть|запиши|напишіть|напиши|опишіть|опиши|занотуйте|дайте відповідь|відповідь|продовжіть речення|перелічіть|запишите|напишите|опишите|ответьте|ответ)(?=[\s:,.!?]|$)/i;
const SCALE = /(?:від|от)\s*(0|1)\s*до\s*(5|7|10)\b/i;
const DIGITS_ROW = /^\s*0\s+1\s+2\s+3\s+4\s+5(\s+6\s+7(\s+8\s+9\s+10)?)?\s*$/;

const clean = (s: string) => s.replace(/\u00ad/g, "").replace(/[ \t\u00a0]+/g, " ").trim();
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// The size most of the text is set in, weighted by the number of letters.
function bodySize(lines: Line[]): number {
  const w = new Map<number, number>();
  for (const l of lines) {
    const k = Math.round(l.size * 2) / 2;
    w.set(k, (w.get(k) ?? 0) + l.text.length);
  }
  let best = 0;
  let bestW = -1;
  for (const [k, v] of w) if (v > bestW) [best, bestW] = [k, v];
  return best || 11;
}

// Text runs → lines (runs whose baselines are close are one line, read left to right).
function toLines(page: PdfPageData, n: number): Line[] {
  const items = page.items.filter((i) => i.str.trim() && i.size > 0).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: PdfTextItem[][] = [];
  for (const it of items) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - it.y) < Math.max(row[0].size, it.size) * 0.45) row.push(it);
    else rows.push([it]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = "";
    let end = -Infinity;
    for (const it of row) {
      const gap = it.x - end;
      if (text && gap > it.size * 0.12 && !text.endsWith(" ") && !it.str.startsWith(" ")) text += " ";
      text += it.str;
      end = it.x + it.w;
    }
    const letters = row.reduce((s, i) => s + i.str.trim().length, 0);
    const boldLetters = row.filter((i) => i.bold).reduce((s, i) => s + i.str.trim().length, 0);
    const size = Math.max(...row.map((i) => i.size));
    return { text: clean(text), x: row[0].x, y: Math.max(...row.map((i) => i.y)), right: end, size, bold: letters > 0 && boldLetters / letters > 0.8, page: n, pageW: page.width };
  }).filter((l) => l.text);
}

// Running heads, footers and page numbers repeat on many pages near the edges: they are left out.
function dropHeadersFooters(pages: PdfPageData[], lines: Line[][]): Line[][] {
  const key = (l: Line) => l.text.replace(/\d+/g, "#").toLowerCase();
  const edge = (l: Line) => {
    const h = pages[l.page].height;
    return l.y < h * 0.08 || l.y > h * 0.92;
  };
  const seen = new Map<string, Set<number>>();
  for (const pl of lines) for (const l of pl) if (edge(l)) {
    const k = key(l);
    if (!seen.has(k)) seen.set(k, new Set());
    seen.get(k)!.add(l.page);
  }
  const repeated = (l: Line) => (seen.get(key(l))?.size ?? 0) >= Math.max(2, Math.ceil(pages.length * 0.4));
  const pageNo = (l: Line) => /^(стор\.?|с\.|page)?\s*\d{1,3}(\s*(\/|з|із|of)\s*\d{1,3})?$/i.test(l.text);
  return lines.map((pl) => pl.filter((l) => !(edge(l) && (pageNo(l) || (pages.length > 1 && repeated(l))))));
}

function joinLine(prev: string, next: string): string {
  // «сло-» + «во» → «слово» (a word broken at the end of a line)
  if (/[A-Za-zА-Яа-яІіЇїЄєҐґ']-$/.test(prev) && /^[a-zа-яіїєґ]/.test(next)) return prev.slice(0, -1) + next;
  return `${prev} ${next}`;
}

export function parsePdfPages(pages: PdfPageData[]): PdfImportResult {
  const rawLines = pages.map((p, n) => toLines(p, n));
  const pageLines = dropHeadersFooters(pages, rawLines);
  const all = pageLines.flat();
  const body = bodySize(all);

  // Which sizes are sections: lines clearly bigger than the body text. With none, bold short lines of body size are.
  const bigLine = (l: Line) => l.size >= body * 1.25 && l.text.length <= 120;
  const hasBig = all.some(bigLine);
  const boldHead = (l: Line) => l.bold && l.size >= body * 0.95 && l.text.length <= 90 && !/[.,;:]$/.test(l.text) && !BULLET.test(l.text) && !NUMBER.test(l.text);
  const isHeading = (l: Line) => (hasBig ? bigLine(l) : boldHead(l)) && /[A-Za-zА-Яа-яІіЇїЄєҐґ]/.test(l.text);

  // Lines → pieces in reading order (page by page, top to bottom), pictures placed by their top edge.
  const pieces: Piece[] = [];
  let scannedPages = 0;
  pages.forEach((page, n) => {
    const lines = pageLines[n];
    const letters = rawLines[n].reduce((s, l) => s + l.text.length, 0);
    const pageArea = page.width * page.height;
    const pics = page.images.filter((b) => b.w >= 40 && b.h >= 40 && b.w * b.h >= 3600);
    const kept = pics.filter((b) => letters < 20 || b.w * b.h < pageArea * 0.85); // a full-page picture under text is a background
    if (letters < 20 && pics.length > 0) scannedPages += 1;
    const lineH = median(lines.slice(1).map((l, i) => l.y - lines[i].y).filter((d) => d > 0 && d < body * 3)) || body * 1.35;
    const colRight = Math.max(0, ...lines.map((l) => l.right));
    const colLeft = Math.min(Infinity, ...lines.map((l) => l.x));

    const out: Piece[] = [];
    let para: (Piece & { t: "para" }) | null = null;
    let prev: Line | null = null;
    const flush = () => {
      if (para) out.push(para);
      para = null;
    };
    for (const l of lines) {
      if (isHeading(l)) {
        flush();
        const last = out[out.length - 1];
        // a two-line heading stays one heading
        if (last?.t === "heading" && prev && isHeading(prev) && l.y - prev.y < l.size * 1.6) last.text = cut(`${last.text} ${l.text}`, 120);
        else out.push({ t: "heading", text: l.text, page: n, top: l.y - l.size * 0.8 });
        prev = l;
        continue;
      }
      if (isField(l.text)) {
        if (para) para.field = true;
        else {
          const last = out[out.length - 1];
          if (last?.t === "para") last.field = true;
        }
        flush();
        prev = l;
        continue;
      }
      const list = BOX.test(l.text) ? "box" : BULLET.test(l.text) ? "bullet" : NUMBER.test(l.text) ? "number" : null;
      const p = para as (Piece & { t: "para" }) | null;
      const startsNew =
        !p ||
        !prev ||
        list !== null ||
        l.y - prev.y > lineH * 1.45 ||
        Math.abs(l.size - p.size) > 0.6 ||
        (l.x - colLeft > body * 1.2 && !p.list) || // first-line indent
        ((/[.!?…:»"]$/.test(prev.text) || /^[A-ZА-ЯІЇЄҐ«"]/.test(l.text)) && prev.right < colRight - body * 4 && !p.list) || // the previous line ended short
        DIGITS_ROW.test(l.text) || (prev && DIGITS_ROW.test(prev.text));
      if (startsNew) {
        flush();
        const text = list === "box" ? l.text.replace(BOX, "") : list === "bullet" ? l.text.replace(BULLET, "") : l.text;
        para = { t: "para", text, size: l.size, page: n, top: l.y - l.size * 0.8, list, field: false };
      } else if (p) {
        p.text = joinLine(p.text, l.text);
      }
      prev = l;
    }
    flush();

    // pictures go before the first piece that starts below their top edge
    const withTop: { top: number; piece: Piece }[] = out.map((pc) => ({ top: pc.top, piece: pc }));
    for (const b of kept) withTop.push({ top: b.y + 0.5, piece: { t: "image", page: n, box: b, top: b.y } });
    withTop.sort((a, b) => a.top - b.top);
    pieces.push(...withTop.map((w) => w.piece));
  });

  // Pieces → blocks. Plain paragraphs in a row become one text block (a blank line between paragraphs).
  const blocks: GuideBlockV2[] = [];
  const images: PdfImageRef[] = [];
  const suggestions: PdfSuggestion[] = [];
  let text: string[] = [];
  const flushText = () => {
    if (text.length) blocks.push({ id: newId(), type: "rich_text", text: text.join("\n\n") });
    text = [];
  };
  const heading = (t: string) => {
    flushText();
    blocks.push({ ...newBlock("heading"), text: cut(t, 120) } as GuideBlockV2);
  };
  const suggest = (kind: PdfSuggestion["kind"], shown: string, make: GuideBlockV2) => {
    flushText();
    const id = newId();
    blocks.push({ id, type: "rich_text", text: shown });
    suggestions.push({ blockId: id, kind, block: make, preview: cut(shown.replace(/\n+/g, " "), 140) });
  };

  for (let i = 0; i < pieces.length; i += 1) {
    const pc = pieces[i];
    if (pc.t === "heading") {
      heading(pc.text);
      continue;
    }
    if (pc.t === "image") {
      flushText();
      const id = newId();
      blocks.push({ id, type: "media", url: "", alt: "", caption: "" });
      images.push({ blockId: id, page: pc.page, box: pc.box });
      continue;
    }
    // a run of ticked-box lines → a checklist (the line before, if it asks something, is its question)
    if (pc.list === "box") {
      const items: string[] = [];
      let j = i;
      while (j < pieces.length && pieces[j].t === "para" && (pieces[j] as { list: unknown }).list === "box") {
        items.push((pieces[j] as { text: string }).text);
        j += 1;
      }
      if (items.length >= 2) {
        const asks = text.length > 0 && /[:?]$/.test(text[text.length - 1]) && text[text.length - 1].length <= 200;
        const prompt = asks ? text.pop()! : "";
        const shown = [prompt, ...items.map((t) => `□ ${t}`)].filter(Boolean).join("\n\n");
        const make = { ...newBlock("checklist"), prompt, items: items.slice(0, 10).map((label) => ({ id: newId("i"), label: cut(label, 160) })) } as GuideBlockV2;
        suggest("checklist", shown, make);
        i = j - 1;
        continue;
      }
    }
    const shown = pc.list === "bullet" ? `• ${pc.text}` : pc.text;
    const next = pieces[i + 1];
    const scale = SCALE.exec(pc.text);
    if (scale || (next?.t === "para" && DIGITS_ROW.test(next.text))) {
      const max = scale ? Number(scale[2]) : DIGITS_ROW.exec((next as { text: string }).text)?.[2] ? 10 : 5;
      const make = { ...newBlock("scale"), prompt: cut(pc.text, 200), min: scale ? Number(scale[1]) : 0, max } as GuideBlockV2;
      suggest("scale", shown, make);
      if (!scale) i += 1; // the row of digits is part of the scale
      continue;
    }
    if (pc.field || WRITE_VERBS.test(pc.text)) {
      const make = { ...newBlock("reflection"), prompt: cut(pc.text, 200) } as GuideBlockV2;
      suggest("reflection", shown, make);
      continue;
    }
    // step numbers drawn in circles, «1 2 3» labels on a diagram: nothing to read on their own
    if (DIGITS_ROW.test(pc.text) || /^[\d\s.)]{1,12}$/.test(pc.text)) continue;
    text.push(shown);
  }
  flushText();

  // The builder starts a guide with a section.
  if (blocks.length && blocks[0].type !== "heading") blocks.unshift({ ...newBlock("heading"), text: "Вступ" } as GuideBlockV2);

  let droppedBlocks = 0;
  if (blocks.length > GUIDE_BUILDER_MAX_BLOCKS) {
    droppedBlocks = blocks.length - GUIDE_BUILDER_MAX_BLOCKS;
    blocks.length = GUIDE_BUILDER_MAX_BLOCKS;
  }
  const ids = new Set(blocks.map((b) => b.id));
  return {
    blocks,
    images: images.filter((im) => ids.has(im.blockId)),
    suggestions: suggestions.filter((s) => ids.has(s.blockId)),
    scannedPages,
    droppedBlocks,
  };
}

/** The blocks to add: each ticked suggestion replaces its text block (keeping the id, so the picture refs stay valid). */
export function applySuggestions(result: PdfImportResult, chosen: Set<string>): GuideBlockV2[] {
  const byId = new Map(result.suggestions.map((s) => [s.blockId, s]));
  return result.blocks.map((b) => {
    const s = byId.get(b.id);
    return s && chosen.has(b.id) ? ({ ...s.block, id: b.id } as GuideBlockV2) : b;
  });
}
