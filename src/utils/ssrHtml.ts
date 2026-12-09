import { TOOLS } from '../data/toolsData';
import { TOOL_SEO_DETAILS } from '../data/toolSeoData';
import { BLOG_POSTS } from '../data/blogData';
import { FAQ_ITEMS } from '../data/faqData';
import { extractGscVerificationToken } from './seo';

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str: string): string {
  return escapeHtml(str);
}

function formatInlineHtml(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="background:#f1f5f9;padding:2px 5px;border-radius:4px;font-family:monospace;font-size:0.9em;">$1</code>');
}

function markdownToSemanticHtml(markdown: string): string {
  const blocks = markdown
    .trim()
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const block of blocks) {
    if (block.startsWith('# ')) {
      continue;
    }
    if (block.startsWith('## ')) {
      chunks.push(
        `<h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:24px 0 10px;">${formatInlineHtml(
          block.slice(3).trim()
        )}</h2>`
      );
      continue;
    }
    if (block.startsWith('### ')) {
      chunks.push(
        `<h3 style="font-size:17px;font-weight:700;color:#0f172a;margin:18px 0 8px;">${formatInlineHtml(
          block.slice(4).trim()
        )}</h3>`
      );
      continue;
    }

    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.every((l) => l.startsWith('- '))) {
      const items = lines
        .map((l) => `<li style="margin-bottom:6px;">${formatInlineHtml(l.slice(2).trim())}</li>`)
        .join('');
      chunks.push(`<ul style="padding-left:20px;margin:12px 0;color:#334155;">${items}</ul>`);
      continue;
    }

    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      const items = lines
        .map(
          (l) =>
            `<li style="margin-bottom:6px;">${formatInlineHtml(l.replace(/^\d+\.\s+/, '').trim())}</li>`
        )
        .join('');
      chunks.push(`<ol style="padding-left:20px;margin:12px 0;color:#334155;">${items}</ol>`);
      continue;
    }

    chunks.push(
      `<p style="font-size:15px;color:#334155;line-height:1.7;margin:12px 0;">${formatInlineHtml(
        lines.join(' ')
      )}</p>`
    );
  }

  return chunks.join('\n');
}

function buildShell(mainContent: string): string {
  return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; background: #f8fafc; min-height: 100vh; padding: 24px;">
        <header style="max-width: 1200px; margin: 0 auto 32px; display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px;">
          <div>
            <a href="/" style="font-size: 24px; font-weight: 800; color: #2563eb; text-decoration: none;">PDF Editfy</a>
            <p style="margin: 4px 0 0; font-size: 14px; color: #64748b;">Free Online PDF Editor, Converter &amp; Document Suite</p>
          </div>
          <nav aria-label="Primary Navigation" style="display: flex; flex-wrap: wrap; gap: 16px; font-size: 14px; font-weight: 600;">
            <a href="/" style="color: #334155; text-decoration: none;">All Tools</a>
            <a href="/tool/compress-pdf" style="color: #334155; text-decoration: none;">Compress PDF</a>
            <a href="/tool/gst-invoice-generator" style="color: #334155; text-decoration: none;">GST Invoice</a>
            <a href="/blog" style="color: #334155; text-decoration: none;">Guides &amp; Blog</a>
            <a href="/faq" style="color: #334155; text-decoration: none;">FAQ</a>
            <a href="/about" style="color: #334155; text-decoration: none;">About</a>
            <a href="/contact" style="color: #334155; text-decoration: none;">Contact</a>
          </nav>
        </header>

        <main style="max-width: 1200px; margin: 0 auto;">
          ${mainContent}
        </main>

        <footer style="max-width: 1200px; margin: 48px auto 0; padding-top: 24px; border-top: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; font-size: 13px; color: #64748b;">
          <div>
            <p style="margin: 0;">&copy; 2026 PDF Editfy (pdfeditfy.com). All rights reserved. Private client-side document utilities.</p>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-top: 8px;">
            <a href="/about" style="color: #64748b; text-decoration: none;">About Us</a>
            <a href="/contact" style="color: #64748b; text-decoration: none;">Contact Support</a>
            <a href="/privacy" style="color: #64748b; text-decoration: none;">Privacy Policy</a>
            <a href="/terms" style="color: #64748b; text-decoration: none;">Terms of Service</a>
            <a href="/disclaimer" style="color: #64748b; text-decoration: none;">Disclaimer</a>
            <a href="/faq" style="color: #64748b; text-decoration: none;">FAQ</a>
            <a href="/blog" style="color: #64748b; text-decoration: none;">Knowledge Hub</a>
          </div>
        </footer>
      </div>`;
}

function buildHomepageContent(): string {
  const toolCards = TOOLS.map(
    (t) => `
      <article style="background:#ffffff;padding:18px;border-radius:12px;border:1px solid #e2e8f0;">
        <h3 style="margin:0 0 8px;font-size:17px;"><a href="/tool/${escapeAttr(t.id)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(t.name)}</a></h3>
        <p style="font-size:14px;color:#475569;line-height:1.5;margin:0 0 8px;">${escapeHtml(t.description)}</p>
        <p style="font-size:12px;color:#64748b;margin:0;">Category: ${escapeHtml(t.category)} • Formats: ${escapeHtml(t.supportedFormats.join(', '))}</p>
      </article>`
  ).join('\n');

  const articleLinks = BLOG_POSTS.map(
    (p) => `
      <article style="background:#ffffff;padding:18px;border-radius:12px;border:1px solid #e2e8f0;">
        <p style="font-size:12px;color:#4f46e5;font-weight:700;margin:0 0 6px;">${escapeHtml(p.category)} • ${escapeHtml(p.readTime)}</p>
        <h3 style="margin:0 0 8px;font-size:17px;"><a href="/blog/${escapeAttr(p.slug)}" style="color:#0f172a;text-decoration:none;">${escapeHtml(p.title)}</a></h3>
        <p style="font-size:14px;color:#475569;line-height:1.5;margin:0;">${escapeHtml(p.summary)}</p>
      </article>`
  ).join('\n');

  const faqPreview = FAQ_ITEMS.slice(0, 6)
    .map(
      (f) => `
      <div style="background:#ffffff;padding:16px;border-radius:12px;border:1px solid #e2e8f0;">
        <h3 style="margin:0 0 6px;font-size:15px;color:#0f172a;">${escapeHtml(f.question)}</h3>
        <p style="margin:0;font-size:14px;color:#475569;line-height:1.5;">${escapeHtml(f.answer)}</p>
      </div>`
    )
    .join('\n');

  return buildShell(`
    <section style="text-align:center;margin-bottom:40px;padding:16px 0;">
      <h1 style="font-size:34px;font-weight:800;color:#0f172a;margin-bottom:14px;line-height:1.2;">
        Free Online PDF Editor, Converter &amp; Document Workstation
      </h1>
      <p style="font-size:17px;color:#475569;max-width:860px;margin:0 auto 16px;line-height:1.6;">
        Edit, compress, merge, split, sign, convert, and extract text from PDFs, Office files, spreadsheets, and images directly inside your web browser.
        PDF Editfy runs 26+ fast utilities with zero mandatory account sign-up, zero watermarks, and private local in-memory processing.
      </p>
    </section>

    <section id="tools" style="margin-bottom:48px;">
      <h2 style="font-size:24px;font-weight:700;color:#0f172a;margin-bottom:20px;">All 26+ Free Document, PDF &amp; Image Utilities</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:18px;">
        ${toolCards}
      </div>
    </section>

    <section style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;margin-bottom:40px;">
      <h2 style="font-size:22px;font-weight:700;color:#0f172a;margin-top:0;">How PDF Editfy Works: Client-First Document Architecture</h2>
      <p style="font-size:15px;color:#475569;line-height:1.65;">
        PDF Editfy combines modern WebAssembly PDF engines, HTML5 Canvas pixel pipelines, and client-side optical character recognition so everyday document jobs complete directly inside your device memory. Confidential tax invoices, contracts, medical scans, and family photos stay under your control without lingering on remote servers.
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-top:16px;">
        <div>
          <h3 style="font-size:16px;color:#2563eb;margin:0 0 6px;">100% Private &amp; Secure</h3>
          <p style="font-size:14px;color:#475569;line-height:1.5;margin:0;">Binary PDF edits, compression, page organization, OCR reading, and photo restoration run locally in browser RAM.</p>
        </div>
        <div>
          <h3 style="font-size:16px;color:#2563eb;margin:0 0 6px;">Zero Cost &amp; No Sign-Up</h3>
          <p style="font-size:14px;color:#475569;line-height:1.5;margin:0;">No credit cards, no email verification gates, and no forced watermarks on exported PDFs or spreadsheets.</p>
        </div>
        <div>
          <h3 style="font-size:16px;color:#2563eb;margin:0 0 6px;">Cross-Device Support</h3>
          <p style="font-size:14px;color:#475569;line-height:1.5;margin:0;">Designed for Chrome, Safari, Firefox, Edge, Android phones, iPhones, iPads, and Chromebooks.</p>
        </div>
      </div>
    </section>

    <section style="margin-bottom:40px;">
      <h2 style="font-size:24px;font-weight:700;color:#0f172a;margin-bottom:18px;">Guides &amp; Knowledge Hub</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;">
        ${articleLinks}
      </div>
    </section>

    <section>
      <h2 style="font-size:24px;font-weight:700;color:#0f172a;margin-bottom:18px;">Frequently Asked Questions</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;">
        ${faqPreview}
      </div>
    </section>
  `);
}

function buildToolPageContent(toolId: string): string | null {
  const tool = TOOLS.find((t) => t.id === toolId);
  if (!tool) return null;
  const detail = TOOL_SEO_DETAILS[toolId];

  const h1 = detail?.h1 || tool.name;
  const intro = detail?.shortIntro || tool.description;
  const fullDesc = detail?.fullDescription || tool.description;
  const steps = detail?.howToSteps || [];
  const features = detail?.features || [];
  const faqs = detail?.faqs || [];
  const related = (detail?.relatedToolIds || ['edit-pdf', 'compress-pdf', 'merge-pdf', 'pdf-to-word'])
    .map((id) => TOOLS.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return buildShell(`
    <nav aria-label="Breadcrumb" style="font-size:13px;color:#64748b;margin-bottom:16px;">
      <a href="/" style="color:#2563eb;text-decoration:none;">Home</a> &rsaquo;
      <span>${escapeHtml(tool.category)}</span> &rsaquo;
      <strong>${escapeHtml(tool.name)}</strong>
    </nav>

    <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;margin-bottom:32px;">
      <h1 style="font-size:30px;font-weight:800;color:#0f172a;margin:0 0 12px;">${escapeHtml(h1)}</h1>
      <p style="font-size:16px;color:#475569;line-height:1.6;margin:0 0 20px;">${escapeHtml(intro)}</p>

      <h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:20px 0 8px;">About ${escapeHtml(tool.name)}</h2>
      <p style="font-size:15px;color:#334155;line-height:1.65;margin:0 0 20px;">${escapeHtml(fullDesc)}</p>

      ${
        steps.length > 0
          ? `<h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:24px 0 10px;">How to Use ${escapeHtml(tool.name)}</h2>
             <ol style="padding-left:20px;color:#334155;line-height:1.6;">
               ${steps
                 .map(
                   (s) =>
                     `<li style="margin-bottom:8px;"><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.description)}</li>`
                 )
                 .join('')}
             </ol>`
          : ''
      }

      ${
        features.length > 0
          ? `<h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:24px 0 10px;">Key Features &amp; Supported Formats</h2>
             <ul style="padding-left:20px;color:#334155;line-height:1.6;">
               ${features.map((f) => `<li style="margin-bottom:6px;">${escapeHtml(f)}</li>`).join('')}
             </ul>
             ${
               detail?.supportedInput
                 ? `<p style="font-size:14px;color:#475569;margin-top:12px;"><strong>Supported Input:</strong> ${escapeHtml(detail.supportedInput)}<br/><strong>Supported Output:</strong> ${escapeHtml(detail.supportedOutput)}</p>`
                 : ''
             }`
          : ''
      }

      ${
        faqs.length > 0
          ? `<h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:24px 0 10px;">Frequently Asked Questions</h2>
             ${faqs
               .map(
                 (f) =>
                   `<div style="margin-bottom:14px;"><h3 style="font-size:16px;color:#0f172a;margin:0 0 4px;">${escapeHtml(f.question)}</h3><p style="font-size:14px;color:#475569;margin:0;line-height:1.55;">${escapeHtml(f.answer)}</p></div>`
               )
               .join('')}`
          : ''
      }
    </article>

    ${
      related.length > 0
        ? `<section>
             <h2 style="font-size:20px;font-weight:700;color:#0f172a;margin-bottom:14px;">Related Document Utilities</h2>
             <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">
               ${related
                 .map(
                   (rt) =>
                     `<div style="background:#ffffff;padding:16px;border-radius:12px;border:1px solid #e2e8f0;"><h3 style="margin:0 0 6px;font-size:16px;"><a href="/tool/${escapeAttr(rt.id)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(rt.name)}</a></h3><p style="font-size:13px;color:#475569;margin:0;">${escapeHtml(rt.description)}</p></div>`
                 )
                 .join('')}
             </div>
           </section>`
        : ''
    }
  `);
}

function buildBlogIndexContent(): string {
  const cards = BLOG_POSTS.map(
    (p) => `
      <article style="background:#ffffff;padding:22px;border-radius:14px;border:1px solid #e2e8f0;">
        <p style="font-size:12px;color:#4f46e5;font-weight:700;margin:0 0 6px;">${escapeHtml(p.category)} • ${escapeHtml(p.readTime)} • ${escapeHtml(p.publishedDate)}</p>
        <h2 style="margin:0 0 8px;font-size:19px;"><a href="/blog/${escapeAttr(p.slug)}" style="color:#0f172a;text-decoration:none;">${escapeHtml(p.title)}</a></h2>
        <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 10px;">${escapeHtml(p.summary)}</p>
        <a href="/blog/${escapeAttr(p.slug)}" style="font-size:13px;font-weight:700;color:#2563eb;text-decoration:none;">Read Full Guide &rarr;</a>
      </article>`
  ).join('\n');

  return buildShell(`
    <section style="margin-bottom:28px;">
      <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:0 0 10px;">PDF Editfy Knowledge Hub – Practical Guides &amp; Tutorials</h1>
      <p style="font-size:16px;color:#475569;line-height:1.6;max-width:800px;margin:0;">
        Explore technical guides written by our editorial and engineering team covering PDF compression, OCR scanning, Office document conversions, GST tax invoicing, favicon optimization, and web image standards.
      </p>
    </section>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px;">
      ${cards}
    </div>
  `);
}

function buildBlogArticleContent(slug: string): string | null {
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) return null;

  const related = BLOG_POSTS.filter((p) => p.id !== post.id).slice(0, 4);

  return buildShell(`
    <nav aria-label="Breadcrumb" style="font-size:13px;color:#64748b;margin-bottom:16px;">
      <a href="/" style="color:#2563eb;text-decoration:none;">Home</a> &rsaquo;
      <a href="/blog" style="color:#2563eb;text-decoration:none;">Knowledge Hub</a> &rsaquo;
      <strong>${escapeHtml(post.title)}</strong>
    </nav>

    <article style="background:#ffffff;padding:32px;border-radius:16px;border:1px solid #e2e8f0;margin-bottom:32px;">
      <p style="font-size:12px;color:#4f46e5;font-weight:700;margin:0 0 8px;">${escapeHtml(post.category)}</p>
      <h1 style="font-size:30px;font-weight:800;color:#0f172a;margin:0 0 10px;line-height:1.25;">${escapeHtml(post.title)}</h1>
      <p style="font-size:16px;color:#475569;line-height:1.6;margin:0 0 14px;">${escapeHtml(post.summary)}</p>
      <p style="font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;padding-bottom:16px;margin:0 0 20px;">
        By ${escapeHtml(post.author)} • Published ${escapeHtml(post.publishedDate)} • ${escapeHtml(post.readTime)}
      </p>
      ${markdownToSemanticHtml(post.content)}
    </article>

    <section>
      <h2 style="font-size:20px;font-weight:700;color:#0f172a;margin-bottom:14px;">More Guides from PDF Editfy</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">
        ${related
          .map(
            (r) =>
              `<div style="background:#ffffff;padding:16px;border-radius:12px;border:1px solid #e2e8f0;"><h3 style="margin:0 0 6px;font-size:15px;"><a href="/blog/${escapeAttr(r.slug)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(r.title)}</a></h3><p style="font-size:13px;color:#475569;margin:0;">${escapeHtml(r.summary)}</p></div>`
          )
          .join('')}
      </div>
    </section>
  `);
}

function buildStaticPageContent(page: string): { title: string; desc: string; body: string } | null {
  if (page === 'faq') {
    return {
      title: 'Frequently Asked Questions – PDF Editfy',
      desc: 'Answers to common questions about PDF Editfy privacy, file size limits, PDF compression, OCR text extraction, GST invoicing, and browser compatibility.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 10px;">Frequently Asked Questions</h1>
          <p style="font-size:15px;color:#475569;margin:0 0 24px;">Clear answers about client-side privacy, file limits, OCR accuracy, GST billing, and document formats on PDF Editfy.</p>
          ${FAQ_ITEMS.map(
            (f) => `
              <section style="border-top:1px solid #e2e8f0;padding:16px 0;">
                <h2 style="font-size:17px;color:#0f172a;margin:0 0 6px;">${escapeHtml(f.question)}</h2>
                <p style="font-size:14px;color:#475569;line-height:1.6;margin:0;">${escapeHtml(f.answer)}</p>
              </section>`
          ).join('')}
        </article>
      `),
    };
  }

  if (page === 'about') {
    return {
      title: 'About Us – PDF Editfy',
      desc: 'Learn about PDF Editfy, our client-side WebAssembly architecture, editorial standards, and mission to deliver free private PDF and document utilities.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 12px;">About PDF Editfy</h1>
          <p style="font-size:15px;color:#334155;line-height:1.65;">PDF Editfy was built to liberate everyday document productivity from expensive subscription paywalls, forced registration barriers, and high-risk remote file uploads. Our platform provides 26+ specialized utilities covering PDF editing, page organization, compression, Word and Excel conversions, OCR text extraction, GST tax invoicing, photo restoration, and favicon generation directly inside your web browser.</p>
          <h2 style="font-size:20px;color:#0f172a;margin:22px 0 8px;">Client-Side Architecture &amp; Zero Retention</h2>
          <p style="font-size:15px;color:#334155;line-height:1.65;">Using WebAssembly and HTML5 Canvas APIs, document parsing and image manipulation run locally inside your browser runtime. Confidential contracts, tax records, and personal scans never remain stored on external servers.</p>
          <h2 style="font-size:20px;color:#0f172a;margin:22px 0 8px;">Publisher &amp; Contact Information</h2>
          <p style="font-size:14px;color:#475569;">Domain: https://pdfeditfy.com • Support: support@pdfeditfy.com • Engineering Contact: asbsoran@gmail.com</p>
        </article>
      `),
    };
  }

  if (page === 'privacy') {
    return {
      title: 'Privacy Policy – PDF Editfy',
      desc: 'PDF Editfy privacy policy covering local browser document processing, zero document content storage, Google AdSense cookies, GDPR, and CCPA rights.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 12px;">Privacy Policy</h1>
          <p style="font-size:15px;color:#334155;line-height:1.65;">PDF Editfy operates with a client-first, privacy-by-design architecture. Your PDF files, Office documents, and images are processed directly in your local browser memory via WebAssembly and HTML5 Canvas without requiring accounts or permanent server storage.</p>
          <h2 style="font-size:20px;color:#0f172a;margin:20px 0 8px;">Google AdSense &amp; Advertising Partners</h2>
          <p style="font-size:15px;color:#334155;line-height:1.65;">Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites across the Internet. Users may opt out of personalized advertising by visiting Google Ads Settings (https://www.google.com/settings/ads) or aboutads.info.</p>
          <h2 style="font-size:20px;color:#0f172a;margin:20px 0 8px;">GDPR, CCPA &amp; Contact</h2>
          <p style="font-size:15px;color:#334155;line-height:1.65;">We never sell personal data or document contents. For privacy requests, contact privacy@pdfeditfy.com or asbsoran@gmail.com.</p>
        </article>
      `),
    };
  }

  if (page === 'terms') {
    return {
      title: 'Terms of Service – PDF Editfy',
      desc: 'Terms of service, acceptable use rules, and intellectual property ownership policy for PDF Editfy free online tools.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 12px;">Terms of Service</h1>
          <p style="font-size:15px;color:#334155;line-height:1.65;">By accessing PDF Editfy (pdfeditfy.com), you agree to use the platform lawfully for personal, academic, and commercial document productivity. You retain 100% ownership and copyright over all files and content processed using our utilities.</p>
        </article>
      `),
    };
  }

  if (page === 'disclaimer') {
    return {
      title: 'Disclaimer – PDF Editfy',
      desc: 'Legal disclaimer, backup recommendations, and third-party advertising disclosure for PDF Editfy.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 12px;">Disclaimer</h1>
          <p style="font-size:15px;color:#334155;line-height:1.65;">All document utilities on PDF Editfy are provided on an as-is basis. Always retain a backup of original documents before performing irreversible edits, aggressive compression, or encryption.</p>
        </article>
      `),
    };
  }

  if (page === 'contact') {
    return {
      title: 'Contact Support – PDF Editfy',
      desc: 'Contact the PDF Editfy engineering and support team regarding tool issues, privacy questions, or business inquiries.',
      body: buildShell(`
        <article style="background:#ffffff;padding:28px;border-radius:16px;border:1px solid #e2e8f0;">
          <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 12px;">Contact Support Team</h1>
          <p style="font-size:15px;color:#334155;line-height:1.65;">Have questions, bug reports, or feedback? Reach out directly via email at support@pdfeditfy.com or asbsoran@gmail.com. Typical turnaround is 24–48 business hours.</p>
        </article>
      `),
    };
  }

  return null;
}

function replaceMetaAndRoot(
  baseHtml: string,
  opts: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogType?: 'website' | 'article';
    noindex?: boolean;
    gscVerificationCode?: string;
    rootHtml: string;
  }
): string {
  const safeTitle = escapeAttr(opts.title);
  const safeDesc = escapeAttr(opts.description);
  const safeUrl = escapeAttr(opts.canonicalUrl);
  const ogType = opts.ogType || 'website';
  const robots = opts.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  let out = baseHtml;
  // Remove any previously injected google-site-verification meta tag before injecting current one
  out = out.replace(/<meta\s+name=["']google-site-verification["']\s+content=["'][^"']*["']\s*\/?>\s*/gi, '');

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(opts.title)}</title>`);
  out = out.replace(
    /<meta\s+name="title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${robots}" />`
  );

  const cleanGscToken = extractGscVerificationToken(opts.gscVerificationCode);
  if (cleanGscToken.length > 0) {
    const gscTag = `<meta name="google-site-verification" content="${escapeAttr(cleanGscToken)}" />`;
    if (/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i.test(out)) {
      out = out.replace(
        /(<meta\s+name="robots"\s+content="[^"]*"\s*\/?>)/i,
        `$1\n    ${gscTag}`
      );
    } else if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `  ${gscTag}\n  </head>`);
    }
  }

  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${ogType}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:url" content="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );

  const markerRegex = /<!-- SSR_ROOT_START -->[\s\S]*?<!-- SSR_ROOT_END -->/;
  if (markerRegex.test(out)) {
    out = out.replace(
      markerRegex,
      `<!-- SSR_ROOT_START -->\n${opts.rootHtml}\n      <!-- SSR_ROOT_END -->`
    );
  }

  return out;
}

function resolveToolIdFromCandidate(candidate: string): string | null {
  const direct = TOOLS.find((t) => t.id === candidate);
  if (direct) return direct.id;

  for (const [toolId, detail] of Object.entries(TOOL_SEO_DETAILS)) {
    if (
      detail.canonicalSlug === candidate ||
      (detail.alternateSlugs && detail.alternateSlugs.includes(candidate))
    ) {
      return toolId;
    }
  }
  return null;
}

export function renderRouteHtml(
  baseHtml: string,
  requestPath: string,
  domain = 'https://pdfeditfy.com',
  options?: { gscVerificationCode?: string }
): { html: string; status: number } {
  const cleanOrigin = domain.replace(/\/$/, '');
  const normalizedPath = (requestPath || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const slug = normalizedPath.replace(/^\//, '').toLowerCase();
  const gscVerificationCode = options?.gscVerificationCode;

  // Homepage
  if (!slug) {
    return {
      status: 200,
      html: replaceMetaAndRoot(baseHtml, {
        title: 'PDF Editfy – Free Online PDF Editor, Converter & Compressor',
        description:
          'Edit, convert, compress, merge, split, OCR, and manage PDF files online with PDF Editfy. Fast, private client-side PDF & document tools.',
        canonicalUrl: `${cleanOrigin}/`,
        gscVerificationCode,
        rootHtml: buildHomepageContent(),
      }),
    };
  }

  // Blog index & article routes
  if (slug === 'blog') {
    return {
      status: 200,
      html: replaceMetaAndRoot(baseHtml, {
        title: 'PDF & Document Guides – PDF Editfy Knowledge Hub',
        description:
          'In-depth guides on PDF compression, PDF-to-Word conversion, OCR text extraction, GST invoicing, favicon SEO, and browser privacy.',
        canonicalUrl: `${cleanOrigin}/blog`,
        gscVerificationCode,
        rootHtml: buildBlogIndexContent(),
      }),
    };
  }

  if (slug.startsWith('blog/')) {
    const postSlug = slug.slice('blog/'.length);
    const post = BLOG_POSTS.find((p) => p.slug === postSlug);
    const articleHtml = buildBlogArticleContent(postSlug);
    if (post && articleHtml) {
      return {
        status: 200,
        html: replaceMetaAndRoot(baseHtml, {
          title: `${post.title} – PDF Editfy`,
          description: post.summary,
          canonicalUrl: `${cleanOrigin}/blog/${post.slug}`,
          ogType: 'article',
          gscVerificationCode,
          rootHtml: articleHtml,
        }),
      };
    }
  }

  // Static editorial & compliance pages
  const staticPage = buildStaticPageContent(slug);
  if (staticPage) {
    return {
      status: 200,
      html: replaceMetaAndRoot(baseHtml, {
        title: staticPage.title,
        description: staticPage.desc,
        canonicalUrl: `${cleanOrigin}/${slug}`,
        gscVerificationCode,
        rootHtml: staticPage.body,
      }),
    };
  }

  // Tool routes: /tool/:id or clean alias
  const toolCandidate = slug.startsWith('tool/') ? slug.slice('tool/'.length) : slug;
  const matchedToolId = resolveToolIdFromCandidate(toolCandidate);
  if (matchedToolId) {
    const tool = TOOLS.find((t) => t.id === matchedToolId)!;
    const detail = TOOL_SEO_DETAILS[matchedToolId];
    const toolHtml = buildToolPageContent(matchedToolId);
    if (toolHtml) {
      return {
        status: 200,
        html: replaceMetaAndRoot(baseHtml, {
          title: tool.seoTitle || `${tool.name} – PDF Editfy`,
          description: tool.seoDescription || detail?.shortIntro || tool.description,
          canonicalUrl: `${cleanOrigin}/tool/${tool.id}`,
          gscVerificationCode,
          rootHtml: toolHtml,
        }),
      };
    }
  }

  // Admin stays noindex
  if (slug === 'admin') {
    return {
      status: 200,
      html: replaceMetaAndRoot(baseHtml, {
        title: 'Admin Console – PDF Editfy',
        description: 'PDF Editfy Administrator Dashboard',
        canonicalUrl: `${cleanOrigin}/`,
        noindex: true,
        gscVerificationCode,
        rootHtml: buildHomepageContent(),
      }),
    };
  }

  // Short image viewer pages stay interactive SPA
  if (
    slug.startsWith('i/') ||
    slug.startsWith('s/') ||
    slug.startsWith('img/') ||
    slug.startsWith('short/')
  ) {
    const imgTool = buildToolPageContent('image-to-url') || buildHomepageContent();
    return {
      status: 200,
      html: replaceMetaAndRoot(baseHtml, {
        title: 'Image to Short URL & Base64 Converter – PDF Editfy',
        description: 'View and share compact image links and QR codes on PDF Editfy.',
        canonicalUrl: `${cleanOrigin}/tool/image-to-url`,
        gscVerificationCode,
        rootHtml: imgTool,
      }),
    };
  }

  // Fallback homepage HTML with noindex for unknown non-existent paths
  return {
    status: 404,
    html: replaceMetaAndRoot(baseHtml, {
      title: 'Page Not Found – PDF Editfy',
      description: 'The requested page or tool does not exist on PDF Editfy.',
      canonicalUrl: `${cleanOrigin}/`,
      noindex: true,
      gscVerificationCode,
      rootHtml: buildHomepageContent(),
    }),
  };
}

export function getPrerenderRoutes(): string[] {
  const staticRoutes = ['/', '/faq', '/blog', '/about', '/contact', '/privacy', '/terms', '/disclaimer'];
  const toolRoutes = TOOLS.map((t) => `/tool/${t.id}`);
  const blogRoutes = BLOG_POSTS.map((p) => `/blog/${p.slug}`);
  return [...staticRoutes, ...toolRoutes, ...blogRoutes];
}
