import React from 'react';
import { FileStack, ShieldCheck, Zap, Lock, Heart, FileText, HelpCircle, BookOpen, Mail, ShieldAlert } from 'lucide-react';
import { CategoryType } from '../types';
import { useLanguage } from '../lib/LanguageContext';

interface FooterProps {
  onSelectCategory: (cat: CategoryType) => void;
  onSelectTool: (toolId: string) => void;
  onOpenPage: (page: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectCategory,
  onSelectTool,
  onOpenPage,
}) => {
  const { t, getCategoryName, getToolName } = useLanguage();

  return (
    <footer className="w-full bg-slate-900 text-slate-300 border-t border-slate-800 pt-12 pb-8 mt-16 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pb-12 border-b border-slate-800 text-xs">
          <div className="flex items-start gap-3 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-white mb-1 text-sm">{t('feat_noAccountTitle')}</h4>
              <p className="text-slate-400 leading-relaxed">
                {t('feat_noAccountDesc')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-white mb-1 text-sm">{t('feat_secureTitle')}</h4>
              <p className="text-slate-400 leading-relaxed">
                {t('feat_secureDesc')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-white mb-1 text-sm">{t('feat_adsenseTitle')}</h4>
              <p className="text-slate-400 leading-relaxed">
                {t('feat_adsenseDesc')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-white mb-1 text-sm">{t('feat_batchTitle')}</h4>
              <p className="text-slate-400 leading-relaxed">
                {t('feat_batchDesc')}
              </p>
            </div>
          </div>
        </div>

        {/* Main Footer Column Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 py-12 border-b border-slate-800">
          
          {/* Brand Column */}
          <div className="col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/favicon.svg"
                alt="PDF Editfy – Free Online PDF Tools"
                width="32"
                height="32"
                className="w-8 h-8 rounded-lg shadow-xs object-cover"
              />
              <span className="font-extrabold text-xl tracking-tight text-white">
                PDF Editfy
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              {t('footerBrandDesc')}
            </p>
            <div className="pt-2 text-[11px] text-slate-500">
              {t('footerTrademarks')}
            </div>
          </div>

          {/* Popular Tools */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200 mb-4">
              {t('popularToolsTitle')}
            </h4>
            <ul className="space-y-2 text-xs">
              {[
                { id: 'edit-pdf', label: getToolName('edit-pdf', 'Edit PDF') },
                { id: 'merge-pdf', label: getToolName('merge-pdf', 'Merge PDF') },
                { id: 'compress-pdf', label: getToolName('compress-pdf', 'Compress PDF') },
                { id: 'pdf-to-word', label: getToolName('pdf-to-word', 'PDF to Word') },
                { id: 'image-converter', label: getToolName('image-converter', 'Image Converter') },
                { id: 'image-enhancer', label: getToolName('image-enhancer', 'Image Enhancer & Restorer') },
                { id: 'ocr-reader', label: getToolName('ocr-reader', 'OCR Text Extractor') },
                { id: 'gst-invoice-generator', label: getToolName('gst-invoice-generator', 'GST Invoice Generator') },
              ].map((item) => (
                <li key={item.id}>
                  <a
                    href={`/tool/${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectTool(item.id);
                    }}
                    className="hover:text-indigo-400 transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Tool Categories */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200 mb-4">
              {t('categoriesTitle')}
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button onClick={() => onSelectCategory('PDF Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('PDF Tools')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('Word Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('Word Tools')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('Excel Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('Excel Tools')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('PowerPoint Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('PowerPoint Tools')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('Image Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('Image Tools')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('Compression Tools')} className="hover:text-indigo-400 transition-colors">
                  {getCategoryName('Compression Tools')}
                </button>
              </li>
            </ul>
          </div>

          {/* Legal & Compliance Pages */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200 mb-4">
              {t('legalPolicyTitle')}
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="/about" onClick={(e) => { e.preventDefault(); onOpenPage('about'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <FileText className="w-3 h-3 text-slate-500" /> {t('aboutUs')}
                </a>
              </li>
              <li>
                <a href="/privacy" onClick={(e) => { e.preventDefault(); onOpenPage('privacy'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <ShieldAlert className="w-3 h-3 text-slate-500" /> {t('privacyPolicy')}
                </a>
              </li>
              <li>
                <a href="/terms" onClick={(e) => { e.preventDefault(); onOpenPage('terms'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <FileText className="w-3 h-3 text-slate-500" /> {t('termsConditions')}
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); onOpenPage('disclaimer'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-slate-500" /> {t('disclaimer')}
                </a>
              </li>
              <li>
                <a href="/faq" onClick={(e) => { e.preventDefault(); onOpenPage('faq'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <HelpCircle className="w-3 h-3 text-slate-500" /> {t('faqHelp')}
                </a>
              </li>
              <li>
                <a href="/blog" onClick={(e) => { e.preventDefault(); onOpenPage('blog'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <BookOpen className="w-3 h-3 text-slate-500" /> {t('blogKnowledge')}
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => { e.preventDefault(); onOpenPage('contact'); }} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                  <Mail className="w-3 h-3 text-slate-500" /> {t('contactSupport')}
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom High Density Status & Policy Bar */}
        <div className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[11px]">
            <button onClick={() => onOpenPage('about')} className="hover:text-slate-200 transition-colors">
              {t('aboutUs')}
            </button>
            <button onClick={() => onOpenPage('privacy')} className="hover:text-slate-200 transition-colors">
              {t('privacyPolicy')}
            </button>
            <button onClick={() => onOpenPage('terms')} className="hover:text-slate-200 transition-colors">
              {t('termsConditions')}
            </button>
            <button onClick={() => onOpenPage('contact')} className="hover:text-slate-200 transition-colors">
              {t('contactSupport')}
            </button>
            <button onClick={() => onOpenPage('admin')} className="hover:text-blue-400 text-blue-400 font-bold transition-colors flex items-center gap-1">
              Admin
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
            <span>100% Client-Side Browser Processing</span>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
          <p>© {new Date().getFullYear()} {t('copyrightText')}</p>
          <div className="flex items-center gap-3">
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:underline text-slate-400">
              Sitemap.xml
            </a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="hover:underline text-slate-400">
              Robots.txt
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
};
