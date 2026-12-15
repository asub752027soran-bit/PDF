import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  Upload,
  Layers,
  Tag,
  FileCode2,
  Download,
  AlertCircle,
  CheckCircle2,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  ShieldAlert,
  SlidersHorizontal,
  Eye,
} from 'lucide-react';
import {
  flattenAndGrayscalePDF,
  applyBatesNumberingPDFs,
  inspectPdfDocument,
  updatePdfMetadata,
  renderPdfPageThumbnails,
  PagePlacement,
  PdfMetadataPayload,
  PdfPageThumbnail,
} from '../../utils/pdfAdvancedProcessor';
import { createZipArchive, downloadBlob } from '../../utils/batchProcessor';
import { formatBytes } from '../../utils/imageProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { FilePreviewCard } from '../common/FilePreviewCard';
import { MultiFilePreviewList } from '../common/MultiFilePreviewList';
import { useProgress } from '../../context/ProgressContext';

interface PDFAdvanceUtilityToolProps {
  mode: 'flatten-grayscale' | 'bates' | 'metadata';
  onBack: () => void;
  initialFiles?: File[] | null;
  initialFile?: File | null;
}

export const PDFAdvanceUtilityTool: React.FC<PDFAdvanceUtilityToolProps> = ({
  mode,
  onBack,
  initialFiles,
  initialFile,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  // Shared PDF Inspection State (used by metadata & flatten-grayscale)
  const [docInfo, setDocInfo] = useState<PdfMetadataPayload | null>(null);

  // Flatten & Grayscale State + Live Split Preview
  const [actionPreset, setActionPreset] = useState<'flatten-forms' | 'grayscale' | 'both-print'>('grayscale');
  const [highContrastBw, setHighContrastBw] = useState(false);
  const [dpiPreset, setDpiPreset] = useState<'standard' | 'print'>('print');
  const [flattenThumbs, setFlattenThumbs] = useState<PdfPageThumbnail[]>([]);
  const [flattenTotalPages, setFlattenTotalPages] = useState(0);
  const [flattenPreviewPage, setFlattenPreviewPage] = useState(1);
  const [splitPct, setSplitPct] = useState(50);
  const [grayscalePreviewUrl, setGrayscalePreviewUrl] = useState<string | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Bates Numbering State
  const [prefix, setPrefix] = useState('CASE-');
  const [suffix, setSuffix] = useState('');
  const [startNumber, setStartNumber] = useState(1);
  const [digits, setDigits] = useState(5);
  const [batesPlacement, setBatesPlacement] = useState<PagePlacement>('bottom-right');
  const [batesFont, setBatesFont] = useState<'Courier' | 'Helvetica' | 'Times'>('Courier');
  const [batesFontSize, setBatesFontSize] = useState(10);
  const [batesColor, setBatesColor] = useState('#0f172a');
  const [batesMarginPt, setBatesMarginPt] = useState(22);
  const [withBgBox, setWithBgBox] = useState(true);
  const [mergeBatesPacket, setMergeBatesPacket] = useState(false);
  const [batesFirstThumb, setBatesFirstThumb] = useState<PdfPageThumbnail | null>(null);
  const [filePageCounts, setFilePageCounts] = useState<Record<string, number>>({});

  // Metadata Editor State
  const [metaTitle, setMetaTitle] = useState('');
  const [metaAuthor, setMetaAuthor] = useState('');
  const [metaSubject, setMetaSubject] = useState('');
  const [metaKeywords, setMetaKeywords] = useState('');
  const [metaCreator, setMetaCreator] = useState('');
  const [metaProducer, setMetaProducer] = useState('');
  const [deepSanitize, setDeepSanitize] = useState(true);

  const fileKey = (f: File) => `${f.name}_${f.size}_${f.lastModified}`;

  const loadInspectedFile = async (f: File) => {
    setFile(f);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDocInfo(null);
    setFlattenThumbs([]);
    setFlattenPreviewPage(1);
    setGrayscalePreviewUrl(null);

    try {
      const info = await inspectPdfDocument(f);
      setDocInfo(info);
      setMetaTitle(info.title);
      setMetaAuthor(info.author);
      setMetaSubject(info.subject);
      setMetaKeywords(info.keywords);
      setMetaCreator(info.creator);
      setMetaProducer(info.producer);

      if (mode === 'flatten-grayscale') {
        const res = await renderPdfPageThumbnails(f, { maxPages: 20, thumbWidth: 460 });
        setFlattenThumbs(res.thumbnails);
        setFlattenTotalPages(res.totalPages);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to inspect PDF structure.');
    }
  };

  useEffect(() => {
    if (mode === 'bates') {
      if (initialFiles && initialFiles.length > 0) setFiles(initialFiles);
      else if (initialFile) setFiles([initialFile]);
    } else if (initialFile) {
      loadInspectedFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, initialFiles, initialFile]);

  // Render live grayscale + S-curve canvas preview for Flatten/Grayscale mode
  useEffect(() => {
    if (mode !== 'flatten-grayscale') return;
    const activeThumb = flattenThumbs[flattenPreviewPage - 1];
    if (!activeThumb) {
      setGrayscalePreviewUrl(null);
      return;
    }
    if (actionPreset === 'flatten-forms') {
      setGrayscalePreviewUrl(activeThumb.dataUrl);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = offscreenCanvasRef.current || document.createElement('canvas');
      offscreenCanvasRef.current = canvas;
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let p = 0; p < data.length; p += 4) {
        let lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        if (highContrastBw) {
          lum = lum > 215 ? 255 : lum < 90 ? Math.max(0, lum * 0.7) : (lum - 90) * (255 / 125);
        }
        const v = Math.max(0, Math.min(255, Math.round(lum)));
        data[p] = v;
        data[p + 1] = v;
        data[p + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
      setGrayscalePreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.src = activeThumb.dataUrl;

    return () => {
      cancelled = true;
    };
  }, [mode, flattenThumbs, flattenPreviewPage, actionPreset, highContrastBw]);

  // Load Page 1 preview thumbnail & per-file page counts for Bates mode
  useEffect(() => {
    if (mode !== 'bates' || files.length === 0) {
      setBatesFirstThumb(null);
      return;
    }

    let cancelled = false;
    renderPdfPageThumbnails(files[0], { maxPages: 1, thumbWidth: 460 })
      .then((res) => {
        if (!cancelled) setBatesFirstThumb(res.thumbnails[0] || null);
      })
      .catch(() => {
        if (!cancelled) setBatesFirstThumb(null);
      });

    const missing = files.filter((f) => filePageCounts[fileKey(f)] === undefined);
    if (missing.length > 0) {
      Promise.all(
        missing.map(async (f) => {
          try {
            const info = await inspectPdfDocument(f);
            return [fileKey(f), info.pageCount] as const;
          } catch {
            return [fileKey(f), 0] as const;
          }
        })
      ).then((entries) => {
        if (cancelled) return;
        setFilePageCounts((prev) => {
          const next = { ...prev };
          for (const [k, count] of entries) next[k] = count;
          return next;
        });
      });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, files]);

  // Compute Bates Sequence Ranges Table across queued files
  const batesRangeRows = useMemo(() => {
    let cursor = startNumber;
    const fmt = (n: number) => `${prefix}${String(n).padStart(digits, '0')}${suffix}`;
    return files.map((f, idx) => {
      const count = filePageCounts[fileKey(f)] ?? 0;
      const startCode = fmt(cursor);
      const endNum = count > 0 ? cursor + count - 1 : cursor;
      const endCode = fmt(endNum);
      cursor += Math.max(count, 0);
      return {
        index: idx + 1,
        name: f.name,
        pages: count,
        rangeText: count > 1 ? `${startCode} → ${endCode}` : count === 1 ? startCode : 'Inspecting...',
      };
    });
  }, [files, filePageCounts, prefix, suffix, startNumber, digits]);

  const handleFlattenGrayscale = async () => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: actionPreset === 'flatten-forms' ? 'Flattening PDF Forms' : 'Converting PDF to Grayscale',
      status: `Processing "${file.name}"...`,
      stage: 'PDF Stream Pass',
    });

    try {
      const outBytes = await flattenAndGrayscalePDF(file, {
        flattenFormsOnly: actionPreset === 'flatten-forms',
        rasterFlattenAll: actionPreset === 'both-print',
        convertToGrayscale: actionPreset === 'grayscale' || actionPreset === 'both-print',
        highContrastBw,
        dpiPreset,
        onProgress: (pct, st) => updateProgress(pct, st, 'Rendering Pages'),
      });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const tag = actionPreset === 'flatten-forms' ? 'flattened' : 'grayscale';
      const outName = `${file.name.replace(/\.pdf$/i, '')}_${tag}.pdf`;
      recordToolConversion('flatten-grayscale-pdf', file.size);
      downloadBlob(blob, outName);
      setSuccessMsg(`Saved "${outName}".`);
      completeProgress('PDF processed and downloaded!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to process PDF.';
      setErrorMsg(msg);
      failProgress(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBatesStamp = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: 'Applying Bates Numbering',
      status: `Stamping ${files.length} document(s) starting at ${prefix}${String(startNumber).padStart(digits, '0')}${suffix}...`,
      stage: 'Legal Indexing',
    });

    try {
      updateProgress(50, 'Stamping sequential Bates identifiers...', 'Stamping Pages');
      const results = await applyBatesNumberingPDFs(files, {
        prefix,
        suffix,
        startNumber,
        digits,
        placement: batesPlacement,
        fontFamily: batesFont,
        fontSize: batesFontSize,
        colorHex: batesColor,
        marginPt: batesMarginPt,
        withBackgroundBox: withBgBox,
        mergeIntoSinglePdf: mergeBatesPacket,
      });

      const totalSize = files.reduce((s, f) => s + f.size, 0);
      recordToolConversion('bates-numbering-pdf', totalSize);

      if (results.length === 1) {
        downloadBlob(new Blob([results[0].data], { type: 'application/pdf' }), results[0].name);
        setSuccessMsg(`Downloaded "${results[0].name}".`);
      } else {
        const zipBlob = await createZipArchive(results);
        downloadBlob(zipBlob, 'bates_numbered_documents.zip');
        setSuccessMsg(`Downloaded ZIP with ${results.length} Bates-numbered PDFs.`);
      }
      completeProgress('Bates numbering complete!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to stamp Bates numbers.';
      setErrorMsg(msg);
      failProgress(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveMetadata = async (stripAll: boolean) => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    startProgress({
      title: stripAll ? (deepSanitize ? 'Deep Sanitizing PDF' : 'Stripping PDF Metadata') : 'Updating PDF Metadata',
      status: `Writing Info Dictionary for "${file.name}"...`,
      stage: 'Metadata Update',
    });

    try {
      updateProgress(55, 'Saving clean PDF catalog...', 'Finalizing');
      const outBytes = await updatePdfMetadata(
        file,
        {
          title: metaTitle,
          author: metaAuthor,
          subject: metaSubject,
          keywords: metaKeywords,
          creator: metaCreator,
          producer: metaProducer,
        },
        stripAll,
        stripAll && deepSanitize
      );
      const outName = `${file.name.replace(/\.pdf$/i, '')}_${stripAll ? 'clean_meta' : 'updated_meta'}.pdf`;
      recordToolConversion('pdf-metadata-editor', file.size);
      downloadBlob(new Blob([outBytes], { type: 'application/pdf' }), outName);
      if (stripAll) {
        setMetaTitle('');
        setMetaAuthor('');
        setMetaSubject('');
        setMetaKeywords('');
        setMetaCreator('');
        setMetaProducer('');
      }
      setSuccessMsg(`Saved "${outName}".`);
      completeProgress(stripAll ? 'Metadata stripped cleanly!' : 'PDF metadata saved!');
    } catch (err: any) {
      const msg = err?.message || 'Failed to update PDF metadata.';
      setErrorMsg(msg);
      failProgress(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  // Compute Bates overlay CSS position on the Page 1 live preview
  const batesPreviewCoords = useMemo(() => {
    const scaleFactor = batesFirstThumb ? 460 / Math.max(batesFirstThumb.width, 1) : 0.75;
    const marginPx = Math.max(6, Math.round(batesMarginPt * scaleFactor));
    const fontPx = Math.max(8, Math.round(batesFontSize * scaleFactor));
    const isTop = batesPlacement.startsWith('top');
    const isCenter = batesPlacement.endsWith('center');
    const isRight = batesPlacement.endsWith('right');
    return { marginPx, fontPx, isTop, isCenter, isRight };
  }, [batesFirstThumb, batesMarginPt, batesFontSize, batesPlacement]);

  const activeFlattenThumb = flattenThumbs[flattenPreviewPage - 1];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tools
        </button>

        <div className="text-right">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
            {mode === 'flatten-grayscale' ? (
              <>
                <Layers className="w-5 h-5 text-blue-600" /> Flatten PDF &amp; Grayscale Studio
              </>
            ) : mode === 'bates' ? (
              <>
                <Tag className="w-5 h-5 text-blue-600" /> Bates Numbering &amp; Legal Indexing
              </>
            ) : (
              <>
                <FileCode2 className="w-5 h-5 text-blue-600" /> PDF Structural Inspector &amp; Metadata
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'flatten-grayscale'
              ? 'Inspect interactive AcroForm fields, preview monochrome contrast split live, and flatten cleanly.'
              : mode === 'bates'
              ? 'Preview exact Bates stamp placement on Page 1 and track sequential ranges across multiple PDFs.'
              : 'Audit encryption, XMP streams, form fields, page geometry, or deep-sanitize metadata.'}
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

      {mode === 'bates' ? (
        <div className="space-y-5">
          <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-7 text-center bg-white dark:bg-slate-900">
            <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
              <Upload className="w-4 h-4" /> Add PDF Files for Bates Stamping
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                onChange={(e) => {
                  if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {files.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Live Page 1 Stamp Canvas Preview */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-600" /> Page 1 Live Stamp Preview
                  </span>
                  <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
                    {prefix}
                    {String(startNumber).padStart(digits, '0')}
                    {suffix}
                  </span>
                </div>

                <div className="relative bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center min-h-[340px]">
                  {batesFirstThumb ? (
                    <div className="relative inline-block shadow-md border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
                      <img
                        src={batesFirstThumb.dataUrl}
                        alt="First page Bates preview"
                        className="block max-h-[420px] w-auto select-none"
                      />
                      <div
                        className="absolute pointer-events-none font-bold whitespace-nowrap"
                        style={{
                          top: batesPreviewCoords.isTop ? `${batesPreviewCoords.marginPx}px` : undefined,
                          bottom: !batesPreviewCoords.isTop ? `${batesPreviewCoords.marginPx}px` : undefined,
                          left: batesPreviewCoords.isCenter
                            ? '50%'
                            : !batesPreviewCoords.isRight
                            ? `${batesPreviewCoords.marginPx}px`
                            : undefined,
                          right: batesPreviewCoords.isRight ? `${batesPreviewCoords.marginPx}px` : undefined,
                          transform: batesPreviewCoords.isCenter ? 'translateX(-50%)' : undefined,
                          fontSize: `${batesPreviewCoords.fontPx}px`,
                          fontFamily:
                            batesFont === 'Courier'
                              ? '"Courier New", Courier, monospace'
                              : batesFont === 'Times'
                              ? '"Times New Roman", Times, serif'
                              : 'Helvetica, Arial, sans-serif',
                          color: batesColor,
                          backgroundColor: withBgBox ? 'rgba(255,255,255,0.92)' : 'transparent',
                          border: withBgBox ? '1px solid rgba(203,213,225,0.9)' : 'none',
                          padding: withBgBox ? '1px 5px' : '0',
                        }}
                      >
                        {prefix}
                        {String(startNumber).padStart(digits, '0')}
                        {suffix}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Rendering preview...</span>
                  )}
                </div>
              </div>

              {/* Right: Controls + Queue + Multi-File Sequence Summary */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
                <MultiFilePreviewList
                  files={files}
                  onRemoveFile={(idx) => setFiles(files.filter((_, i) => i !== idx))}
                  onMoveFile={(idx, dir) => {
                    const target = dir === 'up' ? idx - 1 : idx + 1;
                    if (target < 0 || target >= files.length) return;
                    const copy = [...files];
                    [copy[idx], copy[target]] = [copy[target], copy[idx]];
                    setFiles(copy);
                  }}
                  onClearAll={() => setFiles([])}
                  title="Bates Sequence Queue"
                />

                {/* Multi-File Assigned Range Summary Table */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                    <span>Assigned Bates Range Summary</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      Total Pages: {batesRangeRows.reduce((s, r) => s + r.pages, 0)}
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                    {batesRangeRows.map((row) => (
                      <div key={`${row.index}-${row.name}`} className="px-3 py-2 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono tabular-nums text-slate-400 shrink-0">#{row.index}</span>
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">{row.name}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono tabular-nums text-slate-500">{row.pages} pg</span>
                          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                            {row.rangeText}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Numbering Pattern Controls */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Prefix</label>
                    <input
                      type="text"
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Start Number</label>
                    <input
                      type="number"
                      min={0}
                      value={startNumber}
                      onChange={(e) => setStartNumber(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Zero Padding</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={digits}
                      onChange={(e) => setDigits(Math.max(1, Math.min(10, Number(e.target.value) || 4)))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Suffix</label>
                    <input
                      type="text"
                      value={suffix}
                      onChange={(e) => setSuffix(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                </div>

                {/* Typography, Color, Placement & Margin */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Placement</label>
                    <select
                      value={batesPlacement}
                      onChange={(e) => setBatesPlacement(e.target.value as PagePlacement)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="bottom-center">Bottom Center</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                      <option value="top-center">Top Center</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Font Family</label>
                    <select
                      value={batesFont}
                      onChange={(e) => setBatesFont(e.target.value as 'Courier' | 'Helvetica' | 'Times')}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                    >
                      <option value="Courier">Courier (Monospace)</option>
                      <option value="Helvetica">Helvetica (Sans)</option>
                      <option value="Times">Times (Serif)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Size (<span className="font-mono tabular-nums">{batesFontSize}pt</span>)
                    </label>
                    <input
                      type="range"
                      min={8}
                      max={18}
                      value={batesFontSize}
                      onChange={(e) => setBatesFontSize(Number(e.target.value))}
                      className="w-full accent-blue-600 mt-2"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Margin (<span className="font-mono tabular-nums">{batesMarginPt}pt</span>)
                    </label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="range"
                        min={10}
                        max={56}
                        value={batesMarginPt}
                        onChange={(e) => setBatesMarginPt(Number(e.target.value))}
                        className="flex-1 accent-blue-600"
                      />
                      <input
                        type="color"
                        value={batesColor}
                        onChange={(e) => setBatesColor(e.target.value)}
                        className="w-7 h-7 rounded border border-slate-300 cursor-pointer shrink-0"
                        title="Stamp Text Color"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={withBgBox}
                      onChange={(e) => setWithBgBox(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Add crisp white label box behind Bates code
                  </label>
                  {files.length > 1 && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mergeBatesPacket}
                        onChange={(e) => setMergeBatesPacket(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Merge all stamped PDFs into one binder packet
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleBatesStamp}
                  disabled={isProcessing}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isProcessing ? 'Stamping Bates Codes...' : 'Apply Bates Numbering & Download'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : !file ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center bg-white dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            {mode === 'metadata'
              ? 'Upload a PDF to Inspect Structure or Edit Metadata'
              : 'Upload a PDF to Flatten Forms or Convert to Grayscale'}
          </h3>
          <p className="text-xs text-slate-500 mb-5">Runs 100% locally in your browser.</p>
          <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
            <Upload className="w-4 h-4" /> Choose PDF File
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) loadInspectedFile(f);
              }}
              className="hidden"
            />
          </label>
        </div>
      ) : mode === 'flatten-grayscale' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Live Split Comparison Preview Canvas */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                {actionPreset === 'flatten-forms' ? 'Original Page Preview' : 'Original vs. Monochrome Split'}
              </span>

              {flattenThumbs.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={flattenPreviewPage <= 1}
                    onClick={() => setFlattenPreviewPage((p) => Math.max(1, p - 1))}
                    className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono tabular-nums text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Page {flattenPreviewPage} / {flattenThumbs.length}
                    {flattenTotalPages > flattenThumbs.length ? ` (${flattenTotalPages} total)` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={flattenPreviewPage >= flattenThumbs.length}
                    onClick={() => setFlattenPreviewPage((p) => Math.min(flattenThumbs.length, p + 1))}
                    className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="relative bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center min-h-[360px]">
              {activeFlattenThumb ? (
                <div className="relative inline-block shadow-md border border-slate-300 dark:border-slate-700 bg-white overflow-hidden select-none">
                  {/* Base layer: Original Color */}
                  <img
                    src={activeFlattenThumb.dataUrl}
                    alt={`Original page ${flattenPreviewPage}`}
                    className="block max-h-[430px] w-auto"
                  />

                  {/* Top clipped layer: Live Grayscale / High-Contrast S-Curve */}
                  {actionPreset !== 'flatten-forms' && grayscalePreviewUrl && (
                    <img
                      src={grayscalePreviewUrl}
                      alt={`Grayscale preview page ${flattenPreviewPage}`}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      style={{
                        clipPath: `inset(0 0 0 ${splitPct}%)`,
                      }}
                    />
                  )}

                  {/* Vertical divider bar */}
                  {actionPreset !== 'flatten-forms' && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-blue-600 pointer-events-none"
                      style={{ left: `${splitPct}%` }}
                    >
                      <span className="absolute top-2 -left-12 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[9px] font-bold">
                        Orig
                      </span>
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold">
                        B&amp;W
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-xs text-slate-400">Rendering page preview...</span>
              )}
            </div>

            {actionPreset !== 'flatten-forms' && activeFlattenThumb && (
              <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-bold whitespace-nowrap">Split Line:</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  className="flex-1 accent-blue-600"
                />
                <span className="font-mono tabular-nums w-10 text-right">{splitPct}%</span>
              </div>
            )}
          </div>

          {/* Right: Detected AcroForm Fields & Controls */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <FilePreviewCard
              file={file}
              onRemove={() => {
                setFile(null);
                setDocInfo(null);
                setFlattenThumbs([]);
              }}
              onReplace={loadInspectedFile}
            />

            {/* Detected Interactive Form Fields Summary */}
            {docInfo && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Interactive AcroForm Fields Detected</span>
                  <span className="font-mono tabular-nums font-extrabold text-blue-600 dark:text-blue-400">
                    {docInfo.formFields.length} {docInfo.formFields.length === 1 ? 'field' : 'fields'}
                  </span>
                </div>
                {docInfo.formFields.length > 0 ? (
                  <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
                    {docInfo.formFields.slice(0, 24).map((ff, idx) => (
                      <span
                        key={`${ff.name}-${idx}`}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-700 dark:text-slate-300"
                      >
                        {ff.name} <span className="text-slate-400">({ff.type})</span>
                      </span>
                    ))}
                    {docInfo.formFields.length > 24 && (
                      <span className="text-[10px] text-slate-500">+{docInfo.formFields.length - 24} more</span>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No fillable form widgets found; grayscale or full raster flattening will bake all visual layers cleanly.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {[
                {
                  id: 'flatten-forms',
                  title: 'Flatten Forms Only (Vector)',
                  desc: 'Lock fillable fields into static text while keeping sharp vector fonts.',
                },
                {
                  id: 'grayscale',
                  title: 'Convert to Grayscale (B&W)',
                  desc: 'Strip color inks into crisp monochrome for clean laser printing or scans.',
                },
                {
                  id: 'both-print',
                  title: 'Full Flatten + Grayscale',
                  desc: 'Flatten forms, signatures, and annotations into monochrome print pages.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActionPreset(opt.id as any)}
                  className={`w-full p-3.5 rounded-xl border text-left cursor-pointer ${
                    actionPreset === opt.id
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <p className="font-bold text-xs text-slate-900 dark:text-white">{opt.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>

            {actionPreset !== 'flatten-forms' && (
              <div className="space-y-3 pt-1 text-xs">
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highContrastBw}
                    onChange={(e) => setHighContrastBw(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Boost contrast (S-curve cleans shaded paper backgrounds &amp; sharpens ink)
                </label>

                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Output Resolution</span>
                  <select
                    value={dpiPreset}
                    onChange={(e) => setDpiPreset(e.target.value as any)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    <option value="print">High Clarity (Print Quality)</option>
                    <option value="standard">Compact File Size</option>
                  </select>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleFlattenGrayscale}
              disabled={isProcessing}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isProcessing ? 'Processing PDF...' : 'Process & Download PDF'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <FilePreviewCard
              file={file}
              onRemove={() => {
                setFile(null);
                setDocInfo(null);
              }}
              onReplace={loadInspectedFile}
            />

            {/* PDF Structural Inspector Summary Bar */}
            {docInfo && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Pages &amp; Size</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                    {docInfo.pageCount} pg · {formatBytes(docInfo.fileSizeBytes)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Security</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                    {docInfo.isEncrypted ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-amber-600" /> Encrypted
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-emerald-600" /> Unlocked
                      </>
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">XMP Stream</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {docInfo.hasXmpMetadata ? 'Embedded XMP Present' : 'None Detected'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">AcroForm Fields</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                    {docInfo.formFields.length} fields
                  </div>
                </div>
              </div>
            )}

            {/* Metadata Fields Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {[
                { label: 'Document Title', val: metaTitle, set: setMetaTitle },
                { label: 'Author', val: metaAuthor, set: setMetaAuthor },
                { label: 'Subject / Description', val: metaSubject, set: setMetaSubject },
                { label: 'Keywords (comma separated)', val: metaKeywords, set: setMetaKeywords },
                { label: 'Creator Application', val: metaCreator, set: setMetaCreator },
                { label: 'PDF Producer', val: metaProducer, set: setMetaProducer },
              ].map((field) => (
                <div key={field.label}>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{field.label}</label>
                  <input
                    type="text"
                    value={field.val}
                    onChange={(e) => field.set(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>

            {/* Deep Privacy Scrub Option */}
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/80 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={deepSanitize}
                onChange={(e) => setDeepSanitize(e.target.checked)}
                className="mt-0.5 rounded border-rose-300 text-rose-600"
              />
              <div>
                <span className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                  Deep Privacy Scrub when Stripping (Metadata + Flatten Forms + Remove JS Actions)
                </span>
                <p className="text-[11px] text-rose-700/90 dark:text-rose-300/80 mt-0.5">
                  Removes XMP streams, Info dictionary, OpenAction/AA scripts, PieceInfo, and flattens interactive form fields.
                </p>
              </div>
            </label>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleSaveMetadata(false)}
                disabled={isProcessing}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Save Updated Metadata &amp; Download
              </button>
              <button
                type="button"
                onClick={() => handleSaveMetadata(true)}
                disabled={isProcessing}
                className="px-5 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center justify-center gap-2 hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> {deepSanitize ? 'Deep Scrub & Strip All' : 'Strip All Metadata'}
              </button>
            </div>
          </div>

          {/* Per-Page Dimensions & Form Fields Structural Audit */}
          {docInfo && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>Per-Page Geometry &amp; Paper Standards</span>
                  <span className="font-mono tabular-nums text-slate-500">{docInfo.pages.length} pages</span>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-2 font-bold">Page</th>
                        <th className="px-4 py-2 font-bold">Points (pt)</th>
                        <th className="px-4 py-2 font-bold">Millimeters (mm)</th>
                        <th className="px-4 py-2 font-bold">Paper Standard</th>
                        <th className="px-4 py-2 font-bold">Rotation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {docInfo.pages.map((pg) => (
                        <tr key={pg.pageNumber}>
                          <td className="px-4 py-2 font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                            {pg.pageNumber}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {pg.widthPt} × {pg.heightPt}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {pg.widthMm} × {pg.heightMm}
                          </td>
                          <td className="px-4 py-2 font-semibold text-slate-700 dark:text-slate-300">
                            {pg.paperGuess}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-slate-500">{pg.rotationDeg}°</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>Detected Form Fields</span>
                  <span className="font-mono tabular-nums text-slate-500">{docInfo.formFields.length}</span>
                </div>
                <div className="max-h-64 overflow-y-auto p-3 space-y-1.5 text-[11px]">
                  {docInfo.formFields.length === 0 ? (
                    <p className="text-slate-500 text-center py-6">No interactive AcroForm fields found.</p>
                  ) : (
                    docInfo.formFields.map((ff, idx) => (
                      <div
                        key={`${ff.name}-${idx}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                      >
                        <span className="font-mono truncate text-slate-800 dark:text-slate-200">{ff.name}</span>
                        <span className="text-[10px] font-semibold text-slate-500 shrink-0">{ff.type}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
