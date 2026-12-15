import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Upload,
  Grid2X2,
  BookOpen,
  Shuffle,
  Download,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  X,
} from 'lucide-react';
import {
  createNUpOrBookletPDF,
  alternateMixPDFs,
  renderPdfPageThumbnails,
  PdfPageThumbnail,
} from '../../utils/pdfAdvancedProcessor';
import { downloadBlob } from '../../utils/batchProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { FilePreviewCard } from '../common/FilePreviewCard';
import { useProgress } from '../../context/ProgressContext';

interface PDFLayoutPrintToolProps {
  mode: 'nup' | 'alternate-mix';
  onBack: () => void;
  initialFiles?: File[] | null;
  initialFile?: File | null;
}

export const PDFLayoutPrintTool: React.FC<PDFLayoutPrintToolProps> = ({
  mode,
  onBack,
  initialFiles,
  initialFile,
}) => {
  // N-Up & Booklet State
  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [nupThumbs, setNupThumbs] = useState<PdfPageThumbnail[]>([]);
  const [nupTotalPages, setNupTotalPages] = useState(0);
  const [previewSheet, setPreviewSheet] = useState(1);
  const [layoutType, setLayoutType] = useState<'nup' | 'booklet'>('nup');
  const [pagesPerSheet, setPagesPerSheet] = useState<2 | 4 | 6 | 9>(4);
  const [sheetSize, setSheetSize] = useState<'A4' | 'LETTER' | 'A3'>('A4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [fillDirection, setFillDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [marginPt, setMarginPt] = useState(16);
  const [gutterPt, setGutterPt] = useState(10);
  const [drawBorder, setDrawBorder] = useState(true);

  // Alternate & Mix State
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [frontThumbs, setFrontThumbs] = useState<PdfPageThumbnail[]>([]);
  const [backThumbs, setBackThumbs] = useState<PdfPageThumbnail[]>([]);
  const [frontPageCount, setFrontPageCount] = useState(0);
  const [backPageCount, setBackPageCount] = useState(0);
  const [reverseSecond, setReverseSecond] = useState(true);
  const [rotateBack180, setRotateBack180] = useState(false);
  const [stepCount, setStepCount] = useState(1);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  const loadSinglePdf = async (f: File) => {
    setSingleFile(f);
    setPreviewSheet(1);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await renderPdfPageThumbnails(f, { maxPages: 36, thumbWidth: 220 });
      setNupTotalPages(res.totalPages);
      setNupThumbs(res.thumbnails);
    } catch {
      setNupTotalPages(0);
      setNupThumbs([]);
    }
  };

  const loadFrontPdf = async (f: File) => {
    setFrontFile(f);
    setErrorMsg(null);
    try {
      const res = await renderPdfPageThumbnails(f, { maxPages: 24, thumbWidth: 160 });
      setFrontPageCount(res.totalPages);
      setFrontThumbs(res.thumbnails);
    } catch {
      setFrontPageCount(0);
      setFrontThumbs([]);
    }
  };

  const loadBackPdf = async (f: File) => {
    setBackFile(f);
    setErrorMsg(null);
    try {
      const res = await renderPdfPageThumbnails(f, { maxPages: 24, thumbWidth: 160 });
      setBackPageCount(res.totalPages);
      setBackThumbs(res.thumbnails);
    } catch {
      setBackPageCount(0);
      setBackThumbs([]);
    }
  };

  useEffect(() => {
    if (mode === 'alternate-mix') {
      if (initialFiles && initialFiles.length >= 2) {
        loadFrontPdf(initialFiles[0]);
        loadBackPdf(initialFiles[1]);
      } else if (initialFile) {
        loadFrontPdf(initialFile);
      }
    } else if (initialFile) {
      loadSinglePdf(initialFile);
    }
  }, [mode, initialFiles, initialFile]);

  // Compute Sheet Layout for Live Imposition Preview
  const sheetComputation = useMemo(() => {
    const count = Math.max(1, nupTotalPages);
    if (layoutType === 'booklet') {
      const paddedTotal = Math.ceil(count / 4) * 4;
      const numSheets = paddedTotal / 2;
      const safeSheet = Math.min(previewSheet, numSheets);
      const s = safeSheet - 1;
      const isFront = s % 2 === 0;
      const low = s + 1;
      const high = paddedTotal - s;
      const leftIdx = isFront ? high : low;
      const rightIdx = isFront ? low : high;
      return {
        totalSheets: numSheets,
        cols: 2,
        rows: 1,
        isLandscape: true,
        cells: [leftIdx, rightIdx],
      };
    }

    const n = pagesPerSheet;
    let cols = 2;
    let rows = 1;
    let defLandscape = true;
    if (n === 2) { cols = 2; rows = 1; defLandscape = true; }
    else if (n === 4) { cols = 2; rows = 2; defLandscape = false; }
    else if (n === 6) { cols = 3; rows = 2; defLandscape = true; }
    else if (n === 9) { cols = 3; rows = 3; defLandscape = false; }

    const isLandscape = orientation === 'auto' ? defLandscape : orientation === 'landscape';
    if (!isLandscape && n === 2) { cols = 1; rows = 2; }
    else if (!isLandscape && n === 6) { cols = 2; rows = 3; }

    const totalSheets = Math.ceil(count / n);
    const safeSheet = Math.min(previewSheet, totalSheets);
    const startPageIdx = (safeSheet - 1) * n + 1;
    const rawCells: (number | null)[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = fillDirection === 'vertical' ? c * rows + r : r * cols + c;
        const pNum = startPageIdx + k;
        rawCells.push(pNum <= count ? pNum : null);
      }
    }

    return {
      totalSheets,
      cols,
      rows,
      isLandscape,
      cells: rawCells,
    };
  }, [nupTotalPages, layoutType, pagesPerSheet, orientation, fillDirection, previewSheet]);

  // Compute Interleaved Preview Sequence for Alternate & Mix
  const interleavedPreview = useMemo(() => {
    if (!frontFile && !backFile) return [];
    const aCount = frontPageCount || frontThumbs.length;
    const bCount = backPageCount || backThumbs.length;
    const indicesA = Array.from({ length: aCount }, (_, i) => i + 1);
    let indicesB = Array.from({ length: bCount }, (_, i) => i + 1);
    if (reverseSecond) indicesB = [...indicesB].reverse();

    const seq: { source: 'Front' | 'Back'; pageNumber: number; thumb?: string; rotated?: boolean }[] = [];
    const step = Math.max(1, stepCount);
    let pa = 0;
    let pb = 0;
    while ((pa < indicesA.length || pb < indicesB.length) && seq.length < 16) {
      for (let k = 0; k < step && pa < indicesA.length; k++, pa++) {
        const pNum = indicesA[pa];
        seq.push({
          source: 'Front',
          pageNumber: pNum,
          thumb: frontThumbs.find((t) => t.pageNumber === pNum)?.dataUrl,
        });
      }
      for (let k = 0; k < step && pb < indicesB.length; k++, pb++) {
        const pNum = indicesB[pb];
        seq.push({
          source: 'Back',
          pageNumber: pNum,
          thumb: backThumbs.find((t) => t.pageNumber === pNum)?.dataUrl,
          rotated: rotateBack180,
        });
      }
    }
    return seq;
  }, [frontFile, backFile, frontPageCount, backPageCount, frontThumbs, backThumbs, reverseSecond, rotateBack180, stepCount]);

  const handleRunNUp = async () => {
    if (!singleFile) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: layoutType === 'booklet' ? 'Building Saddle-Stitch Booklet' : `Creating ${pagesPerSheet}-Up Sheet Layout`,
      status: `Arranging pages from "${singleFile.name}"...`,
      stage: 'Sheet Imposition',
    });

    try {
      updateProgress(50, 'Embedding vector pages onto target sheets...', 'Rendering Sheets');
      const outBytes = await createNUpOrBookletPDF(singleFile, {
        mode: layoutType,
        pagesPerSheet,
        sheetSize,
        orientation,
        fillDirection,
        marginPt,
        gutterPt,
        drawBorder,
      });

      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const tag = layoutType === 'booklet' ? 'booklet' : `${pagesPerSheet}up`;
      const outName = `${singleFile.name.replace(/\.pdf$/i, '')}_${tag}.pdf`;
      recordToolConversion('nup-pdf', singleFile.size);
      downloadBlob(blob, outName);
      setSuccessMsg(`Created "${outName}" cleanly.`);
      completeProgress('Sheet imposition complete!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to impose PDF layout.';
      setErrorMsg(msg);
      failProgress(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRunAlternateMix = async () => {
    if (!frontFile || !backFile) {
      setErrorMsg('Please select both Front Sides PDF and Back Sides PDF.');
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: 'Interleaving Front & Back PDFs',
      status: 'Alternating odd and even scanned pages...',
      stage: 'Page Interleaving',
    });

    try {
      updateProgress(55, 'Combining pages in duplex sequence...', 'Mixing Pages');
      const outBytes = await alternateMixPDFs(frontFile, backFile, {
        reverseSecondFile: reverseSecond,
        rotateSecondDeg: rotateBack180 ? 180 : 0,
        stepCount,
      });

      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const outName = `${frontFile.name.replace(/\.pdf$/i, '')}_duplex_mixed.pdf`;
      recordToolConversion('alternate-mix-pdf', frontFile.size + backFile.size);
      downloadBlob(blob, outName);
      setSuccessMsg(`Saved interleaved document "${outName}".`);
      completeProgress('Front and back pages interleaved!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to alternate & mix PDFs.';
      setErrorMsg(msg);
      failProgress(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tools
        </button>

        <div className="text-right">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
            {mode === 'nup' ? (
              <>
                <Grid2X2 className="w-5 h-5 text-blue-600" /> N-Up &amp; Booklet Imposition Studio
              </>
            ) : (
              <>
                <Shuffle className="w-5 h-5 text-blue-600" /> Alternate &amp; Mix PDFs (Duplex Scanner)
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'nup'
              ? 'Preview 2–9 pages per sheet or saddle-stitch spreads with custom gutters and fill order.'
              : 'Interleave odd front scans and even back scans with live sequence preview and 180° flip fix.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
        </div>
      )}

      {mode === 'nup' ? (
        !singleFile ? (
          <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center bg-white dark:bg-slate-900 hover:border-blue-500 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Grid2X2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              Upload a PDF for N-Up or Booklet Printing
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              See every sheet spread live before exporting your print-ready PDF.
            </p>
            <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer">
              <Upload className="w-4 h-4" /> Select PDF File
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) loadSinglePdf(f);
                }}
                className="hidden"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Controls Column */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
              <FilePreviewCard
                file={singleFile}
                onRemove={() => {
                  setSingleFile(null);
                  setNupThumbs([]);
                }}
                onReplace={loadSinglePdf}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLayoutType('nup');
                    setPreviewSheet(1);
                  }}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    layoutType === 'nup'
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                    <Grid2X2 className="w-4 h-4 text-blue-600" /> N-Up Grid (2 / 4 / 6 / 9)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Arrange multiple pages per sheet for handouts or slides.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLayoutType('booklet');
                    setPreviewSheet(1);
                  }}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    layoutType === 'booklet'
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-blue-600" /> Saddle-Stitch Booklet
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Auto-pairs spreads [N, 1], [2, N-1] to print double-sided &amp; fold.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {layoutType === 'nup' && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Pages per Sheet</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([2, 4, 6, 9] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setPagesPerSheet(n);
                            setPreviewSheet(1);
                          }}
                          className={`py-2 rounded-lg font-mono font-bold border cursor-pointer ${
                            pagesPerSheet === n
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Output Sheet Size</label>
                  <select
                    value={sheetSize}
                    onChange={(e) => setSheetSize(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="A4">A4</option>
                    <option value="LETTER">US Letter</option>
                    <option value="A3">A3</option>
                  </select>
                </div>

                {layoutType === 'nup' && (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Sheet Orientation</label>
                      <select
                        value={orientation}
                        onChange={(e) => setOrientation(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                      >
                        <option value="auto">Smart Auto</option>
                        <option value="landscape">Landscape</option>
                        <option value="portrait">Portrait</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Fill Direction</label>
                      <select
                        value={fillDirection}
                        onChange={(e) => setFillDirection(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                      >
                        <option value="horizontal">Horizontal (Left → Right)</option>
                        <option value="vertical">Vertical (Top → Bottom)</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span>Outer Margin</span>
                    <span className="font-mono tabular-nums text-blue-600">{marginPt} pt</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={marginPt}
                    onChange={(e) => setMarginPt(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span>Inner Cell Gutter</span>
                    <span className="font-mono tabular-nums text-blue-600">{gutterPt} pt</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={gutterPt}
                    onChange={(e) => setGutterPt(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={drawBorder}
                  onChange={(e) => setDrawBorder(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Draw page cell borders / fold guide lines
              </label>

              <button
                type="button"
                onClick={handleRunNUp}
                disabled={isProcessing}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isProcessing ? 'Generating Sheet Layout...' : 'Create & Download Imposed PDF'}
              </button>
            </div>

            {/* Live Sheet Imposition Spread Preview */}
            <div className="lg:col-span-6 bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col items-center space-y-4">
              <div className="w-full flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                <span className="font-bold">
                  Live Sheet Preview ({nupTotalPages} input pages → {sheetComputation.totalSheets} sheets)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewSheet((s) => Math.max(1, s - 1))}
                    disabled={previewSheet <= 1}
                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono tabular-nums font-semibold px-1">
                    Sheet {Math.min(previewSheet, sheetComputation.totalSheets)}/{sheetComputation.totalSheets}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewSheet((s) => Math.min(sheetComputation.totalSheets, s + 1))}
                    disabled={previewSheet >= sheetComputation.totalSheets}
                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                style={{
                  aspectRatio: sheetComputation.isLandscape ? '1.414 / 1' : '1 / 1.414',
                  padding: `${Math.max(4, marginPt * 0.45)}px`,
                  gap: `${Math.max(3, gutterPt * 0.45)}px`,
                  gridTemplateColumns: `repeat(${sheetComputation.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${sheetComputation.rows}, minmax(0, 1fr))`,
                }}
                className="w-full max-w-[440px] bg-white rounded-lg shadow-sm border border-slate-300 dark:border-slate-700 grid relative"
              >
                {layoutType === 'booklet' && (
                  <div className="absolute inset-y-2 left-1/2 border-l border-dashed border-blue-400 pointer-events-none" />
                )}
                {sheetComputation.cells.map((pNum, idx) => {
                  const thumb = pNum && pNum <= nupTotalPages ? nupThumbs.find((t) => t.pageNumber === pNum) : null;
                  return (
                    <div
                      key={idx}
                      className={`relative rounded flex items-center justify-center overflow-hidden bg-slate-50 ${
                        drawBorder ? 'border border-slate-300' : 'border border-transparent'
                      }`}
                    >
                      {pNum && pNum <= nupTotalPages ? (
                        <>
                          {thumb ? (
                            <img src={thumb.dataUrl} alt={`Page ${pNum}`} className="w-full h-full object-contain" />
                          ) : (
                            <span className="text-xs font-bold text-slate-500">Pg {pNum}</span>
                          )}
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-mono tabular-nums">
                            {pNum}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400">Blank</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span>1. Odd / Front-Side Scans PDF</span>
                  {frontPageCount > 0 && (
                    <span className="font-mono tabular-nums text-blue-600">{frontPageCount} pages</span>
                  )}
                </div>
                {frontFile ? (
                  <FilePreviewCard
                    file={frontFile}
                    onRemove={() => {
                      setFrontFile(null);
                      setFrontThumbs([]);
                      setFrontPageCount(0);
                    }}
                    onReplace={loadFrontPdf}
                  />
                ) : (
                  <label className="flex flex-col items-center justify-center py-6 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-500 text-xs text-slate-600 dark:text-slate-300">
                    <Upload className="w-5 h-5 mb-1.5 text-blue-600" />
                    <span>Select Front Pages PDF</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) loadFrontPdf(f);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span>2. Even / Back-Side Scans PDF</span>
                  {backPageCount > 0 && (
                    <span className="font-mono tabular-nums text-blue-600">{backPageCount} pages</span>
                  )}
                </div>
                {backFile ? (
                  <FilePreviewCard
                    file={backFile}
                    onRemove={() => {
                      setBackFile(null);
                      setBackThumbs([]);
                      setBackPageCount(0);
                    }}
                    onReplace={loadBackPdf}
                  />
                ) : (
                  <label className="flex flex-col items-center justify-center py-6 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-blue-500 text-xs text-slate-600 dark:text-slate-300">
                    <Upload className="w-5 h-5 mb-1.5 text-blue-600" />
                    <span>Select Back Pages PDF</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) loadBackPdf(f);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs">
              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reverseSecond}
                    onChange={(e) => setReverseSecond(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Reverse Back-Side PDF order
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rotateBack180}
                    onChange={(e) => setRotateBack180(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <RotateCw className="w-3.5 h-3.5 text-blue-600" /> Rotate Back Pages 180° (upside-down feeder)
                </label>
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <span>Switch every</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={stepCount}
                  onChange={(e) => setStepCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums text-center"
                />
                <span>page(s)</span>
              </label>
            </div>

            {/* Live Interleaved Output Sequence Preview */}
            {interleavedPreview.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Live Merged Page Sequence Preview (First {interleavedPreview.length} pages)
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    Total Output: {frontPageCount + backPageCount} pages
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
                  {interleavedPreview.map((item, idx) => (
                    <div
                      key={`${item.source}-${item.pageNumber}-${idx}`}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col items-center gap-1"
                    >
                      <div className="w-full aspect-[1/1.35] bg-slate-50 rounded overflow-hidden flex items-center justify-center">
                        {item.thumb ? (
                          <img
                            src={item.thumb}
                            alt={`${item.source} page ${item.pageNumber}`}
                            style={{ transform: item.rotated ? 'rotate(180deg)' : undefined }}
                            className="w-full h-full object-contain transition-transform"
                          />
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.source[0]}
                            {item.pageNumber}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono tabular-nums font-bold ${
                          item.source === 'Front' ? 'text-blue-600' : 'text-emerald-600'
                        }`}
                      >
                        #{idx + 1} · {item.source[0]}
                        {item.pageNumber}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleRunAlternateMix}
              disabled={isProcessing || !frontFile || !backFile}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isProcessing ? 'Interleaving Pages...' : 'Alternate & Mix PDFs & Download'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
