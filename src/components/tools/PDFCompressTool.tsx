import React, { useState, useEffect } from 'react';
import {
  Upload,
  Download,
  FileArchive,
  ArrowLeft,
  Sparkles,
  AlertCircle,
  RotateCcw,
  CheckCircle2,
  FileText,
  SlidersHorizontal,
  Eye,
} from 'lucide-react';
import {
  compressPDFDetailed,
  renderCompressedPageSample,
  CompressionLevel,
} from '../../utils/pdfProcessor';
import { createZipArchive, downloadBlob } from '../../utils/batchProcessor';
import { formatBytes } from '../../utils/imageProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { MultiFilePreviewList } from '../common/MultiFilePreviewList';
import { useProgress } from '../../context/ProgressContext';

interface PDFCompressToolProps {
  onBack: () => void;
  initialFile?: File | null;
  initialFiles?: File[] | null;
}

interface CompressionSummaryState {
  fileCount: number;
  origSize: number;
  newSize: number;
  savedPercent: number;
  methodLabel: string;
  pageCount: number;
  blob: Blob;
  fileName: string;
}

export const PDFCompressTool: React.FC<PDFCompressToolProps> = ({
  onBack,
  initialFile,
  initialFiles,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>('recommended');
  const [customDpi, setCustomDpi] = useState<number>(144);
  const [customQualityPct, setCustomQualityPct] = useState<number>(72);
  const [grayscaleImages, setGrayscaleImages] = useState<boolean>(false);
  const [preserveTextOnly, setPreserveTextOnly] = useState<boolean>(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<CompressionSummaryState | null>(null);

  // Live Page 1 Before/After Quality Preview State
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleData, setSampleData] = useState<{
    origPreviewUrl: string;
    compPreviewUrl: string;
    estimatedTotalBytes: number;
    pageCount: number;
  } | null>(null);
  const [previewSplitPct, setPreviewSplitPct] = useState(50);

  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      setFiles(initialFiles);
      setResultInfo(null);
      setErrorMessage(null);
    } else if (initialFile) {
      setFiles([initialFile]);
      setResultInfo(null);
      setErrorMessage(null);
    }
  }, [initialFile, initialFiles]);

  const activeFile = files[0] || null;

  // Debounced live before/after quality + size estimation on first queued PDF
  useEffect(() => {
    if (!activeFile) {
      setSampleData(null);
      return;
    }

    let cancelled = false;
    setSampleLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await renderCompressedPageSample(activeFile, {
          level: compressionLevel,
          preserveTextOnly,
          customDpi,
          customQuality: customQualityPct / 100,
          grayscaleImages,
        });
        if (!cancelled) setSampleData(res);
      } catch {
        if (!cancelled) setSampleData(null);
      } finally {
        if (!cancelled) setSampleLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeFile, compressionLevel, preserveTextOnly, customDpi, customQualityPct, grayscaleImages]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length === 0) return;

    const valid = picked.filter(
      (f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf'
    );
    if (valid.length === 0) {
      setErrorMessage('Please select valid PDF (.pdf) files.');
      return;
    }

    setFiles((prev) => [...prev, ...valid]);
    setResultInfo(null);
    setErrorMessage(null);
  };

  const handleCompress = async () => {
    if (files.length === 0 || isProcessing) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setResultInfo(null);

    startProgress({
      title: files.length > 1 ? `Compressing ${files.length} PDF Documents` : 'Compressing PDF Document',
      status: `Analyzing "${files[0].name}"...`,
      stage: 'Object Stream Analysis',
      indeterminate: false,
    });

    try {
      const outputs: { name: string; data: Uint8Array }[] = [];
      let totalOrig = 0;
      let totalComp = 0;
      let totalPages = 0;
      let usedMethod: 'structural' | 'rasterized' | 'original' = 'structural';

      for (let i = 0; i < files.length; i++) {
        const current = files[i];
        const result = await compressPDFDetailed(current, {
          level: compressionLevel,
          preserveTextOnly,
          customDpi,
          customQuality: customQualityPct / 100,
          grayscaleImages,
          onProgress: (percent, status, stage) => {
            const overall = Math.round(((i + percent / 100) / files.length) * 95);
            updateProgress(overall, `[${i + 1}/${files.length}] ${status}`, stage);
          },
        });

        const outName = `${current.name.replace(/\.pdf$/i, '')}_compressed.pdf`;
        outputs.push({ name: outName, data: result.data });
        totalOrig += result.originalSize;
        totalComp += result.compressedSize;
        totalPages += result.pageCount;
        if (result.method === 'rasterized') usedMethod = 'rasterized';
      }

      const savedPercent =
        totalOrig > 0 ? Math.max(0, Math.round(((totalOrig - totalComp) / totalOrig) * 100)) : 0;

      let finalBlob: Blob;
      let finalName: string;
      if (outputs.length === 1) {
        const bufferCopy = new Uint8Array(outputs[0].data).buffer;
        finalBlob = new Blob([bufferCopy], { type: 'application/pdf' });
        finalName = outputs[0].name;
      } else {
        finalBlob = await createZipArchive(outputs);
        finalName = 'compressed_pdfs.zip';
      }

      setResultInfo({
        fileCount: files.length,
        origSize: totalOrig,
        newSize: totalComp,
        savedPercent,
        methodLabel:
          preserveTextOnly || usedMethod === 'structural'
            ? 'Lossless Structural Optimization'
            : grayscaleImages
            ? 'Grayscale Image & Stream Optimization'
            : 'Custom / Image & Stream Optimization',
        pageCount: totalPages,
        blob: finalBlob,
        fileName: finalName,
      });

      recordToolConversion(
        'compress-pdf',
        totalOrig,
        `PDF Compressed (${savedPercent}% saved)`,
        `${formatBytes(totalOrig)} → ${formatBytes(totalComp)}`
      );

      downloadBlob(finalBlob, finalName);

      if (savedPercent > 0) {
        completeProgress(
          `Compressed ${files.length} PDF(s) by ${savedPercent}% (${formatBytes(totalOrig)} → ${formatBytes(totalComp)})`
        );
      } else {
        completeProgress(`PDF(s) already optimally compressed (${formatBytes(totalOrig)})`);
      }
    } catch (err: any) {
      console.error('Compression failed:', err);
      const message =
        err?.message || 'Failed to compress PDF. Please ensure all files are valid, uncorrupted PDFs.';
      setErrorMessage(message);
      failProgress(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadAgain = () => {
    if (!resultInfo) return;
    downloadBlob(resultInfo.blob, resultInfo.fileName);
  };

  const estimatedSavePct =
    activeFile && sampleData && activeFile.size > 0
      ? Math.max(0, Math.round(((activeFile.size - sampleData.estimatedTotalBytes) / activeFile.size) * 100))
      : null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tools
        </button>
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
            <FileArchive className="w-5 h-5 text-indigo-600" /> Compress PDF Studio
          </h2>
          <p className="text-xs text-slate-500">
            Fine-tune DPI, JPEG quality, grayscale conversion &amp; inspect live legibility before exporting.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Compression Error</p>
            <p className="mt-0.5 opacity-90">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {files.length === 0 ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-3xl p-10 text-center bg-white dark:bg-slate-900">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <Upload className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Choose PDF Document(s) to Compress
          </h3>
          <p className="text-xs text-slate-500 mb-5 max-w-md mx-auto">
            Upload one or multiple PDFs. Preview compressed Page 1 clarity and estimated savings in real time.
          </p>
          <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
            <Upload className="w-4 h-4" /> Select PDF File(s)
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Live Before vs. After Quality & Size Split Inspector */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-indigo-600" /> Page 1 Quality Split
              </span>
              {sampleData && activeFile && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  Est: ~{formatBytes(sampleData.estimatedTotalBytes)}
                  {estimatedSavePct !== null && estimatedSavePct > 0 ? ` (-${estimatedSavePct}%)` : ''}
                </span>
              )}
            </div>

            <div className="relative bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center min-h-[340px]">
              {sampleData ? (
                <div className="relative inline-block shadow-md border border-slate-300 dark:border-slate-700 bg-white overflow-hidden select-none">
                  <img
                    src={sampleData.origPreviewUrl}
                    alt="Original quality preview"
                    className="block max-h-[420px] w-auto"
                  />
                  {!preserveTextOnly && (
                    <img
                      src={sampleData.compPreviewUrl}
                      alt="Compressed quality preview"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      style={{ clipPath: `inset(0 0 0 ${previewSplitPct}%)` }}
                    />
                  )}
                  {!preserveTextOnly && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-indigo-600 pointer-events-none"
                      style={{ left: `${previewSplitPct}%` }}
                    >
                      <span className="absolute top-2 -left-11 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[9px] font-bold">
                        Orig
                      </span>
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-bold">
                        Out
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-xs text-slate-400">
                  {sampleLoading ? 'Rendering quality sample...' : 'Preview unavailable'}
                </span>
              )}
            </div>

            {!preserveTextOnly && sampleData && (
              <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-bold whitespace-nowrap">Compare:</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={previewSplitPct}
                  onChange={(e) => setPreviewSplitPct(Number(e.target.value))}
                  className="flex-1 accent-indigo-600"
                />
                <span className="font-mono tabular-nums w-10 text-right">{previewSplitPct}%</span>
              </div>
            )}

            {activeFile && sampleData && (
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Original</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatBytes(activeFile.size)}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Est. Output</div>
                  <div className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                    ~{formatBytes(sampleData.estimatedTotalBytes)}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Pages</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {sampleData.pageCount}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Batch File List & Advanced Compression Controls */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Compression Queue ({files.length} {files.length === 1 ? 'PDF' : 'PDFs'})
              </span>
              <label className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Add More PDFs
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <MultiFilePreviewList
              files={files}
              onRemoveFile={(idx) => {
                setFiles(files.filter((_, i) => i !== idx));
                setResultInfo(null);
              }}
              onMoveFile={(idx, dir) => {
                const target = dir === 'up' ? idx - 1 : idx + 1;
                if (target < 0 || target >= files.length) return;
                const copy = [...files];
                [copy[idx], copy[target]] = [copy[target], copy[idx]];
                setFiles(copy);
              }}
              onClearAll={() => {
                setFiles([]);
                setResultInfo(null);
              }}
              title="Selected PDF Documents"
            />

            {/* 4 Compression Presets */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                Compression Profile
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'extreme', title: 'Extreme', desc: '~75 DPI · 45% JPEG' },
                  { id: 'recommended', title: 'Balanced', desc: '~100 DPI · 70% JPEG' },
                  { id: 'light', title: 'High Clarity', desc: '~130 DPI · 85% JPEG' },
                  { id: 'custom', title: 'Custom DPI', desc: 'Exact DPI & Quality' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCompressionLevel(opt.id as CompressionLevel);
                      setResultInfo(null);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs cursor-pointer ${
                      compressionLevel === opt.id
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold">{opt.title}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom DPI & JPEG Quality Sliders */}
            {compressionLevel === 'custom' && !preserveTextOnly && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" /> Custom Resolution &amp; Image Quality
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Target DPI</span>
                      <span className="font-mono tabular-nums font-bold text-indigo-600">{customDpi} DPI</span>
                    </div>
                    <input
                      type="range"
                      min={72}
                      max={300}
                      step={6}
                      value={customDpi}
                      onChange={(e) => setCustomDpi(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">JPEG Quality</span>
                      <span className="font-mono tabular-nums font-bold text-indigo-600">{customQualityPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={95}
                      step={5}
                      value={customQualityPct}
                      onChange={(e) => setCustomQualityPct(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Extra Controls: Grayscale Images + Lossless Structure Only */}
            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={grayscaleImages}
                  disabled={preserveTextOnly}
                  onChange={(e) => {
                    setGrayscaleImages(e.target.checked);
                    setResultInfo(null);
                  }}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Convert Pages to Grayscale (Extra Size Savings)
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Removes color channels for noticeably smaller scanned reports and contracts.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveTextOnly}
                  onChange={(e) => {
                    setPreserveTextOnly(e.target.checked);
                    setResultInfo(null);
                  }}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    Lossless Structure Only (Keep Selectable Vector Text)
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Strips XMP metadata, embedded thumbnails, and unused streams without rasterizing text.
                  </p>
                </div>
              </label>
            </div>

            {resultInfo && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 text-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {resultInfo.savedPercent > 0
                          ? `Reduced by ${resultInfo.savedPercent}% across ${resultInfo.fileCount} file(s)`
                          : 'PDF(s) Already Optimally Compressed'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
                      {formatBytes(resultInfo.origSize)} → <strong>{formatBytes(resultInfo.newSize)}</strong> (
                      {resultInfo.pageCount} pages · {resultInfo.methodLabel})
                    </p>
                  </div>
                  <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadAgain}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {resultInfo.fileCount > 1 ? 'ZIP Archive' : 'Compressed PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFiles([]);
                      setResultInfo(null);
                      setErrorMessage(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Compress More</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleCompress}
              disabled={isProcessing}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Compressing {files.length} PDF(s)...
                </>
              ) : (
                <>
                  <FileArchive className="w-4 h-4" />
                  {files.length > 1 ? `Compress ${files.length} PDFs & Download ZIP` : 'Compress PDF & Download'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
