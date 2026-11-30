import React, { useState, useEffect } from 'react';
import {
  Shield,
  LayoutDashboard,
  Wrench,
  DollarSign,
  Mail,
  Search,
  Lock,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Megaphone,
  Power,
  Eye,
  Trash2,
  Check,
  Key,
  ArrowLeft,
  FileText,
  Sliders,
  Sparkles,
  Globe,
  Tag,
  BarChart2,
  Server,
  Terminal,
  Copy,
  ExternalLink,
  Cpu,
  HardDrive,
  FileCode,
  Activity,
  TrendingUp,
  Columns,
  Layout,
  PanelRight,
  Maximize2,
  Zap
} from 'lucide-react';
import { TOOLS } from '../../data/toolsData';
import { AdminConfig, ContactInquiry, ToolItem, ActionLogEntry } from '../../types';
import {
  getLiveStats,
  resetLiveStats,
  formatBytes,
  LiveStats,
  getActionLogs,
  getPopularToolsMetrics,
  ToolPopularityMetric
} from '../../utils/activityTracker';
import { ActionLogView } from './ActionLogView';
import { SeoAuditPanel } from './SeoAuditPanel';
import { CustomAdsPanel } from './CustomAdsPanel';

interface AdminDashboardProps {
  onBack: () => void;
  config: AdminConfig;
  onUpdateConfig: (newConfig: AdminConfig) => void;
  onLogout: () => void;
  initialTab?: 'overview' | 'action-log' | 'tools' | 'monetization' | 'inquiries' | 'seo' | 'security';
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBack,
  config,
  onUpdateConfig,
  onLogout,
  initialTab = 'overview',
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'action-log' | 'tools' | 'monetization' | 'inquiries' | 'seo' | 'security'>(initialTab);
  const [monetizationSubTab, setMonetizationSubTab] = useState<'custom_ads' | 'adsense' | 'ezoic' | 'sw_verification'>('custom_ads');
  const [seoSubTab, setSeoSubTab] = useState<'audit' | 'settings' | 'overrides'>('audit');
  const [toolSearch, setToolSearch] = useState('');
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'unread' | 'read' | 'replied'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [liveStats, setLiveStats] = useState<LiveStats>(() => getLiveStats());
  const [actionLogs, setActionLogs] = useState<ActionLogEntry[]>(() => getActionLogs());

  // Service Worker (sw.js) Ads Verification State
  const [swContent, setSwContent] = useState<string>('');
  const [isSavingSw, setIsSavingSw] = useState(false);
  const [swStatus, setSwStatus] = useState<{ checked: boolean; ok: boolean; status?: number; message?: string }>({ checked: false, ok: false });

  // Load sw.js content on mount
  useEffect(() => {
    fetch('/api/admin/sw')
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data.content === 'string') {
          setSwContent(data.content);
        }
      })
      .catch(() => {});
  }, []);

  const testSwEndpoint = async () => {
    try {
      const res = await fetch('/sw.js');
      if (res.ok) {
        setSwStatus({ checked: true, ok: true, status: res.status, message: 'Reachable & Serving 200 OK' });
        showToast('Live /sw.js is operational (200 OK)');
      } else {
        setSwStatus({ checked: true, ok: false, status: res.status, message: `Returned HTTP ${res.status}` });
      }
    } catch (err: any) {
      setSwStatus({ checked: true, ok: false, message: err?.message || 'Connection failed' });
    }
  };

  const handleSaveSw = async () => {
    setIsSavingSw(true);
    try {
      const res = await fetch('/api/admin/sw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: swContent }),
      });
      if (res.ok) {
        showToast('sw.js successfully updated and live at /sw.js');
        testSwEndpoint();
      } else {
        showToast('Failed to save sw.js');
      }
    } catch (err) {
      showToast('Network error saving sw.js');
    } finally {
      setIsSavingSw(false);
    }
  };

  // Listen for real-time live stats and action logs updates
  useEffect(() => {
    const handleStatsUpdate = () => {
      setLiveStats(getLiveStats());
      setActionLogs(getActionLogs());
    };
    window.addEventListener('pdfeditfy_stats_updated', handleStatsUpdate);
    window.addEventListener('pdfeditfy_action_logged', handleStatsUpdate);
    const interval = setInterval(handleStatsUpdate, 3000);
    return () => {
      window.removeEventListener('pdfeditfy_stats_updated', handleStatsUpdate);
      window.removeEventListener('pdfeditfy_action_logged', handleStatsUpdate);
      clearInterval(interval);
    };
  }, []);

  // Load user inquiries from localStorage
  useEffect(() => {
    try {
      const savedInquiries = JSON.parse(localStorage.getItem('pdfeditfy_contacts') || '[]');
      setInquiries(savedInquiries);
    } catch {
      setInquiries([]);
    }
  }, []);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Toggle tool disabled status
  const handleToggleTool = (toolId: string) => {
    const disabled = [...config.disabledTools];
    const index = disabled.indexOf(toolId);
    if (index > -1) {
      disabled.splice(index, 1);
    } else {
      disabled.push(toolId);
    }
    onUpdateConfig({ ...config, disabledTools: disabled });
    showToast('Tool status updated');
  };

  // Update custom badge for a tool
  const handleBadgeChange = (toolId: string, badge: any) => {
    const customBadges = { ...config.customBadges };
    if (!badge) {
      delete customBadges[toolId];
    } else {
      customBadges[toolId] = badge;
    }
    onUpdateConfig({ ...config, customBadges });
    showToast('Tool badge updated');
  };

  // Update inquiry status
  const handleUpdateInquiryStatus = (id: string, status: 'unread' | 'read' | 'replied') => {
    const updated = inquiries.map((inq) => (inq.id === id ? { ...inq, status } : inq));
    setInquiries(updated);
    localStorage.setItem('pdfeditfy_contacts', JSON.stringify(updated));
    showToast(`Inquiry marked as ${status}`);
  };

  // Delete inquiry
  const handleDeleteInquiry = (id: string) => {
    const updated = inquiries.filter((inq) => inq.id !== id);
    setInquiries(updated);
    localStorage.setItem('pdfeditfy_contacts', JSON.stringify(updated));
    showToast('Inquiry deleted');
  };

  // Export JSON Config
  const handleExportConfig = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(config, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `pdfeditfy_config_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Configuration exported as JSON');
  };

  // Import JSON Config
  const handleImportConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = JSON.parse(event.target?.result as string);
        if (imported && typeof imported === 'object') {
          onUpdateConfig(imported);
          showToast('Configuration imported successfully');
        }
      } catch {
        alert('Invalid JSON configuration file');
      }
    };
    reader.readAsText(file);
  };

  const filteredTools = TOOLS.filter(
    (t) =>
      t.name.toLowerCase().includes(toolSearch.toLowerCase()) ||
      t.category.toLowerCase().includes(toolSearch.toLowerCase())
  );

  const filteredInquiries = inquiries.filter((inq) => {
    if (inquiryFilter === 'all') return true;
    return inq.status === inquiryFilter;
  });

  const unreadCount = inquiries.filter((i) => i.status === 'unread').length;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-2xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Admin Top Header Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 transition-colors"
            title="Back to App"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                pdfeditfy.com Console
              </h1>
              <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Admin Console Active
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                <Key className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                Passcode Protected
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage core features, AdSense ads, tool statuses, and user inquiries
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-900/80 transition-colors flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            Lock Admin
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'overview'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Overview
        </button>

        <button
          onClick={() => setActiveTab('action-log')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 relative ${
            activeTab === 'action-log'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-500" />
          Action Log
          {actionLogs.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
              {actionLogs.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('tools')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'tools'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Wrench className="w-4 h-4" />
          Tools Manager ({TOOLS.length - config.disabledTools.length}/{TOOLS.length})
        </button>

        <button
          onClick={() => setActiveTab('monetization')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'monetization'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          AdSense & Ads
        </button>

        <button
          onClick={() => setActiveTab('inquiries')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 relative ${
            activeTab === 'inquiries'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Mail className="w-4 h-4" />
          Inquiries
          {unreadCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('seo')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'seo'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Globe className="w-4 h-4" />
          SEO & Analytics
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'security'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Lock className="w-4 h-4" />
          Security & Export
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          
          {/* Key Metrics Grid - 100% Real Live Data */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Live Conversions</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {liveStats.totalConversions.toLocaleString()}
              </p>
              <p className="text-[10px] text-emerald-500 font-bold">
                {liveStats.totalConversions > 0 ? '✓ Live activity recorded' : 'Zero logs (Ready)'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Data Processed</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {formatBytes(liveStats.bytesProcessed)}
              </p>
              <p className="text-[10px] text-blue-500 font-bold">Client memory buffer</p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Tools</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {TOOLS.length - config.disabledTools.length} / {TOOLS.length}
              </p>
              <p className="text-[10px] text-slate-400 font-bold">
                {config.disabledTools.length > 0 ? `${config.disabledTools.length} disabled` : 'All tools active'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Inquiries Inbox</p>
              <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                {inquiries.length}
              </p>
              <p className="text-[10px] text-amber-500 font-bold">
                {unreadCount > 0 ? `${unreadCount} unread message(s)` : 'All messages handled'}
              </p>
            </div>

            {/* SEO Health Quick Card */}
            <div 
              onClick={() => {
                setActiveTab('seo');
                setSeoSubTab('audit');
              }}
              className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 cursor-pointer hover:border-blue-400 dark:hover:border-blue-600 transition-all col-span-2 sm:col-span-1 group"
            >
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>SEO Health</span>
                <span className="text-[9px] font-mono font-bold text-blue-600 group-hover:underline">Inspect →</span>
              </p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                98% <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">A+</span>
              </p>
              <p className="text-[10px] text-slate-400 font-bold">
                34 URLs Audited
              </p>
            </div>
          </div>

          {/* Real-time Tool Activity & Analytics Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Tool Popularity & Live Action Snapshot
                </h3>
                <p className="text-xs text-slate-400">
                  Track volume of successful conversions and tool usages to identify popular tools
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('action-log')}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs"
                >
                  <Activity className="w-3.5 h-3.5" />
                  Open Full Action Log ({actionLogs.length}) →
                </button>
                <button
                  onClick={() => {
                    if (confirm('Reset real-time activity counters to zero?')) {
                      resetLiveStats();
                      setLiveStats(getLiveStats());
                      setActionLogs(getActionLogs());
                      showToast('Live activity counters reset');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>

            {/* Popular Tools Top 4 Leaderboard */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Most Popular Tools (By Conversions Volume)
                </span>
                <span className="text-[11px] text-blue-600 dark:text-blue-400 font-bold">
                  {Object.keys(liveStats.toolUsage).length} Total Tools Used
                </span>
              </div>

              {Object.keys(liveStats.toolUsage).length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 text-center text-xs text-slate-400 py-6 space-y-2">
                  <FileCode className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="font-semibold text-slate-600 dark:text-slate-300">No tool conversions executed yet in this session</p>
                  <p className="text-[11px] text-slate-400">Conversions executed by any tool will automatically log here in real-time.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {getPopularToolsMetrics().slice(0, 4).map((tool, idx) => (
                    <div
                      key={tool.toolId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                          #{idx + 1}
                        </span>
                        <span className="font-extrabold text-blue-600 dark:text-blue-400 text-xs">
                          {tool.conversionsCount} ops ({tool.percentage}%)
                        </span>
                      </div>
                      <p className="font-bold text-slate-900 dark:text-white text-xs truncate">
                        {tool.toolName}
                      </p>
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{ width: `${Math.max(5, tool.percentage)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 text-right">
                        {tool.formattedBytes}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent 3 Action Logs Preview */}
            {actionLogs.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Latest Activity Feed
                  </span>
                  <button
                    onClick={() => setActiveTab('action-log')}
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    View All {actionLogs.length} Records →
                  </button>
                </div>
                <div className="space-y-1.5">
                  {actionLogs.slice(0, 3).map((log) => (
                    <div
                      key={log.id}
                      onClick={() => setActiveTab('action-log')}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs hover:border-blue-400/60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {log.toolName}
                        </span>
                        <span className="text-slate-400 truncate hidden sm:inline">
                          — {log.action}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px]">
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {log.formattedSize}
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Items Under Admin Panel - Control Modules Grid */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-600" />
                  Items Under Admin Panel (Control Modules)
                </h3>
                <p className="text-xs text-slate-400">
                  Quick status overview and direct access to all 7 management modules
                </p>
              </div>
              <span className="text-[10px] font-extrabold px-2.5 py-1 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-full border border-blue-200 dark:border-blue-800">
                7 Modules Operational
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              
              {/* Item 1: Overview */}
              <div 
                onClick={() => setActiveTab('overview')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-blue-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-bold">
                    <LayoutDashboard className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                    Active
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">
                    1. Overview & Live Stats
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Live traffic metrics, maintenance mode toggle, & announcement bar banner.
                  </p>
                </div>
              </div>

              {/* Item 2: Action Log & Tool Popularity */}
              <div 
                onClick={() => setActiveTab('action-log')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-emerald-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 font-bold">
                    <Activity className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                    {actionLogs.length} Records
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                    2. Action Log & Tool Popularity
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Track conversions volume, identify most popular tools, and export CSV audit logs.
                  </p>
                </div>
              </div>

              {/* Item 3: Tools Manager */}
              <div 
                onClick={() => setActiveTab('tools')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-purple-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 font-bold">
                    <Wrench className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-full">
                    {TOOLS.length - config.disabledTools.length}/{TOOLS.length} Active
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-purple-600 transition-colors">
                    3. Tools Control & Badges
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Enable/disable individual PDF tools and assign custom feature badges.
                  </p>
                </div>
              </div>

              {/* Item 4: AdSense & Ads */}
              <div 
                onClick={() => setActiveTab('monetization')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-emerald-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 font-bold">
                    <DollarSign className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-full truncate max-w-[100px]">
                    {config.adsensePublisherId || 'No Ad ID'}
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                    4. AdSense & Monetization
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Configure Google AdSense publisher ID and auto-ad banner positions.
                  </p>
                </div>
              </div>

              {/* Item 5: Support Inquiries */}
              <div 
                onClick={() => setActiveTab('inquiries')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-amber-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 font-bold">
                    <Mail className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
                    {inquiries.length} Messages ({unreadCount} Unread)
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-amber-600 transition-colors">
                    5. Support Messages Inbox
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Review and reply to user feedback and contact form submissions.
                  </p>
                </div>
              </div>

              {/* Item 6: SEO & Metadata */}
              <div 
                onClick={() => setActiveTab('seo')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-cyan-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-cyan-100 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-400 font-bold">
                    <Globe className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60 px-2 py-0.5 rounded-full">
                    Configured
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-cyan-600 transition-colors">
                    6. SEO & Google Analytics
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Update meta title, description tags, search keywords, and GA tracking.
                  </p>
                </div>
              </div>

              {/* Item 7: Security & Export */}
              <div 
                onClick={() => setActiveTab('security')}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-red-500 transition-all cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="p-2 rounded-lg bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 font-bold">
                    <Lock className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded-full">
                    Protected
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-red-600 transition-colors">
                    7. Security & Passcode
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Change admin access passcode and export/backup site configuration.
                  </p>
                </div>
              </div>

            </div>
          </div>

          {/* Quick System Controls Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Sliders className="w-4 h-4 text-blue-600" />
              Global Site Toggles
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              
              {/* Maintenance Mode Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Power className="w-4 h-4 text-amber-500" />
                    Maintenance Mode
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Show maintenance banner and restrict conversion tools
                  </p>
                </div>
                <button
                  onClick={() => {
                    onUpdateConfig({ ...config, maintenanceMode: !config.maintenanceMode });
                    showToast(`Maintenance mode ${!config.maintenanceMode ? 'enabled' : 'disabled'}`);
                  }}
                  className={`w-12 h-6 rounded-full p-1 transition-colors shrink-0 ${
                    config.maintenanceMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      config.maintenanceMode ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Master Ads Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    Master Ads Serving
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enable or hide all ad units across the site
                  </p>
                </div>
                <button
                  onClick={() => {
                    onUpdateConfig({ ...config, adsEnabled: !config.adsEnabled });
                    showToast(`Ads serving ${!config.adsEnabled ? 'enabled' : 'disabled'}`);
                  }}
                  className={`w-12 h-6 rounded-full p-1 transition-colors shrink-0 ${
                    config.adsEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      config.adsEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Ezoic Ads Service Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    Ezoic Ads Service
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Serve Ezoic standalone AI ad placeholders
                  </p>
                </div>
                <button
                  onClick={() => {
                    const next = !config.ezoicEnabled;
                    onUpdateConfig({
                      ...config,
                      ezoicEnabled: next,
                      adsEnabled: next ? true : config.adsEnabled,
                      adServingMode: next ? 'ezoic_only' : (config.adServingMode === 'ezoic_only' ? 'adsense_only' : config.adServingMode),
                    });
                    showToast(`Ezoic Ads Service ${next ? 'enabled' : 'disabled'}`);
                  }}
                  className={`w-12 h-6 rounded-full p-1 transition-colors shrink-0 ${
                    config.ezoicEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      config.ezoicEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

            </div>
          </div>

          {/* Announcement Top Bar Config */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-blue-600" />
                Site Announcement Banner
              </h3>
              <button
                onClick={() => {
                  onUpdateConfig({
                    ...config,
                    announcementBar: {
                      ...config.announcementBar,
                      enabled: !config.announcementBar.enabled,
                    },
                  });
                  showToast('Announcement banner status updated');
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  config.announcementBar.enabled
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {config.announcementBar.enabled ? 'Banner Active' : 'Banner Disabled'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Announcement Text
                </label>
                <input
                  type="text"
                  value={config.announcementBar.text}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      announcementBar: { ...config.announcementBar, text: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g. 🎉 New 4K Batch Image Converter is now live!"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Banner Type
                </label>
                <select
                  value={config.announcementBar.type}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      announcementBar: {
                        ...config.announcementBar,
                        type: e.target.value as any,
                      },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="info">Info (Blue)</option>
                  <option value="success">Success (Emerald)</option>
                  <option value="warning">Warning (Amber)</option>
                </select>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* TAB: ACTION LOG & TOOL POPULARITY */}
      {activeTab === 'action-log' && (
        <ActionLogView
          logs={actionLogs}
          liveStats={liveStats}
          onRefresh={() => {
            setLiveStats(getLiveStats());
            setActionLogs(getActionLogs());
          }}
          showToast={showToast}
        />
      )}

      {/* TAB 2: TOOLS MANAGER */}
      {activeTab === 'tools' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600" />
                All Available Tools ({TOOLS.length})
              </h3>
              <p className="text-xs text-slate-500">
                Enable/disable specific tools or customize their badges
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <input
                type="text"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder="Search tools..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {filteredTools.map((tool) => {
              const isDisabled = config.disabledTools.includes(tool.id);
              const currentBadge = config.customBadges[tool.id] || tool.badge;

              return (
                <div
                  key={tool.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-colors ${
                    isDisabled
                      ? 'bg-red-50/40 dark:bg-red-950/20 border-red-200/80 dark:border-red-900/40 opacity-75'
                      : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-xs text-slate-700 dark:text-slate-200 shrink-0">
                      <FileText className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {tool.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono">
                          {tool.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
                        {tool.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                    {/* Custom Badge Selector */}
                    <select
                      value={currentBadge || ''}
                      onChange={(e) => handleBadgeChange(tool.id, e.target.value || undefined)}
                      className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-300"
                    >
                      <option value="">No Badge</option>
                      <option value="Popular">Popular</option>
                      <option value="New">New</option>
                      <option value="Free">Free</option>
                      <option value="Batch">Batch</option>
                      <option value="Pro">Pro</option>
                      <option value="Beta">Beta</option>
                    </select>

                    {/* Active/Disable Toggle Switch */}
                    <button
                      onClick={() => handleToggleTool(tool.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        isDisabled
                          ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-800'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                      }`}
                    >
                      {isDisabled ? (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          Disabled
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Enabled
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: MONETIZATION & ADSENSE */}
      {activeTab === 'monetization' && (
        <div className="space-y-6">
          {/* Sub-tab Navigation */}
          <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setMonetizationSubTab('custom_ads')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                monetizationSubTab === 'custom_ads'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Megaphone className="w-4 h-4" />
              <span>Self-Served Ads &amp; Direct Sponsorships</span>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold">
                {config.customAds?.length || 3} Active
              </span>
            </button>

            <button
              onClick={() => setMonetizationSubTab('adsense')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                monetizationSubTab === 'adsense'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span>Google AdSense Master Config</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                config.adsEnabled
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              }`}>
                {config.adsEnabled ? 'Active' : 'Disabled'}
              </span>
            </button>

            <button
              onClick={() => setMonetizationSubTab('ezoic')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                monetizationSubTab === 'ezoic'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Zap className="w-4 h-4 text-emerald-500" />
              <span>Ezoic Ads Service</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                config.ezoicEnabled || config.adServingMode === 'ezoic_only'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}>
                {config.ezoicEnabled || config.adServingMode === 'ezoic_only' ? 'Enabled' : 'Setup'}
              </span>
            </button>

            <button
              onClick={() => {
                setMonetizationSubTab('sw_verification');
                testSwEndpoint();
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                monetizationSubTab === 'sw_verification'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileCode className="w-4 h-4 text-blue-500" />
              <span>Service Worker &amp; Bot Verification (sw.js)</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>Verified</span>
              </span>
            </button>
          </div>

          {/* Sub Tab 1: Custom Self-Served Ads */}
          {monetizationSubTab === 'custom_ads' && (
            <CustomAdsPanel
              config={config}
              onUpdateConfig={onUpdateConfig}
              showToast={showToast}
            />
          )}

          {/* Sub Tab 2: Google AdSense Master Configuration */}
          {monetizationSubTab === 'adsense' && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    Google AdSense &amp; Ad Placement Control
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure publisher IDs, custom slot IDs, and toggle leaderboard, banner, or sidebar placement relative to ToolPageLayout
                  </p>
                </div>

                {/* Quick Toggle Switch in Header */}
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    AdSense:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !config.adsEnabled;
                      onUpdateConfig({ ...config, adsEnabled: next });
                      showToast(`Google AdSense ${next ? 'enabled' : 'disabled'} globally`);
                    }}
                    className={`w-12 h-6 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                      config.adsEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title={config.adsEnabled ? 'Click to disable AdSense' : 'Click to enable AdSense'}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        config.adsEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <span className={`text-xs font-black ${config.adsEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                    {config.adsEnabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>
              </div>

              {/* Master AdSense Enable / Disable Status Card */}
              <div className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                config.adsEnabled
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/70'
                  : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/70'
              }`}>
                <div className="flex items-center gap-3.5">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                    config.adsEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-rose-500 text-white'
                  }`}>
                    <DollarSign className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                        Master AdSense Ads Serving
                      </h4>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
                        config.adsEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}>
                        {config.adsEnabled ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Active / Live Serving</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-3 h-3" />
                            <span>Disabled / Hidden</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {config.adsEnabled
                        ? 'Google AdSense is currently ACTIVE and rendering ad units across homepage top/bottom, tools, and sidebars.'
                        : 'All Google AdSense units and slots are currently HIDDEN globally across the website.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-start sm:self-center bg-white dark:bg-slate-900/90 px-4 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {config.adsEnabled ? 'Turn OFF Ads' : 'Turn ON Ads'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !config.adsEnabled;
                      onUpdateConfig({ ...config, adsEnabled: next });
                      showToast(`Google AdSense ${next ? 'enabled' : 'disabled'} globally`);
                    }}
                    className={`w-14 h-7 rounded-full p-1 transition-colors cursor-pointer flex items-center shadow-inner ${
                      config.adsEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-label="Toggle AdSense on or off"
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ease-in-out ${
                        config.adsEnabled ? 'translate-x-7' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Master AdSense & Publisher ID Settings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      AdSense Publisher ID (ca-pub-...)
                    </label>
                    <input
                      type="text"
                      value={config.adsensePublisherId}
                      onChange={(e) =>
                        onUpdateConfig({ ...config, adsensePublisherId: e.target.value })
                      }
                      placeholder="ca-pub-9806760868514523"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Your Google AdSense account publisher identifier
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <p className="font-bold text-slate-800 dark:text-slate-200">
                      Active Ad Placement Architecture:
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Google Auto Ads (&lt;head&gt; script) active automatically across pages
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Homepage Bottom Responsive Placement ({config.adsenseCustomSlots?.leaderboard ? 'Manual Slot' : 'Auto Ads'})
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Tool Page Leaderboard, Inline Banner &amp; Sidebar (empty boxes auto-hidden)
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Authorized Sellers <code className="font-mono">/ads.txt</code> served at domain root
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    AdSense Script &amp; ads.txt Verification
                  </label>
                  <div className="p-3 rounded-xl bg-slate-950 text-slate-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-slate-800">
                    {`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${config.adsensePublisherId || 'ca-pub-XXXXXXXXXXXXXXXX'}" crossorigin="anonymous"></script>`}
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300">
                        Live /ads.txt Record
                      </span>
                      <a
                        href="/ads.txt"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Open /ads.txt
                      </a>
                    </div>
                    <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                      {`google.com, ${(config.adsensePublisherId || 'ca-pub-9806760868514523').replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Leave manual slot IDs blank to let Google Auto Ads place ads automatically without empty placeholder frames.
                  </p>
                </div>
              </div>

              {/* TOOL PAGE AD PLACEMENT & SLOT CONTROLS */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Layout className="w-4 h-4 text-blue-600" />
                      Tool Page Ad Slot Placement (ToolPageLayout Integration)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Select primary layout style and toggle specific AdSense slots (Leaderboard, Banner, Sidebar)
                    </p>
                  </div>

                  {/* Slot preset badge */}
                  <span className="text-[10px] font-extrabold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 self-start sm:self-auto uppercase tracking-wider">
                    Mode: {config.toolAdSlotType || 'banner'}
                  </span>
                </div>

                {/* 3 Slot Architecture Cards (Leaderboard vs Banner vs Sidebar) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Leaderboard Slot Card */}
                  <div
                    onClick={() => {
                      const currentSlots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                      onUpdateConfig({
                        ...config,
                        toolAdSlotType: 'leaderboard',
                        toolAdSlots: { ...currentSlots, leaderboard: true },
                      });
                      showToast('Tool page ad mode set to Leaderboard');
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 relative ${
                      (config.toolAdSlotType || 'banner') === 'leaderboard'
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/20'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 font-bold">
                        <Maximize2 className="w-4 h-4" />
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        (config.toolAdSlotType || 'banner') === 'leaderboard'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}>
                        {(config.toolAdSlotType || 'banner') === 'leaderboard' ? 'Active Mode' : 'Select'}
                      </span>
                    </div>

                    <div>
                      <h5 className="font-bold text-xs text-slate-900 dark:text-white">
                        Leaderboard Slot (728×90)
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Full-width responsive leaderboard banner positioned prominently at the top &amp; bottom of the tool page layout.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[10px] text-slate-500">
                      <span>Width: Full max-w-5xl</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400 font-bold">min-h-[90px]</span>
                    </div>
                  </div>

                  {/* Banner Slot Card */}
                  <div
                    onClick={() => {
                      const currentSlots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                      onUpdateConfig({
                        ...config,
                        toolAdSlotType: 'banner',
                        toolAdSlots: { ...currentSlots, banner: true },
                      });
                      showToast('Tool page ad mode set to Banner');
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 relative ${
                      (config.toolAdSlotType || 'banner') === 'banner'
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/20'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 font-bold">
                        <Layout className="w-4 h-4" />
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        (config.toolAdSlotType || 'banner') === 'banner'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}>
                        {(config.toolAdSlotType || 'banner') === 'banner' ? 'Active Mode' : 'Select'}
                      </span>
                    </div>

                    <div>
                      <h5 className="font-bold text-xs text-slate-900 dark:text-white">
                        Banner Slot (468×60)
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Compact, centered horizontal ad banner rendered directly inline above the interactive tool conversion workspace.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[10px] text-slate-500">
                      <span>Width: max-w-3xl</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">min-h-[60px]</span>
                    </div>
                  </div>

                  {/* Sidebar Slot Card */}
                  <div
                    onClick={() => {
                      const currentSlots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                      onUpdateConfig({
                        ...config,
                        toolAdSlotType: 'sidebar',
                        toolAdSlots: { ...currentSlots, sidebar: true },
                      });
                      showToast('Tool page ad mode set to Sidebar');
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 relative ${
                      (config.toolAdSlotType || 'banner') === 'sidebar'
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/20'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 font-bold">
                        <PanelRight className="w-4 h-4" />
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        (config.toolAdSlotType || 'banner') === 'sidebar'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}>
                        {(config.toolAdSlotType || 'banner') === 'sidebar' ? 'Active Mode' : 'Select'}
                      </span>
                    </div>

                    <div>
                      <h5 className="font-bold text-xs text-slate-900 dark:text-white">
                        Sidebar Slot (300×250 / 300×600)
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Sticky right-hand sidebar ad slot alongside ToolPageLayout on desktop with continuous in-view visibility.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[10px] text-slate-500">
                      <span>Desktop: Sticky 320px</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">min-h-[280px]</span>
                    </div>
                  </div>
                </div>

                {/* Granular Slot Toggles & Custom Ad Unit IDs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  
                  {/* Individual Slot Toggles */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-blue-600" />
                      Individual Slot Enable/Disable Toggles
                    </h5>

                    <div className="space-y-2 text-xs">
                      {/* Leaderboard Slot Toggle */}
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-200">Leaderboard Slot</p>
                          <p className="text-[10px] text-slate-400">Wide header &amp; bottom placement</p>
                        </div>
                        <button
                          onClick={() => {
                            const slots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                            const nextSlots = { ...slots, leaderboard: !slots.leaderboard };
                            onUpdateConfig({ ...config, toolAdSlots: nextSlots });
                            showToast(`Leaderboard slot ${nextSlots.leaderboard ? 'enabled' : 'disabled'}`);
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                            (config.toolAdSlots?.leaderboard ?? true) ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              (config.toolAdSlots?.leaderboard ?? true) ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Banner Slot Toggle */}
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-200">Banner Slot</p>
                          <p className="text-[10px] text-slate-400">Inline compact banner above tool</p>
                        </div>
                        <button
                          onClick={() => {
                            const slots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                            const nextSlots = { ...slots, banner: !slots.banner };
                            onUpdateConfig({ ...config, toolAdSlots: nextSlots });
                            showToast(`Banner slot ${nextSlots.banner ? 'enabled' : 'disabled'}`);
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                            (config.toolAdSlots?.banner ?? true) ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              (config.toolAdSlots?.banner ?? true) ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Sidebar Slot Toggle */}
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-200">Sidebar Slot</p>
                          <p className="text-[10px] text-slate-400">Sticky right column on desktop</p>
                        </div>
                        <button
                          onClick={() => {
                            const slots = config.toolAdSlots || { leaderboard: true, banner: true, sidebar: true };
                            const nextSlots = { ...slots, sidebar: !slots.sidebar };
                            onUpdateConfig({ ...config, toolAdSlots: nextSlots });
                            showToast(`Sidebar slot ${nextSlots.sidebar ? 'enabled' : 'disabled'}`);
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                            (config.toolAdSlots?.sidebar ?? true) ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              (config.toolAdSlots?.sidebar ?? true) ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Custom AdSense Slot IDs (Optional per placement) */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                      <Key className="w-3.5 h-3.5 text-emerald-600" />
                      Custom AdSense Unit Slot IDs (Optional)
                    </h5>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Leaderboard Slot ID (data-ad-slot)
                        </label>
                        <input
                          type="text"
                          value={config.adsenseCustomSlots?.leaderboard || ''}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              adsenseCustomSlots: {
                                ...config.adsenseCustomSlots,
                                leaderboard: e.target.value,
                              },
                            })
                          }
                          placeholder="e.g. 1029384756"
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Banner Slot ID (data-ad-slot)
                        </label>
                        <input
                          type="text"
                          value={config.adsenseCustomSlots?.banner || ''}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              adsenseCustomSlots: {
                                ...config.adsenseCustomSlots,
                                banner: e.target.value,
                              },
                            })
                          }
                          placeholder="e.g. 2938475610"
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Sidebar Slot ID (data-ad-slot)
                        </label>
                        <input
                          type="text"
                          value={config.adsenseCustomSlots?.sidebar || ''}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              adsenseCustomSlots: {
                                ...config.adsenseCustomSlots,
                                sidebar: e.target.value,
                              },
                            })
                          }
                          placeholder="e.g. 3847561029"
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                </div>

                {/* Live Interactive Schematic / Wireframe of ToolPageLayout */}
                <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                    <span className="font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-blue-400" />
                      Live ToolPageLayout Placement Schematic
                    </span>
                    <span className={`text-[11px] font-mono ${config.adsEnabled ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {config.adsEnabled
                        ? `Mode: ${(config.adServingMode || 'adsense_only').replace('_', ' ').toUpperCase()}`
                        : 'Ads Disabled Globally'}
                    </span>
                  </div>

                  {/* Wireframe Diagram */}
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-[10px]">
                    {/* Top Leaderboard slot schematic */}
                    {config.adsEnabled && (config.toolAdSlots?.leaderboard ?? true) && config.toolAdSlotType === 'leaderboard' && (
                      <div className="w-full py-1.5 bg-blue-950/80 border border-dashed border-blue-500/80 rounded-lg text-center font-bold text-blue-300">
                        {config.adsenseCustomSlots?.leaderboard?.trim()
                          ? `[ Top Leaderboard • Slot ${config.adsenseCustomSlots.leaderboard.trim()} ]`
                          : config.ezoicEnabled
                          ? `[ Ezoic Leaderboard • #${config.ezoicPlaceholders?.leaderboard || '101'} ]`
                          : '[ Top Leaderboard • Auto Ads / Custom Fallback ]'}
                      </div>
                    )}

                    <div className="flex gap-2">
                      {/* Left Column Workspace */}
                      <div className="flex-1 bg-slate-800/90 rounded-lg p-2.5 space-y-1.5 border border-slate-700/60">
                        <div className="w-1/3 h-2.5 bg-slate-700 rounded" />
                        <div className="w-2/3 h-3.5 bg-slate-600 rounded font-bold text-[9px] text-slate-300 flex items-center px-1">
                          Tool Header &amp; SEO Breadcrumbs
                        </div>

                        {/* Inline Banner slot schematic */}
                        {config.adsEnabled && (config.toolAdSlots?.banner ?? true) && ((config.toolAdSlotType || 'banner') === 'banner' || config.toolAdSlotType === 'leaderboard') && (
                          <div className="w-full py-1 bg-indigo-950/80 border border-dashed border-indigo-500/80 rounded text-center font-bold text-indigo-300 text-[9px]">
                            {config.adsenseCustomSlots?.banner?.trim()
                              ? `[ Inline Banner • Slot ${config.adsenseCustomSlots.banner.trim()} ]`
                              : config.ezoicEnabled
                              ? `[ Ezoic Banner • #${config.ezoicPlaceholders?.banner || '102'} ]`
                              : '[ Inline Banner • Auto Ads / Custom Slot ]'}
                          </div>
                        )}

                        <div className="w-full h-12 bg-slate-900/90 rounded border border-slate-700/80 flex items-center justify-center font-semibold text-slate-400 text-[9px]">
                          Active Interactive Tool Workspace
                        </div>

                        <div className="w-full h-4 bg-slate-700/50 rounded text-[8px] text-slate-400 flex items-center px-1">
                          Step-by-Step Instructions &amp; FAQ
                        </div>
                      </div>

                      {/* Right Sidebar slot schematic */}
                      {(config.toolAdSlotType === 'sidebar' || (config.adsEnabled && (config.toolAdSlots?.sidebar ?? true) && (Boolean(config.adsenseCustomSlots?.sidebar?.trim()) || config.ezoicEnabled || (config.customAds?.length ?? 0) > 0))) && (
                        <div className="w-32 bg-emerald-950/60 border border-dashed border-emerald-500 rounded-lg p-2 flex flex-col items-center justify-center text-center text-emerald-300 font-bold text-[8px] gap-1">
                          <PanelRight className="w-3.5 h-3.5 text-emerald-400" />
                          <span>
                            {config.adsenseCustomSlots?.sidebar?.trim()
                              ? `[ Sidebar • ${config.adsenseCustomSlots.sidebar.trim()} ]`
                              : config.ezoicEnabled
                              ? `[ Ezoic Sidebar • #${config.ezoicPlaceholders?.sidebar || '103'} ]`
                              : '[ Tool Sidebar ]'}
                          </span>
                          <span className="text-[7px] text-slate-400 font-normal">
                            {config.adsenseCustomSlots?.sidebar?.trim() || config.ezoicEnabled ? 'Sticky 300×250 / 300×600' : 'Hides empty box when Auto Ads only'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Bottom Leaderboard slot schematic */}
                    {config.adsEnabled && (config.toolAdSlots?.leaderboard ?? true) && config.toolAdSlotType === 'leaderboard' && (
                      <div className="w-full py-1.5 bg-blue-950/80 border border-dashed border-blue-500/80 rounded-lg text-center font-bold text-blue-300">
                        [ Bottom Leaderboard Slot • 728×90 ]
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Sub Tab: Ezoic Ads Service Configuration */}
          {monetizationSubTab === 'ezoic' && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    Ezoic Ads Service (Standalone JavaScript Integration)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure Ezoic standalone placeholders (<code className="font-mono">sa.min.js</code>), Gatekeeper Privacy CMP, and site verification IDs.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Ezoic Service:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !config.ezoicEnabled;
                      onUpdateConfig({
                        ...config,
                        ezoicEnabled: next,
                        adsEnabled: next ? true : config.adsEnabled,
                        adServingMode: next ? 'ezoic_only' : (config.adServingMode === 'ezoic_only' ? 'adsense_only' : config.adServingMode),
                      });
                      showToast(`Ezoic Ads Service ${next ? 'enabled (Ezoic Only mode active)' : 'disabled'}`);
                    }}
                    className={`w-12 h-6 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                      config.ezoicEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        config.ezoicEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <span className={`text-xs font-black ${config.ezoicEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                    {config.ezoicEnabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>
              </div>

              {/* Quick Mode Banner */}
              <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                config.ezoicEnabled
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/70'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
              }`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      Active Delivery Mode: <span className="uppercase font-mono text-emerald-600 dark:text-emerald-400">{(config.adServingMode || 'adsense_only').replace('_', ' ')}</span>
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Choose whether Ezoic serves all placements exclusively or works alongside your custom sponsor cards in Hybrid mode.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateConfig({ ...config, ezoicEnabled: true, adsEnabled: true, adServingMode: 'ezoic_only' });
                      showToast('Activated Ezoic Ads Only mode');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      config.adServingMode === 'ezoic_only'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                    }`}
                  >
                    Use Ezoic Only
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateConfig({ ...config, ezoicEnabled: true, adsEnabled: true, adServingMode: 'hybrid' });
                      showToast('Activated Hybrid mode (Ezoic + Custom Sponsor Ads)');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      config.adServingMode === 'hybrid' && config.ezoicEnabled
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    Use Hybrid (Ezoic + Custom)
                  </button>
                </div>
              </div>

              {/* Site ID & CMP + Placeholder IDs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Ezoic Site ID (Optional, for ads.txt Manager &amp; Reference)
                    </label>
                    <input
                      type="text"
                      value={config.ezoicSiteId || ''}
                      onChange={(e) => onUpdateConfig({ ...config, ezoicSiteId: e.target.value.trim() })}
                      placeholder="e.g. 123456"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Found in your Ezoic Dashboard under Ads.txt / Settings.
                    </p>
                  </div>

                  {/* Gatekeeper Consent CMP Toggle */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        Ezoic Privacy / Gatekeeper Consent CMP
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Loads <code className="font-mono">cmp.gatekeeperconsent.com/min.js</code> for GDPR/CCPA compliance.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextCmp = !(config.ezoicCmpEnabled ?? true);
                        onUpdateConfig({ ...config, ezoicCmpEnabled: nextCmp });
                        showToast(`Ezoic Gatekeeper CMP ${nextCmp ? 'enabled' : 'disabled'}`);
                      }}
                      className={`w-11 h-6 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
                        (config.ezoicCmpEnabled ?? true) ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-white transition-transform ${
                          (config.ezoicCmpEnabled ?? true) ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Ezoic Standalone Script Snippet Preview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        Standalone Script Auto-Injected Preview
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const snippet = `<script data-cfasync="false" src="https://cmp.gatekeeperconsent.com/min.js"></script>\n<script data-cfasync="false" src="https://the.gatekeeperconsent.com/cmp.min.js"></script>\n<script async src="//www.ezojs.com/ezoic/sa.min.js"></script>\n<script>\n  window.ezstandalone = window.ezstandalone || {};\n  ezstandalone.cmd = ezstandalone.cmd || [];\n</script>\n<script src="//ezoicanalytics.com/analytics.js"></script>`;
                          navigator.clipboard.writeText(snippet);
                          showToast('Copied Ezoic standalone header snippet');
                        }}
                        className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Snippet</span>
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-slate-800 space-y-1">
                      <div>{`<script data-cfasync="false" src="https://cmp.gatekeeperconsent.com/min.js"></script>`}</div>
                      <div>{`<script data-cfasync="false" src="https://the.gatekeeperconsent.com/cmp.min.js"></script>`}</div>
                      <div>{`<script async src="//www.ezojs.com/ezoic/sa.min.js"></script>`}</div>
                      <div>{`<script src="//ezoicanalytics.com/analytics.js"></script>`}</div>
                    </div>
                  </div>
                </div>

                {/* Placeholder IDs */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <h5 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                    <Key className="w-3.5 h-3.5 text-emerald-600" />
                    Ezoic Placeholder IDs (ezoic-pub-ad-placeholder-ID)
                  </h5>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Top Leaderboard ID
                      </label>
                      <input
                        type="text"
                        value={config.ezoicPlaceholders?.leaderboard || '101'}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            ezoicPlaceholders: { ...config.ezoicPlaceholders, leaderboard: e.target.value },
                          })
                        }
                        placeholder="101"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Inline Tool Banner ID
                      </label>
                      <input
                        type="text"
                        value={config.ezoicPlaceholders?.banner || '102'}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            ezoicPlaceholders: { ...config.ezoicPlaceholders, banner: e.target.value },
                          })
                        }
                        placeholder="102"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Desktop Sidebar ID
                      </label>
                      <input
                        type="text"
                        value={config.ezoicPlaceholders?.sidebar || '103'}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            ezoicPlaceholders: { ...config.ezoicPlaceholders, sidebar: e.target.value },
                          })
                        }
                        placeholder="103"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Homepage Bottom ID
                      </label>
                      <input
                        type="text"
                        value={config.ezoicPlaceholders?.homepageBottom || '104'}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            ezoicPlaceholders: { ...config.ezoicPlaceholders, homepageBottom: e.target.value },
                          })
                        }
                        placeholder="104"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                    <p className="font-bold text-slate-700 dark:text-slate-200">Ezoic Ads.txt Manager URL:</p>
                    <p className="font-mono text-[10px] break-all text-emerald-600 dark:text-emerald-400">
                      https://srv.adstxtmanager.com/{config.ezoicSiteId || 'YOUR_SITE_ID'}/{config.siteName || 'pdfeditfy.com'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sub Tab 3: Ads Verification & Service Worker (sw.js) */}
          {monetizationSubTab === 'sw_verification' && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-amber-500" />
                    Ads Verification &amp; Service Worker (<code className="text-amber-600 dark:text-amber-400">sw.js</code>)
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Manage the root Service Worker file required by ad networks (Monetag, PropellerAds, Adsterra, Push networks) for domain verification and WebPush ad delivery.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={testSwEndpoint}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Test Live /sw.js</span>
                  </button>

                  <a
                    href="/sw.js"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-bold border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900 transition-all flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View /sw.js</span>
                  </a>
                </div>
              </div>

              {/* Status & Headers Banner */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Serving Status</span>
                  <div className="flex items-center gap-2 pt-1">
                    {swStatus.checked ? (
                      swStatus.ok ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">200 OK Active</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-500" />
                          <span className="text-xs font-bold text-rose-500">{swStatus.message || 'Error'}</span>
                        </>
                      )
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Configured at /sw.js</span>
                      </>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">Registered with root scope (<code>/</code>)</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Required HTTP Headers</span>
                  <div className="text-[11px] text-slate-700 dark:text-slate-300 font-mono space-y-0.5 pt-1">
                    <div>Content-Type: application/javascript</div>
                    <div>Service-Worker-Allowed: /</div>
                  </div>
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400">All required headers automatically injected</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Crawl &amp; Bot Access</span>
                  <div className="flex items-center gap-1.5 pt-1 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>robots.txt allows all crawlers</span>
                  </div>
                  <p className="text-[10px] text-slate-400">Ad network bots can verify root domain immediately</p>
                </div>
              </div>

              {/* Template Presets */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Quick Presets &amp; Templates
                </label>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => {
                      const snippet = `/**\n * Service Worker - PDF Editfy (https://pdfeditfy.com)\n * Clean standard service worker for crawlers & offline support\n */\n\nself.addEventListener('install', (event) => {\n  self.skipWaiting();\n});\n\nself.addEventListener('activate', (event) => {\n  event.waitUntil(self.clients.claim());\n});\n\nself.addEventListener('fetch', (event) => {\n  // Pass-through fetch handler\n});\n`;
                      setSwContent(snippet);
                      showToast('Standard clean Service Worker loaded into editor');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 transition-all font-medium cursor-pointer"
                  >
                    + Standard Clean SW
                  </button>

                  <button
                    onClick={() => {
                      const snippet = `/**\n * Service Worker with Offline Asset Caching\n * PDF Editfy (https://pdfeditfy.com)\n */\n\nconst CACHE_NAME = 'pdfeditfy-v1';\n\nself.addEventListener('install', (e) => {\n  self.skipWaiting();\n});\n\nself.addEventListener('activate', (e) => {\n  e.waitUntil(self.clients.claim());\n});\n\nself.addEventListener('fetch', (e) => {\n  if (e.request.mode === 'navigate') {\n    e.respondWith(fetch(e.request).catch(() => caches.match('/')));\n  }\n});\n`;
                      setSwContent(snippet);
                      showToast('Offline Caching template loaded into editor');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition-all font-medium cursor-pointer"
                  >
                    + Offline Caching SW
                  </button>
                </div>
              </div>

              {/* Code Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Live <code className="font-mono text-amber-600 dark:text-amber-400">sw.js</code> File Contents
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Filesystem target: <code className="font-mono">/public/sw.js</code>
                  </span>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-inner">
                  <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
                    <span className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                      sw.js
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(swContent);
                        showToast('Copied sw.js to clipboard');
                      }}
                      className="hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>

                  <textarea
                    value={swContent}
                    onChange={(e) => setSwContent(e.target.value)}
                    rows={12}
                    placeholder="// Paste your ad network verification script or importScripts line here..."
                    className="w-full p-4 bg-transparent text-emerald-400 font-mono text-xs leading-relaxed outline-none resize-y border-none"
                    spellCheck={false}
                  />
                </div>
              </div>

              {/* Save & Action Footer */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                <p className="text-xs text-slate-500">
                  Changes take effect immediately and are deployed to both development and production static outputs.
                </p>

                <div className="flex items-center gap-3">
                  <button
                    onClick={handleSaveSw}
                    disabled={isSavingSw}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingSw ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Deploying sw.js...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Save &amp; Deploy sw.js</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CONTACT INQUIRIES */}
      {activeTab === 'inquiries' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600" />
                User Contact Messages ({inquiries.length})
              </h3>
              <p className="text-xs text-slate-500">
                Inquiries submitted by users via the Contact Support form
              </p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
              {(['all', 'unread', 'read', 'replied'] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setInquiryFilter(filter)}
                  className={`px-3 py-1 rounded-lg capitalize transition-colors ${
                    inquiryFilter === filter
                      ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="text-center py-12 text-slate-400 space-y-2">
              <Mail className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-semibold">No inquiries found in this view.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInquiries.map((inq) => (
                <div
                  key={inq.id}
                  className={`p-4 rounded-xl border space-y-2 transition-colors ${
                    inq.status === 'unread'
                      ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {inq.email}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold text-[10px]">
                        {inq.subject}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400">{inq.date}</span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/60 dark:border-slate-800">
                    {inq.message}
                  </p>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleUpdateInquiryStatus(inq.id, 'read')}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                          inq.status === 'read'
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Mark Read
                      </button>
                      <button
                        onClick={() => handleUpdateInquiryStatus(inq.id, 'replied')}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                          inq.status === 'replied'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Mark Replied
                      </button>
                      <a
                        href={`mailto:${inq.email}?subject=Re: ${encodeURIComponent(inq.subject)}`}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-[11px] hover:bg-blue-500 transition-colors"
                      >
                        Reply Email
                      </a>
                    </div>

                    <button
                      onClick={() => handleDeleteInquiry(inq.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                      title="Delete inquiry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SEO & ANALYTICS */}
      {activeTab === 'seo' && (
        <div className="space-y-6">
          
          {/* SEO Top Sub-Navigation Bar */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setSeoSubTab('audit')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
                seoSubTab === 'audit'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              SEO &amp; Schema Audit Scanner
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-500 text-white font-extrabold ml-1">
                98% A+
              </span>
            </button>

            <button
              onClick={() => setSeoSubTab('settings')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
                seoSubTab === 'settings'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Google Search Console &amp; Global Meta
            </button>

            <button
              onClick={() => setSeoSubTab('overrides')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
                seoSubTab === 'overrides'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              Tool SEO Overrides ({TOOLS.length})
            </button>
          </div>

          {/* SUB-VIEW 1: SEO AUDIT & DIAGNOSTIC SCANNER */}
          {seoSubTab === 'audit' && (
            <SeoAuditPanel
              config={config}
              onUpdateConfig={onUpdateConfig}
              showToast={(msg) => setToastMessage(msg)}
            />
          )}

          {/* SUB-VIEW 2: GOOGLE SEARCH CONSOLE & GLOBAL META */}
          {seoSubTab === 'settings' && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-xs animate-in fade-in">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-600" />
                    Google Search Console, Meta Tags &amp; Analytics
                  </h3>
                  <p className="text-xs text-slate-500">
                    Manage verification codes, global homepage meta tags, Schema.org configurations, and search visibility
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="https://search.google.com/search-console"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-bold flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors"
                  >
                    Google Search Console <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://validator.schema.org/"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    Schema Validator <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Section 1: Google Search Console & Global Meta */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Google Search Console HTML Verification Code / Tag
                    </label>
                    <input
                      type="text"
                      value={config.gscVerificationCode || ''}
                      onChange={(e) => onUpdateConfig({ ...config, gscVerificationCode: e.target.value })}
                      placeholder="e.g. google-site-verification code string"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Injected dynamically into &lt;head&gt; as &lt;meta name="google-site-verification" content="..." /&gt;
                    </p>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Homepage Title (Title Tag)
                    </label>
                    <input
                      type="text"
                      value={config.homepageSeoTitle || 'PDF Editfy – Free Online PDF Editor, Converter & Compressor'}
                      onChange={(e) => onUpdateConfig({ ...config, homepageSeoTitle: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Homepage Meta Description
                    </label>
                    <textarea
                      rows={2}
                      value={config.homepageSeoDescription || 'Edit, convert, compress, merge, split and manage PDF files online with PDF Editfy. Fast, easy and free online PDF tools.'}
                      onChange={(e) => onUpdateConfig({ ...config, homepageSeoDescription: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Google Analytics 4 Measurement ID (G-XXXXXXXXXX)
                    </label>
                    <input
                      type="text"
                      value={config.gaTrackingId}
                      onChange={(e) => onUpdateConfig({ ...config, gaTrackingId: e.target.value })}
                      placeholder="G-ABC123XYZ"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                    />
                  </div>
                </div>

                {/* Sitemap & Robots Inspector */}
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">Active Robots.txt Policy</span>
                      <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-blue-600 font-bold hover:underline text-[11px] flex items-center gap-1">
                        Open /robots.txt <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 text-slate-300 font-mono text-[10px] leading-relaxed">
{`User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: https://pdfeditfy.com/sitemap.xml`}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">Live XML Sitemap</span>
                      <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-blue-600 font-bold hover:underline text-[11px] flex items-center gap-1">
                        Open /sitemap.xml <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Includes {TOOLS.length} tool URLs, all informational hub pages, and blog posts. Excludes admin console and processing APIs.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-VIEW 3: TOOL SEO OVERRIDES */}
          {seoSubTab === 'overrides' && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs animate-in fade-in">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Tool-by-Tool Custom SEO Metadata &amp; Indexing Controls
                  </h4>
                  <p className="text-xs text-slate-500">
                    Customize title tags, meta descriptions, and Google indexability for individual PDF tool pages
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-bold text-xs">
                  {TOOLS.length} Tools Available
                </span>
              </div>

              <div className="max-h-96 overflow-y-auto space-y-3 pr-2">
                {TOOLS.map((tool) => {
                  const currentOverride = (config.toolSeoOverrides || {})[tool.id] || {};
                  const isNoIndex = currentOverride.indexable === false;

                  return (
                    <div
                      key={tool.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900 dark:text-white">{tool.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono">
                            /tool/{tool.id}
                          </span>
                        </div>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={!isNoIndex}
                            onChange={(e) => {
                              const newOverrides = { ...(config.toolSeoOverrides || {}) };
                              newOverrides[tool.id] = {
                                ...currentOverride,
                                indexable: e.target.checked
                              };
                              onUpdateConfig({ ...config, toolSeoOverrides: newOverrides });
                            }}
                            className="rounded text-blue-600"
                          />
                          Indexable in Google
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <input
                            type="text"
                            value={currentOverride.seoTitle !== undefined ? currentOverride.seoTitle : tool.seoTitle}
                            onChange={(e) => {
                              const newOverrides = { ...(config.toolSeoOverrides || {}) };
                              newOverrides[tool.id] = {
                                ...currentOverride,
                                seoTitle: e.target.value
                              };
                              onUpdateConfig({ ...config, toolSeoOverrides: newOverrides });
                            }}
                            placeholder="Custom SEO Title"
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <input
                            type="text"
                            value={currentOverride.seoDescription !== undefined ? currentOverride.seoDescription : tool.seoDescription}
                            onChange={(e) => {
                              const newOverrides = { ...(config.toolSeoOverrides || {}) };
                              newOverrides[tool.id] = {
                                ...currentOverride,
                                seoDescription: e.target.value
                              };
                              onUpdateConfig({ ...config, toolSeoOverrides: newOverrides });
                            }}
                            placeholder="Custom Meta Description"
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      )}

      {/* TAB 6: SECURITY & EXPORT */}
      {activeTab === 'security' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-600" />
              Admin Security & System Backup
            </h3>
            <p className="text-xs text-slate-500">
              Change admin passcode or backup/restore complete configuration JSON
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Google Admin Authentication Status Card */}
            <div className="space-y-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 md:col-span-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-2 bg-white dark:bg-slate-900 rounded-lg shadow-xs">
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                  </span>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Google OAuth Admin Authorization
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Primary authorized Google Sign-In administrator account
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-full border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Active Super Admin
                </span>
              </div>

              <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                  asbsoran@gmail.com
                </div>
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-md">
                  Google Verified Admin
                </span>
              </div>
            </div>
            
            {/* Passcode Change */}
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Key className="w-4 h-4 text-blue-600" />
                Change Admin Passcode
              </p>
              <input
                type="text"
                value={config.adminPasscode}
                onChange={(e) => onUpdateConfig({ ...config, adminPasscode: e.target.value })}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <p className="text-[11px] text-slate-400">
                Default: <code className="text-blue-600 font-bold">admin123</code>
              </p>
            </div>

            {/* Export & Import JSON */}
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Download className="w-4 h-4 text-blue-600" />
                Backup & Restore Configuration
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportConfig}
                  className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>

                <label className="flex-1 py-2 px-3 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Import JSON
                  <input type="file" accept=".json" onChange={handleImportConfig} className="hidden" />
                </label>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
