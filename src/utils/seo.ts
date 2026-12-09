import { ToolItem, AdminConfig } from '../types';
import { TOOL_SEO_DETAILS } from '../data/toolSeoData';

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export interface SeoOptions {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  noindex?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  faqs?: Array<{ question: string; answer: string }>;
  softwareApp?: {
    name: string;
    description: string;
    url: string;
    category?: string;
  };
  gscVerificationCode?: string;
}

/**
 * Extracts a clean Google Search Console verification token from either:
 * - A full HTML meta tag: <meta name="google-site-verification" content="TOKEN" />
 * - A DNS TXT record string: google-site-verification=TOKEN
 * - A raw verification token: TOKEN
 */
export function extractGscVerificationToken(rawInput?: string): string {
  if (!rawInput || typeof rawInput !== 'string') return '';
  let value = rawInput.trim();
  if (!value) return '';

  // Handle full <meta ... content="..." /> tag paste
  const quotedContentMatch = value.match(/content\s*=\s*["']([^"']+)["']/i);
  if (quotedContentMatch && quotedContentMatch[1]) {
    value = quotedContentMatch[1].trim();
  } else {
    const unquotedContentMatch = value.match(/content\s*=\s*([^\s"'<>`]+)/i);
    if (unquotedContentMatch && unquotedContentMatch[1]) {
      value = unquotedContentMatch[1].trim();
    }
  }

  // Handle DNS TXT record format: google-site-verification=TOKEN
  if (/^google-site-verification=/i.test(value)) {
    value = value.replace(/^google-site-verification=/i, '').trim();
  }

  // Sanitize to safe verification token characters only (prevents broken HTML attributes / XSS)
  return value.replace(/[^A-Za-z0-9_=-]/g, '');
}

export function isValidGscToken(rawInput?: string): boolean {
  const token = extractGscVerificationToken(rawInput);
  return token.length >= 10 && /^[A-Za-z0-9_=-]+$/.test(token);
}

/**
 * Updates document head with comprehensive White-Hat SEO tags, canonical URL, Open Graph, Twitter Cards, and Schema.org JSON-LD structured data.
 */
export function updateSEOMeta(options: SeoOptions) {
  const {
    title,
    description,
    canonicalUrl,
    ogType = 'website',
    ogImage = 'https://pdfeditfy.com/icon-512x512.png',
    noindex = false,
    breadcrumbs,
    faqs,
    softwareApp,
    gscVerificationCode
  } = options;

  const fullTitle = title.includes('PDF Editfy') ? title : `${title} – PDF Editfy`;
  document.title = fullTitle;

  const setMeta = (attrName: string, attrVal: string, contentVal: string) => {
    let el = document.querySelector(`meta[${attrName}="${attrVal}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrVal);
      document.head.appendChild(el);
    }
    el.setAttribute('content', contentVal);
  };

  // Standard Meta Tags
  setMeta('name', 'description', description);
  setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');

  // Open Graph
  setMeta('property', 'og:site_name', 'PDF Editfy');
  setMeta('property', 'og:title', fullTitle);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:type', ogType);
  setMeta('property', 'og:image', ogImage);
  setMeta('property', 'og:image:alt', 'PDF Editfy – Free Online PDF Tools');
  if (canonicalUrl) {
    setMeta('property', 'og:url', canonicalUrl);
  }

  // Twitter / X
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', fullTitle);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', ogImage);
  setMeta('name', 'twitter:image:alt', 'PDF Editfy – Free Online PDF Tools');
  if (canonicalUrl) {
    setMeta('name', 'twitter:url', canonicalUrl);
  }

  // Google Search Console verification meta if configured; cleanly remove if cleared
  const cleanGscToken = extractGscVerificationToken(gscVerificationCode);
  if (cleanGscToken.length > 0) {
    setMeta('name', 'google-site-verification', cleanGscToken);
  } else {
    const existingGscEl = document.querySelector('meta[name="google-site-verification"]');
    if (existingGscEl) {
      existingGscEl.remove();
    }
  }

  // Canonical Link
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonicalUrl || 'https://pdfeditfy.com/');

  // Build JSON-LD Graph
  const graph: any[] = [
    {
      '@type': 'Organization',
      '@id': 'https://pdfeditfy.com/#organization',
      'name': 'PDF Editfy',
      'url': 'https://pdfeditfy.com/',
      'logo': {
        '@type': 'ImageObject',
        '@id': 'https://pdfeditfy.com/#logo',
        'url': 'https://pdfeditfy.com/icon-512x512.png',
        'width': 512,
        'height': 512,
        'caption': 'PDF Editfy – Free Online PDF Tools'
      },
      'image': 'https://pdfeditfy.com/icon-512x512.png',
      'description': 'Fast, private, and free online PDF editor, converter, compressor, and document processing tools with zero signup required.'
    },
    {
      '@type': 'WebSite',
      '@id': 'https://pdfeditfy.com/#website',
      'url': 'https://pdfeditfy.com/',
      'name': 'PDF Editfy',
      'publisher': {
        '@id': 'https://pdfeditfy.com/#organization'
      }
    }
  ];

  // If Software Application schema is present
  if (softwareApp) {
    graph.push({
      '@type': 'WebApplication',
      '@id': `${softwareApp.url}#app`,
      'name': `${softwareApp.name} - PDF Editfy`,
      'url': softwareApp.url,
      'applicationCategory': softwareApp.category || 'UtilitiesApplication',
      'operatingSystem': 'All',
      'browserRequirements': 'Requires JavaScript and HTML5 Canvas support.',
      'offers': {
        '@type': 'Offer',
        'price': '0',
        'priceCurrency': 'USD'
      },
      'description': softwareApp.description,
      'publisher': {
        '@id': 'https://pdfeditfy.com/#organization'
      }
    });
  }

  // If Breadcrumbs are present
  if (breadcrumbs && breadcrumbs.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl || 'https://pdfeditfy.com/'}#breadcrumbs`,
      'itemListElement': breadcrumbs.map((b, idx) => ({
        '@type': 'ListItem',
        'position': idx + 1,
        'name': b.name,
        'item': b.url
      }))
    });
  }

  // If FAQs are present
  if (faqs && faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl || 'https://pdfeditfy.com/'}#faq`,
      'mainEntity': faqs.map((f) => ({
        '@type': 'Question',
        'name': f.question,
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': f.answer
        }
      }))
    });
  }

  // Inject or update Schema.org script
  let schemaScript = document.getElementById('pdfeditfy-jsonld');
  if (!schemaScript) {
    schemaScript = document.createElement('script');
    schemaScript.id = 'pdfeditfy-jsonld';
    schemaScript.setAttribute('type', 'application/ld+json');
    document.head.appendChild(schemaScript);
  }

  schemaScript.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph
  }, null, 2);
}
