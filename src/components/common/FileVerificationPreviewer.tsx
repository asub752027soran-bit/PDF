import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { formatFileSize, renderPdfPagePreview } from '../../utils/previewGenerator';

export function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

export function isImageFile(file: File): boolean {
  return (
    file.type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|bmp|svg|ico|avif)$/i.test(file.name)
  );
}

export function isPreviewablePdfOrImage(file: File): boolean {
  return isPdfFile(file) || isImageFile(file);
}

interface FileVerificationPreviewerProps {
  isOpen: boolean;
  files: File[];
  onClose: () => void;
  onVerify?: () => void;
  toolName?: string;
}

interface CachedPage {
  dataUrl: string;
  totalPages: number;
  width: number;
  height: number;
}

export const FileVerificationPreviewer: React.FC<FileVerificationPreviewerProps> = ({
  isOpen,
  files,
  onClose,
  onVerify,
  toolName,
}) => {
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewSrc, setPreviewSrc] = useState<string>('');
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageCacheRef = useRef<Map<string, CachedPage>>(new Map());
  const activeFile = files[activeFileIndex] || files[0] || null;

  // Reset file index when files list changes
  useEffect(() => {
    if (isOpen) {
      setActiveFileIndex(0);
      setCurrentPage(1);
      setZoom(1);
      setRotation(0);
      pageCacheRef.current.clear();
    }
  }, [isOpen, files]);

  // Reset page & view transform when switching between batch files
  useEffect(() => {
    setCurrentPage(1);
    setZoom(1);
    setRotation(0);
    setTotalPages(1);
    setDimensions(null);
    setErrorMsg(null);
  }, [activeFileIndex]);

  // Escape key closes previewer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Load preview for active file / active PDF page
  useEffect(() => {
    if (!isOpen || !activeFile) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setErrorMsg(null);

    if (isImageFile(activeFile)) {
      setIsLoading(true);
      objectUrl = URL.createObjectURL(activeFile);
      const probe = new Image();
      probe.onload = () => {
        if (cancelled) return;
        setDimensions({
          width: probe.naturalWidth || probe.width,
          height: probe.naturalHeight || probe.height,
        });
        setPreviewSrc(objectUrl || '');
        setIsLoading(false);
      };
      probe.onerror = () => {
        if (cancelled) return;
        setErrorMsg('Unable to decode this image file for preview.');
        setPreviewSrc('');
        setIsLoading(false);
      };
      probe.src = objectUrl;
    } else if (isPdfFile(activeFile)) {
      const cacheKey = `${activeFile.name}_${activeFile.size}_${activeFile.lastModified}_${currentPage}`;
      const cached = pageCacheRef.current.get(cacheKey);
      if (cached) {
        setPreviewSrc(cached.dataUrl);
        setTotalPages(cached.totalPages);
        setDimensions({ width: Math.round(cached.width), height: Math.round(cached.height) });
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      renderPdfPagePreview(activeFile, currentPage, 1.3)
        .then((res) => {
          if (cancelled) return;
          pageCacheRef.current.set(cacheKey, res);
          setPreviewSrc(res.dataUrl);
          setTotalPages(res.totalPages);
          setDimensions({ width: Math.round(res.width), height: Math.round(res.height) });
        })
        .catch((err) => {
          if (cancelled) return;
          const msg = String(err?.message || '').toLowerCase();
          if (msg.includes('password') || msg.includes('encrypt')) {
            setErrorMsg('This PDF appears to be password-protected. Preview unlocks after decryption.');
          } else {
            setErrorMsg('Could not render PDF page preview. You may still proceed if the file is valid.');
          }
          setPreviewSrc('');
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isOpen, activeFile, currentPage]);

  if (!isOpen || !activeFile) return null;

  const pdfMode = isPdfFile(activeFile);
  const ext = activeFile.name.split('.').pop()?.toUpperCase() || 'FILE';

  const handleConfirm = () => {
    onVerify?.();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Verify ${activeFile.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              {pdfMode ? <FileText className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {activeFile.name}
                </h3>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                  {ext}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {formatFileSize(activeFile.size)}
                {dimensions && dimensions.width > 0 && ` • ${dimensions.width} × ${dimensions.height} px`}
                {pdfMode && totalPages > 0 && ` • ${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`}
                {toolName ? ` • Ready for ${toolName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {files.length > 1 && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg px-1.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 mr-1">
                <button
                  type="button"
                  onClick={() => setActiveFileIndex((i) => Math.max(0, i - 1))}
                  disabled={activeFileIndex <= 0}
                  aria-label="Previous file"
                  className="p-0.5 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1">
                  File {activeFileIndex + 1}/{files.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveFileIndex((i) => Math.min(files.length - 1, i + 1))}
                  disabled={activeFileIndex >= files.length - 1}
                  aria-label="Next file"
                  className="p-0.5 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close file preview"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Visual Preview Canvas */}
        <div className="flex-1 min-h-[280px] bg-slate-100 dark:bg-slate-950 overflow-auto p-4 sm:p-6 flex items-center justify-center relative">
          {isLoading ? (
            <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              <span className="text-xs font-semibold">
                {pdfMode ? `Rendering page ${currentPage}...` : 'Loading image preview...'}
              </span>
            </div>
          ) : errorMsg ? (
            <div className="max-w-sm text-center space-y-2 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{errorMsg}</p>
            </div>
          ) : previewSrc ? (
            <div
              className="transition-transform duration-150 flex items-center justify-center"
              style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            >
              <img
                src={previewSrc}
                alt={`Preview of ${activeFile.name}`}
                className="max-h-[54vh] max-w-full object-contain rounded-lg shadow-md bg-white select-none"
              />
            </div>
          ) : null}
        </div>

        {/* Compact Controls + Verification Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2">
            {/* Zoom */}
            <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 0.5}
                title="Zoom Out"
                className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold px-1.5 text-slate-700 dark:text-slate-200 min-w-[40px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2.5}
                title="Zoom In"
                className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Rotate */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Rotate 90°"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* PDF Page Switcher */}
            {pdfMode && totalPages > 1 && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || isLoading}
                  aria-label="Previous page"
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || isLoading}
                  aria-label="Next page"
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleConfirm}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verify &amp; Continue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
