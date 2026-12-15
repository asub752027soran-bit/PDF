import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Upload,
  Crop,
  Maximize2,
  Download,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  cropOrResizePDF,
  detectPdfContentMargins,
  renderPdfPageThumbnails,
  PdfPageThumbnail,
  CropMarginsPct,
} from '../../utils/pdfAdvancedProcessor';
import { downloadBlob } from '../../utils/batchProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { FilePreviewCard } from '../common/FilePreviewCard';
import { useProgress } from '../../context/ProgressContext';

interface PDFCropResizeToolProps {
  onBack: () => void;
  initialFile?: File | null;
}

type DragHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' | null;
type UnitType = 'pct' | 'pt' | 'mm' | 'in';

export const PDFCropResizeTool: React.FC<PDFCropResizeToolProps> = ({ onBack, initialFile }) => {
  const [file, setFile] = useState<File | null>(null);
  const [thumbs, setThumbs] = useState<PdfPageThumbnail[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [previewPage, setPreviewPage] = useState(1);
  const [mode, setMode] = useState<'crop' | 'resize'>('crop');
  const [unit, setUnit] = useState<UnitType>('mm');

  // Primary / Odd margins (% from each edge)
  const [margins, setMargins] = useState<CropMarginsPct>({ top: 5, right: 5, bottom: 5, left: 5 });
  // Asymmetric odd/even support
  const [separateOddEven, setSeparateOddEven] = useState(false);
  const [evenMargins, setEvenMargins] = useState<CropMarginsPct>({ top: 5, right: 8, bottom: 5, left: 3 });

  // Resize page dimensions
  const [targetPageSize, setTargetPageSize] = useState<'A4' | 'LETTER' | 'LEGAL' | 'A3' | 'A5'>('A4');
  const [resizeOrientation, setResizeOrientation] = useState<'keep' | 'portrait' | 'landscape'>('keep');

  // Page filter
  const [applyTo, setApplyTo] = useState<'all' | 'odd' | 'even' | 'this' | 'custom'>('all');
  const [customRange, setCustomRange] = useState('1-3');

  // Interactive canvas dragging
  const stageRef = useRef<HTMLDivElement>(null);
  const [dragHandle, setDragHandle] = useState<DragHandle>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    init: CropMarginsPct;
  } | null>(null);

  const [isAutoDetecting, setIsAutoDetecting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  const loadFile = async (f: File) => {
    setFile(f);
    setPreviewPage(1);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { totalPages: pages, thumbnails } = await renderPdfPageThumbnails(f, {
        maxPages: 24,
        thumbWidth: 520,
      });
      setTotalPages(pages || 1);
      setThumbs(thumbnails);
    } catch {
      setTotalPages(1);
      setThumbs([]);
    }
  };

  useEffect(() => {
    if (initialFile) loadFile(initialFile);
  }, [initialFile]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) loadFile(f);
  };

  const activeThumb = thumbs.find((t) => t.pageNumber === previewPage) || thumbs[0];
  const pageWidthPt = activeThumb?.width || 595.28;
  const pageHeightPt = activeThumb?.height || 841.89;

  const isEditingEven = separateOddEven && previewPage % 2 === 0;
  const activeMargins = isEditingEven ? evenMargins : margins;
  const setActiveMargins = (next: CropMarginsPct) => {
    if (isEditingEven) setEvenMargins(next);
    else setMargins(next);
  };

  const clampMargins = (m: CropMarginsPct): CropMarginsPct => {
    const top = Math.max(0, Math.min(48, Number(m.top.toFixed(1))));
    const bottom = Math.max(0, Math.min(48 - Math.max(0, top - 40), Number(m.bottom.toFixed(1))));
    const left = Math.max(0, Math.min(48, Number(m.left.toFixed(1))));
    const right = Math.max(0, Math.min(48 - Math.max(0, left - 40), Number(m.right.toFixed(1))));
    // Keep at least 12% inner width & height
    return {
      top: top + bottom > 86 ? Math.max(0, 86 - bottom) : top,
      bottom,
      left: left + right > 86 ? Math.max(0, 86 - right) : left,
      right,
    };
  };

  const handlePointerDownHandle = (handle: DragHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setDragHandle(handle);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      init: { ...activeMargins },
    };
  };

  useEffect(() => {
    if (!dragHandle) return;
    const onMove = (e: PointerEvent) => {
      const stage = stageRef.current;
      const start = dragStartRef.current;
      if (!stage || !start) return;

      const rect = stage.getBoundingClientRect();
      const dxPct = ((e.clientX - start.clientX) / Math.max(rect.width, 1)) * 100;
      const dyPct = ((e.clientY - start.clientY) / Math.max(rect.height, 1)) * 100;
      const s = start.init;
      const next = { ...s };

      if (dragHandle === 'move') {
        const boxW = 100 - s.left - s.right;
        const boxH = 100 - s.top - s.bottom;
        const newLeft = Math.max(0, Math.min(100 - boxW, s.left + dxPct));
        const newTop = Math.max(0, Math.min(100 - boxH, s.top + dyPct));
        next.left = newLeft;
        next.right = 100 - boxW - newLeft;
        next.top = newTop;
        next.bottom = 100 - boxH - newTop;
      } else {
        if (dragHandle.includes('n')) next.top = s.top + dyPct;
        if (dragHandle.includes('s')) next.bottom = s.bottom - dyPct;
        if (dragHandle.includes('w')) next.left = s.left + dxPct;
        if (dragHandle.includes('e')) next.right = s.right - dxPct;
      }

      setActiveMargins(clampMargins(next));
    };

    const onUp = () => {
      setDragHandle(null);
      dragStartRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const handleAutoDetect = async () => {
    if (!file || isAutoDetecting) return;
    setIsAutoDetecting(true);
    setErrorMsg(null);
    try {
      const detected = await detectPdfContentMargins(file, previewPage);
      setActiveMargins(detected);
      setSuccessMsg(`Auto-detected tight content bounds on page ${previewPage}.`);
    } catch {
      setErrorMsg('Could not scan margins on this page.');
    } finally {
      setIsAutoDetecting(false);
    }
  };

  const formatUnitVal = (pct: number, totalPt: number) => {
    const pt = (pct / 100) * totalPt;
    if (unit === 'pct') return `${pct.toFixed(1)}%`;
    if (unit === 'pt') return `${Math.round(pt)} pt`;
    if (unit === 'mm') return `${Math.round((pt / 72) * 25.4)} mm`;
    return `${(pt / 72).toFixed(2)} in`;
  };

  const croppedW = pageWidthPt * ((100 - activeMargins.left - activeMargins.right) / 100);
  const croppedH = pageHeightPt * ((100 - activeMargins.top - activeMargins.bottom) / 100);

  const handleExecute = async () => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: mode === 'crop' ? 'Cropping PDF Margins' : 'Resizing PDF Pages',
      status: `Updating ${totalPages} page(s) in "${file.name}"...`,
      stage: 'Geometry Transform',
    });

    try {
      updateProgress(50, 'Applying exact PDF CropBox & MediaBox coordinates...', 'Processing Pages');
      const resolvedApplyTo = applyTo === 'this' ? 'custom' : applyTo;
      const resolvedRange = applyTo === 'this' ? String(previewPage) : customRange;

      const outBytes = await cropOrResizePDF(file, {
        mode,
        cropMarginsPct: margins,
        evenCropMarginsPct: separateOddEven ? evenMargins : undefined,
        targetPageSize,
        resizeOrientation,
        applyTo: resolvedApplyTo,
        customRange: resolvedRange,
      });

      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const outName = `${file.name.replace(/\.pdf$/i, '')}_${mode === 'crop' ? 'cropped' : targetPageSize.toLowerCase()}.pdf`;
      recordToolConversion('crop-pdf', file.size);
      downloadBlob(blob, outName);
      setSuccessMsg(`Saved "${outName}" successfully.`);
      completeProgress(mode === 'crop' ? 'PDF cropped and downloaded!' : 'PDF pages resized!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to transform PDF page dimensions.';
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

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMode('crop')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              mode === 'crop'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Crop className="w-3.5 h-3.5" /> Interactive Visual Crop
          </button>
          <button
            type="button"
            onClick={() => setMode('resize')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              mode === 'resize'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" /> Normalize Page Size
          </button>
        </div>

        <div className="text-right">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
            Crop &amp; Resize PDF Pages
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drag crop handles directly on pages, auto-trim whitespace, or set odd/even mirror gutters.
          </p>
        </div>
      </div>

      {!file ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center bg-white dark:bg-slate-900 hover:border-blue-500 transition-colors">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <Crop className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Upload a PDF to Crop Visually or Resize Paper
          </h3>
          <p className="text-xs text-slate-500 mb-5 max-w-md mx-auto">
            Drag handles directly on the canvas, auto-detect content bounds, or standardize mixed scans to A4 / US Letter.
          </p>
          <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer">
            <Upload className="w-4 h-4" /> Select PDF File
            <input type="file" accept=".pdf,application/pdf" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Visual Stage (Left 7 cols) */}
          <div className="lg:col-span-7 bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col items-center space-y-4">
            <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {mode === 'crop'
                    ? isEditingEven
                      ? `Even Pages Crop Box (Page ${previewPage})`
                      : separateOddEven
                      ? `Odd Pages Crop Box (Page ${previewPage})`
                      : `Drag Handles to Crop (Page ${previewPage})`
                    : `Target Sheet Preview (${targetPageSize})`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  disabled={previewPage <= 1}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 px-1.5 font-semibold">
                  {previewPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                  disabled={previewPage >= totalPages}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Next Page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Canvas Stage */}
            <div
              ref={stageRef}
              className="relative w-full max-w-[440px] bg-white rounded-lg shadow-sm border border-slate-300 dark:border-slate-700 overflow-hidden select-none touch-none"
              style={{ aspectRatio: `${pageWidthPt} / ${pageHeightPt}` }}
            >
              {activeThumb ? (
                <img
                  src={activeThumb.dataUrl}
                  alt={`PDF page ${previewPage}`}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  Loading Page {previewPage}...
                </div>
              )}

              {mode === 'crop' && (
                <>
                  {/* Darkened outside trim masks */}
                  <div
                    style={{ top: 0, left: 0, right: 0, height: `${activeMargins.top}%` }}
                    className="absolute bg-slate-950/35 pointer-events-none"
                  />
                  <div
                    style={{ bottom: 0, left: 0, right: 0, height: `${activeMargins.bottom}%` }}
                    className="absolute bg-slate-950/35 pointer-events-none"
                  />
                  <div
                    style={{
                      top: `${activeMargins.top}%`,
                      bottom: `${activeMargins.bottom}%`,
                      left: 0,
                      width: `${activeMargins.left}%`,
                    }}
                    className="absolute bg-slate-950/35 pointer-events-none"
                  />
                  <div
                    style={{
                      top: `${activeMargins.top}%`,
                      bottom: `${activeMargins.bottom}%`,
                      right: 0,
                      width: `${activeMargins.right}%`,
                    }}
                    className="absolute bg-slate-950/35 pointer-events-none"
                  />

                  {/* Draggable & Resizable Kept Box */}
                  <div
                    onPointerDown={(e) => handlePointerDownHandle('move', e)}
                    style={{
                      top: `${activeMargins.top}%`,
                      right: `${activeMargins.right}%`,
                      bottom: `${activeMargins.bottom}%`,
                      left: `${activeMargins.left}%`,
                    }}
                    className="absolute border-2 border-blue-600 cursor-move"
                  >
                    {/* Live Dimensions Readout Tag */}
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono tabular-nums font-bold pointer-events-none">
                      {Math.round((croppedW / 72) * 25.4)} × {Math.round((croppedH / 72) * 25.4)} mm
                    </span>

                    {/* 8 Resize Handles */}
                    {(
                      [
                        { h: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                        { h: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                        { h: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                        { h: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize' },
                        { h: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                        { h: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                        { h: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                        { h: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize' },
                      ] as { h: DragHandle; cls: string }[]
                    ).map((item) => (
                      <div
                        key={item.h}
                        onPointerDown={(e) => handlePointerDownHandle(item.h, e)}
                        className={`absolute w-3.5 h-3.5 rounded-sm bg-white border-2 border-blue-600 shadow-xs ${item.cls}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              <span>
                Original: {Math.round(pageWidthPt)}×{Math.round(pageHeightPt)} pt (
                {Math.round((pageWidthPt / 72) * 25.4)}×{Math.round((pageHeightPt / 72) * 25.4)} mm)
              </span>
              {mode === 'crop' && (
                <span className="text-blue-600 dark:text-blue-400 font-bold">
                  Output: {Math.round(croppedW)}×{Math.round(croppedH)} pt
                </span>
              )}
            </div>
          </div>

          {/* Controls Column (Right 5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <FilePreviewCard
              file={file}
              onRemove={() => {
                setFile(null);
                setThumbs([]);
              }}
              onReplace={loadFile}
            />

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

            {mode === 'crop' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleAutoDetect}
                    disabled={isAutoDetecting}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isAutoDetecting ? 'Scanning Ink...' : 'Auto-Detect Whitespace'}
                  </button>

                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
                    {(['mm', 'pt', 'in', 'pct'] as UnitType[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUnit(u)}
                        className={`px-2 py-1 rounded font-bold uppercase cursor-pointer ${
                          unit === u ? 'bg-white dark:bg-slate-900 text-blue-600' : 'text-slate-500'
                        }`}
                      >
                        {u === 'pct' ? '%' : u}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveMargins({ top: 5, right: 5, bottom: 5, left: 5 })}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  >
                    Trim 5%
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMargins({ top: 10, right: 4, bottom: 10, left: 4 })}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                  >
                    Strip Header/Footer (10%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMargins({ top: 0, right: 0, bottom: 0, left: 0 })}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={separateOddEven}
                    onChange={(e) => setSeparateOddEven(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Asymmetric Odd &amp; Even Book Gutters
                </label>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  {[
                    {
                      label: 'Top Trim',
                      key: 'top' as const,
                      val: activeMargins.top,
                      dim: pageHeightPt,
                    },
                    {
                      label: 'Bottom Trim',
                      key: 'bottom' as const,
                      val: activeMargins.bottom,
                      dim: pageHeightPt,
                    },
                    {
                      label: 'Left Trim',
                      key: 'left' as const,
                      val: activeMargins.left,
                      dim: pageWidthPt,
                    },
                    {
                      label: 'Right Trim',
                      key: 'right' as const,
                      val: activeMargins.right,
                      dim: pageWidthPt,
                    },
                  ].map((edge) => (
                    <div key={edge.label} className="space-y-1">
                      <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300">
                        <span>{edge.label}</span>
                        <span className="font-mono tabular-nums text-blue-600">
                          {formatUnitVal(edge.val, edge.dim)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={0.5}
                        value={edge.val}
                        onChange={(e) =>
                          setActiveMargins(
                            clampMargins({ ...activeMargins, [edge.key]: Number(e.target.value) })
                          )
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Target Paper Standard
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {(['A4', 'LETTER', 'LEGAL', 'A3', 'A5'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setTargetPageSize(sz)}
                        className={`py-2 rounded-lg font-bold border cursor-pointer ${
                          targetPageSize === sz
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Orientation Handling
                  </label>
                  <select
                    value={resizeOrientation}
                    onChange={(e) => setResizeOrientation(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="keep">Preserve Each Page Orientation</option>
                    <option value="portrait">Force All Pages Portrait</option>
                    <option value="landscape">Force All Pages Landscape</option>
                  </select>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Apply to Pages</label>
                <select
                  value={applyTo}
                  onChange={(e) => setApplyTo(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Pages ({totalPages})</option>
                  <option value="this">Current Page Only (Pg {previewPage})</option>
                  <option value="odd">Odd Pages Only</option>
                  <option value="even">Even Pages Only</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>
              {applyTo === 'custom' && (
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Page Range</label>
                  <input
                    type="text"
                    value={customRange}
                    onChange={(e) => setCustomRange(e.target.value)}
                    placeholder="1-3, 5"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExecute}
              disabled={isProcessing}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isProcessing
                ? 'Transforming PDF...'
                : mode === 'crop'
                ? 'Crop PDF Pages & Download'
                : `Normalize Pages to ${targetPageSize} & Download`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
