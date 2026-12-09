// The helper's daily report as a PDF (author-review, 08:00 Kyiv). A4, Sensoria colours, numbers only.
// pdf-lib and fontkit are passed in, so the same code runs in the edge function (npm: imports) and in node tests.

export type ReportRow = { label: string; value: string; mark?: "ok" | "wait" | "bad" };
export type ReportSection = { title: string; rows: ReportRow[] };
export type ReportData = { heading: string; period: string; sections: ReportSection[]; note: string };

// deno-lint-ignore no-explicit-any
type PdfLib = { PDFDocument: any; rgb: (r: number, g: number, b: number) => unknown };

const hex = (lib: PdfLib, h: string) => lib.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

export async function buildReportPdf(lib: PdfLib, fontkit: unknown, fonts: { regular: Uint8Array; bold: Uint8Array }, data: ReportData): Promise<Uint8Array> {
  const doc = await lib.PDFDocument.create();
  doc.registerFontkit(fontkit);
  const reg = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  doc.setTitle(data.heading);
  doc.setAuthor("Sensoria");
  const W = 595.28, H = 841.89, M = 48;
  const C = { ink: hex(lib, "#12172b"), text: hex(lib, "#3b3f5c"), muted: hex(lib, "#6b6f86"), band: hex(lib, "#4a3fc9"), panel: hex(lib, "#f6f5ff"), line: hex(lib, "#ebe8ff"), white: hex(lib, "#ffffff"), ok: hex(lib, "#16a34a"), wait: hex(lib, "#ea8a0c"), bad: hex(lib, "#dc2626") };
  let page = doc.addPage([W, H]);
  let y = H;

  // header band
  page.drawRectangle({ x: 0, y: H - 112, width: W, height: 112, color: C.band });
  page.drawText("SENSORIA", { x: M, y: H - 44, size: 11, font: bold, color: C.white });
  page.drawText(data.heading, { x: M, y: H - 78, size: 22, font: bold, color: C.white });
  page.drawText(data.period, { x: M, y: H - 98, size: 10, font: reg, color: C.white });
  y = H - 140;

  const newPageIfNeeded = (need: number) => {
    if (y - need < M) { page = doc.addPage([W, H]); y = H - M; }
  };
  const wrap = (text: string, font: typeof reg, size: number, width: number) => {
    const words = text.split(/\s+/); const lines: string[] = []; let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > width && cur) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  };

  for (const s of data.sections) {
    newPageIfNeeded(60);
    page.drawText(s.title, { x: M, y, size: 13, font: bold, color: C.ink });
    y -= 10;
    for (const r of s.rows) {
      const valueLines = wrap(r.value, bold, 11, W - M * 2 - 260);
      const labelLines = wrap(r.label, reg, 11, 230);
      const h = Math.max(valueLines.length, labelLines.length) * 15 + 12;
      newPageIfNeeded(h + 4);
      y -= h;
      page.drawRectangle({ x: M, y, width: W - M * 2, height: h, color: C.panel });
      labelLines.forEach((l, i) => page.drawText(l, { x: M + 12, y: y + h - 19 - i * 15, size: 11, font: reg, color: C.text }));
      const vx = M + 260;
      if (r.mark) page.drawCircle({ x: vx - 10, y: y + h - 15, size: 4, color: r.mark === "ok" ? C.ok : r.mark === "wait" ? C.wait : C.bad });
      valueLines.forEach((l, i) => page.drawText(l, { x: vx, y: y + h - 19 - i * 15, size: 11, font: bold, color: C.ink }));
      y -= 4;
    }
    y -= 22;
  }
  newPageIfNeeded(30);
  for (const l of wrap(data.note, reg, 9, W - M * 2)) { page.drawText(l, { x: M, y, size: 9, font: reg, color: C.muted }); y -= 12; }
  return await doc.save();
}
