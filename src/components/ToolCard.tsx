import React from 'react';
import * as LucideIcons from 'lucide-react';
import { ToolItem } from '../types';
import { useLanguage } from '../lib/LanguageContext';

interface ToolCardProps {
  tool: ToolItem;
  customBadge?: string;
  usageCount?: number;
  onSelect: (toolId: string) => void;
}

export const ToolCard: React.FC<ToolCardProps> = ({ tool, customBadge, usageCount = 0, onSelect }) => {
  const { t, getToolName, getToolDescription } = useLanguage();

  // Dynamically resolve Lucide icon
  const IconComponent = (LucideIcons as any)[tool.iconName] || LucideIcons.File;
  const activeBadge = customBadge !== undefined ? customBadge : tool.badge;

  // Determine top border color by category
  const getTopBorderClass = () => {
    switch (tool.category) {
      case 'PDF Tools':
        return 'border-t-red-500';
      case 'Word Tools':
        return 'border-t-blue-500';
      case 'Excel Tools':
        return 'border-t-emerald-500';
      case 'Image Tools':
        return 'border-t-purple-500';
      case 'Compression Tools':
        return 'border-t-amber-500';
      case 'PowerPoint Tools':
        return 'border-t-indigo-500';
      default:
        return 'border-t-cyan-500';
    }
  };

  const getTranslatedBadge = (badgeName?: string) => {
    if (!badgeName) return null;
    if (badgeName === 'Popular') return t('popularBadge', 'Popular');
    if (badgeName === 'New') return t('newBadge', 'New');
    if (badgeName === 'Pro') return t('proBadge', 'Pro');
    if (badgeName === 'Free') return t('freeBadge', 'Free');
    if (badgeName === 'Batch') return t('batchBadge', 'Batch');
    return badgeName;
  };

  const localizedName = getToolName(tool.id, tool.name);
  const localizedDescription = getToolDescription(tool.id, tool.description);

  return (
    <a
      href={`/tool/${tool.id}`}
      onClick={(e) => {
        e.preventDefault();
        onSelect(tool.id);
      }}
      className={`tool-card group p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:shadow-md transition-all cursor-pointer flex flex-col justify-between border-t-4 ${getTopBorderClass()}`}
    >
      <div>
        {/* Top Header Row with Icon & Badge */}
        <div className="flex items-center justify-between mb-3">
          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
            <IconComponent className="w-4 h-4" />
          </div>

          {activeBadge && (
            <span
              className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                activeBadge === 'Popular'
                  ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                  : activeBadge === 'New'
                  ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300'
                  : activeBadge === 'Pro'
                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                  : 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300'
              }`}
            >
              {getTranslatedBadge(activeBadge)}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-bold text-sm mb-1 text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {localizedName}
        </h3>

        {/* Description */}
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight line-clamp-2 mb-3">
          {localizedDescription}
        </p>
      </div>

      {/* Formats Footer */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
        <div className="flex flex-wrap gap-1">
          {tool.supportedFormats.slice(0, 3).map((fmt) => (
            <span
              key={fmt}
              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono font-bold"
            >
              {fmt}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {usageCount > 0 && (
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {usageCount} {usageCount === 1 ? 'use' : 'uses'}
            </span>
          )}
          <span className="font-bold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform">
            {t('openTool', 'Open →')}
          </span>
        </div>
      </div>

    </a>
  );
};
