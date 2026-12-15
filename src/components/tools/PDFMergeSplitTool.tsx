import React, { useState, useEffect } from 'react';
import {
  Upload,
  Combine,
  Split,
  Trash2,
  MoveUp,
  MoveDown,
  ArrowLeft,
  RotateCw,
  RotateCcw,
  Layers,
  ArrowUpDown,
  Shuffle,
  AlertCircle,
  CopyPlus,
  FilePlus2,
  X,
} from 'lucide-react';
import { splitPDF, manipulatePDFPages, readFileAsArrayBuffer } from '../../utils/pdfProcessor';
import {
  mergePDFsAdvanced,
  renderPdfPageThumbnails,
  PdfPageThumbnail,
} from '../../utils/pdfAdvancedProcessor';
import { createZipArchive, downloadBlob } from '../../utils/batchProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { PDFDocument } from 'pdf-lib';
import { FilePreviewCard } from '../common/FilePreviewCard';
import { MultiFilePreviewList } from '../common/MultiFilePreviewList';
import { useProgress } from '../../context/ProgressContext';

interface PDFMergeSplitToolProps {
  mode: 'merge' | 'split' | 'organize';
  onBack: () => void;
  initialFiles?: File[] | null;
  initialFile?: File | null;
}

type SplitStrategy = 'visual' | 'ranges' | 'every-n' | 'odd-even';

export const PDFMergeSplitTool: React.FC<PDFMergeSplitToolProps> = ({
  mode,
  onBack,
  initialFiles,
  initialFile,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [perFileRanges, setPerFileRanges] = useState<Record<number, string>>({});
  const [normalizeMergeSize, setNormalizeMergeSize] = useState<'none' | 'A4' | 'LETTER'>('none');

  // Split state
  const [splitStrategy, setSplitStrategy] = useState<SplitStrategy>('ranges');
  const [splitRange, setSplitRange] = useState('1-3, 4-6');
  const [splitEveryN, setSplitEveryN] = useState<number>(1);
  const [splitOddEvenMode, setSplitOddEvenMode] = useState<'both-zip' | 'odd-only' | 'even-only'>('both-zip');
  const [selectedSplitPages, setSelectedSplitPages] = useState<number[]>([]);
  const [extractAsSeparate, setExtractAsSeparate] = useState<boolean>(false);

  // Organize & Shared Thumbnail state
  const [totalPagesCount, setTotalPagesCount] = useState<number>(0);
  const [thumbMap, setThumbMap] = useState<Record<number, string>>({});
  const [pagesList, setPagesList] = useState<{ origIndex: number; rotation: number }[]>([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();

  const loadThumbnailsForFile = async (targetFile: File) => {
    try {
      const buf = await readFileAsArrayBuffer(targetFile);
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const count = doc.getPageCount();
      setTotalPagesCount(count);

      if (mode === 'organize') {
        setPagesList(
          Array.from({ length: count }, (_, i) => ({
            origIndex: i,
            rotation: 0,
          }))
        );
      } else if (mode === 'split') {
        setSelectedSplitPages([]);
      }

      const { thumbnails } = await renderPdfPageThumbnails(targetFile, {
        maxPages: 36,
        thumbWidth: 180,
      });
      const map: Record<number, string> = {};
      thumbnails.forEach((t: PdfPageThumbnail) => {
        map[t.pageNumber - 1] = t.dataUrl;
      });
      setThumbMap(map);
    } catch (err) {
      console.error('Failed reading PDF pages/thumbnails:', err);
    }
  };

  const addFiles = async (incomingFiles: File[]) => {
    setErrorMsg(null);
    if (mode === 'merge') {
      setFiles((prev) => [...prev, ...incomingFiles]);
    } else if (incomingFiles.length > 0) {
      const target = incomingFiles[0];
      setFiles([target]);
      await loadThumbnailsForFile(target);
    }
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      addFiles(initialFiles);
    } else if (initialFile) {
      addFiles([initialFile]);
    }
  }, [initialFiles, initialFile]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await addFiles(Array.from(e.target.files));
    }
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
    if (mode !== 'merge') {
      setPagesList([]);
      setThumbMap({});
    }
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= files.length) return;
    const updated = [...files];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    setFiles(updated);
  };

  const sortFilesAlphabetical = (ascending = true) => {
    setFiles([...files].sort((a, b) => (ascending ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name))));
  };

  const reverseFileOrder = () => {
    setFiles([...files].reverse());
  };

  // Organize Controls
  const rotatePage = (index: number, angle: number) => {
    setPagesList((prev) =>
      prev.map((p, i) => (i === index ? { ...p, rotation: (p.rotation + angle + 360) % 360 } : p))
    );
  };

  const movePage = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= pagesList.length) return;
    const updated = [...pagesList];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    setPagesList(updated);
  };

  const duplicatePage = (index: number) => {
    setPagesList((prev) => {
      const copy = [...prev];
      copy.splice(index + 1, 0, { ...prev[index] });
      return copy;
    });
  };

  const insertBlankPageAfter = (index: number) => {
    setPagesList((prev) => {
      const copy = [...prev];
      copy.splice(index + 1, 0, { origIndex: -1, rotation: 0 });
      return copy;
    });
  };

  const removePage = (index: number) => {
    setPagesList((prev) => prev.filter((_, i) => i !== index));
  };

  const reverseAllPages = () => {
    setPagesList((prev) => [...prev].reverse());
  };

  const removeOddOrEvenPages = (kind: 'odd' | 'even') => {
    setPagesList((prev) => prev.filter((_, idx) => ((idx + 1) % 2 === 1 ? kind !== 'odd' : kind !== 'even')));
  };

  const handleOrganize = async () => {
    if (files.length === 0 || pagesList.length === 0) return;
    setIsProcessing(true);
    setErrorMsg(null);
    startProgress({
      title: 'Organizing & Transforming PDF Pages',
      status: `Applying sequence for ${pagesList.length} pages in "${files[0].name}"...`,
      stage: 'Re-arranging Structure',
      totalItems: pagesList.length,
      itemsProcessed: 0,
    });

    try {
      updateProgress(40, 'Applying page rotations, duplicates, blank pages & sequence...', 'Transforming Pages');
      const pagesInfo = pagesList.map((p) => ({
        pageIndex: p.origIndex,
        rotation: p.rotation,
      }));
      const resBytes = await manipulatePDFPages(files[0], pagesInfo);
      updateProgress(85, 'Compacting PDF streams...', 'Generating PDF');

      const blob = new Blob([resBytes], { type: 'application/pdf' });
      recordToolConversion('organize-pdf', files[0].size);
      downloadBlob(blob, `${files[0].name.replace(/\.pdf$/i, '')}_organized.pdf`);
      completeProgress(`Successfully organized ${pagesList.length} pages!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to organize PDF pages.');
      failProgress(err?.message || 'Failed to organize PDF pages.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMerge = async () => {
    setErrorMsg(null);
    if (files.length < 2) {
      setErrorMsg('Please select at least 2 PDF files to merge.');
      return;
    }
    setIsProcessing(true);
    startProgress({
      title: 'Merging PDF Documents',
      status: `Combining ${files.length} documents in exact sequence...`,
      stage: 'Initialization',
      totalItems: files.length,
      itemsProcessed: 0,
    });

    try {
      const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
      updateProgress(40, `Merging ${files.length} PDF documents...`, 'Merging Pages');
      const items = files.map((file, idx) => ({
        file,
        pageRange: perFileRanges[idx] || '',
      }));
      const mergedBytes = await mergePDFsAdvanced(items, { normalizePageSize: normalizeMergeSize });
      updateProgress(90, 'Generating combined document...', 'Finalizing PDF');

      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      recordToolConversion('merge-pdf', totalBytes);
      downloadBlob(blob, 'merged_document.pdf');
      completeProgress(`Merged ${files.length} PDF documents into one!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to merge PDFs. Please check file validity.');
      failProgress(err?.message || 'Failed to merge PDFs.');
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleSplitPage = (pageNum: number) => {
    setSelectedSplitPages((prev) =>
      prev.includes(pageNum) ? prev.filter((p) => p !== pageNum) : [...prev, pageNum].sort((a, b) => a - b)
    );
  };

  const handleSplit = async () => {
    if (files.length === 0) return;
    setErrorMsg(null);

    const targetFile = files[0];
    const maxPages = Math.max(1, totalPagesCount);

    setIsProcessing(true);
    startProgress({
      title: 'Splitting & Extracting PDF Pages',
      status: `Processing "${targetFile.name}"...`,
      stage: 'Parsing Pages',
    });

    try {
      const cleanName = targetFile.name.replace(/\.pdf$/i, '');

      if (splitStrategy === 'visual') {
        if (selectedSplitPages.length === 0) {
          throw new Error('Click at least one page thumbnail below to extract.');
        }
        if (extractAsSeparate) {
          const ranges = selectedSplitPages.map((p) => ({ start: p, end: p }));
          const results = await splitPDF(targetFile, ranges);
          recordToolConversion('split-pdf', targetFile.size);
          if (results.length === 1) {
            downloadBlob(new Blob([results[0].data], { type: 'application/pdf' }), results[0].name);
          } else {
            const zipBlob = await createZipArchive(results);
            downloadBlob(zipBlob, `${cleanName}_extracted_pages.zip`);
          }
          completeProgress(`Extracted ${results.length} separate PDF page(s)!`);
        } else {
          const pagesInfo = selectedSplitPages.map((p) => ({ pageIndex: p - 1, rotation: 0 }));
          const bytes = await manipulatePDFPages(targetFile, pagesInfo);
          recordToolConversion('split-pdf', targetFile.size);
          downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${cleanName}_extracted.pdf`);
          completeProgress(`Extracted ${selectedSplitPages.length} selected pages into 1 PDF!`);
        }
        return;
      }

      if (splitStrategy === 'odd-even') {
        const oddIndices: { pageIndex: number; rotation: number }[] = [];
        const evenIndices: { pageIndex: number; rotation: number }[] = [];
        for (let p = 1; p <= maxPages; p++) {
          if (p % 2 === 1) oddIndices.push({ pageIndex: p - 1, rotation: 0 });
          else evenIndices.push({ pageIndex: p - 1, rotation: 0 });
        }

        const outputs: { name: string; data: Uint8Array }[] = [];
        if ((splitOddEvenMode === 'both-zip' || splitOddEvenMode === 'odd-only') && oddIndices.length > 0) {
          outputs.push({ name: `${cleanName}_odd_pages.pdf`, data: await manipulatePDFPages(targetFile, oddIndices) });
        }
        if ((splitOddEvenMode === 'both-zip' || splitOddEvenMode === 'even-only') && evenIndices.length > 0) {
          outputs.push({ name: `${cleanName}_even_pages.pdf`, data: await manipulatePDFPages(targetFile, evenIndices) });
        }

        if (outputs.length === 0) throw new Error('No pages matched the odd/even filter.');
        recordToolConversion('split-pdf', targetFile.size);
        if (outputs.length === 1) {
          downloadBlob(new Blob([outputs[0].data], { type: 'application/pdf' }), outputs[0].name);
        } else {
          downloadBlob(await createZipArchive(outputs), `${cleanName}_odd_even.zip`);
        }
        completeProgress('Odd/Even split completed!');
        return;
      }

      let ranges: { start: number; end: number }[] = [];
      if (splitStrategy === 'every-n') {
        const step = Math.max(1, splitEveryN);
        for (let s = 1; s <= maxPages; s += step) {
          ranges.push({ start: s, end: Math.min(maxPages, s + step - 1) });
        }
      } else {
        ranges = splitRange
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
          .map((r) => {
            const parts = r.split('-').map((n) => Number(n.trim()));
            const start = parts[0];
            const end = parts.length > 1 ? parts[1] : start;
            if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1) return null;
            return { start: Math.min(start, end), end: Math.max(start, end) };
          })
          .filter((r): r is { start: number; end: number } => r !== null);
      }

      if (ranges.length === 0) {
        throw new Error('Please enter valid page numbers or ranges (e.g., 1-3, 4-6).');
      }

      updateProgress(45, `Extracting ${ranges.length} segment(s)...`, 'Extracting Pages');
      const splitResults = await splitPDF(targetFile, ranges);
      recordToolConversion('split-pdf', targetFile.size);

      updateProgress(85, 'Packaging split files...', 'Packaging Output');
      if (splitResults.length === 1) {
        downloadBlob(new Blob([splitResults[0].data], { type: 'application/pdf' }), splitResults[0].name);
      } else {
        const zipBlob = await createZipArchive(splitResults);
        downloadBlob(zipBlob, `${cleanName}_split.zip`);
      }

      completeProgress(`Successfully split PDF into ${splitResults.length} file${splitResults.length > 1 ? 's' : ''}!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to split PDF.');
      failProgress(err?.message || 'Failed to split PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tools
        </button>
        <div className="text-right">
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
            {mode === 'merge' ? (
              <>
                <Combine className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Merge PDF Files with Page Ranges
              </>
            ) : mode === 'split' ? (
              <>
                <Split className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Visual Split &amp; Extract PDF Pages
              </>
            ) : (
              <>
                <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Rearrange, Rotate, Duplicate &amp; Insert Pages
              </>
            )}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'merge'
              ? 'Combine multiple PDFs, specify optional page ranges per file, or standardize page dimensions.'
              : mode === 'split'
              ? 'Click thumbnails to extract pages, split every N pages, split odd/even, or extract custom ranges.'
              : 'Reorder thumbnails, rotate 90°, duplicate pages, insert blank sheets, or delete pages.'}
          </p>
        </div>
      </div>

      {/* Upload Zone */}
      <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center bg-white dark:bg-slate-800/80 hover:border-indigo-500 transition-all shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
          <Upload className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
          {mode === 'merge'
            ? 'Select PDF Files to Combine'
            : mode === 'split'
            ? 'Select a PDF File to Split or Extract'
            : 'Select a PDF File to Organize Visually'}
        </h3>
        <p className="text-xs text-slate-500 mb-4 max-w-sm mx-auto">
          Processed privately inside your browser with live page thumbnails.
        </p>
        <label className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm cursor-pointer transition-all">
          <Upload className="w-4 h-4" /> Browse PDF Files
          <input
            type="file"
            accept=".pdf,application/pdf"
            multiple={mode === 'merge'}
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-3 font-semibold">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-500 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {files.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200">
            <span>
              {mode === 'organize'
                ? `${files[0].name} — ${pagesList.length} pages in sequence`
                : mode === 'split'
                ? `${files[0].name} — ${totalPagesCount} pages`
                : `Merge Queue (${files.length} files)`}
            </span>

            {mode === 'merge' && files.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => sortFilesAlphabetical(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" /> A-Z
                </button>
                <button
                  onClick={() => sortFilesAlphabetical(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" /> Z-A
                </button>
                <button
                  onClick={reverseFileOrder}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" /> Reverse
                </button>
              </div>
            )}

            {mode === 'organize' && pagesList.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={reverseAllPages}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  Reverse Order
                </button>
                <button
                  type="button"
                  onClick={() => removeOddOrEvenPages('even')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  Drop Even Pages
                </button>
                <button
                  type="button"
                  onClick={() => removeOddOrEvenPages('odd')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  Drop Odd Pages
                </button>
              </div>
            )}

            <button
              onClick={() => {
                setFiles([]);
                setPagesList([]);
                setThumbMap({});
              }}
              className="text-rose-500 hover:underline cursor-pointer"
            >
              Clear All
            </button>
          </div>

          {mode === 'organize' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-[520px] overflow-y-auto p-1">
              {pagesList.map((page, idx) => (
                <div
                  key={`${idx}-${page.origIndex}`}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col justify-between text-xs space-y-2"
                >
                  <div className="relative aspect-[1/1.3] bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
                    <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-mono tabular-nums font-bold">
                      #{idx + 1}
                    </span>
                    {page.origIndex === -1 ? (
                      <span className="text-[11px] font-semibold text-slate-400">Blank Page</span>
                    ) : thumbMap[page.origIndex] ? (
                      <img
                        src={thumbMap[page.origIndex]}
                        alt={`Page ${page.origIndex + 1}`}
                        style={{ transform: `rotate(${page.rotation}deg)` }}
                        className="w-full h-full object-contain transition-transform"
                      />
                    ) : (
                      <span className="font-bold text-indigo-600">Page {page.origIndex + 1}</span>
                    )}
                  </div>

                  <div className="text-[10px] text-center text-slate-500 font-mono tabular-nums">
                    {page.origIndex === -1 ? 'Inserted Blank' : `Orig Pg ${page.origIndex + 1}`}
                    {page.rotation > 0 ? ` · ${page.rotation}°` : ''}
                  </div>

                  <div className="grid grid-cols-4 gap-1 pt-0.5">
                    <button
                      onClick={() => rotatePage(idx, -90)}
                      disabled={page.origIndex === -1}
                      title="Rotate Left 90°"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => rotatePage(idx, 90)}
                      disabled={page.origIndex === -1}
                      title="Rotate Right 90°"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => duplicatePage(idx)}
                      title="Duplicate Page"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 flex justify-center cursor-pointer"
                    >
                      <CopyPlus className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => insertBlankPageAfter(idx)}
                      title="Insert Blank Page After"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 flex justify-center cursor-pointer"
                    >
                      <FilePlus2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => movePage(idx, 'up')}
                      disabled={idx === 0}
                      title="Move Left/Up"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    >
                      <MoveUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => movePage(idx, 'down')}
                      disabled={idx === pagesList.length - 1}
                      title="Move Right/Down"
                      className="p-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    >
                      <MoveDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => removePage(idx)}
                      title="Delete Page"
                      className="col-span-2 p-1.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-600 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : mode === 'merge' ? (
            <div className="space-y-4">
              <MultiFilePreviewList
                files={files}
                onRemoveFile={removeFile}
                onMoveFile={moveFile}
                onClearAll={() => {
                  setFiles([]);
                  setPagesList([]);
                }}
                onSortAlphabetical={sortFilesAlphabetical}
                onReverseOrder={reverseFileOrder}
                title="Merge Queue & Visual Previews"
              />

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                <span className="block font-bold text-slate-800 dark:text-slate-200">
                  Advanced Merge Options (Optional Page Ranges &amp; Size Normalization)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {files.map((f, idx) => (
                    <div key={`${f.name}-${idx}`} className="flex items-center gap-2">
                      <span className="truncate flex-1 text-slate-600 dark:text-slate-300 font-medium">
                        {idx + 1}. {f.name}
                      </span>
                      <input
                        type="text"
                        placeholder="All pages (or 1-3, 5)"
                        value={perFileRanges[idx] || ''}
                        onChange={(e) =>
                          setPerFileRanges((prev) => ({ ...prev, [idx]: e.target.value }))
                        }
                        className="w-40 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px]"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Page Size Consistency:</span>
                  <select
                    value={normalizeMergeSize}
                    onChange={(e) => setNormalizeMergeSize(e.target.value as any)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    <option value="none">Keep Original Page Sizes</option>
                    <option value="A4">Normalize All Pages to A4</option>
                    <option value="LETTER">Normalize All Pages to US Letter</option>
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {files[0] && (
                <FilePreviewCard
                  file={files[0]}
                  onRemove={() => {
                    setFiles([]);
                    setThumbMap({});
                  }}
                  onReplace={(newF) => addFiles([newF])}
                />
              )}

              {/* Split Strategy Tabs */}
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                {[
                  { id: 'ranges', label: 'Custom Ranges' },
                  { id: 'visual', label: 'Visual Page Picker' },
                  { id: 'every-n', label: 'Split Every N Pages' },
                  { id: 'odd-even', label: 'Odd & Even Pages' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSplitStrategy(tab.id as SplitStrategy)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      splitStrategy === tab.id
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {splitStrategy === 'ranges' && (
                <div className="space-y-2 text-xs">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    Specify Page Ranges to Split (e.g., "1-2, 3-5, 6")
                  </label>
                  <input
                    type="text"
                    value={splitRange}
                    onChange={(e) => setSplitRange(e.target.value)}
                    placeholder="1-3, 4-6"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white"
                  />
                  <p className="text-[11px] text-slate-500">
                    Multi-part split outputs are packaged into a ZIP archive with each page sequence preserved.
                  </p>
                </div>
              )}

              {splitStrategy === 'every-n' && (
                <div className="space-y-2 text-xs">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    Create a separate PDF every N pages (set 1 to burst every single page)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, totalPagesCount)}
                      value={splitEveryN}
                      onChange={(e) => setSplitEveryN(Math.max(1, Number(e.target.value) || 1))}
                      className="w-28 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono tabular-nums"
                    />
                    <span className="text-slate-500">
                      Generates {Math.ceil(Math.max(1, totalPagesCount) / Math.max(1, splitEveryN))} file(s)
                    </span>
                  </div>
                </div>
              )}

              {splitStrategy === 'odd-even' && (
                <div className="flex flex-wrap gap-3 text-xs">
                  {[
                    { id: 'both-zip', label: 'Export Odd & Even PDFs (ZIP)' },
                    { id: 'odd-only', label: 'Extract Odd Pages Only (1, 3, 5...)' },
                    { id: 'even-only', label: 'Extract Even Pages Only (2, 4, 6...)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSplitOddEvenMode(opt.id as any)}
                      className={`px-3.5 py-2 rounded-lg font-semibold border cursor-pointer ${
                        splitOddEvenMode === opt.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {splitStrategy === 'visual' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      Click pages to extract ({selectedSplitPages.length} selected)
                    </span>
                    <label className="flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={extractAsSeparate}
                        onChange={(e) => setExtractAsSeparate(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      Save each selected page as a separate PDF (ZIP)
                    </label>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5 max-h-80 overflow-y-auto p-1">
                    {Array.from({ length: Math.min(totalPagesCount, 36) }, (_, idx) => {
                      const pNum = idx + 1;
                      const isSel = selectedSplitPages.includes(pNum);
                      return (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => toggleSplitPage(pNum)}
                          className={`p-1.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            isSel
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-indigo-300'
                          }`}
                        >
                          <div className="aspect-[1/1.35] bg-white rounded overflow-hidden flex items-center justify-center mb-1">
                            {thumbMap[idx] ? (
                              <img src={thumbMap[idx]} alt={`Page ${pNum}`} className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-[11px] font-bold text-slate-400">P{pNum}</span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums font-bold text-center text-slate-700 dark:text-slate-200">
                            Page {pNum}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Primary Action Button */}
          <div className="pt-2">
            {mode === 'merge' && (
              <button
                onClick={handleMerge}
                disabled={isProcessing || files.length < 2}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Combine className="w-4 h-4" />
                {isProcessing ? 'Merging in Exact Order...' : `Merge ${files.length} PDFs`}
              </button>
            )}

            {mode === 'split' && (
              <button
                onClick={handleSplit}
                disabled={isProcessing || files.length === 0}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Split className="w-4 h-4" />
                {isProcessing ? 'Splitting Document...' : 'Split / Extract PDF Pages'}
              </button>
            )}

            {mode === 'organize' && (
              <button
                onClick={handleOrganize}
                disabled={isProcessing || pagesList.length === 0}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                {isProcessing ? 'Applying Page Order...' : 'Save Organized PDF'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
