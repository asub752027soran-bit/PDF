import { FAQItem } from '../types';

export const FAQ_ITEMS: FAQItem[] = [
  {
    id: 'f1',
    category: 'General',
    question: 'Do I need to register or create an account to use PDF Editfy?',
    answer:
      'No. PDF Editfy is completely free and requires zero account creation, email verification, or credit card details. Every PDF, Office, OCR, billing, and image utility opens directly in your browser.',
  },
  {
    id: 'f2',
    category: 'Privacy & Security',
    question: 'Are my PDFs, Office documents, or photos stored on external servers?',
    answer:
      'No. Core tools including PDF editing, merging, splitting, compression, OCR reading, photo restoration, and GST invoice generation execute locally inside your browser memory using WebAssembly and HTML5 Canvas. When using the optional public Short Image URL sharing option, only the specifically shared image link is temporarily cached so recipients can view it.',
  },
  {
    id: 'f3',
    category: 'File Limits',
    question: 'What is the maximum file size limit for processing?',
    answer:
      'PDF Editfy supports files up to 100 MB per document across PDF, Word, Excel, and image workflows. Because local browser RAM handles rendering, very large 200+ page image-heavy PDFs run fastest on desktop browsers rather than low-memory mobile devices.',
  },
  {
    id: 'f4',
    category: 'Compatibility',
    question: 'Which devices and web browsers are supported?',
    answer:
      'PDF Editfy runs smoothly on Google Chrome, Apple Safari, Mozilla Firefox, Microsoft Edge, Android smartphones, iPhones, iPads, Chromebooks, macOS, and Windows without installing desktop software or browser extensions.',
  },
  {
    id: 'f5',
    category: 'PDF Tools',
    question: 'How much can Compress PDF shrink my file without making text blurry?',
    answer:
      'Depending on whether your PDF contains scanned photos or native vector text, compression typically saves 40% to 85% of total file weight. Recommended mode gently optimizes embedded photos while keeping text legible; Extreme mode targets strict sub-500KB or sub-1MB portal caps.',
  },
  {
    id: 'f6',
    category: 'PDF Tools',
    question: 'Can I sign PDF contracts or whiteout mistakes directly in the editor?',
    answer:
      'Yes. The Edit PDF workspace includes a signature pad where you can draw your signature with a mouse or finger, type stylized text, or upload a transparent PNG signature, alongside text boxes, highlights, shapes, and whiteout patches.',
  },
  {
    id: 'f7',
    category: 'PDF Tools',
    question: 'Can I combine portrait and landscape PDFs or rotate just one sideways page?',
    answer:
      'Yes. Merge PDF preserves mixed page dimensions without stretching content, and Rearrange & Rotate Pages lets you rotate individual sideways pages 90°, 180°, or 270° while leaving upright pages untouched.',
  },
  {
    id: 'f8',
    category: 'Conversions & OCR',
    question: 'Why cannot I highlight text in a scanned PDF before converting to Word?',
    answer:
      'Scanned PDFs store each page as a flat camera or scanner image rather than selectable character data. Run scanned pages through the OCR Image & PDF Text Reader first to turn pixel lettering back into editable text.',
  },
  {
    id: 'f9',
    category: 'Conversions & OCR',
    question: 'Does PDF to Excel keep rows and numeric columns separated cleanly?',
    answer:
      'Yes. The extractor inspects vertical column alignment and horizontal line baselines so dates, descriptions, quantities, and totals map into distinct Excel (.xlsx) or UTF-8 CSV cells rather than collapsing into a single column.',
  },
  {
    id: 'f10',
    category: 'Conversions & OCR',
    question: 'Can I edit Word or Excel files without Microsoft Office installed?',
    answer:
      'Yes. Edit & View Word Docs lets you inspect and edit DOCX files and export to DOCX, PDF, or TXT, while Edit & View Excel Grid lets you search multi-sheet XLSX/CSV tables, edit cells, and export updated spreadsheets in-browser.',
  },
  {
    id: 'f11',
    category: 'Images & Billing',
    question: 'How do I shrink an ID photo or signature under 20KB or 50KB without pixelation?',
    answer:
      'Use Resize & Crop Images first to set reasonable pixel dimensions (such as 350×450 or 600×800 px), then run Compress Images with a 70%–85% JPG quality slider. Reducing excess camera megapixels before compressing keeps faces and signatures clean.',
  },
  {
    id: 'f12',
    category: 'Images & Billing',
    question: 'Can the Image Enhancer clarify blurry document text and old faded photos?',
    answer:
      'Yes. Choose the Unblur Photo or Clarify Blurry Text preset for out-of-focus camera shots and receipts, or select Restore Old Photo to clean surface dust specks, fix faded shadows, and neutralize yellowed aging casts with a live Before/After slider.',
  },
  {
    id: 'f13',
    category: 'Images & Billing',
    question: 'Does the GST Invoice Generator calculate CGST & SGST automatically?',
    answer:
      'Yes. Add line items with HSN/SAC codes, quantity, unit (Pc, Box, Kg, Hrs), rate, and tax percentages—the invoice builder computes taxable amounts, CGST, SGST, round-off, grand total, and Amount in Words, then exports a clean A4 PDF.',
  },
  {
    id: 'f14',
    category: 'Images & Billing',
    question: 'What sizes do I need so my website favicon appears in Google Search?',
    answer:
      'Google Search requires a square favicon whose dimensions are a multiple of 48px (such as 48×48, 96×96, 144×144, or 192×192 PNG), accessible to Googlebot-Image without robots.txt blocks. Our Favicon Generator exports all required sizes plus a multi-size .ico and Web App Manifest.',
  },
  {
    id: 'f15',
    category: 'General',
    question: 'How does batch conversion and ZIP packaging work?',
    answer:
      'In batch-capable tools like Universal Converter, Merge PDF, PDF to Image, and Image Converter, you can select or drag multiple files at once. Progress indicators track each item locally and package completed files into a single convenient ZIP download.',
  },
  {
    id: 'f16',
    category: 'Privacy & Security',
    question: 'What happens if I forget the password I set with Lock PDF?',
    answer:
      'Because PDF Editfy does not store your documents or passwords on any server, forgotten passwords cannot be recovered by our support team. Always record your encryption password safely before deleting unencrypted drafts.',
  },
  {
    id: 'f17',
    category: 'Privacy & Security',
    question: 'How can I make sure sensitive text covered by whiteout cannot be copied?',
    answer:
      'Standard whiteout covers text visually for printing and clean drafts. If a public document contains strictly confidential numbers that must not remain selectable in raw text streams, flatten the edited pages via PDF to Image and recompile with Images to PDF.',
  },
  {
    id: 'f18',
    category: 'General',
    question: 'How does PDF Editfy remain completely free without paywalls?',
    answer:
      'Because core processing executes inside your browser rather than on expensive GPU cloud clusters, hosting costs stay lean and are supported by policy-compliant advertising.',
  },
];
