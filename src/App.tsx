import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Hero } from './components/Hero';
import { ToolGrid } from './components/ToolGrid';
import { Footer } from './components/Footer';
import { HomeEditorialSection } from './components/HomeEditorialSection';
import { AdPlacement } from './components/AdPlacement';
import { ensureEzoicScriptsLoaded } from './components/EzoicBanner';
import { CookieBanner } from './components/CookieBanner';
import { AdminLoginModal } from './components/admin/AdminLoginModal';
import { ToolPageLayout } from './components/tools/ToolPageLayout';
import { recordToolOpen } from './utils/activityTracker';

// Lazy Loaded Tool Components
const PDFEditorTool = lazy(() => import('./components/tools/PDFEditorTool').then(m => ({ default: m.PDFEditorTool })));
const PDFSecurityTool = lazy(() => import('./components/tools/PDFSecurityTool').then(m => ({ default: m.PDFSecurityTool })));
const PDFMergeSplitTool = lazy(() => import('./components/tools/PDFMergeSplitTool').then(m => ({ default: m.PDFMergeSplitTool })));
const PDFCompressTool = lazy(() => import('./components/tools/PDFCompressTool').then(m => ({ default: m.PDFCompressTool })));
const WordTool = lazy(() => import('./components/tools/WordTool').then(m => ({ default: m.WordTool })));
const ExcelTool = lazy(() => import('./components/tools/ExcelTool').then(m => ({ default: m.ExcelTool })));
const ImageEditorTool = lazy(() => import('./components/tools/ImageEditorTool').then(m => ({ default: m.ImageEditorTool })));
const ImageToUrlTool = lazy(() => import('./components/tools/ImageToUrlTool').then(m => ({ default: m.ImageToUrlTool })));
const FaviconGeneratorTool = lazy(() => import('./components/tools/FaviconGeneratorTool').then(m => ({ default: m.FaviconGeneratorTool })));
const OCRTool = lazy(() => import('./components/tools/OCRTool').then(m => ({ default: m.OCRTool })));
const UniversalConvertTool = lazy(() => import('./components/tools/UniversalConvertTool').then(m => ({ default: m.UniversalConvertTool })));
const GSTInvoiceGeneratorTool = lazy(() => import('./components/tools/GSTInvoiceGeneratorTool').then(m => ({ default: m.GSTInvoiceGeneratorTool })));
const ImageEnhancerTool = lazy(() => import('./components/tools/ImageEnhancerTool').then(m => ({ default: m.ImageEnhancerTool })));
const PDFPageNumbersTool = lazy(() => import('./components/tools/PDFPageNumbersTool').then(m => ({ default: m.PDFPageNumbersTool })));
const PDFCropResizeTool = lazy(() => import('./components/tools/PDFCropResizeTool').then(m => ({ default: m.PDFCropResizeTool })));
const PDFLayoutPrintTool = lazy(() => import('./components/tools/PDFLayoutPrintTool').then(m => ({ default: m.PDFLayoutPrintTool })));
const PDFAdvanceUtilityTool = lazy(() => import('./components/tools/PDFAdvanceUtilityTool').then(m => ({ default: m.PDFAdvanceUtilityTool })));

// Lazy Loaded Pages & Admin Components
const BlogPage = lazy(() => import('./components/pages/BlogPage').then(m => ({ default: m.BlogPage })));
const FAQPage = lazy(() => import('./components/pages/FAQPage').then(m => ({ default: m.FAQPage })));
const ContactPage = lazy(() => import('./components/pages/ContactPage').then(m => ({ default: m.ContactPage })));
const CompliancePages = lazy(() => import('./components/pages/CompliancePages').then(m => ({ default: m.CompliancePages })));
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const NotFoundPage = lazy(() => import('./components/pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));

// Loading Spinner Fallback for Lazy Loaded Components
const ToolLoadingFallback = () => (
  <div className="flex flex-col items-center justify-center min-h-[400px] p-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm animate-pulse">
    <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
    <p className="text-slate-600 dark:text-slate-300 font-bold text-sm">Loading Workspace...</p>
    <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">Initializing fast in-browser processor</p>
  </div>
);

// Data & Helpers
import { TOOLS } from './data/toolsData';
import { TOOL_SEO_DETAILS } from './data/toolSeoData';
import { BLOG_POSTS } from './data/blogData';
import { FAQ_ITEMS } from './data/faqData';
import { CategoryType, AdminConfig } from './types';
import { LanguageCode } from './data/translations';
import { useLanguage } from './lib/LanguageContext';
import { updateSEOMeta, extractGscVerificationToken } from './utils/seo';
import { Megaphone, AlertTriangle } from 'lucide-react';
import { GlobalDropZone } from './components/common/GlobalDropZone';
import { GlobalProgressBar } from './components/common/GlobalProgressBar';
import { QuickSearchModal } from './components/common/QuickSearchModal';


const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  siteName: 'pdfeditfy.com',
  homepageSeoTitle: 'PDF Editfy – Free Online PDF Editor, Converter & Compressor',
  homepageSeoDescription: 'Edit, convert, compress, merge, split and manage PDF files online with PDF Editfy. Fast, easy and free online PDF tools.',
  announcementBar: {
    enabled: false,
    text: 'Welcome to PDF Editfy – Free Online PDF, Word, Excel & Image Workstation.',
    type: 'info',
  },
  maintenanceMode: false,
  adsensePublisherId: 'ca-pub-9806760868514523',
  adsEnabled: true,
  toolAdSlotType: 'banner',
  toolAdSlots: {
    leaderboard: true,
    banner: true,
    sidebar: true,
  },
  adsenseCustomSlots: {
    leaderboard: '',
    banner: '',
    sidebar: '',
  },
  adServingMode: 'adsense_only',
  ezoicEnabled: false,
  ezoicSiteId: '',
  ezoicCmpEnabled: true,
  ezoicPlaceholders: {
    leaderboard: '101',
    banner: '102',
    sidebar: '103',
    homepageBottom: '104',
    rectangle: '105',
  },
  disabledTools: [],
  customBadges: {},
  adminPasscode: 'Sobha@752027',
  analyticsEnabled: true,
  gaTrackingId: 'G-PDFEDITFY01',
  maxUploadSizeMB: 100,
  gscVerificationCode: 'EtKQJ-6YVmdMT4m0qjezp_tsNZQozlZPRjZ1PNF6pE0',
  toolSeoOverrides: {},
};

export default function App() {
  const [currentCategory, setCurrentCategory] = useState<CategoryType>('All');
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(null);
  const [disabledToolNotice, setDisabledToolNotice] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);

  // Single Admin State & Config
  const [adminConfig, setAdminConfig] = useState<AdminConfig>(() => {
    const ssrGscToken =
      typeof document !== 'undefined'
        ? extractGscVerificationToken(
            document.querySelector('meta[name="google-site-verification"]')?.getAttribute('content') || ''
          )
        : '';

    try {
      const saved = localStorage.getItem('pdfeditfy_admin_config');
      const migratedToAdSense = localStorage.getItem('pdfeditfy_adsense_mode_v2') === '1';
      if (saved) {
        const parsed = JSON.parse(saved);
        const shouldMigrateDefaultEzoic = !migratedToAdSense && !parsed.ezoicSiteId;
        if (!migratedToAdSense) {
          localStorage.setItem('pdfeditfy_adsense_mode_v2', '1');
        }
        const resolvedMode = shouldMigrateDefaultEzoic
          ? 'adsense_only'
          : (parsed.adServingMode || 'adsense_only');
        const resolvedEzoicEnabled = shouldMigrateDefaultEzoic
          ? false
          : (parsed.ezoicEnabled ?? false);

        const nextConfig: AdminConfig = {
          ...DEFAULT_ADMIN_CONFIG,
          ...parsed,
          gscVerificationCode:
            ssrGscToken || parsed.gscVerificationCode || DEFAULT_ADMIN_CONFIG.gscVerificationCode,
          adsEnabled: parsed.adsEnabled !== undefined ? parsed.adsEnabled : true,
          ezoicEnabled: resolvedEzoicEnabled,
          adServingMode: resolvedMode,
        };
        if (shouldMigrateDefaultEzoic) {
          localStorage.setItem('pdfeditfy_admin_config', JSON.stringify(nextConfig));
        }
        return nextConfig;
      }
      localStorage.setItem('pdfeditfy_adsense_mode_v2', '1');
      return {
        ...DEFAULT_ADMIN_CONFIG,
        gscVerificationCode: ssrGscToken,
        adsEnabled: true,
        ezoicEnabled: false,
      };
    } catch {
      return {
        ...DEFAULT_ADMIN_CONFIG,
        gscVerificationCode: ssrGscToken,
        adsEnabled: true,
        ezoicEnabled: false,
      };
    }
  });

  // Sync Google Search Console verification code from server-side config on mount
  useEffect(() => {
    let active = true;
    fetch('/api/seo-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || typeof data.gscVerificationCode !== 'string') return;
        const srvToken = extractGscVerificationToken(data.gscVerificationCode);
        setAdminConfig((prev) => {
          const prevToken = extractGscVerificationToken(prev.gscVerificationCode);
          if (srvToken === prevToken) return prev;
          const next = { ...prev, gscVerificationCode: srvToken };
          try {
            localStorage.setItem('pdfeditfy_admin_config', JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
      })
      .catch(() => {
        // Ignore network errors during initial SEO sync
      });
    return () => {
      active = false;
    };
  }, []);

  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    return sessionStorage.getItem('pdfeditfy_admin_authed') === 'true';
  });

  const [showAdminLogin, setShowAdminLogin] = useState<boolean>(false);

  // Only preload Ezoic standalone scripts when Ezoic mode is explicitly active
  useEffect(() => {
    const usesEzoic =
      adminConfig.adsEnabled &&
      (adminConfig.adServingMode === 'ezoic_only' ||
        (adminConfig.adServingMode === 'hybrid' && adminConfig.ezoicEnabled) ||
        (adminConfig.adServingMode === 'fallback' && adminConfig.ezoicEnabled));
    if (usesEzoic) {
      ensureEzoicScriptsLoaded(adminConfig.ezoicCmpEnabled ?? true);
    }
  }, [adminConfig.adsEnabled, adminConfig.ezoicEnabled, adminConfig.adServingMode, adminConfig.ezoicCmpEnabled]);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('pdfeditfy_theme') || localStorage.getItem('docushift_theme');
    if (saved) {
      return saved === 'dark';
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Recently used tools tracking
  const [recentlyUsed, setRecentlyUsed] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('pdfeditfy_recent') || localStorage.getItem('docushift_recent') || '["edit-pdf", "compress-pdf"]');
    } catch {
      return ['edit-pdf', 'compress-pdf'];
    }
  });

  // Language state synchronized with LanguageContext & localStorage
  const { setLanguage: setContextLanguage } = useLanguage();
  const [currentLanguage, setCurrentLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('pdfeditfy_lang') as LanguageCode;
      if (saved === 'en' || saved === 'es' || saved === 'fr' || saved === 'de') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'en';
  });

  const handleSelectLanguage = (lang: LanguageCode) => {
    setCurrentLanguage(lang);
    setContextLanguage(lang);
    try {
      localStorage.setItem('pdfeditfy_lang', lang);
    } catch {
      // Ignore storage access errors
    }
    document.documentElement.lang = lang;
  };

  // Global Drag and Drop dropped files state
  const [droppedFiles, setDroppedFiles] = useState<{ files: File[]; timestamp: number } | null>(null);

  // Global Drag and Drop Handler
  const handleGlobalFilesDropped = (files: File[]) => {
    if (!files || files.length === 0) return;

    if (activeToolId) {
      setDroppedFiles({ files, timestamp: Date.now() });
      return;
    }

    // Automatically pick the most appropriate tool based on file type
    const firstFile = files[0];
    const name = firstFile.name.toLowerCase();

    let targetTool = 'edit-pdf';
    if (name.endsWith('.pdf')) {
      if (files.length > 1) {
        targetTool = 'merge-pdf';
      } else {
        targetTool = 'edit-pdf';
      }
    } else if (name.endsWith('.docx') || name.endsWith('.doc') || name.endsWith('.rtf') || name.endsWith('.odt')) {
      targetTool = 'word-to-pdf';
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv') || name.endsWith('.ods')) {
      targetTool = 'edit-excel';
    } else if (name.endsWith('.pptx') || name.endsWith('.ppt') || name.endsWith('.odp')) {
      targetTool = 'ppt-to-pdf';
    } else if (name.match(/\.(jpg|jpeg|png|webp|svg|bmp|tiff|gif)$/i)) {
      targetTool = 'image-converter';
    } else {
      targetTool = 'universal-converter';
    }

    handleSelectTool(targetTool);
    setDroppedFiles({ files, timestamp: Date.now() });
  };

  // Sync Dark Mode class on document HTML root
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
      localStorage.setItem('pdfeditfy_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
      localStorage.setItem('pdfeditfy_theme', 'light');
    }
  }, [darkMode]);

  // Dynamic SEO Title & Meta update based on active view with full Structured Data
  useEffect(() => {
    if (isNotFound) {
      updateSEOMeta({
        title: '404 - Page Not Found',
        description: 'The requested page or tool does not exist on PDF Editfy.',
        canonicalUrl: 'https://pdfeditfy.com/404',
        noindex: true,
        gscVerificationCode: adminConfig.gscVerificationCode,
      });
      return;
    }

    if (activeToolId) {
      const tool = TOOLS.find((t) => t.id === activeToolId);
      const seoDetail = TOOL_SEO_DETAILS[activeToolId];
      const customOverride = (adminConfig.toolSeoOverrides || {})[activeToolId] || {};

      if (tool) {
        const title = customOverride.seoTitle || tool.seoTitle || `${tool.name} – Free Online Tool`;
        const description = customOverride.seoDescription || tool.seoDescription || seoDetail?.shortIntro || tool.description;
        const canonicalUrl = `https://pdfeditfy.com/tool/${tool.id}`;
        const isNoIndex = customOverride.indexable === false;

        updateSEOMeta({
          title,
          description,
          canonicalUrl,
          noindex: isNoIndex,
          breadcrumbs: [
            { name: 'Home', url: 'https://pdfeditfy.com/' },
            { name: tool.category, url: `https://pdfeditfy.com/#${tool.category}` },
            { name: tool.name, url: canonicalUrl },
          ],
          faqs: seoDetail?.faqs,
          softwareApp: {
            name: tool.name,
            description,
            url: canonicalUrl,
            category: 'UtilitiesApplication',
          },
          gscVerificationCode: adminConfig.gscVerificationCode,
        });
      }
    } else if (activePage) {
      if (activePage === 'blog' && activeBlogSlug) {
        const post = BLOG_POSTS.find((p) => p.slug === activeBlogSlug);
        if (post) {
          updateSEOMeta({
            title: `${post.title} – PDF Editfy`,
            description: post.summary,
            canonicalUrl: `https://pdfeditfy.com/blog/${post.slug}`,
            ogType: 'article',
            breadcrumbs: [
              { name: 'Home', url: 'https://pdfeditfy.com/' },
              { name: 'Knowledge Hub', url: 'https://pdfeditfy.com/blog' },
              { name: post.title, url: `https://pdfeditfy.com/blog/${post.slug}` },
            ],
            gscVerificationCode: adminConfig.gscVerificationCode,
          });
          return;
        }
      }

      const pageTitles: Record<string, { title: string; desc: string }> = {
        about: {
          title: 'About Us – PDF Editfy',
          desc: 'Learn about PDF Editfy, our mission to provide free, private, and secure online document and PDF tools for everyone without sign-up.',
        },
        contact: {
          title: 'Contact Support – PDF Editfy',
          desc: 'Contact the PDF Editfy team with support questions, inquiries, or feedback.',
        },
        privacy: {
          title: 'Privacy Policy – PDF Editfy',
          desc: 'PDF Editfy privacy policy, zero data retention guarantee, and client-side processing details.',
        },
        terms: {
          title: 'Terms of Service – PDF Editfy',
          desc: 'Terms of service and acceptable use agreement for PDF Editfy tools.',
        },
        disclaimer: {
          title: 'Disclaimer – PDF Editfy',
          desc: 'Legal disclaimer and service availability guidelines for PDF Editfy online platform.',
        },
        faq: {
          title: 'Frequently Asked Questions – PDF Editfy',
          desc: 'Answers to frequently asked questions about PDF Editfy features, tools, conversions, and security.',
        },
        blog: {
          title: 'PDF & Document Guides – PDF Editfy Knowledge Hub',
          desc: 'Helpful tutorials, document management advice, and guides for PDFs, Word files, spreadsheets, and images.',
        },
        admin: {
          title: 'Admin Console – PDF Editfy',
          desc: 'PDF Editfy Administrator Dashboard',
        },
      };

      const pageMeta = pageTitles[activePage] || {
        title: `${activePage.toUpperCase()} – PDF Editfy`,
        desc: 'PDF Editfy free online PDF editor, converter, and document workstation.',
      };

      updateSEOMeta({
        title: pageMeta.title,
        description: pageMeta.desc,
        canonicalUrl: activePage === 'admin' ? undefined : `https://pdfeditfy.com/${activePage}`,
        noindex: activePage === 'admin',
        faqs: activePage === 'faq' ? FAQ_ITEMS : undefined,
        breadcrumbs: [
          { name: 'Home', url: 'https://pdfeditfy.com/' },
          { name: pageMeta.title.replace(' – PDF Editfy', ''), url: `https://pdfeditfy.com/${activePage}` },
        ],
        gscVerificationCode: adminConfig.gscVerificationCode,
      });
    } else {
      // Homepage
      updateSEOMeta({
        title: adminConfig.homepageSeoTitle || 'PDF Editfy – Free Online PDF Editor, Converter & Compressor',
        description:
          adminConfig.homepageSeoDescription ||
          'Edit, convert, compress, merge, split and manage PDF files online with PDF Editfy. Fast, easy and free online PDF tools.',
        canonicalUrl: 'https://pdfeditfy.com/',
        gscVerificationCode: adminConfig.gscVerificationCode,
      });
    }
  }, [activeToolId, activePage, activeBlogSlug, isNotFound, adminConfig]);

  // Update admin config helper
  const handleUpdateAdminConfig = (newConfig: AdminConfig) => {
    setAdminConfig(newConfig);
    localStorage.setItem('pdfeditfy_admin_config', JSON.stringify(newConfig));
  };

  const [adminInitialTab, setAdminInitialTab] = useState<
    'overview' | 'action-log' | 'tools' | 'monetization' | 'inquiries' | 'seo' | 'security'
  >('overview');

  // Admin login trigger
  const handleOpenAdminConsole = useCallback((targetTab?: string) => {
    if (targetTab) {
      setAdminInitialTab(targetTab as any);
    }
    if (isAdminLoggedIn) {
      setActivePage('admin');
      setActiveToolId(null);
      setIsNotFound(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowAdminLogin(true);
    }
  }, [isAdminLoggedIn]);

  const handleAdminLoginSuccess = () => {
    setIsAdminLoggedIn(true);
    sessionStorage.setItem('pdfeditfy_admin_authed', 'true');
    setShowAdminLogin(false);
    setActivePage('admin');
    setActiveToolId(null);
    setIsNotFound(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLogout = () => {
    setIsAdminLoggedIn(false);
    sessionStorage.removeItem('pdfeditfy_admin_authed');
    localStorage.removeItem('pdfeditfy_admin_google_user');
    setActivePage(null);
    setIsNotFound(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // URL Route Parser for deep-linking (sitemap crawling, short URLs & clean direct URLs)
  useEffect(() => {
    const parseRoute = () => {
      const rawPath = window.location.pathname.replace(/^\//, '').toLowerCase();
      const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
      const params = new URLSearchParams(window.location.search);

      // Check Short Image URL deep-links: /i/:id, /s/:id, /img/:id, /short/:id, or ?img=, ?i=, ?s=
      const isShortUrlPath =
        rawPath.startsWith('i/') ||
        rawPath.startsWith('s/') ||
        rawPath.startsWith('img/') ||
        rawPath.startsWith('short/') ||
        hash.startsWith('i/') ||
        hash.startsWith('s/') ||
        hash.startsWith('img/') ||
        hash.startsWith('short/');

      const hasShortUrlParam = params.has('img') || params.has('i') || params.has('s') || params.has('image');

      if (isShortUrlPath || hasShortUrlParam) {
        setActiveToolId('image-to-url');
        setActivePage(null);
        setIsNotFound(false);
        return;
      }

      if (!rawPath && !hash && !params.get('tool') && !params.get('page')) {
        setActiveToolId(null);
        setActivePage(null);
        setIsNotFound(false);
        return;
      }

      // Check tool routes: /tool/:id or direct slug match
      let candidate = '';
      if (rawPath.startsWith('tool/')) {
        candidate = rawPath.replace('tool/', '');
      } else if (hash.startsWith('tool/')) {
        candidate = hash.replace('tool/', '');
      } else if (params.get('tool')) {
        candidate = params.get('tool') || '';
      } else {
        candidate = rawPath || hash;
      }

      // 1. Direct tool ID match
      const directTool = TOOLS.find((t) => t.id === candidate);
      if (directTool) {
        setActiveToolId(directTool.id);
        setActivePage(null);
        setIsNotFound(false);
        return;
      }

      // 2. Alias / Canonical Slug match from TOOL_SEO_DETAILS
      for (const [toolId, detail] of Object.entries(TOOL_SEO_DETAILS)) {
        if (
          detail.canonicalSlug === candidate ||
          (detail.alternateSlugs && detail.alternateSlugs.includes(candidate))
        ) {
          setActiveToolId(toolId);
          setActivePage(null);
          setIsNotFound(false);
          return;
        }
      }

      // 3. Static Pages & Blog Articles
      if (rawPath.startsWith('blog/')) {
        const slug = rawPath.replace('blog/', '');
        setActiveBlogSlug(slug || null);
        setActivePage('blog');
        setActiveToolId(null);
        setIsNotFound(false);
        return;
      }

      const validPages = ['about', 'privacy', 'terms', 'disclaimer', 'contact', 'faq', 'blog', 'admin'];
      let matchedPage: string | null = null;

      if (validPages.includes(rawPath)) {
        matchedPage = rawPath;
      } else if (validPages.includes(hash)) {
        matchedPage = hash;
      } else if (params.get('page') && validPages.includes(params.get('page')!)) {
        matchedPage = params.get('page');
      }

      if (matchedPage) {
        if (matchedPage === 'admin' && !sessionStorage.getItem('pdfeditfy_admin_authed')) {
          setShowAdminLogin(true);
        } else {
          setActiveBlogSlug(null);
          setActivePage(matchedPage);
          setActiveToolId(null);
          setIsNotFound(false);
        }
        return;
      }

      // If URL was provided but matched neither tool nor valid page -> 404
      if (rawPath && rawPath !== '' && rawPath !== '/') {
        setIsNotFound(true);
        setActiveToolId(null);
        setActivePage(null);
      }
    };

    parseRoute();
    window.addEventListener('popstate', parseRoute);
    return () => window.removeEventListener('popstate', parseRoute);
  }, []);

  // Launch tool handler with URL pushState
  const handleSelectTool = (toolId: string) => {
    if (adminConfig.disabledTools.includes(toolId)) {
      const target = TOOLS.find((t) => t.id === toolId);
      setDisabledToolNotice(`${target?.name || 'This tool'} is currently under maintenance. Please try another tool.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setDisabledToolNotice(null);
    setActiveToolId(toolId);
    setActivePage(null);
    setActiveBlogSlug(null);
    setIsNotFound(false);
    recordToolOpen(toolId);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (window.location.pathname !== `/tool/${toolId}`) {
      window.history.pushState({}, '', `/tool/${toolId}`);
    }

    // Update Recently Used
    const updatedRecent = [toolId, ...recentlyUsed.filter((id) => id !== toolId)].slice(0, 5);
    setRecentlyUsed(updatedRecent);
    localStorage.setItem('pdfeditfy_recent', JSON.stringify(updatedRecent));
  };

  // Clear Recently Used handler
  const handleClearRecentlyUsed = () => {
    setRecentlyUsed([]);
    localStorage.removeItem('pdfeditfy_recent');
    localStorage.removeItem('docushift_recent');
  };

  const handleOpenPage = (pageName: string) => {
    if (pageName === 'admin') {
      handleOpenAdminConsole();
      return;
    }
    setActiveBlogSlug(null);
    setActivePage(pageName);
    setActiveToolId(null);
    setIsNotFound(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (window.location.pathname !== `/${pageName}`) {
      window.history.pushState({}, '', `/${pageName}`);
    }
  };

  const handleOpenBlogPost = (slug: string) => {
    setActiveBlogSlug(slug);
    setActivePage('blog');
    setActiveToolId(null);
    setIsNotFound(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (window.location.pathname !== `/blog/${slug}`) {
      window.history.pushState({}, '', `/blog/${slug}`);
    }
  };

  const handleGoHome = useCallback(() => {
    setActiveToolId(null);
    setActivePage(null);
    setActiveBlogSlug(null);
    setIsNotFound(false);
    setSearchQuery('');
    setDroppedFiles(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  // Global keyboard shortcuts for productivity:
  // - Ctrl+Shift+7 / Cmd+Shift+7: Open Admin Console
  // - Ctrl+K / Cmd+K (or '/' outside inputs): Open Quick Tool Search
  // - Esc: Close active search/modal, blur input or clear homepage filter, or go home / clear current tool
  useEffect(() => {
    const isEditableElement = (el: Element | null): el is HTMLElement => {
      if (!el || !(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+7 (or Cmd+Shift+7) opens the Admin Console
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        !e.altKey &&
        (e.code === 'Digit7' || e.key === '7' || e.key === '&')
      ) {
        e.preventDefault();
        setIsSearchOpen(false);
        handleOpenAdminConsole();
        return;
      }

      // Ctrl+K or Cmd+K opens/toggles quick tool search from anywhere
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        return;
      }

      // Forward slash opens quick search when not typing in an editable field
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isEditableElement(document.activeElement)
      ) {
        e.preventDefault();
        setIsSearchOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;

        if (isSearchOpen) {
          e.preventDefault();
          setIsSearchOpen(false);
          return;
        }

        if (showAdminLogin) {
          e.preventDefault();
          setShowAdminLogin(false);
          return;
        }

        if (isEditableElement(document.activeElement)) {
          document.activeElement.blur();
          if (!activeToolId && !activePage && !isNotFound && searchQuery) {
            setSearchQuery('');
          }
          return;
        }

        if (activeToolId || activePage || isNotFound) {
          e.preventDefault();
          handleGoHome();
          return;
        }

        if (searchQuery || currentCategory !== 'All' || disabledToolNotice) {
          e.preventDefault();
          setSearchQuery('');
          setCurrentCategory('All');
          setDisabledToolNotice(null);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    isSearchOpen,
    showAdminLogin,
    activeToolId,
    activePage,
    isNotFound,
    searchQuery,
    currentCategory,
    disabledToolNotice,
    handleGoHome,
    handleOpenAdminConsole,
  ]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200 overflow-x-clip">
      
      {/* Announcement Bar */}
      {adminConfig.announcementBar.enabled && adminConfig.announcementBar.text && (
        <div
          className={`px-4 py-2 text-center text-xs font-extrabold flex items-center justify-center gap-2 shrink-0 ${
            adminConfig.announcementBar.type === 'warning'
              ? 'bg-amber-500 text-slate-950'
              : adminConfig.announcementBar.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-blue-600 text-white'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          <span>{adminConfig.announcementBar.text}</span>
        </div>
      )}

      {/* Header */}
      <Header
        currentCategory={currentCategory}
        activeToolId={activeToolId}
        onSelectCategory={(cat) => {
          setCurrentCategory(cat);
          handleGoHome();
        }}
        onSelectTool={handleSelectTool}
        onOpenAdmin={handleOpenAdminConsole}
        recentlyUsed={recentlyUsed}
        onClearRecentlyUsed={handleClearRecentlyUsed}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onGoHome={handleGoHome}
        currentLanguage={currentLanguage}
        onSelectLanguage={handleSelectLanguage}
        onOpenQuickSearch={() => setIsSearchOpen(true)}
        onOpenPage={handleOpenPage}
      />

      {/* Maintenance Mode Overlay Notice */}
      {adminConfig.maintenanceMode && activePage !== 'admin' && (
        <div className="bg-amber-50 dark:bg-amber-950/80 border-b border-amber-200 dark:border-amber-800 p-4 text-center text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Notice: Scheduled maintenance is in progress. Some tools may operate in restricted mode.</span>
          <button
            onClick={() => handleOpenAdminConsole()}
            className="underline font-bold text-amber-900 dark:text-amber-100 hover:text-blue-600 cursor-pointer"
          >
            Admin Login
          </button>
        </div>
      )}

      {disabledToolNotice && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5 text-center text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-3 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{disabledToolNotice}</span>
          <button
            type="button"
            onClick={() => setDisabledToolNotice(null)}
            className="underline font-bold hover:text-amber-950 dark:hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="app-workspace-row flex-1 flex flex-wrap min-w-0">
        
        {/* Left Sidebar for Homepage */}
        {!activeToolId && !activePage && !isNotFound && (
          <Sidebar
            currentCategory={currentCategory}
            onSelectCategory={setCurrentCategory}
            recentlyUsed={recentlyUsed}
            onClearRecentlyUsed={handleClearRecentlyUsed}
            onSelectTool={handleSelectTool}
            onOpenPage={handleOpenPage}
          />
        )}

        {/* Main Content Workspace */}
        <main className="flex-1 min-w-0 flex flex-col p-4 sm:p-6 gap-6">
          
          {/* HOMEPAGE VIEW */}
          {!activeToolId && !activePage && !isNotFound && (
            <>
              <Hero
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                onQuickSelect={handleSelectTool}
                onFilesSelected={handleGlobalFilesDropped}
                onOpenPage={handleOpenPage}
              />

              <ToolGrid
                tools={TOOLS}
                selectedCategory={currentCategory}
                onSelectCategory={setCurrentCategory}
                onSelectTool={handleSelectTool}
                searchQuery={searchQuery}
                disabledTools={adminConfig.disabledTools}
                customBadges={adminConfig.customBadges}
              />

              <HomeEditorialSection
                onSelectTool={handleSelectTool}
                onOpenPage={handleOpenPage}
                onOpenBlogPost={handleOpenBlogPost}
              />

              {adminConfig.adsEnabled && (
                <AdPlacement
                  slotType="homepage_bottom"
                  adsEnabled={adminConfig.adsEnabled}
                  adServingMode={adminConfig.adServingMode}
                  customAds={adminConfig.customAds}
                  adsensePublisherId={adminConfig.adsensePublisherId}
                  adsenseSlot={adminConfig.adsenseCustomSlots?.leaderboard}
                  ezoicEnabled={adminConfig.ezoicEnabled}
                  ezoicSiteId={adminConfig.ezoicSiteId}
                  ezoicCmpEnabled={adminConfig.ezoicCmpEnabled}
                  ezoicPlaceholders={adminConfig.ezoicPlaceholders}
                />
              )}
            </>
          )}

          {/* 404 NOT FOUND PAGE */}
          {isNotFound && (
            <Suspense fallback={<ToolLoadingFallback />}>
              <NotFoundPage onGoHome={handleGoHome} onSelectTool={handleSelectTool} />
            </Suspense>
          )}

          {/* ACTIVE TOOL WORKSPACES WRAPPED WITH SEO LAYOUT */}
          {activeToolId && (
            <Suspense fallback={<ToolLoadingFallback />}>
              <ToolPageLayout
                toolId={activeToolId}
                onSelectTool={handleSelectTool}
                onGoHome={handleGoHome}
                onSelectCategory={setCurrentCategory}
                adsEnabled={adminConfig.adsEnabled}
                adSlotPlacement={adminConfig.toolAdSlotType || 'banner'}
                adSlotsConfig={adminConfig.toolAdSlots}
                adServingMode={adminConfig.adServingMode}
                customAds={adminConfig.customAds}
                adsensePublisherId={adminConfig.adsensePublisherId}
                adsenseCustomSlots={adminConfig.adsenseCustomSlots}
                ezoicEnabled={adminConfig.ezoicEnabled}
                ezoicSiteId={adminConfig.ezoicSiteId}
                ezoicCmpEnabled={adminConfig.ezoicCmpEnabled}
                ezoicPlaceholders={adminConfig.ezoicPlaceholders}
                incomingFiles={droppedFiles}
              >
                {activeToolId === 'edit-pdf' && <PDFEditorTool mode="edit" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'watermark-pdf' && <PDFSecurityTool mode="watermark" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'lock-pdf' && <PDFSecurityTool mode="lock" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'unlock-pdf' && <PDFSecurityTool mode="unlock" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}

                {activeToolId === 'merge-pdf' && <PDFMergeSplitTool mode="merge" onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'split-pdf' && <PDFMergeSplitTool mode="split" onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'organize-pdf' && <PDFMergeSplitTool mode="organize" onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}

                {activeToolId === 'compress-pdf' && <PDFCompressTool onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}

                {(activeToolId === 'pdf-to-word' || activeToolId === 'word-to-pdf' || activeToolId === 'edit-word' || activeToolId === 'word-to-txt' || activeToolId === 'ppt-to-pdf') && (
                  <WordTool toolId={activeToolId} onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />
                )}

                {(activeToolId === 'pdf-to-excel' || activeToolId === 'excel-to-pdf' || activeToolId === 'edit-excel' || activeToolId === 'csv-excel-converter') && (
                  <ExcelTool toolId={activeToolId} onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />
                )}

                {(activeToolId === 'image-converter' || activeToolId === 'image-compressor' || activeToolId === 'image-resizer' || activeToolId === 'image-to-pdf' || activeToolId === 'pdf-to-image') && (
                  <ImageEditorTool toolId={activeToolId} onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />
                )}

                {activeToolId === 'image-enhancer' && (
                  <ImageEnhancerTool onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />
                )}

                {activeToolId === 'image-to-url' && (
                  <ImageToUrlTool onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />
                )}

                {activeToolId === 'favicon-generator' && (
                  <FaviconGeneratorTool onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />
                )}

                {activeToolId === 'ocr-reader' && <OCRTool onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'universal-converter' && <UniversalConvertTool onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'gst-invoice-generator' && <GSTInvoiceGeneratorTool onBack={handleGoHome} />}

                {activeToolId === 'page-numbers-pdf' && <PDFPageNumbersTool mode="page-numbers" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'header-footer-pdf' && <PDFPageNumbersTool mode="header-footer" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'crop-pdf' && <PDFCropResizeTool onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'nup-pdf' && <PDFLayoutPrintTool mode="nup" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'alternate-mix-pdf' && <PDFLayoutPrintTool mode="alternate-mix" onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'flatten-grayscale-pdf' && <PDFAdvanceUtilityTool mode="flatten-grayscale" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'bates-numbering-pdf' && <PDFAdvanceUtilityTool mode="bates" onBack={handleGoHome} initialFiles={droppedFiles?.files} initialFile={droppedFiles?.files[0]} />}
                {activeToolId === 'pdf-metadata-editor' && <PDFAdvanceUtilityTool mode="metadata" onBack={handleGoHome} initialFile={droppedFiles?.files[0]} />}
              </ToolPageLayout>
            </Suspense>
          )}

          {/* COMPLIANCE & INFORMATIONAL PAGES */}
          {activePage && (
            <Suspense fallback={<ToolLoadingFallback />}>
              {activePage === 'blog' && (
                <BlogPage
                  onBack={handleGoHome}
                  onSelectTool={handleSelectTool}
                  initialSlug={activeBlogSlug}
                  onSelectPost={setActiveBlogSlug}
                />
              )}
              {activePage === 'faq' && <FAQPage onBack={handleGoHome} />}
              {activePage === 'contact' && <ContactPage onBack={handleGoHome} />}
              {(activePage === 'privacy' || activePage === 'terms' || activePage === 'disclaimer' || activePage === 'about') && (
                <CompliancePages page={activePage as any} onBack={handleGoHome} onOpenPage={handleOpenPage} />
              )}

              {/* ADMIN DASHBOARD PAGE */}
              {activePage === 'admin' && isAdminLoggedIn && (
                <AdminDashboard
                  onBack={handleGoHome}
                  config={adminConfig}
                  onUpdateConfig={handleUpdateAdminConfig}
                  onLogout={handleAdminLogout}
                  initialTab={adminInitialTab}
                />
              )}
            </Suspense>
          )}

        </main>
      </div>

      {/* Footer */}
      <Footer
        onSelectCategory={(cat) => {
          setCurrentCategory(cat);
          handleGoHome();
        }}
        onSelectTool={handleSelectTool}
        onOpenPage={handleOpenPage}
      />

      <CookieBanner onOpenPage={handleOpenPage} />

      {/* Global Progress Indicator for Long Operations */}
      <GlobalProgressBar />

      {/* Global Drag and Drop Zone Overlay */}
      <GlobalDropZone
        activeToolId={activeToolId}
        onFilesDropped={handleGlobalFilesDropped}
      />

      <AdminLoginModal
        isOpen={showAdminLogin}
        onClose={() => setShowAdminLogin(false)}
        onLoginSuccess={handleAdminLoginSuccess}
        currentPasscode={adminConfig.adminPasscode}
      />

      <QuickSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectTool={handleSelectTool}
        initialQuery={searchQuery}
        recentlyUsed={recentlyUsed}
        disabledTools={adminConfig.disabledTools}
      />

    </div>
  );
}
