import React, { useEffect, useMemo, useState } from 'react';
import { BLOG_POSTS } from '../../data/blogData';
import { BlogPost } from '../../types';
import { BookOpen, Clock, Calendar, User, ArrowLeft, ArrowRight, Tag } from 'lucide-react';

interface BlogPageProps {
  onBack: () => void;
  onSelectTool: (toolId: string) => void;
  initialSlug?: string | null;
  onSelectPost?: (slug: string | null) => void;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 font-mono text-[11px] sm:text-xs text-blue-700 dark:text-blue-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function renderStructuredArticle(markdown: string): React.ReactNode[] {
  const blocks = markdown
    .trim()
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const elements: React.ReactNode[] = [];

  blocks.forEach((block, idx) => {
    // Skip duplicate top-level "# Title" since article header renders H1
    if (block.startsWith('# ')) {
      return;
    }

    if (block.startsWith('## ')) {
      elements.push(
        <h2
          key={idx}
          className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white pt-4 pb-1 border-b border-slate-100 dark:border-slate-700/70"
        >
          {renderInlineFormatting(block.slice(3).trim())}
        </h2>
      );
      return;
    }

    if (block.startsWith('### ')) {
      elements.push(
        <h3
          key={idx}
          className="text-base font-bold text-slate-900 dark:text-white pt-2"
        >
          {renderInlineFormatting(block.slice(4).trim())}
        </h3>
      );
      return;
    }

    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);

    // Markdown pipe table
    if (
      lines.length >= 2 &&
      lines[0].startsWith('|') &&
      lines[0].endsWith('|') &&
      /^\|[\s:-]+\|/.test(lines[1])
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(lines[0]);
      const dataRows = lines.slice(2).map(parseRow);

      elements.push(
        <div key={idx} className="overflow-x-auto my-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {dataRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2.5 px-3 text-slate-700 dark:text-slate-300 leading-relaxed">
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      return;
    }

    // Bullet list
    if (lines.every((l) => l.startsWith('- '))) {
      elements.push(
        <ul key={idx} className="list-disc pl-5 space-y-2 text-slate-700 dark:text-slate-300">
          {lines.map((line, liIdx) => (
            <li key={liIdx} className="leading-relaxed">
              {renderInlineFormatting(line.slice(2).trim())}
            </li>
          ))}
        </ul>
      );
      return;
    }

    // Numbered list
    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      elements.push(
        <ol key={idx} className="list-decimal pl-5 space-y-2 text-slate-700 dark:text-slate-300">
          {lines.map((line, liIdx) => (
            <li key={liIdx} className="leading-relaxed">
              {renderInlineFormatting(line.replace(/^\d+\.\s+/, '').trim())}
            </li>
          ))}
        </ol>
      );
      return;
    }

    // Mixed heading + list or paragraph block
    elements.push(
      <p key={idx} className="leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInlineFormatting(lines.join(' '))}
      </p>
    );
  });

  return elements;
}

function resolveRecommendedTool(post: BlogPost): { id: string; label: string; desc: string } {
  const slug = post.slug;
  if (slug.includes('compress')) {
    return {
      id: 'compress-pdf',
      label: 'Open Compress PDF',
      desc: 'Shrink oversized PDFs locally in seconds with Recommended or Extreme presets.',
    };
  }
  if (slug.includes('pdf-to-word')) {
    return {
      id: 'pdf-to-word',
      label: 'Open PDF to Word',
      desc: 'Convert PDF documents into editable Microsoft Word (.docx) files free.',
    };
  }
  if (slug.includes('ocr')) {
    return {
      id: 'ocr-reader',
      label: 'Open OCR Text Reader',
      desc: 'Extract selectable text from scanned PDFs and camera photos in your browser.',
    };
  }
  if (slug.includes('gst')) {
    return {
      id: 'gst-invoice-generator',
      label: 'Open GST Invoice Generator',
      desc: 'Build print-ready A4 GST tax invoices with HSN/SAC, CGST/SGST & signature.',
    };
  }
  if (slug.includes('unblur') || slug.includes('restore')) {
    return {
      id: 'image-enhancer',
      label: 'Open Blur to Clear Restorer',
      desc: 'Sharpen soft focus photos and restore faded or dusty vintage prints.',
    };
  }
  if (slug.includes('favicon')) {
    return {
      id: 'favicon-generator',
      label: 'Open Favicon Generator',
      desc: 'Create Google Search 48px-multiple PNGs, multi-size ICO, SVG & manifest.',
    };
  }
  if (slug.includes('password') || slug.includes('watermark')) {
    return {
      id: 'lock-pdf',
      label: 'Open Protect & Lock PDF',
      desc: 'Encrypt PDFs with a strong password or stamp custom watermarks offline.',
    };
  }
  if (slug.includes('webp')) {
    return {
      id: 'image-converter',
      label: 'Open Image Converter',
      desc: 'Convert seamlessly between WebP, PNG, JPG, SVG, and PDF.',
    };
  }
  if (slug.includes('excel') || slug.includes('tables')) {
    return {
      id: 'pdf-to-excel',
      label: 'Open PDF to Excel',
      desc: 'Extract structured table data from PDF reports into XLSX and CSV.',
    };
  }
  if (slug.includes('merge') || slug.includes('split') || slug.includes('packets')) {
    return {
      id: 'merge-pdf',
      label: 'Open Merge PDF',
      desc: 'Combine, reorder, or split PDF packets cleanly inside your browser.',
    };
  }
  if (slug.includes('kilobyte') || slug.includes('dpi') || slug.includes('50kb')) {
    return {
      id: 'image-compressor',
      label: 'Open Image Compressor',
      desc: 'Resize dimensions and tune JPG/PNG kilobyte output cleanly for portal forms.',
    };
  }
  if (slug.includes('word-excel-powerpoint') || slug.includes('broken-margins')) {
    return {
      id: 'word-to-pdf',
      label: 'Open Word to PDF',
      desc: 'Lock Word, spreadsheet, and presentation formatting into portable PDFs.',
    };
  }
  if (slug.includes('metadata') || slug.includes('vector')) {
    return {
      id: 'organize-pdf',
      label: 'Open Organize PDF',
      desc: 'Inspect, rotate, and rearrange native PDF pages without losing quality.',
    };
  }
  return {
    id: 'edit-pdf',
    label: 'Open PDF Editor',
    desc: 'Annotate, sign, highlight, and edit PDFs privately inside your browser.',
  };
}

export const BlogPage: React.FC<BlogPageProps> = ({
  onBack,
  onSelectTool,
  initialSlug,
  onSelectPost,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(() => {
    if (!initialSlug) return null;
    return BLOG_POSTS.find((p) => p.slug === initialSlug) || null;
  });

  useEffect(() => {
    if (initialSlug) {
      const matched = BLOG_POSTS.find((p) => p.slug === initialSlug);
      setSelectedPost(matched || null);
    } else {
      setSelectedPost(null);
    }
  }, [initialSlug]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(BLOG_POSTS.map((p) => p.category)))],
    []
  );

  const visiblePosts = useMemo(() => {
    if (selectedCategory === 'All') return BLOG_POSTS;
    return BLOG_POSTS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const handleOpenPost = (post: BlogPost) => {
    setSelectedPost(post);
    onSelectPost?.(post.slug);
    if (window.location.pathname !== `/blog/${post.slug}`) {
      window.history.pushState({}, '', `/blog/${post.slug}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToIndex = () => {
    setSelectedPost(null);
    onSelectPost?.(null);
    if (window.location.pathname !== '/blog') {
      window.history.pushState({}, '', '/blog');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const relatedPosts = useMemo(() => {
    if (!selectedPost) return [];
    return BLOG_POSTS.filter((p) => p.id !== selectedPost.id).slice(0, 3);
  }, [selectedPost]);

  const ctaTool = selectedPost ? resolveRecommendedTool(selectedPost) : null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={() => {
            if (selectedPost) {
              handleBackToIndex();
            } else {
              onBack();
            }
          }}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition-colors cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          {selectedPost ? 'Back to All Articles' : 'Back to Home'}
        </button>
        <div className="sm:text-right">
          <div className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 sm:justify-end">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <span>PDF Editfy Knowledge Hub</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            In-depth guides on PDF optimization, office conversions, OCR, document security, and web image standards.
          </p>
        </div>
      </div>

      {!selectedPost ? (
        <div className="space-y-6">
          {/* Intro Editorial Banner */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Practical Document, PDF &amp; Image Guides
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
              Explore technical, hands-on tutorials written and reviewed by our engineering and editorial team. Every guide explains exact file-format trade-offs, step-by-step browser workflows, and real troubleshooting solutions for PDF compression, OCR scanning, GST billing, Office conversion, and web graphics.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Editorial Standard: All guides are tested directly against current PDF, Open XML, and browser Canvas behaviors and periodically updated for accuracy.
            </p>
            {/* Category Filter Buttons */}
            <div className="flex flex-wrap gap-2 pt-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Blog Index Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visiblePosts.map((post) => (
              <a
                key={post.id}
                href={`/blog/${post.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleOpenPost(post);
                }}
                className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-lg hover:border-blue-500/60 transition-all cursor-pointer flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      {post.category}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {post.readTime}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                    {post.title}
                  </h2>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {post.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-blue-600 dark:text-blue-400">
                  <span>Read Full Guide</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </a>
            ))}
          </div>
        </div>
      ) : (
        /* Blog Post Reader View */
        <div className="space-y-8">
          <article className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 pb-6">
              <span className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                {selectedPost.category}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {selectedPost.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedPost.summary}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-medium pt-2">
                <span className="flex items-center gap-1">
                  <User className="w-3.5 h-3.5" /> {selectedPost.author}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> {selectedPost.publishedDate}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {selectedPost.readTime}
                </span>
              </div>
              {selectedPost.tags && selectedPost.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Tag className="w-3 h-3 text-slate-400" />
                  {selectedPost.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="max-w-none text-xs sm:text-sm space-y-4">
              {renderStructuredArticle(selectedPost.content)}
            </div>

            {/* Related Tool Banner Callout */}
            {ctaTool && (
              <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mt-8 shadow-md">
                <div>
                  <h3 className="font-extrabold text-sm mb-1">Try This Workflow Free in Your Browser</h3>
                  <p className="text-xs text-blue-100">{ctaTool.desc}</p>
                </div>
                <a
                  href={`/tool/${ctaTool.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool(ctaTool.id);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-white text-blue-900 font-bold text-xs shadow-sm hover:bg-blue-50 transition-all whitespace-nowrap cursor-pointer"
                >
                  {ctaTool.label}
                </a>
              </div>
            )}
          </article>

          {/* More Guides */}
          {relatedPosts.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                More Guides from the Knowledge Hub
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {relatedPosts.map((rel) => (
                  <a
                    key={rel.id}
                    href={`/blog/${rel.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      handleOpenPost(rel);
                    }}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors space-y-2 block"
                  >
                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                      {rel.category} • {rel.readTime}
                    </span>
                    <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug">
                      {rel.title}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
