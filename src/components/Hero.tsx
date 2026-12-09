import React from 'react';
import { FileText, Zap, BookOpen } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';

interface HeroProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onQuickSelect: (toolId: string) => void;
  onFilesSelected?: (files: File[]) => void;
  onOpenPage?: (pageName: string) => void;
}

export const Hero: React.FC<HeroProps> = ({
  onQuickSelect,
  onFilesSelected,
  onOpenPage,
}) => {
  const { t } = useLanguage();

  const handleFileDrop = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    if (onFilesSelected) {
      onFilesSelected(files);
    } else {
      onQuickSelect('universal-converter');
    }
  };

  return (
    <section aria-label="Introduction and Quick File Upload" className="space-y-4 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 px-1">
        <div className="space-y-1 max-w-3xl">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            Free Online PDF Editor, Converter &amp; Document Workstation
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Edit, compress, merge, split, OCR, convert Office files, restore blurry photos, and generate GST tax invoices privately inside your browser with zero sign-up or watermarks.
          </p>
        </div>

        <nav aria-label="Popular Quick Actions" className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-bold">
          <a
            href="/tool/edit-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('edit-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/80 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" /> Edit PDF
          </a>
          <a
            href="/tool/compress-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('compress-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" /> Compress PDF
          </a>
          {onOpenPage && (
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('blog');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" /> Guides
            </a>
          )}
        </nav>
      </div>

      {/* High Density Drag & Drop Area */}
      <div className="hero-dropzone h-36 sm:h-40 bg-white dark:bg-slate-900 border-2 border-dashed border-blue-300 dark:border-blue-800/80 rounded-2xl flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-white via-slate-50 to-blue-50/60 dark:from-slate-900 dark:to-slate-900/90 group hover:border-blue-500 transition-colors shrink-0 shadow-xs relative overflow-hidden">
        <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-4 z-10">
          <input
            type="file"
            multiple
            onChange={handleFileDrop}
            className="hidden"
          />
          <div className="w-11 h-11 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform mb-1 shadow-xs">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
            </svg>
          </div>
          <div className="text-center">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center justify-center gap-2">
              {t('heroTitle')}
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {t('autoDetect')}
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              {t('heroSub')}
            </p>
          </div>
        </label>
      </div>
    </section>
  );
};
