import React, { useState } from 'react';
import { FileText, Zap, BookOpen, Hash, Crop, Tag } from 'lucide-react';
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
    <section aria-label="Introduction and Quick File Upload" className="space-y-4 mb-4">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 px-1">
        <div className="space-y-1.5 max-w-3xl">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
            Simple &amp; Advanced PDF Tools — Edit, Merge, Crop &amp; Convert Online
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Work faster on PDFs, Word, Excel, and images directly inside your browser. Clean 1-click presets for everyday tasks plus precision tools like Bates numbering, N-Up booklets, cropping, page numbering, and grayscale flattening.
          </p>
        </div>

        <nav aria-label="Popular Quick Actions" className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-semibold">
          <a
            href="/tool/edit-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('edit-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" /> Edit PDF
          </a>
          <a
            href="/tool/compress-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('compress-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600" /> Compress
          </a>
          <a
            href="/tool/page-numbers-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('page-numbers-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Hash className="w-3.5 h-3.5 text-blue-600" /> Page Numbers
          </a>
          <a
            href="/tool/crop-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('crop-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Crop className="w-3.5 h-3.5 text-emerald-600" /> Crop PDF
          </a>
          <a
            href="/tool/bates-numbering-pdf"
            onClick={(e) => {
              e.preventDefault();
              onQuickSelect('bates-numbering-pdf');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0 hidden sm:inline-flex"
          >
            <Tag className="w-3.5 h-3.5 text-indigo-600" /> Bates
          </a>
          {onOpenPage && (
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('blog');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" /> Guides
            </a>
          )}
        </nav>
      </div>

      {/* High Density Drag & Drop Area */}
      <div className="hero-dropzone h-32 sm:h-36 bg-white dark:bg-slate-900 border-2 border-dashed border-blue-300 dark:border-blue-800/80 rounded-2xl flex flex-col items-center justify-center gap-2 group hover:border-blue-500 transition-colors shrink-0 relative overflow-hidden">
        <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-4 z-10">
          <input type="file" multiple onChange={handleFileDrop} className="hidden" />
          <div className="w-10 h-10 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform mb-1">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
          </div>
          <div className="text-center">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {t('heroTitle')} <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">· {t('autoDetect')}</span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{t('heroSub')}</p>
          </div>
        </label>
      </div>
    </section>
  );
};
