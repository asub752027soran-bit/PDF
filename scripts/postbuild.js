import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { buildSync } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const distRedirectsPath = path.join(projectRoot, 'dist', '_redirects');
const publicRedirectsPath = path.join(projectRoot, 'public', '_redirects');

// 1. Remove dist/_redirects if it exists to prevent Cloudflare redirect loops
if (fs.existsSync(distRedirectsPath)) {
  try {
    fs.unlinkSync(distRedirectsPath);
    console.log('✅ Successfully removed dist/_redirects to prevent Cloudflare redirect loop.');
  } catch (err) {
    console.error('⚠️ Could not remove dist/_redirects:', err);
  }
} else {
  console.log('✅ Checked dist/_redirects: No conflicting _redirects file in build output.');
}

// 2. Remove public/_redirects if it somehow exists
if (fs.existsSync(publicRedirectsPath)) {
  try {
    fs.unlinkSync(publicRedirectsPath);
    console.log('✅ Successfully removed public/_redirects.');
  } catch (err) {
    console.error('⚠️ Could not remove public/_redirects:', err);
  }
}

// 3. Verify dist contains valid binary favicon assets & pre-render route HTML + sitemap
const distDir = path.join(projectRoot, 'dist');
if (fs.existsSync(distDir)) {
  const requiredIcons = [
    'favicon.ico',
    'favicon-48x48.png',
    'favicon-96x96.png',
    'icon-192x192.png',
    'icon-512x512.png',
    'apple-touch-icon.png',
    'favicon.svg',
    'robots.txt',
    'sitemap.xml',
    'manifest.webmanifest',
    'ads.txt',
    'sw.js',
  ];

  const isValidBinaryIcon = (filePath, fileName) => {
    try {
      const buf = fs.readFileSync(filePath);
      if (fileName.endsWith('.png')) {
        return buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      }
      if (fileName.endsWith('.ico')) {
        return (
          buf.length > 6 &&
          buf[0] === 0x00 &&
          buf[1] === 0x00 &&
          buf[2] === 0x01 &&
          buf[3] === 0x00 &&
          !buf.includes(Buffer.from([0xef, 0xbf, 0xbd]))
        );
      }
      return buf.length > 0;
    } catch {
      return false;
    }
  };

  let missing = 0;
  let corrupted = 0;
  for (const file of requiredIcons) {
    const p = path.join(distDir, file);
    if (!fs.existsSync(p)) {
      const srcP = path.join(publicDir, file);
      if (fs.existsSync(srcP)) {
        fs.copyFileSync(srcP, p);
        console.log(`📋 Copied missing ${file} to dist/`);
      } else {
        console.warn(`⚠️ Warning: ${file} not found in public/ or dist/`);
        missing++;
        continue;
      }
    }
    if ((file.endsWith('.png') || file.endsWith('.ico')) && !isValidBinaryIcon(p, file)) {
      console.error(`❌ Corrupted binary icon detected in dist/${file}`);
      corrupted++;
    }
  }

  if (missing === 0 && corrupted === 0) {
    console.log('🎯 All SEO & Favicon assets verified as valid binaries in dist/');
  } else if (corrupted > 0) {
    process.exitCode = 1;
  }

  // 4. Pre-render unique semantic HTML pages & fresh sitemap.xml into dist/ for static hosts and crawlers
  const distIndexPath = path.join(distDir, 'index.html');
  if (fs.existsSync(distIndexPath)) {
    const tmpSsrBundle = path.join(distDir, '.ssr-tmp.cjs');
    const tmpSitemapBundle = path.join(distDir, '.sitemap-tmp.cjs');
    try {
      buildSync({
        entryPoints: [path.join(projectRoot, 'src', 'utils', 'ssrHtml.ts')],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile: tmpSsrBundle,
      });
      buildSync({
        entryPoints: [path.join(projectRoot, 'src', 'utils', 'sitemapGenerator.ts')],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile: tmpSitemapBundle,
      });

      const require = createRequire(import.meta.url);
      const { renderRouteHtml, getPrerenderRoutes } = require(tmpSsrBundle);
      const { generateSitemapXml } = require(tmpSitemapBundle);

      const baseTemplate = fs.readFileSync(distIndexPath, 'utf-8');
      const routes = getPrerenderRoutes();

      let gscVerificationCode =
        process.env.GSC_VERIFICATION_CODE || 'EtKQJ-6YVmdMT4m0qjezp_tsNZQozlZPRjZ1PNF6pE0';
      const seoConfigPath = path.join(projectRoot, '.seo-config.json');
      if (fs.existsSync(seoConfigPath)) {
        try {
          const savedSeoCfg = JSON.parse(fs.readFileSync(seoConfigPath, 'utf-8'));
          if (typeof savedSeoCfg?.gscVerificationCode === 'string') {
            gscVerificationCode = savedSeoCfg.gscVerificationCode;
          }
        } catch {
          // Ignore malformed .seo-config.json during postbuild
        }
      }

      let renderedCount = 0;
      for (const route of routes) {
        const { html } = renderRouteHtml(baseTemplate, route, 'https://pdfeditfy.com', {
          gscVerificationCode,
        });
        if (route === '/') {
          fs.writeFileSync(distIndexPath, html, 'utf-8');
        } else {
          const targetDir = path.join(distDir, route.replace(/^\//, ''));
          fs.mkdirSync(targetDir, { recursive: true });
          fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
        }
        renderedCount++;
      }

      const sitemapXml = generateSitemapXml('https://pdfeditfy.com');
      fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
      fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf-8');

      console.log(`✅ Pre-rendered ${renderedCount} unique crawlable HTML pages and synced sitemap.xml.`);
    } catch (err) {
      console.error('⚠️ Pre-rendering error:', err);
      process.exitCode = 1;
    } finally {
      if (fs.existsSync(tmpSsrBundle)) fs.unlinkSync(tmpSsrBundle);
      if (fs.existsSync(tmpSitemapBundle)) fs.unlinkSync(tmpSitemapBundle);
    }
  }
}
