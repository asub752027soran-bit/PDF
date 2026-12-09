import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Code2,
  Globe,
  Trash2,
  Sparkles,
  FileCheck2
} from 'lucide-react';
import { AdminConfig } from '../../types';
import { extractGscVerificationToken, isValidGscToken } from '../../utils/seo';

interface GscVerificationCardProps {
  config: AdminConfig;
  onUpdateConfig: (updated: AdminConfig) => void;
  showToast: (msg: string) => void;
}

interface LiveIndexingCheckResult {
  checkedAt: string;
  ssrMetaFound: boolean;
  ssrTokenMatched: boolean;
  ssrFoundToken: string;
  robotsIndexable: boolean;
  canonicalPresent: boolean;
  robotsTxtOk: boolean;
  sitemapOk: boolean;
  sitemapUrlCount: number;
  error?: string;
}

export const GscVerificationCard: React.FC<GscVerificationCardProps> = ({
  config,
  onUpdateConfig,
  showToast,
}) => {
  const [rawInput, setRawInput] = useState<string>(config.gscVerificationCode || '');
  const [serverToken, setServerToken] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const [liveCheck, setLiveCheck] = useState<LiveIndexingCheckResult | null>(null);

  const parsedToken = extractGscVerificationToken(rawInput);
  const hasInput = rawInput.trim().length > 0;
  const isTokenValid = !hasInput || isValidGscToken(rawInput);
  const effectiveActiveToken = serverToken || extractGscVerificationToken(config.gscVerificationCode);

  const runLiveIndexingCheck = useCallback(async (expectedToken?: string) => {
    setIsChecking(true);
    try {
      const cacheBuster = Date.now();
      const [htmlRes, robotsRes, sitemapRes] = await Promise.all([
        fetch(`/?_seo_probe=${cacheBuster}`, {
          cache: 'no-store',
          headers: { Accept: 'text/html' },
        }),
        fetch(`/robots.txt?_seo_probe=${cacheBuster}`, { cache: 'no-store' }),
        fetch(`/sitemap.xml?_seo_probe=${cacheBuster}`, { cache: 'no-store' }),
      ]);

      const htmlText = htmlRes.ok ? await htmlRes.text() : '';
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      const gscMetaEl = doc.querySelector('meta[name="google-site-verification"]');
      const ssrFoundToken = (gscMetaEl?.getAttribute('content') || '').trim();
      const ssrMetaFound = ssrFoundToken.length > 0;
      const targetToken = expectedToken !== undefined ? expectedToken : effectiveActiveToken;
      const ssrTokenMatched = ssrMetaFound && (!targetToken || ssrFoundToken === targetToken);

      const robotsMeta = (doc.querySelector('meta[name="robots"]')?.getAttribute('content') || '').toLowerCase();
      const robotsIndexable = !robotsMeta.includes('noindex');
      const canonicalHref = (doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '').trim();
      const canonicalPresent = canonicalHref.startsWith('https://') || canonicalHref.startsWith('http://');

      const robotsTxt = robotsRes.ok ? await robotsRes.text() : '';
      const robotsTxtOk =
        robotsRes.ok &&
        robotsTxt.toLowerCase().includes('allow: /') &&
        robotsTxt.toLowerCase().includes('sitemap:');

      const sitemapXml = sitemapRes.ok ? await sitemapRes.text() : '';
      const urlMatches = sitemapXml.match(/<url>/gi);
      const sitemapUrlCount = urlMatches ? urlMatches.length : 0;
      const sitemapOk = sitemapRes.ok && sitemapUrlCount > 0;

      setLiveCheck({
        checkedAt: new Date().toLocaleTimeString(),
        ssrMetaFound,
        ssrTokenMatched,
        ssrFoundToken,
        robotsIndexable,
        canonicalPresent,
        robotsTxtOk,
        sitemapOk,
        sitemapUrlCount,
      });
    } catch (err: any) {
      setLiveCheck({
        checkedAt: new Date().toLocaleTimeString(),
        ssrMetaFound: false,
        ssrTokenMatched: false,
        ssrFoundToken: '',
        robotsIndexable: false,
        canonicalPresent: false,
        robotsTxtOk: false,
        sitemapOk: false,
        sitemapUrlCount: 0,
        error: err?.message || 'Unable to inspect live server response',
      });
    } finally {
      setIsChecking(false);
    }
  }, [effectiveActiveToken]);

  // Fetch server-persisted GSC token on mount & run live check
  useEffect(() => {
    let active = true;
    fetch('/api/seo-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const srvCode = typeof data.gscVerificationCode === 'string' ? data.gscVerificationCode : '';
        setServerToken(srvCode);
        if (srvCode && !config.gscVerificationCode) {
          setRawInput(srvCode);
          onUpdateConfig({ ...config, gscVerificationCode: srvCode });
        }
        runLiveIndexingCheck(srvCode);
      })
      .catch(() => {
        if (active) runLiveIndexingCheck();
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInjectAndPublish = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (hasInput && !isTokenValid) {
      showToast('Invalid Google verification code or meta tag. Paste the full <meta ... /> tag or token.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/seo-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gscVerificationCode: parsedToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Failed to inject Google Search Console meta tag.');
        return;
      }

      const savedCode = typeof data.gscVerificationCode === 'string' ? data.gscVerificationCode : parsedToken;
      setServerToken(savedCode);
      setRawInput(savedCode);
      onUpdateConfig({ ...config, gscVerificationCode: savedCode });

      if (savedCode) {
        showToast('Google Search Console meta tag injected into server <head> and DOM!');
      } else {
        showToast('Google Search Console verification meta tag cleared.');
      }

      await runLiveIndexingCheck(savedCode);
    } catch {
      showToast('Network error while saving Google Search Console meta tag.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearTag = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/seo-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gscVerificationCode: '' }),
      });
      if (res.ok) {
        setServerToken('');
        setRawInput('');
        onUpdateConfig({ ...config, gscVerificationCode: '' });
        showToast('Google Search Console verification tag removed.');
        await runLiveIndexingCheck('');
      }
    } catch {
      showToast('Failed to clear verification tag.');
    } finally {
      setIsSaving(false);
    }
  };

  const previewMetaTag = parsedToken
    ? `<meta name="google-site-verification" content="${parsedToken}" />`
    : '<meta name="google-site-verification" content="YOUR_VERIFICATION_TOKEN" />';

  const handleCopyMetaTag = () => {
    if (!parsedToken) return;
    navigator.clipboard.writeText(previewMetaTag);
    setCopiedTag(true);
    setTimeout(() => setCopiedTag(false), 2000);
    showToast('Copied <meta name="google-site-verification"> tag');
  };

  const isVerifiedLive = Boolean(liveCheck?.ssrMetaFound && liveCheck?.ssrTokenMatched && serverToken);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 bg-gradient-to-r from-blue-50 via-indigo-50/60 to-emerald-50/40 dark:from-slate-800/80 dark:via-blue-950/30 dark:to-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 rounded-xl bg-blue-600 text-white shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              Google Search Console Ownership &amp; Meta Tag Injector
            </h3>
            {isVerifiedLive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Live in Server &lt;head&gt;
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <AlertTriangle className="w-3.5 h-3.5" />
                Pending Verification Tag
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            Paste either your full <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]">&lt;meta name="google-site-verification" content="..." /&gt;</code> tag or the token string below. Publishing writes directly to server SSR <code className="font-mono text-[11px]">&lt;head&gt;</code> HTML so Googlebot verifies ownership immediately without waiting for client-side scripts.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => runLiveIndexingCheck()}
            disabled={isChecking}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isChecking ? 'animate-spin' : ''}`} />
            {isChecking ? 'Inspecting Server...' : 'Verify Live Crawl'}
          </button>

          <a
            href="https://search.google.com/search-console"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>Open Search Console</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Main Injection Form & Live Crawl Diagnostics */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
        {/* Left: Meta Tag Injection Input + Live Preview */}
        <form onSubmit={handleInjectAndPublish} className="lg:col-span-7 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="gsc-meta-injection-input"
                className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Code2 className="w-4 h-4 text-blue-600" />
                Google Site Verification Meta Tag or Content Token
              </label>
              {parsedToken && (
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  Extracted Token ({parsedToken.length} chars)
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="gsc-meta-injection-input"
                type="text"
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder='<meta name="google-site-verification" content="your_token_here" /> or paste token'
                className={`flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border rounded-xl outline-none focus:ring-2 font-mono text-xs ${
                  !isTokenValid
                    ? 'border-red-400 focus:ring-red-500'
                    : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                }`}
              />

              <button
                type="submit"
                disabled={isSaving || (hasInput && !isTokenValid)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Injecting...' : 'Inject & Publish Tag'}</span>
              </button>

              {(serverToken || hasInput) && (
                <button
                  type="button"
                  onClick={handleClearTag}
                  disabled={isSaving}
                  title="Remove verification meta tag"
                  className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/60 text-slate-600 dark:text-slate-300 hover:text-red-600 border border-slate-200 dark:border-slate-700 font-bold flex items-center justify-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {!isTokenValid && (
              <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1.5">
                Could not detect a valid verification token (minimum 10 alphanumeric characters). Paste the exact tag provided by Google Search Console.
              </p>
            )}
          </div>

          {/* Generated Head HTML Preview */}
          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-bold uppercase tracking-wider">
                Injected &lt;head&gt; Output Preview
              </span>
              <button
                type="button"
                onClick={handleCopyMetaTag}
                disabled={!parsedToken}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1 disabled:opacity-40 transition-colors"
              >
                {copiedTag ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedTag ? 'Copied' : 'Copy Tag'}</span>
              </button>
            </div>
            <div className="font-mono text-[11px] text-emerald-300 break-all bg-slate-900/90 px-3 py-2 rounded-xl border border-slate-800">
              {previewMetaTag}
            </div>
            <p className="text-[11px] text-slate-400">
              Accepts full <code className="text-slate-300">&lt;meta&gt;</code> HTML snippets, raw tokens, or <code className="text-slate-300">google-site-verification=...</code> strings and automatically sanitizes before injecting into SSR HTML.
            </p>
          </div>
        </form>

        {/* Right: Indexing Warnings & Live SSR Readiness Check */}
        <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-emerald-600" />
              Live Indexing &amp; Ownership Status
            </h4>
            {liveCheck && (
              <span className="text-[10px] font-mono text-slate-400">
                Checked {liveCheck.checkedAt}
              </span>
            )}
          </div>

          <div className="space-y-2 text-[11px]">
            {/* Check 1: SSR Verification Tag */}
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
              {liveCheck?.ssrMetaFound && liveCheck?.ssrTokenMatched ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Raw SSR &lt;head&gt; Verification Tag
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  {liveCheck?.ssrMetaFound
                    ? `Active token served in initial HTTP HTML (${liveCheck.ssrFoundToken.slice(0, 14)}...).`
                    : 'Not present in raw HTML yet. Enter token and click "Inject & Publish Tag".'}
                </p>
              </div>
            </div>

            {/* Check 2: Indexable Robots Meta & Canonical */}
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
              {liveCheck?.robotsIndexable && liveCheck?.canonicalPresent ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Robots Indexability &amp; Canonical URL
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  {liveCheck?.robotsIndexable && liveCheck?.canonicalPresent
                    ? 'Homepage serves index, follow and valid HTTPS canonical tag.'
                    : 'Verify page is not blocked by noindex or missing canonical.'}
                </p>
              </div>
            </div>

            {/* Check 3: robots.txt & sitemap.xml */}
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
              {liveCheck?.robotsTxtOk && liveCheck?.sitemapOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <Globe className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Googlebot Crawl &amp; Sitemap Discovery
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  {liveCheck?.sitemapOk
                    ? `/robots.txt allows Googlebot & /sitemap.xml lists ${liveCheck.sitemapUrlCount} URLs.`
                    : 'Checking /robots.txt and /sitemap.xml reachability...'}
                </p>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
            After publishing, choose <strong>HTML tag</strong> in Search Console &rarr; click <strong>Verify</strong>, then submit <code className="font-mono text-blue-600 dark:text-blue-400">/sitemap.xml</code> to clear pending indexing warnings.
          </p>
        </div>
      </div>
    </div>
  );
};
