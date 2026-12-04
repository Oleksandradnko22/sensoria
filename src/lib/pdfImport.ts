// Reads an author's PDF in the browser for the guide builder's «Імпорт з PDF»: the text with its size and boldness,
// and where the pictures are. The file is never uploaded for this — only pdf.js itself is loaded (lib/pdfRender.ts).
// The rules that turn this into blocks are pure and tested: utils/pdfImport.ts.
import { loadPdfJs, type PdfJsDoc, type PdfJsLib, type PdfJsPage } from "./pdfRender";
import { parsePdfPages, type PdfBox, type PdfImageRef, type PdfImportResult, type PdfPageData, type PdfTextItem } from "../utils/pdfImport";

export const PDF_IMPORT_MAX_MB = 40;
export const PDF_IMPORT_MAX_PAGES = 80;
const MAX_IMAGES = 40;
const CUT_SCALE = 2;
const MAX_CUT_WIDTH = 1800;

const BOLD_FONT = /bold|black|heavy|semibold|demi|extrabold/i;

function fontIsBold(page: PdfJsPage, fontName: string | undefined, cache: Map<string, boolean>): boolean {
  if (!fontName) return false;
  if (cache.has(fontName)) return cache.get(fontName)!;
  let bold = false;
  try {
    const f = page.commonObjs.get(fontName) as { name?: string; bold?: boolean; black?: boolean } | null;
    bold = !!f && (f.bold === true || f.black === true || BOLD_FONT.test(f.name ?? ""));
  } catch {
    // the font is not ready on this side → treated as regular
  }
  cache.set(fontName, bold);
  return bold;
}

// Where pictures are painted: follow the transform stack through the drawing commands; a picture fills the unit square.
function imageBoxes(lib: PdfJsLib, ops: { fnArray: number[]; argsArray: unknown[][] }, toView: (x: number, y: number) => [number, number]): PdfBox[] {
  const O = lib.OPS;
  const paint = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintJpegXObject].filter((v) => typeof v === "number"));
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const boxes: PdfBox[] = [];
  for (let i = 0; i < ops.fnArray.length; i += 1) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i] ?? [];
    if (fn === O.save) stack.push(ctm);
    else if (fn === O.restore) ctm = stack.pop() ?? ctm;
    else if (fn === O.transform) ctm = lib.Util.transform(ctm, args as number[]);
    else if (fn === O.paintFormXObjectBegin) {
      stack.push(ctm);
      const m = args[0];
      if (Array.isArray(m) && m.length === 6) ctm = lib.Util.transform(ctm, m as number[]);
    } else if (fn === O.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (paint.has(fn)) {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map((p) => lib.Util.applyTransform(p, ctm)).map(([x, y]) => toView(x, y));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      // the same picture painted twice (e.g. with a mask) is one picture
      if (!boxes.some((b) => Math.abs(b.x - box.x) < 2 && Math.abs(b.y - box.y) < 2 && Math.abs(b.w - box.w) < 2 && Math.abs(b.h - box.h) < 2)) boxes.push(box);
    }
  }
  return boxes;
}

export type PdfImportSession = {
  result: PdfImportResult;
  pages: number;
  /** cut a picture out of its page as a JPEG file (null when it cannot be cut) */
  cut(ref: PdfImageRef): Promise<File | null>;
  close(): void;
};

export async function readPdfForImport(file: File, onProgress?: (page: number, total: number) => void): Promise<PdfImportSession> {
  if (file.type && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("Потрібен файл PDF.");
  if (file.size > PDF_IMPORT_MAX_MB * 1024 * 1024) throw new Error(`PDF до ${PDF_IMPORT_MAX_MB} МБ.`);
  const lib = await loadPdfJs();
  let doc: PdfJsDoc;
  try {
    doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch {
    throw new Error("Не вдалося відкрити PDF. Можливо, файл пошкоджений або захищений паролем.");
  }
  if (doc.numPages > PDF_IMPORT_MAX_PAGES) {
    void doc.destroy();
    throw new Error(`У PDF ${doc.numPages} сторінок. Імпорт приймає до ${PDF_IMPORT_MAX_PAGES}: розділіть файл на частини.`);
  }
  const pages: PdfPageData[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n += 1) {
      onProgress?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const toView = (x: number, y: number) => vp.convertToViewportPoint(x, y);
      // the drawing commands first: they also make the fonts known, so boldness can be read
      const ops = await page.getOperatorList();
      const text = await page.getTextContent();
      const bold = new Map<string, boolean>();
      const items: PdfTextItem[] = [];
      for (const it of text.items) {
        const t = it.transform;
        if (typeof it.str !== "string" || !t || t.length !== 6) continue;
        const [x, y] = toView(t[4], t[5]);
        items.push({ str: it.str, x, y, w: Math.abs(it.width ?? 0), size: Math.hypot(t[2], t[3]) || Math.abs(t[0]), bold: fontIsBold(page, it.fontName, bold) });
      }
      pages.push({ width: vp.width, height: vp.height, items, images: imageBoxes(lib, ops, toView) });
    }
  } catch (e) {
    void doc.destroy();
    throw e instanceof Error ? e : new Error("Не вдалося прочитати PDF.");
  }
  const result = parsePdfPages(pages);
  if (result.images.length > MAX_IMAGES) {
    // too many pictures: keep the first ones, the rest of the image blocks are dropped
    const keep = new Set(result.images.slice(0, MAX_IMAGES).map((i) => i.blockId));
    const drop = new Set(result.images.slice(MAX_IMAGES).map((i) => i.blockId));
    result.blocks = result.blocks.filter((b) => !drop.has(b.id));
    result.images = result.images.filter((i) => keep.has(i.blockId));
    result.droppedBlocks += drop.size;
  }

  const rendered = new Map<number, Promise<{ canvas: HTMLCanvasElement; scale: number }>>();
  const renderPage = (index: number) => {
    let p = rendered.get(index);
    if (!p) {
      p = (async () => {
        const page = await doc.getPage(index + 1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(CUT_SCALE, MAX_CUT_WIDTH / base.width);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas недоступний.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        return { canvas, scale };
      })();
      rendered.set(index, p);
    }
    return p;
  };

  return {
    result,
    pages: doc.numPages,
    async cut(ref) {
      try {
        const { canvas, scale } = await renderPage(ref.page);
        const sx = Math.max(0, Math.floor(ref.box.x * scale));
        const sy = Math.max(0, Math.floor(ref.box.y * scale));
        const sw = Math.min(canvas.width - sx, Math.ceil(ref.box.w * scale));
        const sh = Math.min(canvas.height - sy, Math.ceil(ref.box.h * scale));
        if (sw < 8 || sh < 8) return null;
        const out = document.createElement("canvas");
        out.width = sw;
        out.height = sh;
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sw, sh);
        ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/jpeg", 0.88));
        return blob ? new File([blob], `pdf-${ref.page + 1}-${ref.blockId}.jpg`, { type: "image/jpeg" }) : null;
      } catch {
        return null;
      }
    },
    close() {
      rendered.clear();
      void doc.destroy();
    },
  };
}
