import React from 'react';
import { CATEGORIES, TOOLS } from '../data/toolsData';
import { CategoryType } from '../types';
import { FileText, Shield, Sparkles, Clock, Layers, Lock, Zap, Trash2 } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';

interface SidebarProps {
  currentCategory: CategoryType;
  onSelectCategory: (category: CategoryType) => void;
  recentlyUsed: string[];
  onClearRecentlyUsed?: () => void;
  onSelectTool: (toolId: string) => void;
  onOpenPage?: (page: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentCategory,
  onSelectCategory,
  recentlyUsed,
  onClearRecentlyUsed,
  onSelectTool,
  onOpenPage,
}) => {
  const { t, getCategoryName, getToolName } = useLanguage();
  const recentTools = TOOLS.filter((t) => recentlyUsed.includes(t.id));

  return (
    <aside className="w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 shrink-0 overflow-y-auto hidden md:block select-none">
      
      {/* Recently Used Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            {t('recentlyUsed')}
          </p>
          {onClearRecentlyUsed && recentTools.length > 0 && (
            <button
              id="clear-recently-used-sidebar-btn"
              onClick={onClearRecentlyUsed}
              className="text-[11px] font-medium text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Clear recently used tools history"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
        
        {recentTools.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-600 italic px-2">
            {t('noRecentTools')}
          </p>
        ) : (
          <div className="space-y-1.5">
            {recentTools.slice(0, 4).map((tool, idx) => (
              <a
                key={tool.id}
                href={`/tool/${tool.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTool(tool.id);
                }}
                className={`w-full flex items-center justify-between p-2 rounded-lg text-xs font-semibold transition-all border ${
                  idx === 0
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/60 shadow-xs'
                    : 'bg-slate-50/80 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="text-[10px] font-mono tabular-nums opacity-60 shrink-0">{idx + 1}.</span>
                  <span className="truncate">{getToolName(tool.id, tool.name)}</span>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Tool Categories Navigation */}
      <div className="space-y-3">
        <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
          <Layers className="w-3 h-3 text-blue-600 dark:text-blue-400" />
          {t('categories')}
        </p>
        
        <nav aria-label="Tool Categories" className="space-y-1">
          {CATEGORIES.map((cat) => {
            const isActive = currentCategory === cat;
            return (
              <a
                key={cat}
                href={cat === 'All' ? '/' : `/#${encodeURIComponent(cat)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCategory(cat);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{getCategoryName(cat)}</span>
              </a>
            );
          })}
        </nav>
      </div>

      {/* Helpful Resources Links */}
      {onOpenPage && (
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2">
            Resources
          </p>
          <a
            href="/blog"
            onClick={(e) => {
              e.preventDefault();
              onOpenPage('blog');
            }}
            className="block px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600"
          >
            Guides &amp; Tutorials
          </a>
          <a
            href="/faq"
            onClick={(e) => {
              e.preventDefault();
              onOpenPage('faq');
            }}
            className="block px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600"
          >
            FAQ &amp; Help
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              onOpenPage('about');
            }}
            className="block px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600"
          >
            About PDF Editfy
          </a>
        </div>
      )}

      {/* High Density Privacy Promise Card */}
      <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 rounded-xl text-xs text-slate-500 dark:text-slate-400 space-y-1">
        <p className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 text-[11px]">
          <Lock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
          {t('privacyPromiseTitle')}
        </p>
        <p className="text-[11px] leading-relaxed italic text-slate-500 dark:text-slate-400">
          {t('privacyPromiseDesc')}
        </p>
      </div>

    </aside>
  );
};
