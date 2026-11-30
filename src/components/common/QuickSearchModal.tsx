import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowRight, CornerDownLeft, Clock, Wrench } from 'lucide-react';
import { TOOLS } from '../../data/toolsData';
import { useLanguage } from '../../lib/LanguageContext';

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTool: (toolId: string) => void;
  initialQuery?: string;
  recentlyUsed?: string[];
  disabledTools?: string[];
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectTool,
  initialQuery = '',
  recentlyUsed = [],
  disabledTools = [],
}) => {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery(initialQuery);
      setHighlightedIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 10);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialQuery]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show recently used tools first, then remaining tools
      const recentSet = new Set(recentlyUsed);
      const recentList = recentlyUsed
        .map((id) => TOOLS.find((tool) => tool.id === id))
        .filter((tool): tool is (typeof TOOLS)[number] => Boolean(tool));
      const rest = TOOLS.filter((tool) => !recentSet.has(tool.id));
      return [...recentList, ...rest].slice(0, 12);
    }

    return TOOLS.filter((tool) => {
      const inName = tool.name.toLowerCase().includes(q);
      const inCat = tool.category.toLowerCase().includes(q);
      const inDesc = tool.description.toLowerCase().includes(q);
      const inTags = tool.tags?.some((tag) => tag.toLowerCase().includes(q));
      const inFormats = tool.supportedFormats?.some((fmt) => fmt.toLowerCase().includes(q));
      return inName || inCat || inDesc || Boolean(inTags) || Boolean(inFormats);
    }).slice(0, 14);
  }, [query, recentlyUsed]);

  useEffect(() => {
    if (highlightedIndex >= filteredTools.length) {
      setHighlightedIndex(Math.max(0, filteredTools.length - 1));
    }
  }, [filteredTools.length, highlightedIndex]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-search-index="${highlightedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  if (!isOpen) return null;

  const handleSelect = (toolId: string) => {
    onClose();
    onSelectTool(toolId);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredTools.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredTools.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredTools.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
      }
      return;
    }

    if (e.key === 'Enter' && filteredTools[highlightedIndex]) {
      e.preventDefault();
      handleSelect(filteredTools[highlightedIndex].id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick tool search"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIndex(0);
            }}
            placeholder={t('searchPlaceholder') || 'Search PDF, Word, Excel, or Image tools...'}
            className="flex-1 bg-transparent text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setHighlightedIndex(0);
                inputRef.current?.focus();
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Matching Tools List */}
        <div ref={listRef} className="max-h-80 overflow-y-auto py-2">
          {filteredTools.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Wrench className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                No matching tools found for "{query}"
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Try searching by format (PDF, Word, Excel, JPG) or action (merge, compress, enhance)
              </p>
            </div>
          ) : (
            filteredTools.map((tool, index) => {
              const isHighlighted = index === highlightedIndex;
              const isRecent = !query.trim() && recentlyUsed.includes(tool.id);
              const isDisabled = disabledTools.includes(tool.id);

              return (
                <button
                  key={tool.id}
                  type="button"
                  data-search-index={index}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => handleSelect(tool.id)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-blue-50 dark:bg-blue-950/60'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-bold truncate ${
                          isHighlighted
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tool.name}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                        {tool.category}
                      </span>
                      {isRecent && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                          <Clock className="w-3 h-3" />
                          Recent
                        </span>
                      )}
                      {isDisabled && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                          Maintenance
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {tool.description}
                    </p>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isHighlighted
                        ? 'text-blue-600 dark:text-blue-400 translate-x-0.5'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Guide */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] inline-flex items-center">
                <CornerDownLeft className="w-2.5 h-2.5" />
              </kbd>
              Open tool
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">
              Esc
            </kbd>
            Close / Home
          </span>
        </div>
      </div>
    </div>
  );
};
