import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { generateSitemapXml } from './src/utils/sitemapGenerator';
import { renderRouteHtml } from './src/utils/ssrHtml';
import { extractGscVerificationToken } from './src/utils/seo';

const app = express();
const PORT = 3000;

// Enable trust proxy for Cloudflare / Google Cloud Run reverse proxying
app.set('trust proxy', true);

// Body parsing middleware
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// Temp upload directory setup in system temp directory (safe for container environments)
const TEMP_DIR = path.join(os.tmpdir(), 'pdfeditfy_uploads');
if (!fs.existsSync(TEMP_DIR)) {
  try {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to create temp upload directory:', err);
  }
}

// Auto cleanup temporary files older than 15 minutes
const CLEANUP_INTERVAL = 10 * 60 * 1000; // 10 minutes
setInterval(() => {
  try {
    if (!fs.existsSync(TEMP_DIR)) return;
    const now = Date.now();
    const entries = fs.readdirSync(TEMP_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) continue;
      const filePath = path.join(TEMP_DIR, entry.name);
      try {
        const stats = fs.statSync(filePath);
        if (stats.isFile() && now - stats.mtimeMs > 15 * 60 * 1000) {
          fs.unlinkSync(filePath);
        }
      } catch (fileErr: any) {
        if (fileErr?.code !== 'ENOENT') {
          console.error(`Error cleaning up temp file ${entry.name}:`, fileErr);
        }
      }
    }
  } catch (err) {
    console.error('Error in temp file cleanup:', err);
  }
}, CLEANUP_INTERVAL);

// API Health Endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'PDF Editfy',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    privacyNotice: 'Uploaded temporary processing files are purged automatically within 15 minutes.',
  });
});

// --- Short Image URL Storage & Streaming API ---
interface ShortImageData {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
  customSlug?: string;
  publicCloudUrl?: string;
}

const shortImageMemoryCache = new Map<string, ShortImageData>();
const SHORT_IMAGES_DIR = path.join(TEMP_DIR, 'short_images');
if (!fs.existsSync(SHORT_IMAGES_DIR)) {
  try {
    fs.mkdirSync(SHORT_IMAGES_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to create short images dir:', err);
  }
}

// Save image to short URL storage
app.post('/api/short', (req, res) => {
  try {
    const { id, name, mimeType, dataUrl, width, height, size, customSlug, publicCloudUrl } = req.body;
    if (!id || !dataUrl) {
      return res.status(400).json({ error: 'Missing required parameters: id and dataUrl are required' });
    }

    const cleanId = String(id).trim();
    const cleanSlug = customSlug ? String(customSlug).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-') : undefined;

    const item: ShortImageData = {
      id: cleanId,
      name: name || 'image.png',
      mimeType: mimeType || 'image/png',
      dataUrl: String(dataUrl),
      width: Number(width) || 500,
      height: Number(height) || 500,
      size: Number(size) || dataUrl.length,
      createdAt: Date.now(),
      customSlug: cleanSlug,
      publicCloudUrl: publicCloudUrl || undefined
    };

    // Store in memory cache
    shortImageMemoryCache.set(cleanId, item);
    if (cleanSlug) {
      shortImageMemoryCache.set(cleanSlug, item);
    }

    // Persist to filesystem for container resilience
    try {
      const filePath = path.join(SHORT_IMAGES_DIR, `${cleanId}.json`);
      fs.writeFileSync(filePath, JSON.stringify(item), 'utf-8');
      if (cleanSlug) {
        const slugFilePath = path.join(SHORT_IMAGES_DIR, `slug_${cleanSlug}.json`);
        fs.writeFileSync(slugFilePath, JSON.stringify(item), 'utf-8');
      }
    } catch (fsErr) {
      console.debug('Short image filesystem persist note:', fsErr);
    }

    const host = req.headers.host || 'pdfeditfy.com';
    const proto = req.headers['x-forwarded-proto'] || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
    const baseUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/$/, '') : `${proto}://${host}`;
    const key = cleanSlug || cleanId;

    res.json({
      success: true,
      id: cleanId,
      customSlug: cleanSlug,
      shortUrl: `${baseUrl}/tool/image-to-url?img=${encodeURIComponent(key)}`,
      viewUrl: `${baseUrl}/i/${encodeURIComponent(key)}`,
      rawUrl: `${baseUrl}/api/short/raw/${encodeURIComponent(key)}`
    });
  } catch (err: any) {
    console.error('Error saving short image:', err);
    res.status(500).json({ error: 'Failed to save short image', details: err?.message });
  }
});

// Helper to look up short image
function findShortImage(idOrSlug: string): ShortImageData | null {
  const cleanKey = decodeURIComponent(idOrSlug).trim();

  // 1. Check memory cache
  if (shortImageMemoryCache.has(cleanKey)) {
    return shortImageMemoryCache.get(cleanKey)!;
  }

  // 2. Check filesystem
  try {
    const idPath = path.join(SHORT_IMAGES_DIR, `${cleanKey}.json`);
    if (fs.existsSync(idPath)) {
      const data = JSON.parse(fs.readFileSync(idPath, 'utf-8'));
      shortImageMemoryCache.set(cleanKey, data);
      return data;
    }

    const slugPath = path.join(SHORT_IMAGES_DIR, `slug_${cleanKey}.json`);
    if (fs.existsSync(slugPath)) {
      const data = JSON.parse(fs.readFileSync(slugPath, 'utf-8'));
      shortImageMemoryCache.set(cleanKey, data);
      return data;
    }
  } catch (err) {
    console.debug('Short image filesystem lookup note:', err);
  }

  return null;
}

// Retrieve short image metadata + dataUrl
app.get('/api/short/:id', (req, res) => {
  const item = findShortImage(req.params.id);
  if (!item) {
    return res.status(404).json({ error: 'Short image not found or expired', id: req.params.id });
  }
  res.json(item);
});

// Serve direct raw image binary for <img> tags / external embeds
app.get(['/api/short/raw/:id', '/raw/:id'], (req, res) => {
  const rawId = req.params.id.replace(/\.(png|jpe?g|webp|svg|gif|ico|avif)$/i, '');
  const item = findShortImage(rawId) || findShortImage(req.params.id);

  if (!item || !item.dataUrl) {
    return res.status(404).send('Image not found');
  }

  try {
    const parts = item.dataUrl.split(';base64,');
    const mimeType = parts[0]?.replace('data:', '') || item.mimeType || 'image/png';
    const base64Data = parts[1] || '';
    const imgBuffer = Buffer.from(base64Data, 'base64');

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', imgBuffer.length);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(item.name)}"`);
    res.send(imgBuffer);
  } catch (err) {
    console.error('Error serving raw short image:', err);
    res.status(500).send('Error rendering image');
  }
});

// Direct Short URL Routes: /i/:id, /s/:id, /img/:id
app.get(['/i/:id', '/s/:id', '/img/:id', '/short/:id'], (req, res, next) => {
  const rawId = req.params.id;
  const acceptHeader = req.headers.accept || '';

  // If directly requesting image binary via extension or Accept header
  if (rawId.match(/\.(png|jpe?g|webp|svg|gif|ico|avif)$/i) || (acceptHeader.includes('image/') && !acceptHeader.includes('text/html'))) {
    const item = findShortImage(rawId.replace(/\.(png|jpe?g|webp|svg|gif|ico|avif)$/i, '')) || findShortImage(rawId);
    if (item && item.dataUrl) {
      const parts = item.dataUrl.split(';base64,');
      const mimeType = parts[0]?.replace('data:', '') || item.mimeType || 'image/png';
      const base64Data = parts[1] || '';
      const imgBuffer = Buffer.from(base64Data, 'base64');

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', imgBuffer.length);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(item.name)}"`);
      return res.send(imgBuffer);
    }
  }

  // Otherwise, pass to SPA handler so App.tsx can render the interactive ImageToUrl viewer
  next();
});

// Explicit Favicons & Web Manifest Route Handlers (Ensures 200 OK + proper MIME types + CORS for Googlebot-Favicons)
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const DIST_DIR = path.join(process.cwd(), 'dist');

const faviconEndpoints = [
  'favicon.ico',
  'favicon.svg',
  'favicon-48x48.png',
  'favicon-96x96.png',
  'favicon-144x144.png',
  'favicon-32x32.png',
  'favicon-16x16.png',
  'apple-touch-icon.png',
  'icon-192x192.png',
  'icon-512x512.png',
  'manifest.webmanifest',
  'site.webmanifest',
  'manifest.json'
];

faviconEndpoints.forEach((fileName) => {
  app.get(`/${fileName}`, (_req, res) => {
    const actualFileName = (fileName === 'site.webmanifest' || fileName === 'manifest.json') ? 'manifest.webmanifest' : fileName;
    
    // Look in dist first (production build), then fallback to public
    let targetPath = path.join(DIST_DIR, actualFileName);
    if (!fs.existsSync(targetPath)) {
      targetPath = path.join(PUBLIC_DIR, actualFileName);
    }
    if (!fs.existsSync(targetPath)) {
      targetPath = path.join(PUBLIC_DIR, fileName);
    }

    if (fs.existsSync(targetPath)) {
      if (fileName.endsWith('.ico')) {
        res.setHeader('Content-Type', 'image/x-icon');
      } else if (fileName.endsWith('.png')) {
        res.setHeader('Content-Type', 'image/png');
      } else if (fileName.endsWith('.svg')) {
        res.setHeader('Content-Type', 'image/svg+xml');
      } else if (fileName.endsWith('.webmanifest') || fileName.endsWith('.json')) {
        res.setHeader('Content-Type', 'application/manifest+json');
      }

      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.sendFile(targetPath);
    }

    res.status(404).send('Asset not found');
  });
});

// Dynamic SEO Robots.txt
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  const host = req.headers.host || 'pdfeditfy.com';
  const proto = req.headers['x-forwarded-proto'] || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
  const baseUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/$/, '') : `${proto}://${host}`;

  res.send(
`User-agent: Mediapartners-Google
Allow: /

User-agent: AdsBot-Google
Allow: /

User-agent: AdsBot-Google-Mobile
Allow: /

User-agent: Google-Adwords-DisplayAds-Web
Allow: /

User-agent: Googlebot
Allow: /
Allow: /favicon.ico
Allow: /favicon*
Allow: /icon-*
Allow: /apple-touch-icon.png

User-agent: Googlebot-Image
Allow: /
Allow: /favicon.ico
Allow: /favicon*
Allow: /icon-*
Allow: /apple-touch-icon.png

User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${baseUrl}/sitemap.xml`
  );
});

// Official Google AdSense Authorized Digital Sellers (ads.txt)
app.get('/ads.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=43200');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  const adsTxtPath = path.join(process.cwd(), 'public', 'ads.txt');
  if (fs.existsSync(adsTxtPath)) {
    return res.sendFile(adsTxtPath);
  }
  res.send('google.com, pub-9806760868514523, DIRECT, f08c47fec0942fa0\n');
});

// Service Worker & Ads Verification Script (sw.js)
app.get('/sw.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  const publicSw = path.join(PUBLIC_DIR, 'sw.js');
  const distSw = path.join(DIST_DIR, 'sw.js');
  if (fs.existsSync(publicSw)) {
    return res.sendFile(publicSw);
  }
  if (fs.existsSync(distSw)) {
    return res.sendFile(distSw);
  }
  res.status(404).send('// Service worker not found');
});

// Admin API: Read current sw.js
app.get('/api/admin/sw', (_req, res) => {
  const publicSw = path.join(PUBLIC_DIR, 'sw.js');
  if (fs.existsSync(publicSw)) {
    return res.json({ content: fs.readFileSync(publicSw, 'utf-8') });
  }
  res.json({ content: '' });
});

// Admin API: Update sw.js
app.post('/api/admin/sw', (req, res) => {
  try {
    const { content } = req.body;
    if (typeof content !== 'string') {
      return res.status(400).json({ error: 'content must be a string' });
    }
    const publicSw = path.join(PUBLIC_DIR, 'sw.js');
    fs.writeFileSync(publicSw, content, 'utf-8');
    
    // Also sync to dist if dist exists
    const distSw = path.join(DIST_DIR, 'sw.js');
    if (fs.existsSync(DIST_DIR)) {
      try {
        fs.writeFileSync(distSw, content, 'utf-8');
      } catch (distErr) {
        console.debug('dist sync note:', distErr);
      }
    }
    
    res.json({ success: true, message: 'sw.js updated successfully' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to write sw.js', details: err?.message });
  }
});

// --- Server-Side SEO Config & Google Search Console Meta Injection ---
interface ServerSeoConfig {
  gscVerificationCode: string;
  updatedAt: string | null;
}

const DEFAULT_GSC_VERIFICATION_CODE = 'EtKQJ-6YVmdMT4m0qjezp_tsNZQozlZPRjZ1PNF6pE0';
const SEO_CONFIG_PATH = path.join(process.cwd(), '.seo-config.json');
const SEO_CONFIG_FALLBACK_PATH = path.join(TEMP_DIR, 'seo-config.json');

function readServerSeoConfig(): ServerSeoConfig {
  const pathsToCheck = [SEO_CONFIG_PATH, SEO_CONFIG_FALLBACK_PATH];
  for (const candidate of pathsToCheck) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8'));
        return {
          gscVerificationCode: extractGscVerificationToken(parsed?.gscVerificationCode || ''),
          updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : null,
        };
      }
    } catch {
      // Ignore malformed file and continue to fallback
    }
  }

  const envCode = extractGscVerificationToken(
    process.env.GSC_VERIFICATION_CODE || DEFAULT_GSC_VERIFICATION_CODE
  );
  return {
    gscVerificationCode: envCode,
    updatedAt: null,
  };
}

function writeServerSeoConfig(rawToken: string): ServerSeoConfig {
  const cleanToken = extractGscVerificationToken(rawToken);
  const payload: ServerSeoConfig = {
    gscVerificationCode: cleanToken,
    updatedAt: new Date().toISOString(),
  };

  let wrote = false;
  for (const targetPath of [SEO_CONFIG_PATH, SEO_CONFIG_FALLBACK_PATH]) {
    try {
      fs.writeFileSync(targetPath, JSON.stringify(payload, null, 2), 'utf-8');
      wrote = true;
      break;
    } catch {
      // Try fallback path
    }
  }

  if (!wrote) {
    throw new Error('Unable to persist SEO configuration on server');
  }

  return payload;
}

app.get('/api/seo-config', (_req, res) => {
  const cfg = readServerSeoConfig();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ...cfg,
    active: cfg.gscVerificationCode.length > 0,
    metaTagHtml: cfg.gscVerificationCode
      ? `<meta name="google-site-verification" content="${cfg.gscVerificationCode}" />`
      : '',
  });
});

app.post('/api/admin/seo-config', (req, res) => {
  try {
    const rawInput =
      typeof req.body?.gscVerificationCode === 'string'
        ? req.body.gscVerificationCode
        : typeof req.body?.rawMetaTag === 'string'
          ? req.body.rawMetaTag
          : null;

    if (rawInput === null) {
      return res.status(400).json({ error: 'gscVerificationCode must be a string' });
    }

    const trimmed = rawInput.trim();
    const cleanToken = extractGscVerificationToken(trimmed);
    if (trimmed.length > 0 && cleanToken.length < 6) {
      return res.status(400).json({
        error: 'Could not extract a valid Google verification token. Paste the full <meta name="google-site-verification" content="..." /> tag or the verification token string.',
      });
    }

    const saved = writeServerSeoConfig(cleanToken);
    res.json({
      success: true,
      ...saved,
      active: saved.gscVerificationCode.length > 0,
      metaTagHtml: saved.gscVerificationCode
        ? `<meta name="google-site-verification" content="${saved.gscVerificationCode}" />`
        : '',
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update SEO configuration', details: err?.message });
  }
});

// Dynamic SEO Sitemap.xml
app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  const host = req.headers.host || 'pdfeditfy.com';
  const proto = (req.headers['x-forwarded-proto'] as string) || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
  const defaultDomain = `${proto}://${host}`;
  const baseUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/$/, '') : defaultDomain;

  const xml = generateSitemapXml(baseUrl);
  res.send(xml);
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  const resolveDomain = (req: express.Request) => {
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
    const host = req.headers.host || 'pdfeditfy.com';
    const proto =
      (req.headers['x-forwarded-proto'] as string) ||
      (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
    return `${proto}://${host}`;
  };

  if (isProduction) {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, { index: false, redirect: false }));
    app.get('*', (req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        const template = fs.readFileSync(indexPath, 'utf-8');
        const seoConfig = readServerSeoConfig();
        const { html, status } = renderRouteHtml(template, req.path, resolveDomain(req), {
          gscVerificationCode: seoConfig.gscVerificationCode,
        });
        res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } else {
        res.status(404).send('Build index.html not found. Please run "npm run build" first.');
      }
    });
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'custom',
      });

      app.use(vite.middlewares);

      app.get('*', async (req, res, next) => {
        if (
          req.path.includes('.') ||
          req.path.startsWith('/@') ||
          req.path.startsWith('/api/') ||
          req.path.startsWith('/src/') ||
          req.path.startsWith('/node_modules/')
        ) {
          return next();
        }
        try {
          const indexHtmlPath = path.join(process.cwd(), 'index.html');
          let template = fs.readFileSync(indexHtmlPath, 'utf-8');
          template = await vite.transformIndexHtml(req.originalUrl, template);
          const seoConfig = readServerSeoConfig();
          const { html, status } = renderRouteHtml(template, req.path, resolveDomain(req), {
            gscVerificationCode: seoConfig.gscVerificationCode,
          });
          res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
        } catch (err) {
          next(err);
        }
      });
    } catch (err) {
      console.warn('Vite dev server initialization failed, falling back to static files:', err);
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath, { index: false, redirect: false }));
      app.get('*', (req, res) => {
        const indexPath = path.join(distPath, 'index.html');
        if (fs.existsSync(indexPath)) {
          const template = fs.readFileSync(indexPath, 'utf-8');
          const seoConfig = readServerSeoConfig();
          const { html, status } = renderRouteHtml(template, req.path, resolveDomain(req), {
            gscVerificationCode: seoConfig.gscVerificationCode,
          });
          res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
        } else {
          res.status(404).send('Build index.html not found');
        }
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDFEditfy server running on http://0.0.0.0:${PORT} [${isProduction ? 'PRODUCTION' : 'DEVELOPMENT'}]`);
  });
}

startServer();
