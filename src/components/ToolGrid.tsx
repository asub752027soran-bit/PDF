import React, { useEffect, useMemo, useState } from 'react';
import { ToolCard } from './ToolCard';
import { CATEGORIES } from '../data/toolsData';
import { CategoryType, ToolItem } from '../types';
import { FileQuestion, ArrowUpDown, LayoutGrid, ListTree } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';
import { getToolUsageCounts } from '../utils/activityTracker';

interface ToolGridProps {
  tools: ToolItem[];
  selectedCategory: CategoryType;
  onSelectCategory: (cat: CategoryType) => void;
  onSelectTool: (toolId: string) => void;
  searchQuery: string;
  disabledTools?: string[];
  customBadges?: Record<string, string>;
}

type SortMode = 'most-used' | 'default' | 'az';
type ComplexityFilter = 'All' | 'Simple' | 'Advanced';
type ViewLayout = 'directory' | 'grid';

const WORKFLOW_GROUPS: {
  id: NonNullable<ToolItem['workflowGroup']>;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'Edit & Sign',
    title: 'Edit, Annotate & Sign PDFs',
    subtitle: 'Modify text, apply headers and footers, watermark documents, or create GST invoices.',
  },
  {
    id: 'Merge, Split & Pages',
    title: 'Merge, Split & Page Layout',
    subtitle: 'Combine packets, crop margins, number pages, interleave scans, or build N-Up booklets.',
  },
  {
    id: 'Optimize & Secure',
    title: 'Optimize, Bates & Security',
    subtitle: 'Compress file sizes, flatten forms to grayscale, stamp Bates codes, or manage passwords and metadata.',
  },
  {
    id: 'Convert & Office',
    title: 'Convert PDF, Word, Excel & OCR',
    subtitle: 'Two-way Office conversions, spreadsheet grid editing, batch conversions, and scanned text OCR.',
  },
  {
    id: 'Image & Web Utilities',
    title: 'Image Enhancement & Web Utilities',
    subtitle: 'Sharpen blurry photos, compress images, resize dimensions, generate favicons, or create short image links.',
  },
];

const BADGE_PRIORITY: Record<string, number> = {
  Popular: 4,
  New: 3,
  Batch: 2,
  Free: 1,
};

export const ToolGrid: React.FC<ToolGridProps> = ({
  tools,
  selectedCategory,
  onSelectCategory,
  onSelectTool,
  searchQuery,
  disabledTools = [],
  customBadges = {},
}) => {
  const { t, getCategoryName, getToolName, getToolDescription } = useLanguage();
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>(() => getToolUsageCounts());
  const [sortMode, setSortMode] = useState<SortMode>('most-used');
  const [complexityFilter, setComplexityFilter] = useState<ComplexityFilter>('All');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('directory');

  useEffect(() => {
    const syncUsage = () => {
      setUsageCounts(getToolUsageCounts());
    };

    syncUsage();
    window.addEventListener('pdfeditfy_stats_updated', syncUsage);
    window.addEventListener('pdfeditfy_action_logged', syncUsage);
    window.addEventListener('storage', syncUsage);

    return () => {
      window.removeEventListener('pdfeditfy_stats_updated', syncUsage);
      window.removeEventListener('pdfeditfy_action_logged', syncUsage);
      window.removeEventListener('storage', syncUsage);
    };
  }, []);

  const arrangedTools = useMemo(() => {
    const filtered = tools.filter((tItem) => {
      if (disabledTools.includes(tItem.id)) return false;

      const matchesCategory = selectedCategory === 'All' || tItem.category === selectedCategory;
      const matchesComplexity =
        complexityFilter === 'All' || (tItem.complexity || 'Simple') === complexityFilter;

      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesCategory && matchesComplexity;

      const localizedName = getToolName(tItem.id, tItem.name).toLowerCase();
      const localizedDesc = getToolDescription(tItem.id, tItem.description).toLowerCase();

      const matchesSearch =
        tItem.name.toLowerCase().includes(q) ||
        tItem.description.toLowerCase().includes(q) ||
        localizedName.includes(q) ||
        localizedDesc.includes(q) ||
        tItem.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        tItem.supportedFormats.some((fmt) => fmt.toLowerCase().includes(q));

      return matchesCategory && matchesComplexity && matchesSearch;
    });

    if (sortMode === 'default') return filtered;
    if (sortMode === 'az') return [...filtered].sort((a, b) => a.name.localeCompare(b.name));

    const originalIndex = new Map<string, number>();
    tools.forEach((item, idx) => originalIndex.set(item.id, idx));

    return [...filtered].sort((a, b) => {
      const countA = usageCounts[a.id] || 0;
      const countB = usageCounts[b.id] || 0;
      if (countB !== countA) return countB - countA;

      const priorityA = BADGE_PRIORITY[customBadges[a.id] || a.badge || ''] || 0;
      const priorityB = BADGE_PRIORITY[customBadges[b.id] || b.badge || ''] || 0;
      if (priorityB !== priorityA) return priorityB - priorityA;

      return (originalIndex.get(a.id) || 0) - (originalIndex.get(b.id) || 0);
    });
  }, [
    tools,
    disabledTools,
    selectedCategory,
    complexityFilter,
    searchQuery,
    sortMode,
    usageCounts,
    customBadges,
    getToolName,
    getToolDescription,
  ]);

  const showGroupedDirectory =
    viewLayout === 'directory' && selectedCategory === 'All' && !searchQuery.trim();

  return (
    <div id="tools-directory" className="space-y-5">
      {/* Category Tab Strip (Mobile view) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar md:hidden border-b border-slate-200 dark:border-slate-800">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => onSelectCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === cat
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {getCategoryName(cat)}
          </button>
        ))}
      </div>

      {/* Controls Bar: Heading + Simple/Advanced Filter + Layout Switch + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-1 border-b border-slate-200/80 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {selectedCategory === 'All' ? t('allAvailableTools') : getCategoryName(selectedCategory)}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
            · {arrangedTools.length} tools
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Simple vs Advanced Segmented Filter */}
          <div
            role="group"
            aria-label="Filter by tool complexity"
            className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200/70 dark:border-slate-700"
          >
            {(['All', 'Simple', 'Advanced'] as ComplexityFilter[]).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setComplexityFilter(level)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  complexityFilter === level
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {level === 'All' ? 'All Levels' : level}
              </button>
            ))}
          </div>

          {/* Directory vs Grid Toggle */}
          {selectedCategory === 'All' && !searchQuery.trim() && (
            <div className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewLayout('directory')}
                title="Grouped Workflow Directory"
                className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewLayout === 'directory'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Directory</span>
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('grid')}
                title="Flat Grid View"
                className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewLayout === 'grid'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          )}

          {/* Sort Mode */}
          <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-semibold">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <select
              aria-label="Arrange tools order"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="most-used">Most Used</option>
              <option value="default">Standard Order</option>
              <option value="az">A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {/* Empty State */}
      {arrangedTools.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <FileQuestion className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('noToolsMatch')}</h3>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">{t('trySearching')}</p>
          <button
            onClick={() => {
              onSelectCategory('All');
              setComplexityFilter('All');
            }}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            {t('showAllTools')}
          </button>
        </div>
      ) : showGroupedDirectory ? (
        <div className="space-y-8">
          {WORKFLOW_GROUPS.map((group) => {
            const groupTools = arrangedTools.filter((item) => item.workflowGroup === group.id);
            if (groupTools.length === 0) return null;
            return (
              <section key={group.id} aria-label={group.title} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{group.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{group.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {groupTools.length} tools
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {groupTools.map((tool) => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      customBadge={customBadges[tool.id]}
                      usageCount={usageCounts[tool.id] || 0}
                      onSelect={onSelectTool}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {arrangedTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              customBadge={customBadges[tool.id]}
              usageCount={usageCounts[tool.id] || 0}
              onSelect={onSelectTool}
            />
          ))}
        </div>
      )}
    </div>
  );
};
