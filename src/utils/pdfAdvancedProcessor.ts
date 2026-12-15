import { PDFDocument, PDFName, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { readFileAsArrayBuffer } from './pdfProcessor';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    pdfWorker || `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version || '4.10.38'}/build/pdf.worker.min.mjs`;
}

function hexToRgb01(hex: string = '#111827'): { r: number; g: number; b: number } {
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
    const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
    const b = parseInt(cleanHex.substring(4, 6), 16) / 255;
    return {
      r: Number.isNaN(r) ? 0.07 : r,
      g: Number.isNaN(g) ? 0.09 : g,
      b: Number.isNaN(b) ? 0.15 : b,
    };
  }
  return { r: 0.07, g: 0.09, b: 0.15 };
}

export function parsePageSelection(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input.split(/[,;\s]+/).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [sRaw, eRaw] = part.split('-');
      const s = Number(sRaw);
      const e = Number(eRaw);
      if (Number.isInteger(s) && Number.isInteger(e) && s >= 1 && e >= 1) {
        for (let p = Math.min(s, e); p <= Math.max(s, e); p++) {
          if (p <= maxPages) result.add(p);
        }
      }
    } else {
      const p = Number(part);
      if (Number.isInteger(p) && p >= 1 && p <= maxPages) {
        result.add(p);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export function toRomanNumeral(num: number): string {
  if (num <= 0) return String(num);
  const map: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = Math.floor(num);
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

async function resolvePdfFont(
  pdfDoc: PDFDocument,
  family: 'Helvetica' | 'Times' | 'Courier' = 'Helvetica',
  isBold: boolean = false
) {
  if (family === 'Times') {
    return pdfDoc.embedFont(isBold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman);
  }
  if (family === 'Courier') {
    return pdfDoc.embedFont(isBold ? StandardFonts.CourierBold : StandardFonts.Courier);
  }
  return pdfDoc.embedFont(isBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
}

// ============================================================================
// 0. SHARED VISUAL THUMBNAIL RENDERER (for Split, Organize, Crop, etc.)
// ============================================================================
export interface PdfPageThumbnail {
  pageNumber: number; // 1-indexed
  width: number;
  height: number;
  dataUrl: string;
}

export async function renderPdfPageThumbnails(
  file: File,
  options: { maxPages?: number; thumbWidth?: number } = {}
): Promise<{ totalPages: number; thumbnails: PdfPageThumbnail[] }> {
  const maxPages = options.maxPages ?? 40;
  const thumbWidth = options.thumbWidth ?? 200;
  const buf = await readFileAsArrayBuffer(file);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  let pdf: any = null;

  try {
    pdf = await loadingTask.promise;
    const totalPages = pdf.numPages || 0;
    const renderCount = Math.min(totalPages, maxPages);
    const thumbnails: PdfPageThumbnail[] = [];

    for (let i = 1; i <= renderCount; i++) {
      let page: any = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        page = await pdf.getPage(i);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const scale = thumbWidth / Math.max(baseViewport.width, 1);
        const viewport = page.getViewport({ scale });

        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
          thumbnails.push({
            pageNumber: i,
            width: baseViewport.width,
            height: baseViewport.height,
            dataUrl: canvas.toDataURL('image/jpeg', 0.78),
          });
        }
      } finally {
        if (page && typeof page.cleanup === 'function') {
          try {
            page.cleanup();
          } catch {
            // ignore
          }
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
      }
    }

    return { totalPages, thumbnails };
  } finally {
    if (pdf && typeof pdf.destroy === 'function') {
      try {
        await pdf.destroy();
      } catch {
        // ignore
      }
    }
    if (loadingTask && typeof loadingTask.destroy === 'function') {
      try {
        await loadingTask.destroy();
      } catch {
        // ignore
      }
    }
  }
}

export function toAlphaLabel(num: number): string {
  if (num <= 0) return String(num);
  let n = Math.floor(num);
  let out = '';
  while (n > 0) {
    n--;
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
}

export type PagePlacement =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface PageNumbersOptions {
  format: 'number' | 'slash' | 'page-x' | 'page-x-of-y' | 'roman' | 'roman-upper' | 'alpha-upper' | 'custom';
  customTemplate?: string; // supports {page}, {total}
  placement: PagePlacement;
  mirrorOddEven?: boolean; // Facing-pages book mode: swaps left/right on even pages
  withBackgroundBox?: boolean;
  startPage?: number; // 1-indexed page to begin stamping (e.g. 2 skips cover page)
  startNumber?: number; // initial number label (default 1)
  pageSubset?: 'all' | 'odd' | 'even' | 'custom';
  customRange?: string;
  fontFamily?: 'Helvetica' | 'Times' | 'Courier';
  fontSize?: number;
  isBold?: boolean;
  colorHex?: string;
  marginPt?: number;
  showDivider?: boolean;
}

export async function addPageNumbersToPDF(file: File, opts: PageNumbersOptions): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const font = await resolvePdfFont(pdfDoc, opts.fontFamily ?? 'Helvetica', opts.isBold ?? false);
  const fontSize = Math.max(7, Math.min(36, opts.fontSize ?? 11));
  const margin = Math.max(10, Math.min(72, opts.marginPt ?? 24));
  const colorRgb = hexToRgb01(opts.colorHex || '#334155');

  const startPage = Math.max(1, opts.startPage ?? 1);
  const startNum = opts.startNumber ?? 1;
  const customSet =
    opts.pageSubset === 'custom' && opts.customRange
      ? new Set(parsePageSelection(opts.customRange, totalPages))
      : null;

  const effectiveTotal = Math.max(1, totalPages - (startPage - 1) + (startNum - 1));

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    if (pageNum < startPage) return;
    if (opts.pageSubset === 'odd' && pageNum % 2 === 0) return;
    if (opts.pageSubset === 'even' && pageNum % 2 !== 0) return;
    if (customSet && !customSet.has(pageNum)) return;

    const displayNum = startNum + (pageNum - startPage);
    let label = String(displayNum);

    if (opts.format === 'slash') {
      label = `${displayNum} / ${effectiveTotal}`;
    } else if (opts.format === 'page-x') {
      label = `Page ${displayNum}`;
    } else if (opts.format === 'page-x-of-y') {
      label = `Page ${displayNum} of ${effectiveTotal}`;
    } else if (opts.format === 'roman') {
      label = toRomanNumeral(displayNum);
    } else if (opts.format === 'roman-upper') {
      label = toRomanNumeral(displayNum).toUpperCase();
    } else if (opts.format === 'alpha-upper') {
      label = toAlphaLabel(displayNum);
    } else if (opts.format === 'custom') {
      label = (opts.customTemplate || 'Page {page} of {total}')
        .replace(/\{page\}/gi, String(displayNum))
        .replace(/\{total\}/gi, String(effectiveTotal));
    }

    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(label, fontSize);

    let activePlacement = opts.placement;
    if (opts.mirrorOddEven && pageNum % 2 === 0) {
      if (activePlacement.endsWith('left')) {
        activePlacement = activePlacement.replace('left', 'right') as PagePlacement;
      } else if (activePlacement.endsWith('right')) {
        activePlacement = activePlacement.replace('right', 'left') as PagePlacement;
      }
    }

    const isTop = activePlacement.startsWith('top');
    const y = isTop ? height - margin - fontSize * 0.8 : margin;

    let x = margin;
    if (activePlacement.endsWith('center')) {
      x = Math.max(margin, (width - textWidth) / 2);
    } else if (activePlacement.endsWith('right')) {
      x = Math.max(margin, width - margin - textWidth);
    }

    if (opts.showDivider) {
      const ruleY = isTop ? y - 6 : y + fontSize + 4;
      page.drawLine({
        start: { x: margin, y: ruleY },
        end: { x: Math.max(margin + 20, width - margin), y: ruleY },
        thickness: 0.6,
        color: rgb(0.82, 0.85, 0.9),
      });
    }

    if (opts.withBackgroundBox) {
      page.drawRectangle({
        x: x - 5,
        y: y - 3,
        width: textWidth + 10,
        height: fontSize + 6,
        color: rgb(1, 1, 1),
        opacity: 0.92,
      });
    }

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(colorRgb.r, colorRgb.g, colorRgb.b),
    });
  });

  return pdfDoc.save({ useObjectStreams: true });
}

export interface HeaderFooterOptions {
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  footerCenter?: string;
  footerRight?: string;
  skipFirstPage?: boolean;
  mirrorEvenPages?: boolean;
  withBackgroundBox?: boolean;
  pageSubset?: 'all' | 'odd' | 'even' | 'custom';
  customRange?: string;
  fontFamily?: 'Helvetica' | 'Times' | 'Courier';
  fontSize?: number;
  isBold?: boolean;
  colorHex?: string;
  marginPt?: number;
  showDivider?: boolean;
}

export async function addHeaderFooterToPDF(file: File, opts: HeaderFooterOptions): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const font = await resolvePdfFont(pdfDoc, opts.fontFamily ?? 'Helvetica', opts.isBold ?? false);
  const fontSize = Math.max(7, Math.min(24, opts.fontSize ?? 10));
  const margin = Math.max(12, Math.min(72, opts.marginPt ?? 24));
  const colorRgb = hexToRgb01(opts.colorHex || '#334155');
  const todayStr = new Date().toISOString().split('T')[0];
  const baseFileName = file.name.replace(/\.pdf$/i, '');

  const customSet =
    opts.pageSubset === 'custom' && opts.customRange
      ? new Set(parsePageSelection(opts.customRange, totalPages))
      : null;

  const expand = (tpl: string | undefined, pageNum: number) =>
    (tpl || '')
      .trim()
      .replace(/\{page\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{date\}/gi, todayStr)
      .replace(/\{filename\}/gi, baseFileName);

  const hasAnyHeader = !!(opts.headerLeft?.trim() || opts.headerCenter?.trim() || opts.headerRight?.trim());
  const hasAnyFooter = !!(opts.footerLeft?.trim() || opts.footerCenter?.trim() || opts.footerRight?.trim());

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    if (opts.skipFirstPage && pageNum === 1) return;
    if (opts.pageSubset === 'odd' && pageNum % 2 === 0) return;
    if (opts.pageSubset === 'even' && pageNum % 2 !== 0) return;
    if (customSet && !customSet.has(pageNum)) return;

    const { width, height } = page.getSize();
    const hY = height - margin - fontSize * 0.8;
    const fY = margin;
    const isMirror = !!(opts.mirrorEvenPages && pageNum % 2 === 0);

    const drawAligned = (text: string, align: 'left' | 'center' | 'right', y: number) => {
      if (!text) return;
      const w = font.widthOfTextAtSize(text, fontSize);
      const x =
        align === 'left'
          ? margin
          : align === 'center'
          ? Math.max(margin, (width - w) / 2)
          : Math.max(margin, width - margin - w);
      if (opts.withBackgroundBox) {
        page.drawRectangle({
          x: x - 4,
          y: y - 2,
          width: w + 8,
          height: fontSize + 5,
          color: rgb(1, 1, 1),
          opacity: 0.9,
        });
      }
      page.drawText(text, { x, y, size: fontSize, font, color: rgb(colorRgb.r, colorRgb.g, colorRgb.b) });
    };

    if (hasAnyHeader) {
      drawAligned(expand(isMirror ? opts.headerRight : opts.headerLeft, pageNum), 'left', hY);
      drawAligned(expand(opts.headerCenter, pageNum), 'center', hY);
      drawAligned(expand(isMirror ? opts.headerLeft : opts.headerRight, pageNum), 'right', hY);
      if (opts.showDivider) {
        page.drawLine({
          start: { x: margin, y: hY - 6 },
          end: { x: Math.max(margin + 20, width - margin), y: hY - 6 },
          thickness: 0.6,
          color: rgb(0.82, 0.85, 0.9),
        });
      }
    }

    if (hasAnyFooter) {
      drawAligned(expand(isMirror ? opts.footerRight : opts.footerLeft, pageNum), 'left', fY);
      drawAligned(expand(opts.footerCenter, pageNum), 'center', fY);
      drawAligned(expand(isMirror ? opts.footerLeft : opts.footerRight, pageNum), 'right', fY);
      if (opts.showDivider) {
        page.drawLine({
          start: { x: margin, y: fY + fontSize + 5 },
          end: { x: Math.max(margin + 20, width - margin), y: fY + fontSize + 5 },
          thickness: 0.6,
          color: rgb(0.82, 0.85, 0.9),
        });
      }
    }
  });

  return pdfDoc.save({ useObjectStreams: true });
}

// ============================================================================
// 2. CROP & RESIZE PDF PAGES (Sejda Crop / Resize Pages)
// ============================================================================
export interface CropMarginsPct {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface CropResizeOptions {
  mode: 'crop' | 'resize';
  // Crop margins in percentage (0-48) from each edge
  cropMarginsPct?: CropMarginsPct;
  // Optional separate margins for even pages (Sejda asymmetric/book gutter crop)
  evenCropMarginsPct?: CropMarginsPct;
  // Target standard size for resize mode
  targetPageSize?: 'A4' | 'LETTER' | 'LEGAL' | 'A3' | 'A5';
  resizeOrientation?: 'keep' | 'portrait' | 'landscape';
  applyTo?: 'all' | 'odd' | 'even' | 'custom';
  customRange?: string;
}

const STANDARD_PAGE_DIMENSIONS: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  LETTER: [612, 792],
  LEGAL: [612, 1008],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
};

/**
 * Scans rendered PDF page pixels to auto-detect tight ink/content margins (% from edges).
 */
export async function detectPdfContentMargins(
  file: File,
  pageNumber: number = 1
): Promise<CropMarginsPct> {
  const buf = await readFileAsArrayBuffer(file);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  let pdf: any = null;
  let page: any = null;
  let canvas: HTMLCanvasElement | null = null;

  try {
    pdf = await loadingTask.promise;
    const safePage = Math.max(1, Math.min(pdf.numPages || 1, pageNumber));
    page = await pdf.getPage(safePage);
    const baseVp = page.getViewport({ scale: 1.0 });
    const scale = 520 / Math.max(baseVp.width, 1);
    const vp = page.getViewport({ scale });

    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return { top: 5, right: 5, bottom: 5, left: 5 };

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas } as any).promise;

    const { width: w, height: h } = canvas;
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (data[idx] < 244 || data[idx + 1] < 244 || data[idx + 2] < 244) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (minX >= maxX || minY >= maxY) {
      return { top: 4, right: 4, bottom: 4, left: 4 };
    }

    // Leave a 1.5% visual breathing buffer outside detected content ink
    const pad = 1.5;
    return {
      top: Math.max(0, Math.min(44, Number((((minY / h) * 100) - pad).toFixed(1)))),
      bottom: Math.max(0, Math.min(44, Number(((((h - 1 - maxY) / h) * 100) - pad).toFixed(1)))),
      left: Math.max(0, Math.min(44, Number((((minX / w) * 100) - pad).toFixed(1)))),
      right: Math.max(0, Math.min(44, Number(((((w - 1 - maxX) / w) * 100) - pad).toFixed(1)))),
    };
  } finally {
    if (page && typeof page.cleanup === 'function') {
      try { page.cleanup(); } catch {}
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (pdf && typeof pdf.destroy === 'function') {
      try { await pdf.destroy(); } catch {}
    }
    if (loadingTask && typeof loadingTask.destroy === 'function') {
      try { await loadingTask.destroy(); } catch {}
    }
  }
}

export async function cropOrResizePDF(file: File, opts: CropResizeOptions): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const pages = srcDoc.getPages();
  const totalPages = pages.length;

  const customSet =
    opts.applyTo === 'custom' && opts.customRange
      ? new Set(parsePageSelection(opts.customRange, totalPages))
      : null;

  const shouldAffect = (pageNum: number) => {
    if (opts.applyTo === 'odd') return pageNum % 2 === 1;
    if (opts.applyTo === 'even') return pageNum % 2 === 0;
    if (customSet) return customSet.has(pageNum);
    return true;
  };

  if (opts.mode === 'crop') {
    const defaultM = opts.cropMarginsPct || { top: 5, right: 5, bottom: 5, left: 5 };
    pages.forEach((page, idx) => {
      const pageNum = idx + 1;
      if (!shouldAffect(pageNum)) return;
      const m = opts.evenCropMarginsPct && pageNum % 2 === 0 ? opts.evenCropMarginsPct : defaultM;
      const box = page.getCropBox() || page.getMediaBox();
      const leftCut = (Math.max(0, Math.min(48, m.left)) / 100) * box.width;
      const rightCut = (Math.max(0, Math.min(48, m.right)) / 100) * box.width;
      const topCut = (Math.max(0, Math.min(48, m.top)) / 100) * box.height;
      const bottomCut = (Math.max(0, Math.min(48, m.bottom)) / 100) * box.height;

      const newX = box.x + leftCut;
      const newY = box.y + bottomCut;
      const newW = Math.max(24, box.width - leftCut - rightCut);
      const newH = Math.max(24, box.height - topCut - bottomCut);

      page.setCropBox(newX, newY, newW, newH);
      page.setMediaBox(newX, newY, newW, newH);
    });
    return srcDoc.save({ useObjectStreams: true });
  }

  // Resize / Normalize Pages Mode (vector-preserving embedPage scaling)
  const outDoc = await PDFDocument.create();
  const baseDim = STANDARD_PAGE_DIMENSIONS[opts.targetPageSize || 'A4'] || STANDARD_PAGE_DIMENSIONS.A4;

  for (let i = 0; i < pages.length; i++) {
    const srcPage = pages[i];
    const { width: origW, height: origH } = srcPage.getSize();

    if (!shouldAffect(i + 1)) {
      const [copied] = await outDoc.copyPages(srcDoc, [i]);
      outDoc.addPage(copied);
      continue;
    }

    let [targetW, targetH] = baseDim;
    if (opts.resizeOrientation === 'landscape') {
      targetW = Math.max(baseDim[0], baseDim[1]);
      targetH = Math.min(baseDim[0], baseDim[1]);
    } else if (opts.resizeOrientation === 'portrait') {
      targetW = Math.min(baseDim[0], baseDim[1]);
      targetH = Math.max(baseDim[0], baseDim[1]);
    } else {
      // Keep original orientation
      const isLandscape = origW > origH;
      targetW = isLandscape ? Math.max(baseDim[0], baseDim[1]) : Math.min(baseDim[0], baseDim[1]);
      targetH = isLandscape ? Math.min(baseDim[0], baseDim[1]) : Math.max(baseDim[0], baseDim[1]);
    }

    const embedded = await outDoc.embedPage(srcPage);
    const outPage = outDoc.addPage([targetW, targetH]);
    const scale = Math.min(targetW / Math.max(origW, 1), targetH / Math.max(origH, 1));
    const drawW = origW * scale;
    const drawH = origH * scale;
    outPage.drawPage(embedded, {
      x: (targetW - drawW) / 2,
      y: (targetH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return outDoc.save({ useObjectStreams: true });
}

// ============================================================================
// 3. FLATTEN FORM FIELDS & CONVERT TO GRAYSCALE (Sejda Flatten / Grayscale)
// ============================================================================
export interface FlattenGrayscaleOptions {
  flattenFormsOnly?: boolean;
  rasterFlattenAll?: boolean;
  convertToGrayscale?: boolean;
  highContrastBw?: boolean;
  dpiPreset?: 'standard' | 'print';
  onProgress?: (percent: number, status: string) => void;
}

export async function flattenAndGrayscalePDF(
  file: File,
  opts: FlattenGrayscaleOptions
): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const rawBytes = new Uint8Array(buf);

  // Fast vector-only AcroForm flatten when neither rasterFlattenAll nor convertToGrayscale is requested
  if (!opts.rasterFlattenAll && !opts.convertToGrayscale) {
    opts.onProgress?.(40, 'Flattening interactive form fields...');
    const pdfDoc = await PDFDocument.load(rawBytes.slice(0), { ignoreEncryption: true });
    try {
      const form = pdfDoc.getForm();
      form.flatten();
    } catch {
      // PDF has no AcroForm fields; still re-saves cleanly
    }
    opts.onProgress?.(90, 'Finalizing flattened PDF...');
    return pdfDoc.save({ useObjectStreams: true });
  }

  // First flatten any AcroForm appearances cleanly before rendering
  let workingBytes = rawBytes;
  try {
    const preDoc = await PDFDocument.load(rawBytes.slice(0), { ignoreEncryption: true });
    try {
      preDoc.getForm().flatten();
      workingBytes = await preDoc.save({ useObjectStreams: true });
    } catch {
      // no form fields
    }
  } catch {
    // fallback to original bytes
  }

  const targetMaxDim = opts.dpiPreset === 'print' ? 2200 : 1550;
  const targetScale = opts.dpiPreset === 'print' ? 2.0 : 1.5;

  const loadingTask = pdfjsLib.getDocument({ data: workingBytes.slice(0) });
  let pdf: any = null;

  try {
    pdf = await loadingTask.promise;
    const totalPages = pdf.numPages || 0;
    const outDoc = await PDFDocument.create();
    outDoc.setProducer('PDF Editfy');

    for (let i = 1; i <= totalPages; i++) {
      let page: any = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        opts.onProgress?.(
          15 + Math.round(((i - 1) / Math.max(totalPages, 1)) * 75),
          `Processing page ${i} of ${totalPages}...`
        );
        page = await pdf.getPage(i);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const maxBase = Math.max(baseViewport.width, baseViewport.height, 1);
        const scale = Math.max(0.6, Math.min(targetScale, targetMaxDim / maxBase));
        const viewport = page.getViewport({ scale });

        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

        if (opts.convertToGrayscale) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;
          const highContrast = !!opts.highContrastBw;
          for (let p = 0; p < data.length; p += 4) {
            let lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
            if (highContrast) {
              // S-curve contrast boost to clean faint grey backgrounds & sharpen dark ink
              lum = lum > 215 ? 255 : lum < 90 ? Math.max(0, lum * 0.7) : (lum - 90) * (255 / 125);
            }
            const v = Math.max(0, Math.min(255, Math.round(lum)));
            data[p] = v;
            data[p + 1] = v;
            data[p + 2] = v;
          }
          ctx.putImageData(imgData, 0, 0);
        }

        const jpgBuf = await new Promise<ArrayBuffer>((resolve, reject) => {
          canvas!.toBlob(
            (b) => (b ? b.arrayBuffer().then(resolve).catch(reject) : reject(new Error('Encoding error'))),
            'image/jpeg',
            opts.dpiPreset === 'print' ? 0.92 : 0.85
          );
        });
        const embeddedImg = await outDoc.embedJpg(jpgBuf);
        const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
        outPage.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      } finally {
        if (page && typeof page.cleanup === 'function') {
          try {
            page.cleanup();
          } catch {
            // ignore
          }
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
      }
    }

    opts.onProgress?.(96, 'Saving PDF...');
    return outDoc.save({ useObjectStreams: true });
  } finally {
    if (pdf && typeof pdf.destroy === 'function') {
      try {
        await pdf.destroy();
      } catch {
        // ignore
      }
    }
    if (loadingTask && typeof loadingTask.destroy === 'function') {
      try {
        await loadingTask.destroy();
      } catch {
        // ignore
      }
    }
  }
}

// ============================================================================
// 4. N-UP (MULTIPLE PAGES PER SHEET) & BOOKLET MAKER (Sejda N-up)
// ============================================================================
export interface NUpOptions {
  mode: 'nup' | 'booklet';
  pagesPerSheet: 2 | 4 | 6 | 9;
  sheetSize: 'A4' | 'LETTER' | 'A3';
  orientation: 'auto' | 'portrait' | 'landscape';
  fillDirection?: 'horizontal' | 'vertical';
  marginPt?: number;
  gutterPt?: number;
  drawBorder?: boolean;
}

export async function createNUpOrBookletPDF(file: File, opts: NUpOptions): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
  const srcPages = srcDoc.getPages();
  const count = srcPages.length;
  if (count === 0) throw new Error('PDF contains no pages.');

  const outDoc = await PDFDocument.create();
  outDoc.setProducer('PDF Editfy');

  const baseDim = STANDARD_PAGE_DIMENSIONS[opts.sheetSize] || STANDARD_PAGE_DIMENSIONS.A4;
  const margin = Math.max(0, opts.marginPt ?? 16);
  const gutter = Math.max(0, opts.gutterPt ?? 10);

  if (opts.mode === 'booklet') {
    const paddedTotal = Math.ceil(count / 4) * 4;
    const sheetW = Math.max(baseDim[0], baseDim[1]);
    const sheetH = Math.min(baseDim[0], baseDim[1]);
    const slotW = (sheetW - margin * 2 - gutter) / 2;
    const slotH = sheetH - margin * 2;

    const getEmbedded = async (oneBasedIdx: number) => {
      if (oneBasedIdx < 1 || oneBasedIdx > count) return null;
      return outDoc.embedPage(srcPages[oneBasedIdx - 1]);
    };

    const numSheets = paddedTotal / 2;
    for (let s = 0; s < numSheets; s++) {
      const sheetPage = outDoc.addPage([sheetW, sheetH]);
      const isFront = s % 2 === 0;
      const low = s + 1;
      const high = paddedTotal - s;
      const leftIdx = isFront ? high : low;
      const rightIdx = isFront ? low : high;

      const slots = [
        { idx: leftIdx, x: margin, y: margin },
        { idx: rightIdx, x: margin + slotW + gutter, y: margin },
      ];

      for (const slot of slots) {
        const emb = await getEmbedded(slot.idx);
        if (emb) {
          const scale = Math.min(slotW / Math.max(emb.width, 1), slotH / Math.max(emb.height, 1));
          const dw = emb.width * scale;
          const dh = emb.height * scale;
          sheetPage.drawPage(emb, {
            x: slot.x + (slotW - dw) / 2,
            y: slot.y + (slotH - dh) / 2,
            width: dw,
            height: dh,
          });
        }
        if (opts.drawBorder) {
          sheetPage.drawRectangle({
            x: slot.x,
            y: slot.y,
            width: slotW,
            height: slotH,
            borderColor: rgb(0.75, 0.78, 0.84),
            borderWidth: 0.6,
          });
        }
      }
    }

    return outDoc.save({ useObjectStreams: true });
  }

  const n = opts.pagesPerSheet;
  let cols = 2;
  let rows = 1;
  let defaultOrientation: 'portrait' | 'landscape' = 'landscape';

  if (n === 2) {
    cols = 2;
    rows = 1;
    defaultOrientation = 'landscape';
  } else if (n === 4) {
    cols = 2;
    rows = 2;
    defaultOrientation = 'portrait';
  } else if (n === 6) {
    cols = 3;
    rows = 2;
    defaultOrientation = 'landscape';
  } else if (n === 9) {
    cols = 3;
    rows = 3;
    defaultOrientation = 'portrait';
  }

  const finalOrient = opts.orientation === 'auto' ? defaultOrientation : opts.orientation;
  const sheetW = finalOrient === 'landscape' ? Math.max(baseDim[0], baseDim[1]) : Math.min(baseDim[0], baseDim[1]);
  const sheetH = finalOrient === 'landscape' ? Math.min(baseDim[0], baseDim[1]) : Math.max(baseDim[0], baseDim[1]);

  if (finalOrient === 'portrait' && n === 2) {
    cols = 1;
    rows = 2;
  } else if (finalOrient === 'portrait' && n === 6) {
    cols = 2;
    rows = 3;
  }

  const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;
  const verticalFill = opts.fillDirection === 'vertical';

  const embeddedPages = await Promise.all(srcPages.map((p) => outDoc.embedPage(p)));

  for (let start = 0; start < embeddedPages.length; start += n) {
    const sheet = outDoc.addPage([sheetW, sheetH]);
    for (let k = 0; k < n; k++) {
      const idx = start + k;
      if (idx >= embeddedPages.length) break;

      const col = verticalFill ? Math.floor(k / rows) : k % cols;
      const row = verticalFill ? k % rows : Math.floor(k / cols);
      const cellX = margin + col * (cellW + gutter);
      const cellY = sheetH - margin - (row + 1) * cellH - row * gutter;

      const emb = embeddedPages[idx];
      const scale = Math.min(cellW / Math.max(emb.width, 1), cellH / Math.max(emb.height, 1));
      const dw = emb.width * scale;
      const dh = emb.height * scale;

      sheet.drawPage(emb, {
        x: cellX + (cellW - dw) / 2,
        y: cellY + (cellH - dh) / 2,
        width: dw,
        height: dh,
      });

      if (opts.drawBorder) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellW,
          height: cellH,
          borderColor: rgb(0.76, 0.8, 0.86),
          borderWidth: 0.6,
        });
      }
    }
  }

  return outDoc.save({ useObjectStreams: true });
}

// ============================================================================
// 5. BATES NUMBERING (Sejda Legal & Compliance Stamping)
// ============================================================================
export interface BatesOptions {
  prefix: string;
  suffix?: string;
  startNumber: number;
  digits: number; // zero padding length (e.g. 4 => 0001)
  increment?: number;
  placement: PagePlacement;
  fontFamily?: 'Helvetica' | 'Times' | 'Courier';
  fontSize?: number;
  colorHex?: string;
  marginPt?: number;
  withBackgroundBox?: boolean;
  mergeIntoSinglePdf?: boolean;
}

export async function applyBatesNumberingPDFs(
  files: File[],
  opts: BatesOptions
): Promise<{ name: string; data: Uint8Array }[]> {
  if (!files || files.length === 0) throw new Error('At least one PDF is required.');

  let counter = opts.startNumber ?? 1;
  const step = Math.max(1, opts.increment ?? 1);
  const digits = Math.max(1, Math.min(10, opts.digits ?? 4));
  const fontSize = Math.max(7, Math.min(24, opts.fontSize ?? 10));
  const margin = Math.max(10, Math.min(64, opts.marginPt ?? 22));
  const colorRgb = hexToRgb01(opts.colorHex || '#0f172a');

  const formatBates = (n: number) =>
    `${opts.prefix || ''}${String(n).padStart(digits, '0')}${opts.suffix || ''}`;

  const stampDoc = async (doc: PDFDocument) => {
    const font = await resolvePdfFont(doc, opts.fontFamily ?? 'Courier', true);
    const pages = doc.getPages();
    for (const page of pages) {
      const code = formatBates(counter);
      counter += step;
      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(code, fontSize);
      const isTop = opts.placement.startsWith('top');
      const y = isTop ? height - margin - fontSize * 0.8 : margin;

      let x = margin;
      if (opts.placement.endsWith('center')) {
        x = Math.max(margin, (width - tw) / 2);
      } else if (opts.placement.endsWith('right')) {
        x = Math.max(margin, width - margin - tw);
      }

      if (opts.withBackgroundBox) {
        page.drawRectangle({
          x: x - 4,
          y: y - 3,
          width: tw + 8,
          height: fontSize + 6,
          color: rgb(1, 1, 1),
          opacity: 0.9,
          borderColor: rgb(0.8, 0.84, 0.9),
          borderWidth: 0.5,
        });
      }

      page.drawText(code, {
        x,
        y,
        size: fontSize,
        font,
        color: rgb(colorRgb.r, colorRgb.g, colorRgb.b),
      });
    }
  };

  if (opts.mergeIntoSinglePdf) {
    const merged = await PDFDocument.create();
    for (const file of files) {
      const buf = await readFileAsArrayBuffer(file);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    await stampDoc(merged);
    return [
      {
        name: 'bates_numbered_packet.pdf',
        data: await merged.save({ useObjectStreams: true }),
      },
    ];
  }

  const results: { name: string; data: Uint8Array }[] = [];
  for (const file of files) {
    const buf = await readFileAsArrayBuffer(file);
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    await stampDoc(doc);
    results.push({
      name: `${file.name.replace(/\.pdf$/i, '')}_bates.pdf`,
      data: await doc.save({ useObjectStreams: true }),
    });
  }
  return results;
}

// ============================================================================
// 6. ALTERNATE & MIX PDFS (Sejda Duplex Scanner Combiner)
// ============================================================================
export interface AlternateMixOptions {
  reverseSecondFile: boolean;
  rotateSecondDeg?: 0 | 180;
  stepCount?: number; // pages taken from each file per alternation (default 1)
}

export async function alternateMixPDFs(
  oddFrontFile: File,
  evenBackFile: File,
  opts: AlternateMixOptions
): Promise<Uint8Array> {
  const [bufA, bufB] = await Promise.all([
    readFileAsArrayBuffer(oddFrontFile),
    readFileAsArrayBuffer(evenBackFile),
  ]);
  const docA = await PDFDocument.load(bufA, { ignoreEncryption: true });
  const docB = await PDFDocument.load(bufB, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();

  const indicesA = docA.getPageIndices();
  let indicesB = docB.getPageIndices();
  if (opts.reverseSecondFile) {
    indicesB = [...indicesB].reverse();
  }

  const step = Math.max(1, opts.stepCount ?? 1);
  let ptrA = 0;
  let ptrB = 0;

  while (ptrA < indicesA.length || ptrB < indicesB.length) {
    for (let k = 0; k < step && ptrA < indicesA.length; k++, ptrA++) {
      const [page] = await outDoc.copyPages(docA, [indicesA[ptrA]]);
      outDoc.addPage(page);
    }
    for (let k = 0; k < step && ptrB < indicesB.length; k++, ptrB++) {
      const [page] = await outDoc.copyPages(docB, [indicesB[ptrB]]);
      if (opts.rotateSecondDeg) {
        const cur = page.getRotation().angle;
        page.setRotation(degrees((cur + opts.rotateSecondDeg) % 360));
      }
      outDoc.addPage(page);
    }
  }

  return outDoc.save({ useObjectStreams: true });
}

// ============================================================================
// 7. PDF DOCUMENT INSPECTOR & METADATA EDITOR
// ============================================================================
export interface PdfPageMetric {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
  paperGuess: string;
  rotationDeg: number;
}

export interface PdfMetadataPayload {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
  fileSizeBytes: number;
  isEncrypted: boolean;
  hasXmpMetadata: boolean;
  formFields: { name: string; type: string }[];
  pages: PdfPageMetric[];
  firstPageDimensions: string;
}

function guessPaperStandard(wPt: number, hPt: number): string {
  const minD = Math.min(wPt, hPt);
  const maxD = Math.max(wPt, hPt);
  const orient = wPt > hPt ? 'Landscape' : 'Portrait';
  const match = (tw: number, th: number) => Math.abs(minD - tw) < 8 && Math.abs(maxD - th) < 8;
  if (match(595.28, 841.89)) return `A4 ${orient}`;
  if (match(612, 792)) return `US Letter ${orient}`;
  if (match(612, 1008)) return `US Legal ${orient}`;
  if (match(841.89, 1190.55)) return `A3 ${orient}`;
  if (match(419.53, 595.28)) return `A5 ${orient}`;
  return `Custom ${orient}`;
}

export async function inspectPdfDocument(file: File): Promise<PdfMetadataPayload> {
  const buf = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  const pdfPages = doc.getPages();

  const pages: PdfPageMetric[] = pdfPages.map((pg, idx) => {
    const { width, height } = pg.getSize();
    return {
      pageNumber: idx + 1,
      widthPt: Math.round(width),
      heightPt: Math.round(height),
      widthMm: Math.round((width / 72) * 25.4),
      heightMm: Math.round((height / 72) * 25.4),
      paperGuess: guessPaperStandard(width, height),
      rotationDeg: pg.getRotation().angle,
    };
  });

  const dims =
    pages.length > 0
      ? `${pages[0].widthPt} × ${pages[0].heightPt} pt (${pages[0].widthMm} × ${pages[0].heightMm} mm · ${pages[0].paperGuess})`
      : 'Unknown';

  const formFields: { name: string; type: string }[] = [];
  try {
    const fields = doc.getForm().getFields();
    for (const f of fields) {
      formFields.push({
        name: f.getName(),
        type: f.constructor?.name?.replace(/^PDF/, '') || 'Field',
      });
    }
  } catch {
    // No AcroForm dictionary
  }

  let hasXmpMetadata = false;
  try {
    hasXmpMetadata = !!doc.catalog.get(PDFName.of('Metadata'));
  } catch {
    hasXmpMetadata = false;
  }

  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    pageCount: pdfPages.length,
    fileSizeBytes: file.size,
    isEncrypted: doc.isEncrypted,
    hasXmpMetadata,
    formFields,
    pages,
    firstPageDimensions: dims,
  };
}

export const readPdfMetadata = inspectPdfDocument;

export async function updatePdfMetadata(
  file: File,
  metadata: {
    title: string;
    author: string;
    subject: string;
    keywords: string;
    creator: string;
    producer: string;
  },
  stripAll: boolean = false,
  deepSanitize: boolean = false
): Promise<Uint8Array> {
  const buf = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });

  if (stripAll) {
    try {
      doc.catalog.delete(PDFName.of('Metadata'));
      doc.catalog.delete(PDFName.of('PieceInfo'));
      if (deepSanitize) {
        doc.catalog.delete(PDFName.of('OpenAction'));
        doc.catalog.delete(PDFName.of('AA'));
        doc.catalog.delete(PDFName.of('Names'));
      }
    } catch {
      // ignore
    }
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
    if (deepSanitize) {
      try {
        doc.getForm().flatten();
      } catch {
        // ignore if no form fields
      }
    }
  } else {
    doc.setTitle(metadata.title);
    doc.setAuthor(metadata.author);
    doc.setSubject(metadata.subject);
    doc.setKeywords(
      metadata.keywords
        .split(/[,;]+/)
        .map((k) => k.trim())
        .filter(Boolean)
    );
    doc.setCreator(metadata.creator);
    doc.setProducer(metadata.producer);
  }

  return doc.save({ useObjectStreams: true, updateFieldAppearances: false });
}

// ============================================================================
// 8. ADVANCED MERGE WITH PER-FILE PAGE RANGES & PAGE SIZE NORMALIZATION
// ============================================================================
export interface MergeFileItem {
  file: File;
  pageRange?: string; // e.g., "1-3, 5" or blank for all
}

export async function mergePDFsAdvanced(
  items: MergeFileItem[],
  options: { normalizePageSize?: 'none' | 'A4' | 'LETTER' } = {}
): Promise<Uint8Array> {
  if (!items || items.length === 0) throw new Error('At least one PDF is required.');
  const outDoc = await PDFDocument.create();
  outDoc.setProducer('PDF Editfy');

  for (const item of items) {
    const buf = await readFileAsArrayBuffer(item.file);
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const total = src.getPageCount();
    const indices =
      item.pageRange && item.pageRange.trim()
        ? parsePageSelection(item.pageRange, total).map((p) => p - 1)
        : src.getPageIndices();

    if (indices.length === 0) continue;

    if (!options.normalizePageSize || options.normalizePageSize === 'none') {
      const copied = await outDoc.copyPages(src, indices);
      copied.forEach((p) => outDoc.addPage(p));
    } else {
      const baseDim = STANDARD_PAGE_DIMENSIONS[options.normalizePageSize];
      const srcPages = src.getPages();
      for (const idx of indices) {
        const srcPage = srcPages[idx];
        const { width: ow, height: oh } = srcPage.getSize();
        const isLandscape = ow > oh;
        const tw = isLandscape ? Math.max(baseDim[0], baseDim[1]) : Math.min(baseDim[0], baseDim[1]);
        const th = isLandscape ? Math.min(baseDim[0], baseDim[1]) : Math.max(baseDim[0], baseDim[1]);
        const emb = await outDoc.embedPage(srcPage);
        const outPage = outDoc.addPage([tw, th]);
        const scale = Math.min(tw / Math.max(ow, 1), th / Math.max(oh, 1));
        const dw = ow * scale;
        const dh = oh * scale;
        outPage.drawPage(emb, {
          x: (tw - dw) / 2,
          y: (th - dh) / 2,
          width: dw,
          height: dh,
        });
      }
    }
  }

  return outDoc.save({ useObjectStreams: true });
}
