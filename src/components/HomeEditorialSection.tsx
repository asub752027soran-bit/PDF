import React, { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Layers,
  Lock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Cpu,
  CheckCircle2,
  Table,
} from 'lucide-react';
import { BLOG_POSTS } from '../data/blogData';

interface HomeEditorialSectionProps {
  onSelectTool: (toolId: string) => void;
  onOpenPage: (pageName: string) => void;
  onOpenBlogPost?: (slug: string) => void;
}

const HOMEPAGE_FAQS = [
  {
    question: 'Are my PDFs, Office files, or images uploaded and stored on external servers?',
    answer:
      'No. PDF Editfy executes PDF editing, page merging, splitting, compression, OCR reading, image enhancement, and invoice generation inside your local browser memory using HTML5 Canvas and WebAssembly libraries. Only when you explicitly create a hosted short image link does a temporary link get cached.',
  },
  {
    question: 'Is PDF Editfy completely free without account registration or watermarks?',
    answer:
      'Yes. All document and image utilities on PDF Editfy are completely free to use with no sign-up, no email verification, and no forced watermarks on downloaded exports.',
  },
  {
    question: 'How can I shrink a large PDF under 500KB or 2MB without making text unreadable?',
    answer:
      'Start with Recommended compression in the Compress PDF tool to downsample oversized embedded images while keeping native text streams crisp. If a government or university portal enforces a stricter limit, use Extreme compression or crop empty scan borders first.',
  },
  {
    question: 'Can PDF Editfy extract editable text from scanned PDFs and smartphone photos?',
    answer:
      'Yes. Our OCR Image & PDF Text Reader analyzes pixel lettering in over 100 languages directly in your browser. If a scan looks soft or yellowed, run it through the Clarify Blurry Text preset in Blur to Clear & Old Photo Restorer first for higher OCR accuracy.',
  },
  {
    question: 'Does the GST Invoice Generator support HSN/SAC codes and automatic CGST/SGST splits?',
    answer:
      'Yes. You can add company logos, seller and buyer GSTINs, itemized HSN/SAC rows, quantities, units, and CGST/SGST percentages. The tool calculates taxable amounts, round-off, grand total, and Amount in Words before exporting an A4 print-ready PDF.',
  },
  {
    question: 'How do I fit an ID photo or PDF under strict 50KB, 500KB, or 2MB portal caps?',
    answer:
      'For PDFs, extract only required pages via Split PDF first and run Compress PDF (Recommended or Extreme). For photos, crop and scale pixels in Resize & Crop Images before dialing quality in Compress Images.',
  },
  {
    question: 'Can I unlock an encrypted bank statement to merge it with other PDFs?',
    answer:
      'Yes. Open Unlock PDF, enter your legitimate authorized document password inside your browser memory to save an unencrypted working copy, then merge or convert it cleanly.',
  },
  {
    question: 'How are the tools ordered in the main workspace?',
    answer:
      'Tools can be sorted by Most Used so your frequent PDF, conversion, and image tools stay right at the top, or switched anytime to Category Order and A–Z sorting.',
  },
];

const FORMAT_GUIDE_ROWS = [
  {
    format: 'PDF (.pdf)',
    bestFor: 'Contracts, invoices, academic filings & print-ready layouts',
    privacyNote: 'Parsed, merged, split, compressed & signed in local RAM',
    recommendedTool: { id: 'compress-pdf', label: 'Compress PDF' },
  },
  {
    format: 'Word (.docx / .rtf)',
    bestFor: 'Editable reports, letters, resumes & collaborative drafts',
    privacyNote: 'Reconstructs flowing paragraphs & tables without server queues',
    recommendedTool: { id: 'pdf-to-word', label: 'PDF to Word' },
  },
  {
    format: 'Excel & CSV (.xlsx / .csv)',
    bestFor: 'Financial statements, price lists & structured tabular datasets',
    privacyNote: 'Preserves numeric columns with UTF-8 encoding in browser grid',
    recommendedTool: { id: 'pdf-to-excel', label: 'PDF to Excel' },
  },
  {
    format: 'WebP / PNG / JPG',
    bestFor: 'Web graphics (WebP), transparent logos (PNG) & camera photos (JPG)',
    privacyNote: 'Pixel transcoding, resizing & restoration via HTML5 Canvas',
    recommendedTool: { id: 'image-enhancer', label: 'Restore & Unblur' },
  },
  {
    format: 'Scanned Docs (OCR)',
    bestFor: 'Turning photographed receipts, books & forms into searchable text',
    privacyNote: 'Client-side optical character recognition across 100+ languages',
    recommendedTool: { id: 'ocr-reader', label: 'OCR Text Reader' },
  },
];

export const HomeEditorialSection: React.FC<HomeEditorialSectionProps> = ({
  onSelectTool,
  onOpenPage,
  onOpenBlogPost,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const featuredPosts = BLOG_POSTS.slice(0, 6);

  return (
    <section
      aria-label="About PDF Editfy Document Suite"
      className="mt-4 space-y-8 border-t border-slate-200/80 dark:border-slate-800 pt-8 pb-4"
    >
      {/* Architecture & Publisher Overview */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="max-w-4xl space-y-3">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Complete Online PDF, Office &amp; Image Processing Workstation
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            PDF Editfy brings together 36 simple and advanced browser utilities built for students, freelancers,
            accountants, and office teams who need fast document turnaround without desktop software
            installations or subscription paywalls. Every tool is engineered for predictable layout
            fidelity across contracts, tax invoices, scanned forms, spreadsheets, and web graphics.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Unlike upload-first converters that queue sensitive files on remote servers or lock exports
            behind sign-up walls, PDF Editfy executes binary PDF manipulation, optical character
            recognition, and pixel restoration locally in your browser runtime. Whether you are merging
            client agreements, shrinking attachments for a strict portal limit, restoring faded family
            photographs, or generating Google Search-compliant favicons, your workflow stays private and instant.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Every tool page includes step-by-step instructions, real-world use cases, format compatibility notes, and practical troubleshooting tips reviewed by our editorial and engineering team.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Local Browser-First Processing
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              PDF rendering, compression, page rotation, OCR recognition, and photo restoration run
              directly inside your device browser, avoiding long upload queues on shared servers.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Privacy &amp; Document Integrity
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Work freely with tax invoices, legal agreements, and personal scans. Nothing requires
              account login, email capture, or third-party cloud storage sync.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Cross-Format Office Compatibility
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Move smoothly between PDF, Word (.docx), Excel (.xlsx/.csv), PowerPoint, and web image
              formats (.jpg, .png, .webp, .ico) from one consistent workspace.
            </p>
          </div>
        </div>
      </div>

      {/* Format Compatibility Reference Guide */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Table className="w-5 h-5 text-blue-600" />
            <span>Document &amp; Image Format Reference Guide</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Choose the optimal format before converting or exporting
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-bold">Format</th>
                <th className="py-2.5 pr-4 font-bold">Ideal Use Cases</th>
                <th className="py-2.5 pr-4 font-bold">How PDF Editfy Processes It</th>
                <th className="py-2.5 font-bold text-right">Quick Launch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {FORMAT_GUIDE_ROWS.map((row) => (
                <tr key={row.format} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {row.format}
                  </td>
                  <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{row.bestFor}</td>
                  <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">{row.privacyNote}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <a
                      href={`/tool/${row.recommendedTool.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectTool(row.recommendedTool.id);
                      }}
                      className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {row.recommendedTool.label} →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Practical Workflows & Featured Editorial Articles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <FileText className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Popular Document &amp; Billing Workflows
            </h3>
          </div>
          <ul className="space-y-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <a
                  href="/tool/compress-pdf"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool('compress-pdf');
                  }}
                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
                >
                  Prepare Email- &amp; Portal-Ready PDFs:
                </a>{' '}
                Shrink heavy multi-page PDF attachments under 500KB, 2MB, or 25MB portal caps while keeping
                embedded text and signatures crisp.
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <a
                  href="/tool/gst-invoice-generator"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool('gst-invoice-generator');
                  }}
                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
                >
                  Generate Compliant Tax Invoices:
                </a>{' '}
                Build itemized A4 invoices with company logos, HSN/SAC codes, discounts, CGST/SGST
                breakdowns, bank/UPI details, and authorised signatures.
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <a
                  href="/tool/image-enhancer"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool('image-enhancer');
                  }}
                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
                >
                  Restore Blurry Text &amp; Vintage Photos:
                </a>{' '}
                Sharpen soft camera text, clean surface dust specks, remove yellow aging casts on old
                prints, and inspect clarity with a live Before/After split slider.
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <a
                  href="/tool/pdf-to-word"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool('pdf-to-word');
                  }}
                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
                >
                  Convert Static PDFs Back to Word &amp; Excel:
                </a>{' '}
                Extract editable DOCX paragraphs and clean XLSX/CSV financial tables without manual retyping.
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <a
                  href="/tool/favicon-generator"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTool('favicon-generator');
                  }}
                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 transition-colors"
                >
                  Export Search-Ready Website Favicons:
                </a>{' '}
                Package 48×48+ multi-resolution `.ico`, Apple Touch, SVG, and PWA manifest icon assets
                in a single ZIP download.
              </div>
            </li>
          </ul>
        </div>

        {/* Featured Editorial Articles */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              <span>Guides &amp; Knowledge Hub ({BLOG_POSTS.length} Articles)</span>
            </h3>
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                onOpenPage('blog');
              }}
              className="text-xs font-bold text-blue-600 hover:text-blue-500 flex items-center gap-1"
            >
              <span>All Articles</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featuredPosts.map((post) => (
              <a
                key={post.id}
                href={`/blog/${post.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (onOpenBlogPost) onOpenBlogPost(post.slug);
                  else onOpenPage('blog');
                }}
                className="w-full text-left p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-blue-50/70 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 transition-colors group block"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1">
                  <span className="text-indigo-600 dark:text-indigo-400">{post.category}</span>
                  <span>{post.readTime}</span>
                </div>
                <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                  {post.title}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                  {post.summary}
                </p>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Homepage FAQs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-600" />
            <span>Common Questions</span>
          </h3>
          <a
            href="/faq"
            onClick={(e) => {
              e.preventDefault();
              onOpenPage('faq');
            }}
            className="text-xs font-bold text-blue-600 hover:text-blue-500 flex items-center gap-1"
          >
            <span>Full FAQ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {HOMEPAGE_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden self-start"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    {item.question}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
