import React, { useState } from 'react';
import {
  Search,
  Moon,
  Sun,
  Clock,
  ChevronDown,
  X,
  ArrowRight,
  Check,
  Languages,
  Share2,
  Menu
} from 'lucide-react';
import { TOOLS } from '../data/toolsData';
import { CategoryType } from '../types';
import { LANGUAGES, LanguageCode } from '../data/translations';
import { useLanguage } from '../lib/LanguageContext';

interface HeaderProps {
  currentCategory: CategoryType;
  activeToolId?: string | null;
  onSelectCategory: (category: CategoryType) => void;
  onSelectTool: (toolId: string) => void;
  onOpenAdmin: (tabId?: string) => void;
  recentlyUsed: string[];
  onClearRecentlyUsed?: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  onGoHome: () => void;
  currentLanguage?: LanguageCode;
  onSelectLanguage?: (lang: LanguageCode) => void;
  onOpenQuickSearch?: () => void;
  onOpenPage?: (pageName: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeToolId,
  onSelectCategory,
  onSelectTool,
  recentlyUsed,
  onClearRecentlyUsed,
  searchQuery,
  setSearchQuery,
  darkMode,
  setDarkMode,
  onGoHome,
  currentLanguage: propCurrentLanguage,
  onSelectLanguage,
  onOpenQuickSearch,
  onOpenPage,
}) => {
  const [showRecentDropdown, setShowRecentDropdown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const { currentLanguage: ctxLanguage, setLanguage, t } = useLanguage();
  const activeLanguage: LanguageCode = propCurrentLanguage ?? ctxLanguage;

  const handleLanguageChange = (lang: LanguageCode) => {
    try {
      localStorage.setItem('pdfeditfy_lang', lang);
    } catch {
      // Ignore storage errors in restricted environments
    }
    setLanguage(lang);
    onSelectLanguage?.(lang);
  };

  const handleShare = async () => {
    const shareTitle = document.title || 'pdfeditfy.com - Free Online PDF, Word & Document Tools';
    const shareText = 'Check out pdfeditfy.com for fast, secure, and private PDF editing, conversions, compression, and document tools with zero signup!';
    const currentUrl = window.location.href;

    const shareData = {
      title: shareTitle,
      text: shareText,
      url: currentUrl,
    };

    // Use native Web Share API if available
    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') {
          return; // User cancelled share modal
        }
      }
    }

    // Fallback: Copy link to clipboard with responsive feedback
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = currentUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2200);
    } catch {
      // Ignore clipboard write errors
    }
  };

  const recentTools = TOOLS.filter((tItem) => recentlyUsed.includes(tItem.id));

  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-40 transition-colors">
      <div className="h-16 flex items-center justify-between px-4 sm:px-6 lg:px-8">
      
      {/* Brand & Logo */}
      <a
        href="/"
        onClick={(e) => {
          e.preventDefault();
          setMobileMenuOpen(false);
          onGoHome();
        }}
        className="flex items-center gap-2.5 cursor-pointer shrink-0"
      >
        <img
          src="/favicon.svg"
          alt="PDF Editfy – Free Online PDF Tools"
          width="32"
          height="32"
          className="w-8 h-8 rounded-lg shadow-xs object-cover"
        />
        <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          PDF Editfy
        </span>
      </a>

      {/* High Density Search Input Bar */}
      <div className="flex-1 max-w-md mx-4 sm:mx-8 relative hidden sm:block">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full pl-10 pr-16 py-2 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-none rounded-full text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : onOpenQuickSearch ? (
            <button
              type="button"
              onClick={onOpenQuickSearch}
              title="Open Quick Search (Ctrl+K)"
              className="absolute right-2.5 top-1.5 px-1.5 py-0.5 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[10px] font-mono font-bold text-slate-400 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              Ctrl+K
            </button>
          ) : null}
        </div>
      </div>

      {/* Nav Menu Actions */}
      <div className="flex items-center gap-3 sm:gap-4 text-xs font-semibold shrink-0">
        {onOpenQuickSearch && (
          <button
            type="button"
            onClick={onOpenQuickSearch}
            className="sm:hidden p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Search tools (Ctrl+K)"
            aria-label="Search tools"
          >
            <Search className="w-4 h-4" />
          </button>
        )}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onSelectCategory('All');
            onGoHome();
          }}
          className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors hidden md:block"
        >
          {t('allTools')}
        </a>

        <a
          href="/tool/compress-pdf"
          onClick={(e) => {
            e.preventDefault();
            onSelectTool('compress-pdf');
          }}
          className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors hidden lg:block"
        >
          {t('compress')}
        </a>

        <a
          href="/tool/gst-invoice-generator"
          onClick={(e) => {
            e.preventDefault();
            onSelectTool('gst-invoice-generator');
          }}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer hidden lg:block ${
            activeToolId === 'gst-invoice-generator'
              ? 'text-blue-600 dark:text-blue-400 font-bold underline underline-offset-4'
              : 'text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400'
          }`}
        >
          GST Invoice
        </a>

        {onOpenPage && (
          <>
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('blog');
              }}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors hidden md:block whitespace-nowrap"
            >
              Guides
            </a>
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('faq');
              }}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors hidden xl:block whitespace-nowrap"
            >
              FAQ
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('about');
              }}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors hidden xl:block whitespace-nowrap"
            >
              About
            </a>
          </>
        )}

        {/* Recently Used Dropdown */}
        {recentTools.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setShowRecentDropdown(!showRecentDropdown)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
            >
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden lg:inline">{t('recent')}</span>
            </button>

            {showRecentDropdown && (
              <div
                className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-800 shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50"
                onMouseLeave={() => setShowRecentDropdown(false)}
              >
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-700 mb-1 flex items-center justify-between">
                  <span>{t('recentlyUsed')}</span>
                  {onClearRecentlyUsed && (
                    <button
                      id="clear-recently-used-header-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearRecentlyUsed();
                        setShowRecentDropdown(false);
                      }}
                      className="text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 text-[10px] font-semibold lowercase hover:underline cursor-pointer"
                    >
                      clear
                    </button>
                  )}
                </div>
                {recentTools.map((tool) => (
                  <a
                    key={tool.id}
                    href={`/tool/${tool.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectTool(tool.id);
                      setShowRecentDropdown(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-600 flex items-center justify-between"
                  >
                    <span className="truncate">{tool.name}</span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Share Button (Web Share API with Clipboard Fallback) */}
        <button
          onClick={handleShare}
          className={`px-2.5 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 font-bold text-xs cursor-pointer active:scale-95 ${
            isCopied
              ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700 shadow-xs'
              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
          }`}
          title={isCopied ? t('linkCopied') : t('shareTitle')}
        >
          {isCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400">{t('linkCopied')}</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="hidden sm:inline">{t('share')}</span>
            </>
          )}
        </button>

        {/* Visible Language Selection Dropdown */}
        <div className="relative flex items-center shrink-0">
          <Languages
            className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 absolute left-2.5 pointer-events-none"
            aria-hidden="true"
          />
          <select
            aria-label={t('selectLanguage')}
            data-testid="language-selector"
            value={activeLanguage}
            onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
            title={t('selectLanguage')}
            className="appearance-none pl-8 pr-7 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
          >
            {LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {lang.flag} {lang.nativeName}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute right-2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {/* Dark Mode Toggle */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={t('toggleTheme')}
          aria-label={t('toggleTheme')}
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Mobile Navigation Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Toggle mobile navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

      </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 grid grid-cols-2 gap-2 text-xs font-semibold"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              onSelectCategory('All');
              onGoHome();
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
          >
            {t('allTools')}
          </a>
          <a
            href="/tool/compress-pdf"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              onSelectTool('compress-pdf');
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
          >
            {t('compress')} PDF
          </a>
          <a
            href="/tool/gst-invoice-generator"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              onSelectTool('gst-invoice-generator');
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
          >
            GST Invoice
          </a>
          {onOpenPage && (
            <>
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  onOpenPage('blog');
                }}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
              >
                Guides &amp; Blog
              </a>
              <a
                href="/faq"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  onOpenPage('faq');
                }}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
              >
                FAQ
              </a>
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  onOpenPage('about');
                }}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
              >
                About Us
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  onOpenPage('contact');
                }}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-blue-600"
              >
                Contact Support
              </a>
            </>
          )}
        </nav>
      )}
    </header>
  );
};

