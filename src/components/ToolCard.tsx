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

  const IconComponent = (LucideIcons as any)[tool.iconName] || LucideIcons.File;
  const activeBadge = customBadge !== undefined ? customBadge : tool.badge;
  const complexityLabel = tool.complexity || 'Simple';

  const getIconAccentClass = () => {
    switch (tool.category) {
      case 'PDF Tools':
        return 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 group-hover:bg-rose-600 group-hover:text-white';
      case 'Word Tools':
        return 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white';
      case 'Excel Tools':
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white';
      case 'Image Tools':
        return 'bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 group-hover:bg-violet-600 group-hover:text-white';
      case 'Compression Tools':
        return 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 group-hover:bg-amber-600 group-hover:text-white';
      case 'PowerPoint Tools':
        return 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white';
      default:
        return 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-600 dark:text-cyan-400 group-hover:bg-cyan-600 group-hover:text-white';
    }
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
      className="tool-card group p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/70 dark:hover:border-blue-500/70 rounded-xl transition-colors cursor-pointer flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0 ${getIconAccentClass()}`}>
            <IconComponent className="w-4 h-4" />
          </div>

          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
            {complexityLabel}
            {activeBadge && activeBadge !== 'Free' ? ` · ${activeBadge}` : ''}
          </span>
        </div>

        <h3 className="font-bold text-sm mb-1 text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {localizedName}
        </h3>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 mb-3">
          {localizedDescription}
        </p>
      </div>

      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
        <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 truncate">
          {tool.supportedFormats.slice(0, 3).join(' · ')}
        </span>
        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          {usageCount > 0 && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {usageCount}
            </span>
          )}
          <span className="font-bold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
            {t('openTool', 'Open →')}
          </span>
        </div>
      </div>
    </a>
  );
};
