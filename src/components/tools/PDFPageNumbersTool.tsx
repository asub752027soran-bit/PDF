import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Upload,
  Hash,
  FileText,
  Download,
  SlidersHorizontal,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  addPageNumbersToPDF,
  addHeaderFooterToPDF,
  PagePlacement,
  PageNumbersOptions,
  renderPdfPageThumbnails,
  PdfPageThumbnail,
  toRomanNumeral,
  toAlphaLabel,
  parsePageSelection,
} from '../../utils/pdfAdvancedProcessor';
import { downloadBlob } from '../../utils/batchProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { FilePreviewCard } from '../common/FilePreviewCard';
import { useProgress } from '../../context/ProgressContext';

interface PDFPageNumbersToolProps {
  mode: 'page-numbers' | 'header-footer';
  onBack: () => void;
  initialFile?: File | null;
}

const PLACEMENTS: { id: PagePlacement; label: string }[] = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

export const PDFPageNumbersTool: React.FC<PDFPageNumbersToolProps> = ({
  mode: initialMode,
  onBack,
  initialFile,
}) => {
  const [activeMode, setActiveMode] = useState<'page-numbers' | 'header-footer'>(initialMode);
  const [file, setFile] = useState<File | null>(null);
  const [thumbs, setThumbs] = useState<PdfPageThumbnail[]>([]);
  const [previewPage, setPreviewPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  // Page numbers state
  const [format, setFormat] = useState<PageNumbersOptions['format']>('page-x-of-y');
  const [customTemplate, setCustomTemplate] = useState('Page {page} of {total}');
  const [placement, setPlacement] = useState<PagePlacement>('bottom-center');
  const [mirrorOddEven, setMirrorOddEven] = useState(false);
  const [withBackgroundBox, setWithBackgroundBox] = useState(true);
  const [startPage, setStartPage] = useState(1);
  const [startNumber, setStartNumber] = useState(1);

  // Header & Footer state
  const [headerLeft, setHeaderLeft] = useState('');
  const [headerCenter, setHeaderCenter] = useState('');
  const [headerRight, setHeaderRight] = useState('{date}');
  const [footerLeft, setFooterLeft] = useState('{filename}');
  const [footerCenter, setFooterCenter] = useState('');
  const [footerRight, setFooterRight] = useState('Page {page} of {total}');
  const [skipFirstPage, setSkipFirstPage] = useState(false);
  const activeSlotRef = useRef<
    'headerLeft' | 'headerCenter' | 'headerRight' | 'footerLeft' | 'footerCenter' | 'footerRight'
  >('footerRight');

  // Shared typography & filtering state
  const [pageSubset, setPageSubset] = useState<'all' | 'odd' | 'even' | 'custom'>('all');
  const [customRange, setCustomRange] = useState('1-5');
  const [fontFamily, setFontFamily] = useState<'Helvetica' | 'Times' | 'Courier'>('Helvetica');
  const [fontSize, setFontSize] = useState(11);
  const [isBold, setIsBold] = useState(false);
  const [colorHex, setColorHex] = useState('#334155');
  const [marginPt, setMarginPt] = useState(24);
  const [showDivider, setShowDivider] = useState(false);

  useEffect(() => {
    setActiveMode(initialMode);
  }, [initialMode]);

  const loadFile = async (f: File) => {
    setFile(f);
    setPreviewPage(1);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { totalPages: count, thumbnails } = await renderPdfPageThumbnails(f, {
        maxPages: 24,
        thumbWidth: 420,
      });
      setTotalPages(count || 1);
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

  const insertToken = (token: string) => {
    const target = activeSlotRef.current;
    const append = (cur: string) => (cur ? `${cur} ${token}` : token);
    if (target === 'headerLeft') setHeaderLeft(append);
    else if (target === 'headerCenter') setHeaderCenter(append);
    else if (target === 'headerRight') setHeaderRight(append);
    else if (target === 'footerLeft') setFooterLeft(append);
    else if (target === 'footerCenter') setFooterCenter(append);
    else setFooterRight(append);
  };

  const isPageIncluded = (pg: number) => {
    if (activeMode === 'page-numbers' && pg < startPage) return false;
    if (activeMode === 'header-footer' && skipFirstPage && pg === 1) return false;
    if (pageSubset === 'odd' && pg % 2 === 0) return false;
    if (pageSubset === 'even' && pg % 2 !== 0) return false;
    if (pageSubset === 'custom') {
      const allowed = parsePageSelection(customRange, totalPages);
      return allowed.includes(pg);
    }
    return true;
  };

  const getPreviewLabel = (pg: number) => {
    const effectiveTotal = Math.max(1, totalPages - (startPage - 1) + (startNumber - 1));
    const displayNum = startNumber + (pg - startPage);
    if (format === 'number') return String(displayNum);
    if (format === 'slash') return `${displayNum} / ${effectiveTotal}`;
    if (format === 'page-x') return `Page ${displayNum}`;
    if (format === 'roman') return toRomanNumeral(displayNum);
    if (format === 'roman-upper') return toRomanNumeral(displayNum).toUpperCase();
    if (format === 'alpha-upper') return toAlphaLabel(displayNum);
    if (format === 'custom') {
      return customTemplate
        .replace(/\{page\}/gi, String(displayNum))
        .replace(/\{total\}/gi, String(effectiveTotal));
    }
    return `Page ${displayNum} of ${effectiveTotal}`;
  };

  const expandTokenStr = (tpl: string, pg: number) =>
    tpl
      .replace(/\{page\}/gi, String(pg))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{date\}/gi, new Date().toISOString().split('T')[0])
      .replace(/\{filename\}/gi, (file?.name || 'document').replace(/\.pdf$/i, ''));

  const resolvedPlacement: PagePlacement = (() => {
    if (!mirrorOddEven || previewPage % 2 !== 0) return placement;
    if (placement.endsWith('left')) return placement.replace('left', 'right') as PagePlacement;
    if (placement.endsWith('right')) return placement.replace('right', 'left') as PagePlacement;
    return placement;
  })();

  const isMirrorActiveOnPreview = mirrorOddEven && previewPage % 2 === 0;
  const activeThumb = thumbs.find((t) => t.pageNumber === previewPage) || thumbs[0];
  const previewFontCss =
    fontFamily === 'Times'
      ? 'Georgia, "Times New Roman", serif'
      : fontFamily === 'Courier'
      ? '"JetBrains Mono", monospace'
      : 'inherit';

  const handleApply = async () => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const toolId = activeMode === 'page-numbers' ? 'page-numbers-pdf' : 'header-footer-pdf';
    startProgress({
      title: activeMode === 'page-numbers' ? 'Adding Page Numbers' : 'Applying Headers & Footers',
      status: `Stamping ${totalPages} page(s) in "${file.name}"...`,
      stage: 'PDF Typography Pass',
    });

    try {
      updateProgress(45, 'Embedding font metrics and page stamps...', 'Stamping Pages');
      let outBytes: Uint8Array;

      if (activeMode === 'page-numbers') {
        outBytes = await addPageNumbersToPDF(file, {
          format,
          customTemplate,
          placement,
          mirrorOddEven,
          withBackgroundBox,
          startPage,
          startNumber,
          pageSubset,
          customRange,
          fontFamily,
          fontSize,
          isBold,
          colorHex,
          marginPt,
          showDivider,
        });
      } else {
        outBytes = await addHeaderFooterToPDF(file, {
          headerLeft,
          headerCenter,
          headerRight,
          footerLeft,
          footerCenter,
          footerRight,
          skipFirstPage,
          mirrorEvenPages: mirrorOddEven,
          withBackgroundBox,
          pageSubset,
          customRange,
          fontFamily,
          fontSize,
          isBold,
          colorHex,
          marginPt,
          showDivider,
        });
      }

      updateProgress(90, 'Writing final PDF stream...', 'Finalizing PDF');
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const suffix = activeMode === 'page-numbers' ? 'numbered' : 'header_footer';
      const outName = `${file.name.replace(/\.pdf$/i, '')}_${suffix}.pdf`;
      recordToolConversion(toolId, file.size);
      downloadBlob(blob, outName);
      setSuccessMsg(`Saved "${outName}" (${totalPages} page${totalPages > 1 ? 's' : ''}).`);
      completeProgress('PDF updated and downloaded!');
    } catch (err: any) {
      const msg = err?.message || 'Unable to process PDF. Ensure the file is valid and unlocked.';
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
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tools
        </button>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActiveMode('page-numbers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeMode === 'page-numbers'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Page Numbers
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('header-footer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeMode === 'header-footer'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Header &amp; Footer
          </button>
        </div>

        <div className="text-right">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
            {activeMode === 'page-numbers' ? (
              <>
                <Hash className="w-5 h-5 text-blue-600" /> Page Numbers Studio
              </>
            ) : (
              <>
                <FileText className="w-5 h-5 text-blue-600" /> Header &amp; Footer Studio
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Facing-page book mirroring, Roman/Alphabet formats, cover skip &amp; live multi-page preview.
          </p>
        </div>
      </div>

      {!file ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center bg-white dark:bg-slate-900 hover:border-blue-500 transition-colors">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
            <Upload className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Select a PDF file to number or stamp
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Preview odd, even, and cover pages live before exporting.
          </p>
          <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer shadow-sm">
            <Upload className="w-4 h-4" /> Choose PDF File
            <input type="file" accept=".pdf,application/pdf" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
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

            {activeMode === 'page-numbers' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Numbering Style
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'number', label: '1, 2, 3' },
                      { id: 'page-x-of-y', label: 'Page 1 of N' },
                      { id: 'slash', label: '1 / N' },
                      { id: 'page-x', label: 'Page 1' },
                      { id: 'roman', label: 'i, ii, iii' },
                      { id: 'roman-upper', label: 'I, II, III' },
                      { id: 'alpha-upper', label: 'A, B, C' },
                      { id: 'custom', label: 'Custom' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormat(opt.id as any)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border text-left transition-colors cursor-pointer ${
                          format === opt.id
                            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {format === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Template (<code className="font-mono">{'{page}'}</code> and{' '}
                      <code className="font-mono">{'{total}'}</code>)
                    </label>
                    <input
                      type="text"
                      value={customTemplate}
                      onChange={(e) => setCustomTemplate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Position on Page
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mirrorOddEven}
                        onChange={(e) => setMirrorOddEven(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Mirror Odd/Even (Facing Pages)
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {PLACEMENTS.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setPlacement(pos.id)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          placement === pos.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Start Stamping at Page
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, totalPages)}
                      value={startPage}
                      onChange={(e) => setStartPage(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                    <span className="text-[11px] text-slate-500">Set to 2 to skip cover page</span>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      First Number Value
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={startNumber}
                      onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Click a token to insert into active box:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['{page}', '{total}', '{date}', '{filename}'].map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok)}
                        className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 cursor-pointer"
                      >
                        + {tok}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Header Slots</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Header Left"
                      value={headerLeft}
                      onFocus={() => { activeSlotRef.current = 'headerLeft'; }}
                      onChange={(e) => setHeaderLeft(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Header Center"
                      value={headerCenter}
                      onFocus={() => { activeSlotRef.current = 'headerCenter'; }}
                      onChange={(e) => setHeaderCenter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Header Right"
                      value={headerRight}
                      onFocus={() => { activeSlotRef.current = 'headerRight'; }}
                      onChange={(e) => setHeaderRight(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Footer Slots</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Footer Left"
                      value={footerLeft}
                      onFocus={() => { activeSlotRef.current = 'footerLeft'; }}
                      onChange={(e) => setFooterLeft(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Footer Center"
                      value={footerCenter}
                      onFocus={() => { activeSlotRef.current = 'footerCenter'; }}
                      onChange={(e) => setFooterCenter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Footer Right"
                      value={footerRight}
                      onFocus={() => { activeSlotRef.current = 'footerRight'; }}
                      onChange={(e) => setFooterRight(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipFirstPage}
                      onChange={(e) => setSkipFirstPage(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Skip cover page (Page 1)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mirrorOddEven}
                      onChange={(e) => setMirrorOddEven(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Mirror Left/Right on Even Pages
                  </label>
                </div>
              </div>
            )}

            {/* Toggle Advanced Typography & Range Controls */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {showAdvanced ? 'Hide Typography & Margin Controls' : 'Typography, Margins & Page Filter'}
              </button>

              {showAdvanced && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Font</label>
                    <select
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as any)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="Helvetica">Helvetica (Sans)</option>
                      <option value="Times">Times (Serif)</option>
                      <option value="Courier">Courier (Mono)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Size ({fontSize}pt)
                    </label>
                    <input
                      type="range"
                      min={8}
                      max={22}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Margin ({marginPt}pt)
                    </label>
                    <input
                      type="range"
                      min={12}
                      max={64}
                      value={marginPt}
                      onChange={(e) => setMarginPt(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Text Color</label>
                    <input
                      type="color"
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Apply to Pages</label>
                    <select
                      value={pageSubset}
                      onChange={(e) => setPageSubset(e.target.value as any)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="all">All Pages ({totalPages})</option>
                      <option value="odd">Odd Pages Only</option>
                      <option value="even">Even Pages Only</option>
                      <option value="custom">Custom Range</option>
                    </select>
                  </div>
                  {pageSubset === 'custom' && (
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Range</label>
                      <input
                        type="text"
                        value={customRange}
                        onChange={(e) => setCustomRange(e.target.value)}
                        placeholder="1-3, 5"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                  <div className="col-span-2 sm:col-span-3 flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isBold}
                        onChange={(e) => setIsBold(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Bold Weight
                    </label>
                    <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={withBackgroundBox}
                        onChange={(e) => setWithBackgroundBox(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      White Backdrop Box (clean readability)
                    </label>
                    <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showDivider}
                        onChange={(e) => setShowDivider(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Hairline Divider Rule
                    </label>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleApply}
              disabled={isProcessing}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isProcessing
                ? 'Processing PDF...'
                : activeMode === 'page-numbers'
                ? 'Apply Page Numbers & Download PDF'
                : 'Apply Header & Footer & Download PDF'}
            </button>
          </div>

          {/* Multi-Page Live Stamp Preview Column */}
          <div className="lg:col-span-5 bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col items-center space-y-3">
            <div className="w-full flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="font-bold">
                Live Preview · Page {previewPage} {previewPage % 2 === 0 ? '(Even)' : '(Odd)'}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  disabled={previewPage <= 1}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums font-semibold px-1">
                  {previewPage}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                  disabled={previewPage >= totalPages}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative w-full max-w-[360px] aspect-[1/1.414] bg-white rounded-lg shadow-sm border border-slate-300 dark:border-slate-700 overflow-hidden">
              {activeThumb ? (
                <img
                  src={activeThumb.dataUrl}
                  alt={`PDF page ${previewPage}`}
                  className="w-full h-full object-contain opacity-95"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  Page Preview
                </div>
              )}

              {!isPageIncluded(previewPage) ? (
                <div className="absolute inset-x-4 top-4 px-3 py-1.5 rounded-lg bg-slate-900/80 text-white text-[11px] font-semibold text-center">
                  Page {previewPage} is excluded by current cover-skip or page filter
                </div>
              ) : activeMode === 'page-numbers' ? (
                <>
                  {showDivider && (
                    <div
                      style={{
                        top: resolvedPlacement.startsWith('top') ? `${Math.max(12, marginPt * 0.45 + 16)}px` : undefined,
                        bottom: resolvedPlacement.startsWith('bottom') ? `${Math.max(12, marginPt * 0.45 + 16)}px` : undefined,
                        left: `${Math.max(8, marginPt * 0.45)}px`,
                        right: `${Math.max(8, marginPt * 0.45)}px`,
                      }}
                      className="absolute border-t border-slate-300 pointer-events-none"
                    />
                  )}
                  <div
                    style={{
                      color: colorHex,
                      fontWeight: isBold ? 700 : 500,
                      fontFamily: previewFontCss,
                      fontSize: `${Math.max(9, fontSize * 0.85)}px`,
                      top: resolvedPlacement.startsWith('top') ? `${Math.max(4, marginPt * 0.4)}px` : undefined,
                      bottom: resolvedPlacement.startsWith('bottom') ? `${Math.max(4, marginPt * 0.4)}px` : undefined,
                      left: resolvedPlacement.endsWith('left')
                        ? `${Math.max(6, marginPt * 0.45)}px`
                        : resolvedPlacement.endsWith('center')
                        ? '50%'
                        : undefined,
                      right: resolvedPlacement.endsWith('right') ? `${Math.max(6, marginPt * 0.45)}px` : undefined,
                      transform: resolvedPlacement.endsWith('center') ? 'translateX(-50%)' : undefined,
                    }}
                    className={`absolute px-1.5 py-0.5 rounded pointer-events-none whitespace-nowrap ${
                      withBackgroundBox ? 'bg-white/95 shadow-2xs' : ''
                    }`}
                  >
                    {getPreviewLabel(previewPage)}
                  </div>
                </>
              ) : (
                <>
                  {(headerLeft || headerCenter || headerRight) && (
                    <>
                      <div
                        style={{
                          color: colorHex,
                          fontWeight: isBold ? 700 : 500,
                          fontFamily: previewFontCss,
                          fontSize: `${Math.max(9, fontSize * 0.82)}px`,
                          top: `${Math.max(4, marginPt * 0.4)}px`,
                          left: `${Math.max(6, marginPt * 0.45)}px`,
                          right: `${Math.max(6, marginPt * 0.45)}px`,
                        }}
                        className="absolute flex justify-between gap-2 pointer-events-none"
                      >
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(isMirrorActiveOnPreview ? headerRight : headerLeft, previewPage)}
                        </span>
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(headerCenter, previewPage)}
                        </span>
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(isMirrorActiveOnPreview ? headerLeft : headerRight, previewPage)}
                        </span>
                      </div>
                      {showDivider && (
                        <div
                          style={{
                            top: `${Math.max(14, marginPt * 0.4 + 16)}px`,
                            left: `${Math.max(6, marginPt * 0.45)}px`,
                            right: `${Math.max(6, marginPt * 0.45)}px`,
                          }}
                          className="absolute border-t border-slate-300 pointer-events-none"
                        />
                      )}
                    </>
                  )}
                  {(footerLeft || footerCenter || footerRight) && (
                    <>
                      {showDivider && (
                        <div
                          style={{
                            bottom: `${Math.max(14, marginPt * 0.4 + 16)}px`,
                            left: `${Math.max(6, marginPt * 0.45)}px`,
                            right: `${Math.max(6, marginPt * 0.45)}px`,
                          }}
                          className="absolute border-t border-slate-300 pointer-events-none"
                        />
                      )}
                      <div
                        style={{
                          color: colorHex,
                          fontWeight: isBold ? 700 : 500,
                          fontFamily: previewFontCss,
                          fontSize: `${Math.max(9, fontSize * 0.82)}px`,
                          bottom: `${Math.max(4, marginPt * 0.4)}px`,
                          left: `${Math.max(6, marginPt * 0.45)}px`,
                          right: `${Math.max(6, marginPt * 0.45)}px`,
                        }}
                        className="absolute flex justify-between gap-2 pointer-events-none"
                      >
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(isMirrorActiveOnPreview ? footerRight : footerLeft, previewPage)}
                        </span>
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(footerCenter, previewPage)}
                        </span>
                        <span className={withBackgroundBox ? 'bg-white/90 px-1 rounded' : ''}>
                          {expandTokenStr(isMirrorActiveOnPreview ? footerLeft : footerRight, previewPage)}
                        </span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
