import test from "node:test";
import assert from "node:assert/strict";
import { applySuggestions, parsePdfPages, type PdfPageData, type PdfTextItem } from "./pdfImport.ts";

// a line of text at height y (from the top), body size 11 unless told otherwise
const line = (y: number, str: string, o: Partial<PdfTextItem> = {}): PdfTextItem => ({ str, x: 50, y, w: str.length * 5.5, size: 11, bold: false, ...o });
const page = (items: PdfTextItem[], images: PdfPageData["images"] = []): PdfPageData => ({ width: 595, height: 842, items, images });

test("big lines become sections, wrapped lines join into paragraphs", () => {
  const r = parsePdfPages([page([
    line(80, "Що таке тривога", { size: 20 }),
    line(120, "Тривога — це природна реакція тіла на загрозу, яка допомагає нам підготуватися до дії і"),
    line(134, "зосередитися на важливому."),
    line(170, "Другий абзац тексту, окремий від першого."),
  ])]);
  assert.equal(r.blocks[0].type, "heading");
  assert.equal((r.blocks[0] as { text: string }).text, "Що таке тривога");
  assert.equal(r.blocks[1].type, "rich_text");
  assert.equal((r.blocks[1] as { text: string }).text, "Тривога — це природна реакція тіла на загрозу, яка допомагає нам підготуватися до дії і зосередитися на важливому.\n\nДругий абзац тексту, окремий від першого.");
});

test("a guide without a heading at the start gets «Вступ»", () => {
  const r = parsePdfPages([page([line(100, "Просто текст без заголовка."), line(300, "Розділ", { size: 18 }), line(340, "Ще текст.")])]);
  assert.deepEqual(r.blocks.map((b) => b.type), ["heading", "rich_text", "heading", "rich_text"]);
  assert.equal((r.blocks[0] as { text: string }).text, "Вступ");
});

test("a word broken at the end of a line is joined", () => {
  const r = parsePdfPages([page([line(80, "Тема", { size: 20 }), line(120, "Ми помічаємо напру-"), line(134, "гу в тілі.")])]);
  assert.equal((r.blocks[1] as { text: string }).text, "Ми помічаємо напругу в тілі.");
});

test("page numbers and running heads are left out", () => {
  const pages = [1, 2, 3].map((n) => page([line(30, "Гайд про тривогу · Олена"), line(80, `Розділ ${n}`, { size: 20 }), line(120, `Текст сторінки ${n}.`), line(815, String(n))]));
  const r = parsePdfPages(pages);
  const all = JSON.stringify(r.blocks);
  assert.ok(!all.includes("Олена"));
  assert.ok(!/"text":"\d"/.test(all));
  assert.equal(r.blocks.filter((b) => b.type === "heading").length, 3);
});

test("an answer line suggests a note; the suggestion swaps in only when ticked", () => {
  const r = parsePdfPages([page([line(80, "Вправа", { size: 20 }), line(120, "Що ви відчуваєте, коли тривога зростає?"), line(140, "________________________")])]);
  assert.equal(r.suggestions.length, 1);
  assert.equal(r.suggestions[0].kind, "reflection");
  const id = r.suggestions[0].blockId;
  assert.equal(applySuggestions(r, new Set()).find((b) => b.id === id)?.type, "rich_text");
  const on = applySuggestions(r, new Set([id])).find((b) => b.id === id) as { type: string; prompt: string };
  assert.equal(on.type, "reflection");
  assert.equal(on.prompt, "Що ви відчуваєте, коли тривога зростає?");
});

test("«Запишіть…» suggests a note even without a line", () => {
  const r = parsePdfPages([page([line(80, "Вправа", { size: 20 }), line(120, "Запишіть три речі, за які ви вдячні сьогодні.")])]);
  assert.equal(r.suggestions[0]?.kind, "reflection");
});

test("«від 0 до 10» suggests a scale", () => {
  const r = parsePdfPages([page([line(80, "Оцінка", { size: 20 }), line(120, "Оцініть рівень напруги від 0 до 10.")])]);
  const s = r.suggestions[0];
  assert.equal(s.kind, "scale");
  assert.deepEqual([(s.block as { min: number }).min, (s.block as { max: number }).max], [0, 10]);
});

test("boxes to tick become a checklist with the question above", () => {
  const r = parsePdfPages([page([
    line(80, "Ознаки", { size: 20 }),
    line(120, "Що з цього ви помічаєте?"),
    line(150, "☐ Швидке серцебиття"),
    line(170, "☐ Напружені плечі"),
    line(190, "☐ Важко заснути"),
  ])]);
  const s = r.suggestions[0];
  assert.equal(s.kind, "checklist");
  const b = s.block as { prompt: string; items: { label: string }[] };
  assert.equal(b.prompt, "Що з цього ви помічаєте?");
  assert.deepEqual(b.items.map((i) => i.label), ["Швидке серцебиття", "Напружені плечі", "Важко заснути"]);
});

test("pictures become image blocks in reading order; icons and backgrounds are skipped", () => {
  const r = parsePdfPages([page(
    [line(80, "Тема", { size: 20 }), line(120, "Текст над малюнком."), line(500, "Текст під малюнком.")],
    [{ x: 50, y: 200, w: 300, h: 200 }, { x: 10, y: 10, w: 20, h: 20 }, { x: 0, y: 0, w: 595, h: 842 }],
  )]);
  assert.deepEqual(r.blocks.map((b) => b.type), ["heading", "rich_text", "media", "rich_text"]);
  assert.equal(r.images.length, 1);
  assert.equal(r.images[0].blockId, r.blocks[2].id);
});

test("a page with only a picture counts as scanned", () => {
  const r = parsePdfPages([page([], [{ x: 0, y: 0, w: 595, h: 842 }])]);
  assert.equal(r.scannedPages, 1);
  assert.equal(r.images.length, 1);
});

test("bold short lines are sections when nothing is bigger than the text", () => {
  const r = parsePdfPages([page([line(80, "Вступ до практики", { bold: true }), line(110, "Звичайний текст абзацу."), line(160, "Друга частина", { bold: true }), line(190, "Ще текст.")])]);
  assert.deepEqual(r.blocks.map((b) => b.type), ["heading", "rich_text", "heading", "rich_text"]);
});

test("lone step numbers are not paragraphs", () => {
  const r = parsePdfPages([page([line(80, "Кроки", { size: 20 }), line(120, "1"), line(160, "Оберіть основу."), line(200, "1 2 3")])]);
  assert.deepEqual(r.blocks.map((b) => (b as { text?: string }).text), ["Кроки", "Оберіть основу."]);
});

test("a short line followed by a capital letter starts a new paragraph", () => {
  const r = parsePdfPages([page([
    line(80, "Тема", { size: 20 }),
    line(110, "Коротка практика для вечора"),
    line(130, "Ця вправа допомагає сповільнитися, коли думки біжать по колу, і займає лише дві хвилини, її можна"),
    line(144, "робити будь-де."),
  ])]);
  assert.equal((r.blocks[1] as { text: string }).text, "Коротка практика для вечора\n\nЦя вправа допомагає сповільнитися, коли думки біжать по колу, і займає лише дві хвилини, її можна робити будь-де.");
});
