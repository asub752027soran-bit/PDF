import React, { useState, useRef, useEffect, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Upload,
  Download,
  Type,
  Square,
  Highlighter,
  PenTool,
  RotateCw,
  RotateCcw,
  Trash2,
  X,
  Image as ImageIcon,
  ArrowLeft,
  Stamp,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  FileText,
  Layers,
  Undo2,
  Redo2,
  MousePointer,
  Sparkles,
  Plus,
  Copy,
  Printer,
  FileCheck,
  Maximize2,
  Minimize2,
  Check,
  Calendar,
  Circle,
  ArrowRight,
  Minus,
  Search,
  MessageSquare,
  Eye,
  Replace,
  PenLine,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Link2,
  CheckSquare,
  EyeOff,
  CopyPlus,
  ArrowUp,
  ArrowDown,
  PanelRight
} from 'lucide-react';
import {
  applyPDFAnnotations,
  watermarkPDF,
  lockPDF,
  unlockPDF,
  manipulatePDFPages,
  readFileAsArrayBuffer,
  readFileAsDataURL
} from '../../utils/pdfProcessor';
import { downloadBlob } from '../../utils/batchProcessor';
import { recordToolConversion } from '../../utils/activityTracker';
import { PDFAnnotation, EditablePdfText, AcroFormFieldItem } from '../../types';
import { useProgress } from '../../context/ProgressContext';

// Set up pdf.js worker URL safely
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    pdfWorker || `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
}

interface PDFEditorToolProps {
  mode?: 'edit' | 'watermark' | 'lock' | 'unlock';
  onBack: () => void;
  initialFile?: File | null;
}

type MainTool =
  | 'select'
  | 'add_text'
  | 'edit_text'
  | 'sign'
  | 'pencil'
  | 'highlight'
  | 'eraser'
  | 'redact'
  | 'annotate'
  | 'image'
  | 'shape'
  | 'form_marks'
  | 'link';

export const PDFEditorTool: React.FC<PDFEditorToolProps> = ({ mode = 'edit', onBack, initialFile }) => {
  const [file, setFile] = useState<File | null>(null);
  const [fileDataUrl, setFileDataUrl] = useState<string | null>(null);
  const { startProgress, updateProgress, completeProgress, failProgress } = useProgress();


  // Active Tool state (defaults to 'edit_text' so existing PDF text is immediately editable!)
  const [activeTool, setActiveTool] = useState<MainTool>('edit_text');

  // Left & Right Sidebars State
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'layers'>('properties');
  const [flattenOnSave, setFlattenOnSave] = useState(false);

  // Annotations, In-Place Extracted Text & Live AcroForm Fields State
  const [annotations, setAnnotations] = useState<PDFAnnotation[]>([]);
  const [extractedPageTexts, setExtractedPageTexts] = useState<Record<number, EditablePdfText[]>>({});
  const [acroFormFields, setAcroFormFields] = useState<Record<number, AcroFormFieldItem[]>>({});
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  
  // Selection & Active editing
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [hoveredTextId, setHoveredTextId] = useState<string | null>(null);

  // History Stack for Undo/Redo
  interface HistorySnapshot {
    annotations: PDFAnnotation[];
    extractedTexts: Record<number, EditablePdfText[]>;
  }
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);

  // Text & Formatting Tool State
  const [fontFamily, setFontFamily] = useState('Helvetica');
  const [fontSize, setFontSize] = useState(14);
  const [textColor, setTextColor] = useState('#111827');
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);

  // Highlight State
  const [highlightColor, setHighlightColor] = useState('#FFE500');
  const [highlightOpacity, setHighlightOpacity] = useState(0.45);
  const [highlightMode, setHighlightMode] = useState<'freehand' | 'box'>('freehand');

  // Freehand Pencil State
  const [drawColor, setDrawColor] = useState('#1e293b');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentDrawPoints, setCurrentDrawPoints] = useState<{ x: number; y: number }[]>([]);

  // Eraser Tool State
  const [eraserSize, setEraserSize] = useState<'small' | 'medium' | 'large' | 'block'>('medium');

  // Shapes State
  const [selectedShape, setSelectedShape] = useState<'rectangle' | 'circle' | 'line' | 'arrow'>('rectangle');
  const [shapeStrokeColor, setShapeStrokeColor] = useState('#2563eb');
  const [shapeFillColor, setShapeFillColor] = useState('transparent');
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState(2);

  // Signature Modal State
  const [showSigModal, setShowSigModal] = useState(false);
  const [sigType, setSigType] = useState<'draw' | 'type' | 'upload' | 'stamp'>('draw');
  const [sigTypedName, setSigTypedName] = useState('John Doe');
  const [sigFontStyle, setSigFontStyle] = useState<'cursive' | 'serif' | 'sans'>('cursive');
  const [sigInkColor, setSigInkColor] = useState('#0f172a');
  const [sigUploadedUrl, setSigUploadedUrl] = useState<string>('');
  const [savedSignatures, setSavedSignatures] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('pdfeditfy_saved_signatures');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [selectedStamp, setSelectedStamp] = useState('APPROVED');

  // Search / Find & Replace State
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [searchMatchCase, setSearchMatchCase] = useState(false);
  const [searchMatchCursor, setSearchMatchCursor] = useState(0);
  const [searchMatchesCount, setSearchMatchesCount] = useState(0);

  // Viewport & Page Navigation State
  const [numPages, setNumPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomScale, setZoomScale] = useState(1.25);
  const [renderedScale, setRenderedScale] = useState(1.25);
  const [pageRotation, setPageRotation] = useState(0);
  const [thumbnailUrls, setThumbnailUrls] = useState<string[]>([]);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Processing & Export State
  const [isProcessing, setIsProcessing] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfRendering, setPdfRendering] = useState(false);
  const [pdfRenderSuccess, setPdfRenderSuccess] = useState(false);

  // Form Marks & Clickable Link Tool State
  const [selectedFormMark, setSelectedFormMark] = useState<'check' | 'cross' | 'dot' | 'date'>('check');
  const [formMarkColor, setFormMarkColor] = useState('#0f172a');
  const [linkLabel, setLinkLabel] = useState('Visit Website');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);

  // Drag-to-Draw Box State + Alignment Snap Guides
  const [dragCreateBox, setDragCreateBox] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [snapGuide, setSnapGuide] = useState<{ xCenter?: boolean; yCenter?: boolean }>({});

  // Dragging & Resizing Canvas Annotations
  const [draggingAnnId, setDraggingAnnId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [resizingAnnId, setResizingAnnId] = useState<string | null>(null);
  const [resizeOrigin, setResizeOrigin] = useState<{
    clientX: number;
    clientY: number;
    startW: number;
    startH: number;
  } | null>(null);

  // Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);

  // Cleanup PDF document on unmount
  useEffect(() => {
    return () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
      if (pdfDocRef.current) {
        try {
          pdfDocRef.current.destroy();
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }
    };
  }, []);

  // Push to history snapshot
  const pushHistory = useCallback((newAnns: PDFAnnotation[], newTexts: Record<number, EditablePdfText[]>) => {
    setHistory((prev) => {
      const updated = prev.slice(0, historyIdx + 1);
      return [...updated, { annotations: newAnns, extractedTexts: newTexts }];
    });
    setHistoryIdx((prev) => prev + 1);
  }, [historyIdx]);

  // Handle Undo
  const handleUndo = () => {
    if (historyIdx > 0) {
      const targetIdx = historyIdx - 1;
      const targetState = history[targetIdx];
      setAnnotations(targetState.annotations);
      setExtractedPageTexts(targetState.extractedTexts);
      setHistoryIdx(targetIdx);
    }
  };

  // Handle Redo
  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      const targetIdx = historyIdx + 1;
      const targetState = history[targetIdx];
      setAnnotations(targetState.annotations);
      setExtractedPageTexts(targetState.extractedTexts);
      setHistoryIdx(targetIdx);
    }
  };

  // Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+F, Ctrl+D, Arrow Nudging, Delete)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName;
      const inInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key === 'Z'))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearchModal(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedAnnId && !inInput) {
        e.preventDefault();
        const src = annotations.find((a) => a.id === selectedAnnId);
        if (src) {
          const clone: PDFAnnotation = {
            ...src,
            id: `dup_${Date.now()}`,
            x: Math.min(92, src.x + 2.5),
            y: Math.min(92, src.y + 2.5),
          };
          const updated = [...annotations, clone];
          setAnnotations(updated);
          setSelectedAnnId(clone.id);
          pushHistory(updated, extractedPageTexts);
        }
      } else if (
        selectedAnnId &&
        !editingTextId &&
        !editingAnnId &&
        !inInput &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 1.5 : 0.4;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        setAnnotations((prev) =>
          prev.map((a) =>
            a.id === selectedAnnId
              ? {
                  ...a,
                  x: Math.max(0, Math.min(96, Number((a.x + dx).toFixed(2)))),
                  y: Math.max(0, Math.min(96, Number((a.y + dy).toFixed(2)))),
                }
              : a
          )
        );
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
        if (selectedAnnId && !editingTextId && !editingAnnId) {
          e.preventDefault();
          deleteAnnotation(selectedAnnId);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyIdx, history, selectedAnnId, editingTextId, editingAnnId, annotations, extractedPageTexts]);

  // File Upload Handler
  const handleFileUpload = async (uploadedFile: File) => {
    setErrorMsg(null);
    if (!uploadedFile.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please upload a valid PDF document (.pdf).');
      return;
    }

    setIsProcessing(true);

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      renderTaskRef.current = null;
    }

    if (pdfDocRef.current) {
      try {
        pdfDocRef.current.destroy();
      } catch {
        // ignore
      }
      pdfDocRef.current = null;
    }

    try {
      const dataUrl = await readFileAsDataURL(uploadedFile);

      // Load Document with PDF.js before entering workspace
      const loadingTask = pdfjsLib.getDocument({ url: dataUrl });
      const pdf = await loadingTask.promise;
      pdfDocRef.current = pdf;

      setFile(uploadedFile);
      setFileDataUrl(dataUrl);
      setNumPages(pdf.numPages);
      setCurrentPage(1);
      setAnnotations([]);
      setExtractedPageTexts({});
      setAcroFormFields({});
      setFormValues({});
      setHistory([]);
      setHistoryIdx(-1);
      setIsProcessing(false);

      // Generate page thumbnails in background
      generateThumbnails(pdf);
    } catch (err: any) {
      console.error('Error loading PDF:', err);
      setFile(null);
      setFileDataUrl(null);
      setErrorMsg('Could not render this PDF file. Please ensure it is valid and not password-protected (use Unlock PDF first if locked).');
      setIsProcessing(false);
    }
  };

  // Auto load file if passed as initialFile prop
  useEffect(() => {
    if (initialFile) {
      handleFileUpload(initialFile);
    }
  }, [initialFile]);

  // Generate real page thumbnails
  const generateThumbnails = async (pdfDoc: any) => {
    const thumbs: string[] = [];
    for (let i = 1; i <= Math.min(pdfDoc.numPages, 20); i++) {
      let page: any = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 0.25 });
        canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport }).promise;
          thumbs.push(canvas.toDataURL());
        } else {
          thumbs.push('');
        }
      } catch {
        thumbs.push('');
      } finally {
        if (page && typeof page.cleanup === 'function') {
          try {
            page.cleanup();
          } catch {
            // ignore
          }
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    }
    setThumbnailUrls(thumbs);
  };

  // Render Active PDF Page on Canvas & Extract In-Place Text Items
  const renderPage = useCallback(async (pageNo: number) => {
    if (!fileDataUrl) return;
    setPdfRendering(true);

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      renderTaskRef.current = null;
    }

    let page: any = null;
    try {
      if (!pdfDocRef.current) {
        const loadingTask = pdfjsLib.getDocument({ url: fileDataUrl });
        pdfDocRef.current = await loadingTask.promise;
      }
      const pdf = pdfDocRef.current;
      page = await pdf.getPage(pageNo);

      const canvas = pdfCanvasRef.current;
      if (!canvas) return;

      const baseViewport = page.getViewport({ scale: 1.0, rotation: pageRotation });
      const containerWidth = containerRef.current ? containerRef.current.clientWidth - 64 : 800;
      
      const calculatedScale = Math.min(
        (containerWidth / baseViewport.width) * zoomScale,
        3.0
      );
      const actualScale = Math.max(0.6, calculatedScale);
      setRenderedScale(actualScale);

      const viewport = page.getViewport({ scale: actualScale, rotation: pageRotation });
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = viewport.width * dpr;
      canvas.height = viewport.height * dpr;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      ctx.save();
      ctx.scale(dpr, dpr);

      const renderContext = {
        canvasContext: ctx,
        viewport: viewport,
      };

      const renderTask = page.render(renderContext as any);
      renderTaskRef.current = renderTask;
      await renderTask.promise;
      renderTaskRef.current = null;

      ctx.restore();

      // Extract In-Place Text Items for Word & Line Editing
      setExtractedPageTexts((prev) => {
        if (prev[pageNo] && prev[pageNo].length > 0) {
          return prev; // already extracted and perhaps user edited
        }

        // Fetch text items asynchronously
        page.getTextContent().then((textContent: any) => {
          const rawItems = (textContent.items as any[]).filter(
            (it: any) => it.str && it.str.trim().length > 0
          );

          // Group nearby text fragments on the same baseline into sentences/phrases
          const lineGroups: {
            str: string;
            tx: number;
            ty: number;
            width: number;
            height: number;
            fontName: string;
            fontSize: number;
          }[] = [];

          rawItems.sort((a, b) => {
            const yDiff = b.transform[5] - a.transform[5];
            if (Math.abs(yDiff) > 3.5) return yDiff;
            return a.transform[4] - b.transform[4];
          });

          for (const it of rawItems) {
            const tx = it.transform[4];
            const ty = it.transform[5];
            const fHeight = Math.hypot(it.transform[2], it.transform[3]) || Math.hypot(it.transform[0], it.transform[1]) || it.height || 13;
            const itemW = it.width || (it.str.length * fHeight * 0.55);
            const itemH = it.height || fHeight;

            const last = lineGroups[lineGroups.length - 1];
            if (
              last &&
              Math.abs(last.ty - ty) < 4 &&
              (tx - (last.tx + last.width)) >= -2 &&
              (tx - (last.tx + last.width)) < 18
            ) {
              const addSpace = (tx - (last.tx + last.width)) > 1.5 ? ' ' : '';
              last.str += addSpace + it.str;
              last.width = (tx + itemW) - last.tx;
              last.height = Math.max(last.height, itemH);
              last.fontSize = Math.max(last.fontSize, fHeight);
            } else {
              lineGroups.push({
                str: it.str,
                tx,
                ty,
                width: itemW,
                height: itemH,
                fontName: it.fontName || '',
                fontSize: fHeight || 13,
              });
            }
          }

          const extractedItems: EditablePdfText[] = lineGroups.map((lg, idx) => {
            const xPct = (lg.tx / baseViewport.width) * 100;
            const yPct = ((baseViewport.height - lg.ty - lg.height) / baseViewport.height) * 100;
            const widthPct = Math.min((lg.width / baseViewport.width) * 100, 100 - xPct);
            const heightPct = Math.max(((lg.height * 1.15) / baseViewport.height) * 100, 1.4);

            // Read font details from textContent styles map or fontName
            const fontStyleObj = textContent.styles ? (textContent.styles as any)[lg.fontName] : null;
            const styleFamily = (fontStyleObj?.fontFamily || '').toLowerCase();
            const rawFont = (lg.fontName || '').toLowerCase();
            const combinedFont = `${rawFont} ${styleFamily}`;

            const isSerif =
              styleFamily.includes('serif') ||
              combinedFont.includes('times') ||
              combinedFont.includes('roman') ||
              combinedFont.includes('serif') ||
              combinedFont.includes('georgia') ||
              combinedFont.includes('garamond') ||
              combinedFont.includes('cambria') ||
              combinedFont.includes('palatino') ||
              combinedFont.includes('baskerville') ||
              combinedFont.includes('century') ||
              combinedFont.includes('bookman') ||
              combinedFont.includes('bookantiqua') ||
              combinedFont.includes('didot') ||
              combinedFont.includes('bodoni') ||
              combinedFont.includes('minion') ||
              combinedFont.includes('charter') ||
              combinedFont.includes('liberationserif') ||
              combinedFont.includes('nimbusrom') ||
              combinedFont.includes('nimbusroman') ||
              combinedFont.includes('dejavuserif') ||
              combinedFont.includes('pt serif') ||
              combinedFont.includes('lora') ||
              combinedFont.includes('merriweather') ||
              combinedFont.includes('stsong') ||
              combinedFont.includes('mincho') ||
              combinedFont.includes('batang') ||
              combinedFont.includes('tnr');

            const isMono =
              styleFamily.includes('mono') ||
              combinedFont.includes('courier') ||
              combinedFont.includes('mono') ||
              combinedFont.includes('code') ||
              combinedFont.includes('consolas') ||
              combinedFont.includes('menlo') ||
              combinedFont.includes('typewriter') ||
              combinedFont.includes('sourcecodepro') ||
              combinedFont.includes('firacode') ||
              combinedFont.includes('cascadia') ||
              combinedFont.includes('liberationmono') ||
              combinedFont.includes('dejavusansmono');

            const isBold =
              combinedFont.includes('bold') ||
              combinedFont.includes('black') ||
              combinedFont.includes('heavy') ||
              combinedFont.includes('semibold') ||
              combinedFont.includes('demi') ||
              combinedFont.includes('-b') ||
              combinedFont.endsWith('b') ||
              combinedFont.includes('700') ||
              combinedFont.includes('800') ||
              combinedFont.includes('900');

            const isItalic =
              combinedFont.includes('italic') ||
              combinedFont.includes('oblique') ||
              combinedFont.includes('slanted') ||
              combinedFont.includes('-i') ||
              combinedFont.endsWith('i');

            let cssFontFamily = 'Helvetica, Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            let pdfFontType = 'sans-serif';

            if (isSerif) {
              cssFontFamily = '"Times New Roman", Times, "Liberation Serif", Georgia, "DejaVu Serif", serif';
              pdfFontType = 'serif';
            } else if (isMono) {
              cssFontFamily = '"Courier New", Courier, Menlo, Consolas, "Liberation Mono", monospace';
              pdfFontType = 'monospace';
            } else if (fontStyleObj?.fontFamily && fontStyleObj.fontFamily !== 'sans-serif') {
              cssFontFamily = `"${fontStyleObj.fontFamily}", Helvetica, Arial, sans-serif`;
            }

            return {
              id: `text_p${pageNo}_${idx}_${Date.now()}`,
              pageNumber: pageNo,
              originalText: lg.str,
              currentText: lg.str,
              x: Math.max(0, xPct),
              y: Math.max(0, yPct),
              width: Math.max(1, widthPct),
              height: Math.max(1, heightPct),
              fontSize: Math.round(lg.fontSize * 10) / 10,
              fontFamily: cssFontFamily,
              fontName: lg.fontName,
              pdfFontType,
              isBold,
              isItalic,
              color: '#0f172a',
              isModified: false,
            };
          });

          setExtractedPageTexts((currentMap) => {
            const updated = { ...currentMap, [pageNo]: extractedItems };
            if (history.length === 0) {
              pushHistory(annotations, updated);
            }
            return updated;
          });
        });

        return prev;
      });

      // Extract interactive AcroForm Widget annotations on this page
      setAcroFormFields((prev) => {
        if (prev[pageNo]) return prev;
        page.getAnnotations({ intent: 'display' }).then((annots: any[]) => {
          const widgets: AcroFormFieldItem[] = [];
          for (let i = 0; i < annots.length; i++) {
            const a = annots[i];
            if (a.subtype !== 'Widget' || !a.fieldName || !a.rect) continue;
            const vr = baseViewport.convertToViewportRectangle(a.rect);
            const minX = Math.min(vr[0], vr[2]);
            const maxX = Math.max(vr[0], vr[2]);
            const minY = Math.min(vr[1], vr[3]);
            const maxY = Math.max(vr[1], vr[3]);
            const xPct = Math.max(0, (minX / baseViewport.width) * 100);
            const yPct = Math.max(0, (minY / baseViewport.height) * 100);
            const wPct = Math.max(1.5, ((maxX - minX) / baseViewport.width) * 100);
            const hPct = Math.max(1.5, ((maxY - minY) / baseViewport.height) * 100);

            let fieldType: 'text' | 'checkbox' | 'dropdown' = 'text';
            if (a.fieldType === 'Btn') fieldType = 'checkbox';
            else if (a.fieldType === 'Ch') fieldType = 'dropdown';

            const initialVal: string | boolean =
              fieldType === 'checkbox'
                ? Boolean(a.fieldValue && a.fieldValue !== 'Off')
                : Array.isArray(a.fieldValue)
                ? String(a.fieldValue[0] || '')
                : String(a.fieldValue || '');

            const opts = Array.isArray(a.options)
              ? a.options.map((o: any) => String(o?.displayValue ?? o?.exportValue ?? o ?? ''))
              : undefined;

            widgets.push({
              id: `acro_${pageNo}_${i}_${a.fieldName}`,
              pageNumber: pageNo,
              fieldName: a.fieldName,
              fieldType,
              x: xPct,
              y: yPct,
              width: wPct,
              height: hPct,
              value: initialVal,
              options: opts,
              multiLine: Boolean(a.multiLine),
            });
          }
          if (widgets.length > 0) {
            setAcroFormFields((curr) => ({ ...curr, [pageNo]: widgets }));
            setFormValues((curr) => {
              const next = { ...curr };
              for (const w of widgets) {
                if (next[w.fieldName] === undefined) next[w.fieldName] = w.value;
              }
              return next;
            });
          }
        }).catch(() => {});
        return prev;
      });

      setPdfRendering(false);
      setPdfRenderSuccess(true);
    } catch (err: any) {
      if (err?.name === 'RenderingCancelledException') {
        // Expected when user zooms or switches pages quickly
        return;
      }
      console.error('Error rendering page:', err);
      setPdfRendering(false);
    } finally {
      if (page && typeof page.cleanup === 'function') {
        try {
          page.cleanup();
        } catch {
          // ignore
        }
      }
    }
  }, [fileDataUrl, zoomScale, pageRotation, annotations, history.length, pushHistory]);

  useEffect(() => {
    if (fileDataUrl) {
      renderPage(currentPage);
    }
  }, [fileDataUrl, currentPage, zoomScale, pageRotation, renderPage]);

  // Update In-Place Edited Text Item
  const handleUpdateTextItem = (id: string, newText: string) => {
    setExtractedPageTexts((prev) => {
      const pageList = prev[currentPage] || [];
      const updatedList = pageList.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            currentText: newText,
            isModified: newText !== item.originalText,
          };
        }
        return item;
      });
      const newMap = { ...prev, [currentPage]: updatedList };
      pushHistory(annotations, newMap);
      return newMap;
    });
  };

  // Change formatting of an In-Place Text Item
  const handleFormatTextItem = (id: string, updates: Partial<EditablePdfText>) => {
    setExtractedPageTexts((prev) => {
      const pageList = prev[currentPage] || [];
      const updatedList = pageList.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            ...updates,
            isModified: true,
          };
        }
        return item;
      });
      const newMap = { ...prev, [currentPage]: updatedList };
      pushHistory(annotations, newMap);
      return newMap;
    });
  };

  // Delete an In-Place Text Item (erases original text with clean whiteout)
  const handleDeleteTextItem = (id: string) => {
    setExtractedPageTexts((prev) => {
      const pageList = prev[currentPage] || [];
      const updatedList = pageList.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            currentText: '',
            isDeleted: true,
            isModified: true,
          };
        }
        return item;
      });
      const newMap = { ...prev, [currentPage]: updatedList };
      pushHistory(annotations, newMap);
      return newMap;
    });
    setEditingTextId(null);
  };

  // Find & Replace Search Logic (regex-escaped + case sensitivity + match navigation)
  const searchMatchPages = React.useMemo(() => {
    if (!searchQuery.trim()) return [] as { page: number; id: string }[];
    const q = searchMatchCase ? searchQuery : searchQuery.toLowerCase();
    const hits: { page: number; id: string }[] = [];
    Object.keys(extractedPageTexts)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((pNum) => {
        (extractedPageTexts[pNum] || []).forEach((it) => {
          if (it.isDeleted) return;
          const hay = searchMatchCase ? it.currentText : it.currentText.toLowerCase();
          if (hay.includes(q)) hits.push({ page: pNum, id: it.id });
        });
      });
    return hits;
  }, [searchQuery, searchMatchCase, extractedPageTexts]);

  useEffect(() => {
    setSearchMatchesCount(searchMatchPages.length);
    setSearchMatchCursor(0);
  }, [searchMatchPages.length]);

  const jumpToSearchMatch = (dir: 1 | -1) => {
    if (searchMatchPages.length === 0) return;
    const nextIdx = (searchMatchCursor + dir + searchMatchPages.length) % searchMatchPages.length;
    setSearchMatchCursor(nextIdx);
    const hit = searchMatchPages[nextIdx];
    setCurrentPage(hit.page);
    setEditingTextId(hit.id);
  };

  const handleReplaceAll = () => {
    if (!searchQuery.trim()) return;
    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, searchMatchCase ? 'g' : 'gi');
    setExtractedPageTexts((prev) => {
      const newMap: Record<number, EditablePdfText[]> = {};
      Object.keys(prev).forEach((pStr) => {
        const pNum = Number(pStr);
        newMap[pNum] = prev[pNum].map((item) => {
          const hay = searchMatchCase ? item.currentText : item.currentText.toLowerCase();
          const needle = searchMatchCase ? searchQuery : searchQuery.toLowerCase();
          if (hay.includes(needle)) {
            const replaced = item.currentText.replace(regex, replaceQuery);
            return {
              ...item,
              currentText: replaced,
              isModified: true,
            };
          }
          return item;
        });
      });
      pushHistory(annotations, newMap);
      return newMap;
    });
    setShowSearchModal(false);
  };

  // Canvas Coordinate Helper
  const getCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = drawCanvasRef.current || pdfCanvasRef.current;
    if (!canvas) return { xPct: 0, yPct: 0 };
    const rect = canvas.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { xPct, yPct };
  };

  // Canvas Click Handler (For Adding New Text, Shapes, Whiteout, Form Marks, Links)
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (editingAnnId) {
      setEditingAnnId(null);
      return;
    }
    if (!pdfCanvasRef.current || draggingAnnId || resizingAnnId || editingTextId || isDrawing || isDragBoxTool) return;

    const { xPct, yPct } = getCanvasCoords(e.clientX, e.clientY);

    if (activeTool === 'add_text') {
      const newAnn: PDFAnnotation = {
        id: `text_${Date.now()}`,
        pageNumber: currentPage,
        type: 'text',
        content: 'New Text',
        x: Math.max(1, Math.min(95, xPct)),
        y: Math.max(1, Math.min(95, yPct)),
        fontSize,
        fontFamily,
        color: textColor,
        isBold,
        isItalic,
        hasWhiteoutBg: false,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      setEditingAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
      setActiveTool('select');
    } else if (activeTool === 'form_marks') {
      const symbolMap = {
        check: '✓',
        cross: '✗',
        dot: '●',
        date: new Date().toLocaleDateString(),
      };
      const newAnn: PDFAnnotation = {
        id: `mark_${Date.now()}`,
        pageNumber: currentPage,
        type: 'text',
        content: symbolMap[selectedFormMark],
        x: Math.max(1, Math.min(95, xPct)),
        y: Math.max(1, Math.min(95, yPct)),
        fontSize: selectedFormMark === 'date' ? 12 : 18,
        fontFamily: 'Helvetica',
        color: formMarkColor,
        isBold: selectedFormMark !== 'date',
        hasWhiteoutBg: false,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
    } else if (activeTool === 'link') {
      const cleanUrl = linkUrl.trim();
      const normalizedUrl = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl || 'example.com'}`;
      const newAnn: PDFAnnotation = {
        id: `link_${Date.now()}`,
        pageNumber: currentPage,
        type: 'link',
        content: linkLabel.trim() || normalizedUrl,
        linkUrl: normalizedUrl,
        x: Math.max(1, Math.min(90, xPct)),
        y: Math.max(1, Math.min(94, yPct)),
        fontSize: 13,
        fontFamily: 'Helvetica',
        color: '#2563eb',
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
      setActiveTool('select');
    } else if (activeTool === 'annotate') {
      const newAnn: PDFAnnotation = {
        id: `note_${Date.now()}`,
        pageNumber: currentPage,
        type: 'text',
        content: 'Note: Double-click to edit...',
        x: Math.max(1, Math.min(80, xPct)),
        y: Math.max(1, Math.min(85, yPct)),
        fontSize: 12,
        fontFamily: 'Helvetica',
        color: '#854d0e',
        hasWhiteoutBg: true,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      setEditingAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
      setActiveTool('select');
    }
  };

  // Freehand Pencil & Highlighter Drawing Handlers (Mouse & Touch)
  const handlePointerDown = (clientX: number, clientY: number) => {
    if (activeTool !== 'pencil' && activeTool !== 'highlight') return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;

    const { xPct, yPct } = getCanvasCoords(clientX, clientY);
    setIsDrawing(true);
    setCurrentDrawPoints([{ x: xPct, y: yPct }]);
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!isDrawing || (activeTool !== 'pencil' && activeTool !== 'highlight')) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;

    const { xPct, yPct } = getCanvasCoords(clientX, clientY);
    const nextPoints = [...currentDrawPoints, { x: xPct, y: yPct }];
    setCurrentDrawPoints(nextPoints);

    // Live preview stroke on temporary canvas
    const ctx = canvas.getContext('2d');
    if (ctx && nextPoints.length > 1) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      ctx.strokeStyle = activeTool === 'highlight' ? highlightColor : drawColor;
      ctx.lineWidth = activeTool === 'highlight' ? strokeWidth * 4 : strokeWidth * 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = activeTool === 'highlight' ? highlightOpacity : 1.0;

      const p0 = nextPoints[0];
      ctx.moveTo((p0.x / 100) * canvas.width, (p0.y / 100) * canvas.height);

      for (let i = 1; i < nextPoints.length; i++) {
        const pt = nextPoints[i];
        ctx.lineTo((pt.x / 100) * canvas.width, (pt.y / 100) * canvas.height);
      }
      ctx.stroke();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    if (currentDrawPoints.length > 1) {
      const newAnn: PDFAnnotation = {
        id: `draw_${Date.now()}`,
        pageNumber: currentPage,
        type: 'draw',
        x: 0,
        y: 0,
        points: currentDrawPoints,
        color: activeTool === 'highlight' ? highlightColor : drawColor,
        strokeWidth: activeTool === 'highlight' ? strokeWidth * 4 : strokeWidth * 1.5,
        opacity: activeTool === 'highlight' ? highlightOpacity : 1.0,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      pushHistory(updated, extractedPageTexts);
    }

    setCurrentDrawPoints([]);
    const canvas = drawCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Stage Drag-to-Draw Box Creation (Shape, Redact, Whiteout, Box Highlight)
  const isDragBoxTool =
    activeTool === 'shape' ||
    activeTool === 'redact' ||
    activeTool === 'eraser' ||
    (activeTool === 'highlight' && highlightMode === 'box');

  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragBoxTool || editingAnnId || editingTextId) return;
    if (e.target !== e.currentTarget && activeTool === 'eraser') return;
    const { xPct, yPct } = getCanvasCoords(e.clientX, e.clientY);
    setDragCreateBox({ startX: xPct, startY: yPct, currX: xPct, currY: yPct });
  };

  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (!dragCreateBox) return;
    const { xPct, yPct } = getCanvasCoords(e.clientX, e.clientY);
    setDragCreateBox((prev) => (prev ? { ...prev, currX: xPct, currY: yPct } : null));
  };

  const handleStageMouseUp = () => {
    if (!dragCreateBox) return;
    const box = dragCreateBox;
    setDragCreateBox(null);

    const wRaw = Math.abs(box.currX - box.startX);
    const hRaw = Math.abs(box.currY - box.startY);
    const draggedEnough = wRaw > 1.5 || hRaw > 1.5;

    const x = draggedEnough ? Math.min(box.startX, box.currX) : Math.max(0, box.startX - 9);
    const y = draggedEnough ? Math.min(box.startY, box.currY) : Math.max(0, box.startY - 3);

    if (activeTool === 'redact') {
      const w = draggedEnough ? Math.max(3, wRaw) : 22;
      const h = draggedEnough ? Math.max(2, hRaw) : 4.5;
      const newAnn: PDFAnnotation = {
        id: `redact_${Date.now()}`,
        pageNumber: currentPage,
        type: 'redact',
        x: Math.min(100 - w, x),
        y: Math.min(100 - h, y),
        width: w,
        height: h,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
    } else if (activeTool === 'highlight' && highlightMode === 'box') {
      const w = draggedEnough ? Math.max(3, wRaw) : 24;
      const h = draggedEnough ? Math.max(1.5, hRaw) : 3.5;
      const newAnn: PDFAnnotation = {
        id: `hlbox_${Date.now()}`,
        pageNumber: currentPage,
        type: 'highlight',
        x: Math.min(100 - w, x),
        y: Math.min(100 - h, y),
        width: w,
        height: h,
        color: highlightColor,
        opacity: highlightOpacity,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
    } else if (activeTool === 'eraser') {
      const dimMap = {
        small: { w: 10, h: 3 },
        medium: { w: 18, h: 4.5 },
        large: { w: 30, h: 8 },
        block: { w: 40, h: 18 },
      };
      const def = dimMap[eraserSize] || dimMap.medium;
      const w = draggedEnough ? Math.max(2, wRaw) : def.w;
      const h = draggedEnough ? Math.max(1.5, hRaw) : def.h;
      const newAnn: PDFAnnotation = {
        id: `whiteout_${Date.now()}`,
        pageNumber: currentPage,
        type: 'whiteout',
        x: Math.max(0, Math.min(100 - w, draggedEnough ? x : box.startX - w / 2)),
        y: Math.max(0, Math.min(100 - h, draggedEnough ? y : box.startY - h / 2)),
        width: w,
        height: h,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
    } else if (activeTool === 'shape') {
      const defW = selectedShape === 'circle' ? 16 : selectedShape === 'line' || selectedShape === 'arrow' ? 25 : 20;
      const defH = selectedShape === 'circle' ? 16 : selectedShape === 'line' || selectedShape === 'arrow' ? 8 : 12;
      const w = draggedEnough ? Math.max(3, wRaw) : defW;
      const h = draggedEnough ? Math.max(2, hRaw) : defH;
      const newAnn: PDFAnnotation = {
        id: `shape_${Date.now()}`,
        pageNumber: currentPage,
        type: 'shape',
        shapeType: selectedShape,
        x: Math.max(0, Math.min(100 - w, draggedEnough ? x : box.startX - w / 2)),
        y: Math.max(0, Math.min(100 - h, draggedEnough ? y : box.startY - h / 2)),
        width: w,
        height: h,
        color: shapeStrokeColor,
        fillColor: shapeFillColor === 'transparent' ? '' : shapeFillColor,
        strokeWidth: shapeStrokeWidth,
      };
      const updated = [...annotations, newAnn];
      setAnnotations(updated);
      setSelectedAnnId(newAnn.id);
      pushHistory(updated, extractedPageTexts);
      setActiveTool('select');
    }
  };

  // Global pointer release listener so drawing stroke never gets stuck
  useEffect(() => {
    const onWindowPointerUp = () => {
      if (isDrawing) {
        handlePointerUp();
      }
      if (dragCreateBox) {
        handleStageMouseUp();
      }
      if (draggingAnnId) {
        setDraggingAnnId(null);
        setSnapGuide({});
        pushHistory(annotations, extractedPageTexts);
      }
      if (resizingAnnId) {
        setResizingAnnId(null);
        setResizeOrigin(null);
        pushHistory(annotations, extractedPageTexts);
      }
    };

    window.addEventListener('mouseup', onWindowPointerUp);
    window.addEventListener('touchend', onWindowPointerUp);
    return () => {
      window.removeEventListener('mouseup', onWindowPointerUp);
      window.removeEventListener('touchend', onWindowPointerUp);
    };
  }, [isDrawing, dragCreateBox, currentDrawPoints, draggingAnnId, resizingAnnId, annotations, extractedPageTexts, activeTool, currentPage, highlightColor, drawColor, strokeWidth, highlightOpacity]);

  // Annotation dragging & resizing (with center-alignment snap guides)
  const handleStartDrag = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (editingAnnId === id) return;
    if (activeTool === 'eraser') {
      deleteAnnotation(id);
      return;
    }
    setSelectedAnnId(id);
    setDraggingAnnId(id);

    if (!pdfCanvasRef.current) return;
    const rect = pdfCanvasRef.current.getBoundingClientRect();
    const ann = annotations.find((a) => a.id === id);
    if (!ann) return;

    const annPxX = (ann.x / 100) * rect.width;
    const annPxY = (ann.y / 100) * rect.height;

    setDragOffset({
      x: e.clientX - rect.left - annPxX,
      y: e.clientY - rect.top - annPxY,
    });
  };

  const handleStartResize = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ann = annotations.find((a) => a.id === id);
    if (!ann) return;
    setResizingAnnId(id);
    setResizeOrigin({
      clientX: e.clientX,
      clientY: e.clientY,
      startW: ann.width || 18,
      startH: ann.height || 10,
    });
  };

  const handleDragOver = (e: React.MouseEvent) => {
    if (dragCreateBox) {
      handleStageMouseMove(e);
    }

    if (resizingAnnId && resizeOrigin && pdfCanvasRef.current) {
      const rect = pdfCanvasRef.current.getBoundingClientRect();
      const dxPct = ((e.clientX - resizeOrigin.clientX) / Math.max(rect.width, 1)) * 100;
      const dyPct = ((e.clientY - resizeOrigin.clientY) / Math.max(rect.height, 1)) * 100;
      const nextW = Math.max(3, Math.min(95, Number((resizeOrigin.startW + dxPct).toFixed(2))));
      const nextH = Math.max(2, Math.min(95, Number((resizeOrigin.startH + dyPct).toFixed(2))));
      setAnnotations((prev) =>
        prev.map((ann) => (ann.id === resizingAnnId ? { ...ann, width: nextW, height: nextH } : ann))
      );
      return;
    }

    if (!draggingAnnId || !pdfCanvasRef.current) return;
    const rect = pdfCanvasRef.current.getBoundingClientRect();

    const currX = e.clientX - rect.left - dragOffset.x;
    const currY = e.clientY - rect.top - dragOffset.y;

    let xPct = Math.max(0, Math.min(95, (currX / rect.width) * 100));
    let yPct = Math.max(0, Math.min(95, (currY / rect.height) * 100));

    // Snap horizontally/vertically to page center (50%)
    const activeAnn = annotations.find((a) => a.id === draggingAnnId);
    const annW = activeAnn?.width || 14;
    const annH = activeAnn?.height || 6;
    let xSnapped = false;
    let ySnapped = false;

    if (Math.abs(xPct + annW / 2 - 50) < 1.1) {
      xPct = Number((50 - annW / 2).toFixed(2));
      xSnapped = true;
    }
    if (Math.abs(yPct + annH / 2 - 50) < 1.1) {
      yPct = Number((50 - annH / 2).toFixed(2));
      ySnapped = true;
    }
    setSnapGuide({ xCenter: xSnapped, yCenter: ySnapped });

    setAnnotations((prev) =>
      prev.map((ann) => (ann.id === draggingAnnId ? { ...ann, x: xPct, y: yPct } : ann))
    );
  };

  const handleEndDrag = () => {
    if (resizingAnnId) {
      setResizingAnnId(null);
      setResizeOrigin(null);
      pushHistory(annotations, extractedPageTexts);
    }
    if (draggingAnnId) {
      setDraggingAnnId(null);
      setSnapGuide({});
      pushHistory(annotations, extractedPageTexts);
    }
  };

  const handleUpdateAnnotation = (id: string, updates: Partial<PDFAnnotation>) => {
    setAnnotations((prev) => prev.map((ann) => (ann.id === id ? { ...ann, ...updates } : ann)));
  };

  const duplicateAnnotation = (id: string) => {
    const src = annotations.find((a) => a.id === id);
    if (!src) return;
    const clone: PDFAnnotation = {
      ...src,
      id: `dup_${Date.now()}`,
      x: Math.min(92, src.x + 2.5),
      y: Math.min(92, src.y + 2.5),
    };
    const updated = [...annotations, clone];
    setAnnotations(updated);
    setSelectedAnnId(clone.id);
    pushHistory(updated, extractedPageTexts);
  };

  const applyAnnotationToAllPages = (id: string) => {
    const src = annotations.find((a) => a.id === id);
    if (!src || numPages <= 1) return;
    const clones: PDFAnnotation[] = [];
    for (let pg = 1; pg <= numPages; pg++) {
      if (pg === src.pageNumber) continue;
      clones.push({
        ...src,
        id: `allpg_${pg}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: pg,
      });
    }
    const updated = [...annotations, ...clones];
    setAnnotations(updated);
    pushHistory(updated, extractedPageTexts);
  };

  const reorderAnnotationZ = (id: string, dir: 'up' | 'down') => {
    const idx = annotations.findIndex((a) => a.id === id);
    if (idx === -1) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= annotations.length) return;
    const copy = [...annotations];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setAnnotations(copy);
    pushHistory(copy, extractedPageTexts);
  };

  // Delete Annotation
  const deleteAnnotation = (id: string) => {
    const updated = annotations.filter((a) => a.id !== id);
    setAnnotations(updated);
    if (selectedAnnId === id) setSelectedAnnId(null);
    if (editingAnnId === id) setEditingAnnId(null);
    pushHistory(updated, extractedPageTexts);
  };

  // Clear all annotations on active page
  const clearCurrentPageAnnotations = () => {
    const updated = annotations.filter((a) => a.pageNumber !== currentPage);
    setAnnotations(updated);
    setSelectedAnnId(null);
    setEditingAnnId(null);
    pushHistory(updated, extractedPageTexts);
  };

  // Direct Page Management (Rotate, Duplicate, Insert Blank, Reorder, Delete)
  const applyPageSequenceTransform = async (
    pagesInfo: { pageIndex: number; rotation: number }[],
    nextActivePage: number
  ) => {
    if (!file || isProcessing) return;
    setIsProcessing(true);
    try {
      const outBytes = await manipulatePDFPages(file, pagesInfo);
      const nextFile = new File([outBytes], file.name, { type: 'application/pdf' });
      await handleFileUpload(nextFile);
      setCurrentPage(Math.max(1, nextActivePage));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update PDF pages.');
      setIsProcessing(false);
    }
  };

  const handleRotateCurrentPage = (degDelta: number) => {
    const targetIdx = currentPage - 1;
    const pagesInfo = Array.from({ length: numPages }, (_, i) => ({
      pageIndex: i,
      rotation: i === targetIdx ? degDelta : 0,
    }));
    applyPageSequenceTransform(pagesInfo, currentPage);
  };

  const handleDuplicateCurrentPage = () => {
    const targetIdx = currentPage - 1;
    const pagesInfo: { pageIndex: number; rotation: number }[] = [];
    for (let i = 0; i < numPages; i++) {
      pagesInfo.push({ pageIndex: i, rotation: 0 });
      if (i === targetIdx) pagesInfo.push({ pageIndex: i, rotation: 0 });
    }
    applyPageSequenceTransform(pagesInfo, currentPage + 1);
  };

  const handleInsertBlankPage = () => {
    const targetIdx = currentPage - 1;
    const pagesInfo: { pageIndex: number; rotation: number }[] = [];
    for (let i = 0; i < numPages; i++) {
      pagesInfo.push({ pageIndex: i, rotation: 0 });
      if (i === targetIdx) pagesInfo.push({ pageIndex: -1, rotation: 0 });
    }
    applyPageSequenceTransform(pagesInfo, currentPage + 1);
  };

  const handleMoveCurrentPage = (dir: -1 | 1) => {
    const targetIdx = currentPage - 1;
    const swapIdx = targetIdx + dir;
    if (swapIdx < 0 || swapIdx >= numPages) return;
    const pagesInfo = Array.from({ length: numPages }, (_, i) => ({ pageIndex: i, rotation: 0 }));
    [pagesInfo[targetIdx], pagesInfo[swapIdx]] = [pagesInfo[swapIdx], pagesInfo[targetIdx]];
    applyPageSequenceTransform(pagesInfo, currentPage + dir);
  };

  const handleDeleteCurrentPage = () => {
    if (numPages <= 1) return;
    const targetIdx = currentPage - 1;
    const pagesInfo = Array.from({ length: numPages }, (_, i) => ({
      pageIndex: i,
      rotation: 0,
    })).filter((p) => p.pageIndex !== targetIdx);
    applyPageSequenceTransform(pagesInfo, Math.min(currentPage, numPages - 1));
  };

  // Save signature to localStorage for quick reuse
  const persistSignatureForReuse = (dataUrl: string) => {
    try {
      const next = [dataUrl, ...savedSignatures.filter((s) => s !== dataUrl)].slice(0, 6);
      setSavedSignatures(next);
      localStorage.setItem('pdfeditfy_saved_signatures', JSON.stringify(next));
    } catch {
      // ignore storage quota limits
    }
  };

  const insertSignatureDataUrl = (sigDataUrl: string) => {
    const newAnn: PDFAnnotation = {
      id: `sig_${Date.now()}`,
      pageNumber: currentPage,
      type: 'signature',
      content: sigDataUrl,
      x: 38,
      y: 58,
      width: 24,
      height: 10,
      opacity: 1,
    };
    const updated = [...annotations, newAnn];
    setAnnotations(updated);
    setSelectedAnnId(newAnn.id);
    pushHistory(updated, extractedPageTexts);
    setShowSigModal(false);
    setActiveTool('select');
  };

  // Signature Pad Generator
  const applySignature = () => {
    let sigDataUrl = '';

    if (sigType === 'draw') {
      const canvas = sigCanvasRef.current;
      if (!canvas) return;
      sigDataUrl = canvas.toDataURL('image/png');
    } else if (sigType === 'type') {
      const offscreen = document.createElement('canvas');
      offscreen.width = 440;
      offscreen.height = 130;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.fillStyle = sigInkColor;
        const fontSpec =
          sigFontStyle === 'cursive'
            ? 'italic 42px "Brush Script MT", "Caveat", "Dancing Script", cursive, Georgia'
            : sigFontStyle === 'serif'
            ? 'italic 36px Georgia, "Times New Roman", serif'
            : 'bold 30px Helvetica, Arial, sans-serif';
        ctx.font = fontSpec;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sigTypedName || 'Signature', 220, 65);
        sigDataUrl = offscreen.toDataURL('image/png');
      }
    } else if (sigType === 'upload') {
      sigDataUrl = sigUploadedUrl;
    } else if (sigType === 'stamp') {
      const offscreen = document.createElement('canvas');
      offscreen.width = 300;
      offscreen.height = 100;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, 280, 80);
        ctx.fillStyle = '#dc2626';
        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(selectedStamp, 150, 50);
        sigDataUrl = offscreen.toDataURL('image/png');
      }
    }

    if (sigDataUrl) {
      if (sigType !== 'stamp') persistSignatureForReuse(sigDataUrl);
      insertSignatureDataUrl(sigDataUrl);
    } else {
      setShowSigModal(false);
    }
  };

  // Image Upload Annotation
  const handleImageAnnotationUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    e.target.value = '';
    if (!imgFile) return;

    const dataUrl = await readFileAsDataURL(imgFile);
    const newAnn: PDFAnnotation = {
      id: `img_${Date.now()}`,
      pageNumber: currentPage,
      type: 'image',
      content: dataUrl,
      x: 35,
      y: 40,
      width: 30,
      height: 20,
      opacity: 1,
    };
    const updated = [...annotations, newAnn];
    setAnnotations(updated);
    setSelectedAnnId(newAnn.id);
    pushHistory(updated, extractedPageTexts);
    setActiveTool('select');
  };

  // Save / Export Final PDF
  const handleSaveAndDownload = async () => {
    if (!file) return;
    setIsProcessing(true);
    setExportMessage('Applying vector text modifications, forms, and annotations...');
    startProgress({
      title: 'Compiling Edited PDF Document',
      status: `Applying annotations & font modifications to "${file.name}"...`,
      stage: 'Vector Text Replacement'
    });

    try {
      // Flatten all edited texts across all pages into an array
      const allEditedTexts: EditablePdfText[] = [];
      Object.values(extractedPageTexts).forEach((list) => {
        list.forEach((it) => {
          if (it.isModified || it.isDeleted) {
            allEditedTexts.push(it);
          }
        });
      });

      updateProgress(40, `Applying ${annotations.length} annotations & ${allEditedTexts.length} text edits...`, 'PDF Canvas Processing');

      const finalBytes = await applyPDFAnnotations(file, annotations, allEditedTexts, formValues, {
        flattenForms: flattenOnSave,
      });

      updateProgress(90, 'Serializing updated PDF binary...', 'Generating Output');

      const cleanName = file.name.replace(/\.pdf$/i, '');
      const outBlob = new Blob([finalBytes], { type: 'application/pdf' });
      downloadBlob(outBlob, `${cleanName}_edited.pdf`);

      recordToolConversion('edit-pdf', file.size);
      completeProgress('Edited PDF exported successfully!');
      setIsProcessing(false);
      setExportMessage(null);
    } catch (err: any) {
      console.error('Error saving PDF:', err);
      setErrorMsg('Failed to generate output PDF: ' + (err?.message || 'Unknown error'));
      failProgress(err?.message || 'Failed to generate output PDF.');
      setIsProcessing(false);
      setExportMessage(null);
    }
  };

  const activePageAnnotations = annotations.filter((a) => a.pageNumber === currentPage);
  const activePageTexts = extractedPageTexts[currentPage] || [];
  const selectedAnnotation = annotations.find((a) => a.id === selectedAnnId);

  if (!file) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Header matching other tools */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Tools
          </button>
          <div className="text-right">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 justify-end">
              <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Edit PDF Document
            </h1>
            <p className="text-xs text-slate-500 max-w-lg ml-auto">
              Directly edit existing text, erase words, sign, annotate, and export with strict original font preservation.
            </p>
          </div>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-3 font-semibold">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-500"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Upload Hero Card */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
          }}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-3xl p-12 text-center bg-white dark:bg-slate-800/80 hover:border-indigo-500 transition-all shadow-sm group"
        >
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4 group-hover:scale-105 transition-transform shadow-xs">
            <Upload className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            Choose PDF Document to Edit
          </h3>
          <p className="text-xs text-slate-500 mb-6 max-w-md mx-auto">
            Click words or sentences directly on your PDF to edit, replace, or erase them in-place with exact font preservation.
          </p>

          <label className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 active:scale-95 transition-all cursor-pointer">
            <Upload className="w-4 h-4" /> Select PDF Document
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (picked) handleFileUpload(picked);
              }}
              className="hidden"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-8 pt-8 border-t border-slate-100 dark:border-slate-700 text-left">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold mb-1">
                <CheckCircle2 className="w-4 h-4" /> Font Preservation
              </div>
              <p className="text-[11px] text-slate-500">Maintains exact original font family, weight, and point size.</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold mb-1">
                <PenLine className="w-4 h-4" /> In-Place Text Edit
              </div>
              <p className="text-[11px] text-slate-500">Click and edit existing words or phrases directly on canvas.</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold mb-1">
                <PenTool className="w-4 h-4" /> Sign & Stamps
              </div>
              <p className="text-[11px] text-slate-500">Draw, type signature, or insert official stamps & dates.</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold mb-1">
                <Sparkles className="w-4 h-4" /> Zero Uploads
              </div>
              <p className="text-[11px] text-slate-500">Processed 100% locally in your browser for total privacy.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={workspaceRef}
      className={`flex flex-col bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-xl overflow-hidden select-none ${
        isFullScreen ? 'fixed inset-0 z-50 rounded-none' : 'h-[calc(100vh-100px)] min-h-[640px]'
      }`}
      onMouseMove={handleDragOver}
      onMouseUp={handleEndDrag}
    >
      {/* 1. TOP MAIN HEADER - EXACTLY MATCHING THE USER'S SCREENSHOT */}
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3 sm:px-5 shrink-0 z-30 shadow-xs">
        
        {/* Left: Brand & Zoom Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5 text-xs font-semibold"
            title="Back to Suite"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Tool Title */}
          <div className="flex items-center gap-2 mr-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-600/20">
              <FileText className="w-4 h-4" />
            </div>
            <div className="hidden sm:block">
              <span className="font-extrabold text-base tracking-tight text-slate-900">
                Edit <span className="text-blue-600">PDF</span>
              </span>
            </div>
          </div>

          {/* Zoom Controls: "— 125% +" */}
          {file && (
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg px-1 py-0.5 text-xs">
              <button
                onClick={() => setZoomScale((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors"
                title="Zoom Out"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <span className="px-2 font-bold text-slate-700 min-w-[50px] text-center text-xs">
                {Math.round(zoomScale * 100)}%
              </span>

              <button
                onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors"
                title="Zoom In"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Center: Main Professional Action Bar matching Screenshot */}
        {file && (
          <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto py-1">
            
            {/* Undo */}
            <button
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              className="flex flex-col items-center justify-center px-2 py-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all text-[11px] font-medium"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
              <span className="text-[10px] mt-0.5 hidden md:block">Undo</span>
            </button>

            {/* Redo */}
            <button
              onClick={handleRedo}
              disabled={historyIdx >= history.length - 1}
              className="flex flex-col items-center justify-center px-2 py-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all text-[11px] font-medium"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
              <span className="text-[10px] mt-0.5 hidden md:block">Redo</span>
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1" />

            {/* Select */}
            <button
              onClick={() => setActiveTool('select')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                activeTool === 'select'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Select & Move elements"
            >
              <MousePointer className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Select</span>
            </button>

            {/* Add Text */}
            <button
              onClick={() => setActiveTool('add_text')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                activeTool === 'add_text'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Add New Text box"
            >
              <Type className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Add Text</span>
            </button>

            {/* Edit Text - CRITICAL IN-PLACE WORD EDITING */}
            <button
              onClick={() => setActiveTool('edit_text')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'edit_text'
                  ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-600/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Edit Existing Words & Sentences in Document"
            >
              <PenLine className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Edit Text</span>
            </button>

            {/* Sign */}
            <button
              onClick={() => setShowSigModal(true)}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'sign'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Draw or Insert Signature"
            >
              <PenTool className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Sign</span>
            </button>

            {/* Pencil */}
            <button
              onClick={() => setActiveTool('pencil')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'pencil'
                  ? 'bg-blue-600 text-white font-bold shadow-sm shadow-blue-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Freehand Pencil Drawing (Draw lines, marks, or annotations)"
            >
              <Sparkles className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Pencil</span>
            </button>

            {/* Highlight */}
            <button
              onClick={() => setActiveTool('highlight')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'highlight'
                  ? 'bg-amber-500 text-white font-bold shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Highlight Marker (Freehand or Box)"
            >
              <Highlighter className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Highlight</span>
            </button>

            {/* Eraser */}
            <button
              onClick={() => setActiveTool('eraser')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'eraser'
                  ? 'bg-rose-600 text-white font-bold shadow-sm shadow-rose-600/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Erase (Click annotations/words to delete, or drag whiteout)"
            >
              <Eraser className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Eraser</span>
            </button>

            {/* Redact */}
            <button
              onClick={() => setActiveTool('redact')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'redact'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Blackout Redact (Drag to permanently obscure sensitive info)"
            >
              <EyeOff className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Redact</span>
            </button>

            {/* Shapes */}
            <button
              onClick={() => setActiveTool('shape')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'shape'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Insert Shapes (Click or Drag Rectangle, Circle, Arrow, Line)"
            >
              <Square className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Shapes</span>
            </button>

            {/* Forms / Quick Marks */}
            <button
              onClick={() => setActiveTool('form_marks')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'form_marks'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Fill Forms (Checkmark, Cross, Dot, Date Stamp)"
            >
              <CheckSquare className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Forms</span>
            </button>

            {/* Hyperlink */}
            <button
              onClick={() => setActiveTool('link')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'link'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Add Clickable PDF Hyperlink"
            >
              <Link2 className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Link</span>
            </button>

            {/* Annotate */}
            <button
              onClick={() => setActiveTool('annotate')}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTool === 'annotate'
                  ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Add Sticky Note / Comment"
            >
              <MessageSquare className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Annotate</span>
            </button>

            {/* Image */}
            <label className="flex flex-col items-center justify-center px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-all whitespace-nowrap shrink-0">
              <ImageIcon className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">Image</span>
              <input type="file" accept="image/*" onChange={handleImageAnnotationUpload} className="hidden" />
            </label>
          </div>
        )}

        {/* Right: Search, Flatten, Inspector & Done Button */}
        <div className="flex items-center gap-2 shrink-0">
          {file && (
            <>
              {/* Flatten PDF Toggle */}
              <label
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0 hover:bg-slate-100"
                title="Flatten fillable AcroForm fields into permanent static graphics on export"
              >
                <input
                  type="checkbox"
                  checked={flattenOnSave}
                  onChange={(e) => setFlattenOnSave(e.target.checked)}
                  className="accent-indigo-600 rounded"
                />
                <span>Flatten Forms</span>
              </label>

              {/* Inspector Toggle */}
              <button
                type="button"
                onClick={() => setInspectorOpen(!inspectorOpen)}
                className={`p-2 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  inspectorOpen
                    ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Toggle Properties & Layers Inspector"
              >
                <PanelRight className="w-4 h-4" />
                <span className="hidden xl:inline">Inspector</span>
              </button>

              {/* Search / Find & Replace */}
              <button
                onClick={() => setShowSearchModal(!showSearchModal)}
                className={`p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  showSearchModal ? 'bg-indigo-50 text-indigo-600 font-bold' : ''
                }`}
                title="Search & Replace Words (Ctrl+F)"
              >
                <Search className="w-4 h-4" />
                <span className="hidden xl:inline">Search</span>
              </button>

              {/* Fullscreen Toggle */}
              <button
                onClick={() => setIsFullScreen(!isFullScreen)}
                className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors items-center gap-1 text-xs font-semibold hidden md:flex shrink-0"
                title={isFullScreen ? 'Exit Full Screen' : 'Full Screen Studio'}
              >
                {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Save & Download Button */}
              <button
                onClick={handleSaveAndDownload}
                disabled={isProcessing}
                className="px-4 sm:px-5 py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/25 flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">Save & Download</span>
                <span className="sm:hidden">Save</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* ERROR BANNER IN EDITOR WORKSPACE */}
      {errorMsg && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-800 font-semibold z-20">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 rounded hover:bg-rose-100 text-rose-500"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SEARCH / FIND & REPLACE BAR (Toggled by Search) */}
      {file && showSearchModal && (
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs z-20 animate-in slide-in-from-top-2 flex-wrap">
          <div className="flex items-center gap-2 flex-1 max-w-3xl flex-wrap">
            <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 flex-1 min-w-[200px] shadow-2xs gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find word in document..."
                className="w-full bg-transparent text-slate-800 outline-none text-xs"
              />
              <button
                type="button"
                onClick={() => setSearchMatchCase(!searchMatchCase)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors shrink-0 ${
                  searchMatchCase
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
                title="Match Case (Aa)"
              >
                Aa
              </button>
              {searchMatchesCount > 0 && (
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-bold font-mono tabular-nums bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                    {searchMatchCursor + 1} / {searchMatchesCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpToSearchMatch(-1)}
                    className="p-0.5 rounded hover:bg-slate-100 text-slate-600"
                    title="Previous Match"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToSearchMatch(1)}
                    className="p-0.5 rounded hover:bg-slate-100 text-slate-600"
                    title="Next Match"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 flex-1 min-w-[160px] shadow-2xs">
              <Replace className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Replace with..."
                className="w-full bg-transparent text-slate-800 outline-none text-xs"
              />
            </div>

            <button
              onClick={handleReplaceAll}
              disabled={!searchQuery.trim()}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg font-bold shadow-xs transition-colors shrink-0 whitespace-nowrap"
            >
              Replace All
            </button>
          </div>

          <button
            onClick={() => setShowSearchModal(false)}
            className="p-1 rounded text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* CONTEXTUAL TOOLBAR FOR ACTIVE TOOL OPTIONS */}
      {file && (
        <div className="min-h-10 bg-slate-50 border-b border-slate-200 flex items-center px-4 overflow-x-auto gap-4 text-xs shrink-0 z-20 text-slate-700 py-1.5">
          
          {activeTool === 'edit_text' && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <PenLine className="w-3 h-3" />
                In-Place Text Editor Active
              </span>
              <span className="text-slate-500 text-[11px] hidden md:inline">
                Click any word or sentence on the PDF to edit or replace it directly.
              </span>
            </div>
          )}

          {activeTool === 'add_text' && (
            <div className="flex items-center gap-2">
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="px-2 py-0.5 bg-white border border-slate-300 rounded text-xs outline-none"
              >
                <option value="Helvetica">Helvetica (Sans-Serif)</option>
                <option value="Times-Roman">Times New Roman (Serif)</option>
                <option value="Courier">Courier (Monospace)</option>
              </select>

              <div className="flex items-center bg-white border border-slate-300 rounded px-2 py-0.5 gap-1">
                <span className="text-[10px] text-slate-500">Size:</span>
                <input
                  type="number"
                  min="8"
                  max="72"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-8 text-center font-bold outline-none text-xs"
                />
              </div>

              <input
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="w-5 h-5 rounded cursor-pointer border border-slate-300 bg-transparent"
                title="Font Color"
              />

              <div className="flex items-center bg-white border border-slate-300 rounded p-0.5">
                <button
                  onClick={() => setIsBold(!isBold)}
                  className={`p-1 rounded ${isBold ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                  title="Bold"
                >
                  <Bold className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setIsItalic(!isItalic)}
                  className={`p-1 rounded ${isItalic ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                  title="Italic"
                >
                  <Italic className="w-3 h-3" />
                </button>
              </div>
              <span className="text-[11px] text-slate-500 ml-1">Click anywhere on document to place text box.</span>
            </div>
          )}

          {activeTool === 'highlight' && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded text-[11px] flex items-center gap-1 whitespace-nowrap">
                <Highlighter className="w-3 h-3" />
                Highlight Tool
              </span>
              <div className="flex items-center bg-white border border-slate-300 rounded p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setHighlightMode('freehand')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                    highlightMode === 'freehand' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Freehand
                </button>
                <button
                  type="button"
                  onClick={() => setHighlightMode('box')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                    highlightMode === 'box' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Box
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[11px]">Color:</span>
                {['#FFE500', '#70E000', '#00E5FF', '#FF4081', '#C77DFF', '#FFA500'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setHighlightColor(c)}
                    className={`w-4 h-4 rounded-full border-2 transition-transform ${
                      highlightColor === c ? 'scale-125 border-slate-900 ring-1 ring-amber-400' : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                <span className="text-[11px] text-slate-500">Opacity:</span>
                <input
                  type="range"
                  min="15"
                  max="85"
                  value={Math.round(highlightOpacity * 100)}
                  onChange={(e) => setHighlightOpacity(Number(e.target.value) / 100)}
                  className="w-16 accent-amber-500"
                />
                <span className="text-[10px] text-slate-600 font-bold font-mono tabular-nums">
                  {Math.round(highlightOpacity * 100)}%
                </span>
              </div>
              {highlightMode === 'freehand' && (
                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                  <span className="text-[11px] text-slate-500">Width:</span>
                  <input
                    type="range"
                    min="2"
                    max="12"
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-16 accent-amber-500"
                  />
                  <span className="text-[10px] text-slate-500 font-bold font-mono tabular-nums">{strokeWidth * 4}px</span>
                </div>
              )}
              <span className="text-slate-400 text-[10px] hidden lg:inline">
                {highlightMode === 'freehand' ? 'Draw freehand over text to highlight.' : 'Drag a rectangular highlight area.'}
              </span>
            </div>
          )}

          {activeTool === 'pencil' && (
            <div className="flex items-center gap-3">
              <span className="font-semibold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Pencil Tool
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Color:</span>
                {['#1e293b', '#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setDrawColor(c)}
                    className={`w-4 h-4 rounded-full border-2 transition-transform ${
                      drawColor === c ? 'scale-125 border-slate-900 ring-1 ring-blue-400' : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={drawColor}
                  onChange={(e) => setDrawColor(e.target.value)}
                  className="w-5 h-5 rounded border border-slate-300 cursor-pointer ml-1"
                  title="Custom Color"
                />
              </div>
              <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                <span className="text-[11px] text-slate-500">Line Thickness:</span>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-20 accent-blue-600"
                />
                <span className="text-[10px] text-slate-500 font-bold font-mono tabular-nums">{strokeWidth}px</span>
              </div>
              <span className="text-slate-400 text-[10px] hidden lg:inline">Draw freehand lines, annotations, or checks.</span>
            </div>
          )}

          {activeTool === 'eraser' && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <Eraser className="w-3 h-3" />
                Smart Eraser & Whiteout
              </span>
              <span className="text-slate-600 text-[11px]">
                Click annotations/words to delete, or click/drag on canvas for whiteout patch:
              </span>
              <div className="flex items-center bg-white border border-slate-300 rounded p-0.5 gap-1">
                {(['small', 'medium', 'large', 'block'] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setEraserSize(sz)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize transition-colors ${
                      eraserSize === sz ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <button
                onClick={clearCurrentPageAnnotations}
                className="px-2 py-0.5 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors"
                title="Remove all drawings & annotations on this page"
              >
                <Trash2 className="w-3 h-3" />
                Clear Page Drawings
              </button>
            </div>
          )}

          {activeTool === 'redact' && (
            <div className="flex items-center gap-3">
              <span className="font-semibold text-white bg-slate-900 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <EyeOff className="w-3 h-3" />
                Blackout Redact
              </span>
              <span className="text-slate-600 text-[11px]">
                Click or drag across any confidential text, numbers, or images to apply an opaque black redaction box.
              </span>
            </div>
          )}

          {activeTool === 'shape' && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <Square className="w-3 h-3" />
                Shape Tool
              </span>
              <div className="flex items-center bg-white border border-slate-300 rounded p-0.5 gap-1">
                <button
                  onClick={() => setSelectedShape('rectangle')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                    selectedShape === 'rectangle' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Square className="w-3 h-3" />
                  Rectangle
                </button>
                <button
                  onClick={() => setSelectedShape('circle')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                    selectedShape === 'circle' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Circle className="w-3 h-3" />
                  Circle
                </button>
                <button
                  onClick={() => setSelectedShape('line')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                    selectedShape === 'line' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Minus className="w-3 h-3" />
                  Line
                </button>
                <button
                  onClick={() => setSelectedShape('arrow')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                    selectedShape === 'arrow' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <ArrowRight className="w-3 h-3" />
                  Arrow
                </button>
              </div>

              <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                <span className="text-slate-500 text-[11px]">Border Color:</span>
                <input
                  type="color"
                  value={shapeStrokeColor}
                  onChange={(e) => setShapeStrokeColor(e.target.value)}
                  className="w-5 h-5 rounded border border-slate-300 cursor-pointer"
                />
              </div>

              {(selectedShape === 'rectangle' || selectedShape === 'circle') && (
                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                  <span className="text-slate-500 text-[11px]">Fill:</span>
                  <select
                    value={shapeFillColor}
                    onChange={(e) => setShapeFillColor(e.target.value)}
                    className="px-2 py-0.5 bg-white border border-slate-300 rounded text-xs outline-none"
                  >
                    <option value="transparent">None (Transparent)</option>
                    <option value="#ffffff">White Fill</option>
                    <option value="#dbeafe">Light Blue</option>
                    <option value="#fef3c7">Light Yellow</option>
                    <option value="#fee2e2">Light Red</option>
                  </select>
                </div>
              )}
              <span className="text-[11px] text-slate-500">Click anywhere on document to place shape.</span>
            </div>
          )}

          {activeTool === 'form_marks' && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <CheckSquare className="w-3 h-3" />
                Form Marks
              </span>
              <div className="flex items-center bg-white border border-slate-300 rounded p-0.5 gap-1">
                {[
                  { id: 'check', label: '✓ Checkmark' },
                  { id: 'cross', label: '✗ Cross' },
                  { id: 'dot', label: '● Radio Dot' },
                  { id: 'date', label: 'Today Date' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedFormMark(m.id as 'check' | 'cross' | 'dot' | 'date')}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors ${
                      selectedFormMark === m.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <input
                type="color"
                value={formMarkColor}
                onChange={(e) => setFormMarkColor(e.target.value)}
                className="w-5 h-5 rounded border border-slate-300 cursor-pointer"
                title="Mark Color"
              />
              <span className="text-[11px] text-slate-500">Click anywhere on document to stamp form mark.</span>
            </div>
          )}

          {activeTool === 'link' && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <Link2 className="w-3 h-3" />
                Clickable Link
              </span>
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Link Label..."
                className="px-2.5 py-1 bg-white border border-slate-300 rounded text-xs w-36 outline-none focus:border-blue-500"
              />
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="px-2.5 py-1 bg-white border border-slate-300 rounded text-xs w-56 outline-none focus:border-blue-500 font-mono"
              />
              <span className="text-[11px] text-slate-500">Click on PDF page to insert clickable hyperlink.</span>
            </div>
          )}

          {activeTool === 'annotate' && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <MessageSquare className="w-3 h-3" />
                Sticky Note Tool
              </span>
              <span className="text-slate-500 text-[11px]">Click anywhere on document to place a comment note (double-click to edit).</span>
            </div>
          )}
        </div>
      )}

      {/* 2. MAIN WORKSPACE WITH LEFT SIDEBAR & CANVAS */}
      <div className="flex-1 flex overflow-hidden relative bg-[#f1f3f7]">
        
        {/* LEFT SIDEBAR: "Manage Pages" and Live Page Thumbnails */}
        {file && (
          <aside
            className={`bg-white border-r border-slate-200 flex flex-col transition-all duration-200 shrink-0 z-10 ${
              sidebarOpen ? 'w-48 sm:w-56' : 'w-10'
            }`}
          >
            {/* Manage Pages Header & Action Bar */}
            <div className="p-2 border-b border-slate-200 flex items-center justify-between gap-1">
              {sidebarOpen ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Pages</span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">
                    ({currentPage}/{numPages})
                  </span>
                </div>
              ) : (
                <FileText className="w-4 h-4 text-blue-600 mx-auto" />
              )}

              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                title={sidebarOpen ? 'Collapse Pages' : 'Expand Pages'}
              >
                {sidebarOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>

            {sidebarOpen && (
              <div className="px-2 py-1.5 border-b border-slate-200 bg-slate-50 grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => handleRotateCurrentPage(-90)}
                  disabled={isProcessing}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Rotate Page Left (-90°)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRotateCurrentPage(90)}
                  disabled={isProcessing}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Rotate Page Right (+90°)"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveCurrentPage(-1)}
                  disabled={isProcessing || currentPage <= 1}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Move Page Up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveCurrentPage(1)}
                  disabled={isProcessing || currentPage >= numPages}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Move Page Down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateCurrentPage}
                  disabled={isProcessing}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Duplicate Current Page"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertBlankPage}
                  disabled={isProcessing}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Insert Blank Page After Current"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCurrentPage}
                  disabled={isProcessing || numPages <= 1}
                  className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  title={`Delete Page ${currentPage}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Page Thumbnails List */}
            {sidebarOpen && (
              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {Array.from({ length: numPages }, (_, i) => i + 1).map((pg) => (
                  <div
                    key={pg}
                    onClick={() => setCurrentPage(pg)}
                    className="flex flex-col items-center gap-1.5 cursor-pointer group"
                  >
                    <div
                      className={`w-full h-36 bg-white rounded-md border-2 overflow-hidden relative shadow-xs transition-all ${
                        currentPage === pg
                          ? 'border-blue-600 shadow-md ring-2 ring-blue-600/20'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {thumbnailUrls[pg - 1] ? (
                        <img
                          src={thumbnailUrls[pg - 1]}
                          alt={`Page ${pg}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <FileText className="w-8 h-8" />
                        </div>
                      )}
                    </div>

                    {/* Page Number Badge matching Screenshot (blue pill on active, gray on inactive) */}
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded ${
                        currentPage === pg
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 bg-slate-100 group-hover:bg-slate-200'
                      }`}
                    >
                      {pg}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* CENTER DOCUMENT CANVAS AREA */}
        <main
          ref={containerRef}
          className="flex-1 overflow-auto flex items-start justify-center p-4 sm:p-8 relative"
          onClick={handleCanvasClick}
        >
          {/* UPLOAD VIEW IF NO FILE */}
          {!file && (
            <div className="max-w-md w-full my-auto text-center p-8 bg-white border-2 border-dashed border-slate-300 rounded-3xl shadow-lg">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
                <Upload className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">Upload PDF Document</h3>
              <p className="text-xs text-slate-500 mb-6">
                Edit text, words, signatures, images, and shapes directly inside your document.
              </p>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-sm shadow-md shadow-blue-600/30 active:scale-95 transition-all"
              >
                Choose PDF File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                className="hidden"
              />
            </div>
          )}

          {/* ACTIVE PDF PAGE STAGE */}
          {file && (
            <div
              onMouseDown={handleStageMouseDown}
              className={`relative shadow-2xl rounded-sm bg-white ring-1 ring-slate-300/80 transition-transform ${
                isDragBoxTool ? 'cursor-crosshair' : ''
              }`}
            >
              
              {/* PDF.js Render Canvas */}
              <canvas ref={pdfCanvasRef} className="block pointer-events-none" />

              {/* Center Alignment Snap Guides */}
              {snapGuide.xCenter && (
                <div className="absolute inset-y-0 left-1/2 w-px bg-indigo-500/80 pointer-events-none z-40" />
              )}
              {snapGuide.yCenter && (
                <div className="absolute inset-x-0 top-1/2 h-px bg-indigo-500/80 pointer-events-none z-40" />
              )}

              {/* Live Drag-to-Create Box Preview */}
              {dragCreateBox && (
                <div
                  className={`absolute pointer-events-none z-40 border-2 ${
                    activeTool === 'redact'
                      ? 'bg-slate-900/75 border-slate-950'
                      : activeTool === 'highlight'
                      ? 'border-amber-500'
                      : activeTool === 'eraser'
                      ? 'bg-white/85 border-rose-500 border-dashed'
                      : 'border-blue-600 bg-blue-500/10'
                  }`}
                  style={{
                    left: `${Math.min(dragCreateBox.startX, dragCreateBox.currX)}%`,
                    top: `${Math.min(dragCreateBox.startY, dragCreateBox.currY)}%`,
                    width: `${Math.abs(dragCreateBox.currX - dragCreateBox.startX)}%`,
                    height: `${Math.abs(dragCreateBox.currY - dragCreateBox.startY)}%`,
                    backgroundColor: activeTool === 'highlight' ? highlightColor : undefined,
                    opacity: activeTool === 'highlight' ? highlightOpacity : undefined,
                  }}
                />
              )}

              {/* Freehand Drawing Temporary Stroke Canvas (Pencil & Freehand Highlighter) */}
              {(activeTool === 'pencil' || (activeTool === 'highlight' && highlightMode === 'freehand')) && (
                <canvas
                  ref={drawCanvasRef}
                  width={pdfCanvasRef.current?.width || 800}
                  height={pdfCanvasRef.current?.height || 1100}
                  style={{
                    width: pdfCanvasRef.current?.style.width || '100%',
                    height: pdfCanvasRef.current?.style.height || '100%',
                    touchAction: 'none',
                  }}
                  onMouseDown={(e) => handlePointerDown(e.clientX, e.clientY)}
                  onMouseMove={(e) => handlePointerMove(e.clientX, e.clientY)}
                  onMouseUp={handlePointerUp}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    if (touch) handlePointerDown(touch.clientX, touch.clientY);
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0];
                    if (touch) handlePointerMove(touch.clientX, touch.clientY);
                  }}
                  onTouchEnd={handlePointerUp}
                  className="absolute inset-0 z-30 cursor-crosshair"
                />
              )}

              {/* Interactive Live AcroForm Fields Layer */}
              {(acroFormFields[currentPage] || []).length > 0 && (
                <div className="absolute inset-0 z-25 pointer-events-none">
                  {(acroFormFields[currentPage] || []).map((field) => {
                    const val = formValues[field.fieldName] ?? field.value;
                    return (
                      <div
                        key={field.id}
                        className="absolute pointer-events-auto"
                        style={{
                          left: `${field.x}%`,
                          top: `${field.y}%`,
                          width: `${field.width}%`,
                          height: `${field.height}%`,
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {field.fieldType === 'checkbox' ? (
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setFormValues((curr) => ({ ...curr, [field.fieldName]: e.target.checked }))
                            }
                            className="w-full h-full accent-indigo-600 cursor-pointer"
                            title={field.fieldName}
                          />
                        ) : field.fieldType === 'dropdown' && field.options && field.options.length > 0 ? (
                          <select
                            value={String(val || '')}
                            onChange={(e) =>
                              setFormValues((curr) => ({ ...curr, [field.fieldName]: e.target.value }))
                            }
                            className="w-full h-full bg-indigo-50/80 border border-indigo-400/80 rounded-xs text-[11px] text-slate-900 px-1 outline-none focus:ring-2 focus:ring-indigo-500"
                            title={field.fieldName}
                          >
                            <option value="">Select...</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.multiLine ? (
                          <textarea
                            value={String(val || '')}
                            onChange={(e) =>
                              setFormValues((curr) => ({ ...curr, [field.fieldName]: e.target.value }))
                            }
                            className="w-full h-full bg-indigo-50/75 border border-indigo-400/70 rounded-xs text-[11px] text-slate-900 px-1 py-0.5 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500 resize-none leading-tight"
                            title={field.fieldName}
                          />
                        ) : (
                          <input
                            type="text"
                            value={String(val || '')}
                            onChange={(e) =>
                              setFormValues((curr) => ({ ...curr, [field.fieldName]: e.target.value }))
                            }
                            className="w-full h-full bg-indigo-50/75 border border-indigo-400/70 rounded-xs text-[11px] text-slate-900 px-1 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500"
                            title={field.fieldName}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ============================================================== */}
              {/* IN-PLACE EXTRACTED TEXT LAYER (EDIT WORDS DIRECTLY ON DOCUMENT) */}
              {/* ============================================================== */}
              <div className="absolute inset-0 z-10 pointer-events-auto">
                {activePageTexts.map((item) => {
                  const isEditing = editingTextId === item.id;
                  const isHovered = hoveredTextId === item.id;
                  const isEditTextMode = activeTool === 'edit_text';
                  const activeSearchMatch =
                    showSearchModal &&
                    searchQuery.trim() &&
                    (searchMatchCase
                      ? item.currentText.includes(searchQuery)
                      : item.currentText.toLowerCase().includes(searchQuery.toLowerCase()));

                  if (item.isDeleted) {
                    // Render solid whiteout over deleted text
                    return (
                      <div
                        key={item.id}
                        className="absolute bg-white"
                        style={{
                          left: `${item.x}%`,
                          top: `${item.y}%`,
                          width: `${item.width}%`,
                          height: `${item.height}%`,
                        }}
                      />
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setHoveredTextId(item.id)}
                      onMouseLeave={() => setHoveredTextId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeTool === 'eraser') {
                          handleDeleteTextItem(item.id);
                          return;
                        }
                        if (isEditTextMode || activeTool === 'select') {
                          setEditingTextId(item.id);
                        }
                      }}
                      className={`absolute transition-all rounded-[2px] ${
                        activeTool === 'eraser'
                          ? 'hover:ring-2 hover:ring-rose-500 hover:bg-rose-100/40 cursor-pointer'
                          : isEditing
                          ? 'ring-2 ring-blue-500 bg-white z-30 shadow-md'
                          : activeSearchMatch
                          ? 'ring-2 ring-amber-500 bg-amber-200/35 z-20'
                          : item.isModified
                          ? 'bg-white z-20 ring-1 ring-blue-400'
                          : isEditTextMode && (isHovered || true)
                          ? 'hover:ring-1 hover:ring-blue-500 hover:bg-blue-50/20 cursor-text'
                          : ''
                      } ${
                        // Subtle dashed outline in Edit Text mode matching the user's reference image!
                        isEditTextMode && !isEditing && !item.isModified
                          ? 'border border-dashed border-slate-400/60 hover:border-blue-500'
                          : ''
                      }`}
                      style={{
                        left: `${item.x}%`,
                        top: `${item.y}%`,
                        minWidth: `${Math.max(item.width, 2)}%`,
                        minHeight: `${Math.max(item.height, 1.2)}%`,
                      }}
                    >
                      {/* Active Editable Input */}
                      {isEditing ? (
                        <div className="relative w-full h-full flex flex-col">
                          {/* Mini Format Toolbar Floating above active text */}
                          <div
                            className="absolute -top-9 left-0 bg-slate-900 text-white rounded-lg px-2 py-1 flex items-center gap-1.5 shadow-xl text-xs z-40 whitespace-nowrap animate-in fade-in zoom-in-95"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => handleFormatTextItem(item.id, { isBold: !item.isBold })}
                              className={`p-1 rounded ${item.isBold ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                              title="Bold"
                            >
                              <Bold className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleFormatTextItem(item.id, { isItalic: !item.isItalic })}
                              className={`p-1 rounded ${item.isItalic ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                              title="Italic"
                            >
                              <Italic className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() =>
                                handleFormatTextItem(item.id, {
                                  fontSize: Math.max(8, (item.fontSize || 12) - 1),
                                })
                              }
                              className="p-1 hover:bg-slate-800 rounded font-bold"
                              title="Smaller Text"
                            >
                              A-
                            </button>
                            <button
                              onClick={() =>
                                handleFormatTextItem(item.id, {
                                  fontSize: Math.min(48, (item.fontSize || 12) + 1),
                                })
                              }
                              className="p-1 hover:bg-slate-800 rounded font-bold"
                              title="Larger Text"
                            >
                              A+
                            </button>
                            <button
                              onClick={() => handleDeleteTextItem(item.id)}
                              className="p-1 hover:bg-red-600 rounded text-red-300 hover:text-white"
                              title="Delete Text"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => setEditingTextId(null)}
                              className="p-1 bg-blue-600 hover:bg-blue-500 rounded text-white font-bold ml-1 px-1.5"
                              title="Done Editing"
                            >
                              ✓
                            </button>
                          </div>

                          <input
                            type="text"
                            autoFocus
                            value={item.currentText}
                            onChange={(e) => handleUpdateTextItem(item.id, e.target.value)}
                            onBlur={() => setEditingTextId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                setEditingTextId(null);
                              }
                            }}
                            className="w-full bg-white text-slate-900 outline-none px-0.5 border-none leading-none"
                            style={{
                              fontSize: `${(item.fontSize || 13) * renderedScale}px`,
                              fontFamily:
                                item.fontFamily ||
                                (item.pdfFontType === 'serif'
                                  ? '"Times New Roman", Times, "Liberation Serif", Georgia, "DejaVu Serif", serif'
                                  : item.pdfFontType === 'monospace'
                                  ? '"Courier New", Courier, Menlo, Consolas, monospace'
                                  : 'Helvetica, Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'),
                              fontWeight: item.isBold ? 'bold' : 'normal',
                              fontStyle: item.isItalic ? 'italic' : 'normal',
                              color: item.color || '#111827',
                            }}
                          />
                        </div>
                      ) : (
                        // Render modified text cleanly masking underlying canvas
                        item.isModified && (
                          <div
                            className="w-full h-full bg-white text-slate-900 px-0.5 leading-none select-text flex items-center"
                            style={{
                              fontSize: `${(item.fontSize || 13) * renderedScale}px`,
                              fontFamily:
                                item.fontFamily ||
                                (item.pdfFontType === 'serif'
                                  ? '"Times New Roman", Times, "Liberation Serif", Georgia, "DejaVu Serif", serif'
                                  : item.pdfFontType === 'monospace'
                                  ? '"Courier New", Courier, Menlo, Consolas, monospace'
                                  : 'Helvetica, Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'),
                              fontWeight: item.isBold ? 'bold' : 'normal',
                              fontStyle: item.isItalic ? 'italic' : 'normal',
                              color: item.color || '#111827',
                            }}
                          >
                            {item.currentText}
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>

              {/* ============================================================== */}
              {/* ANNOTATIONS & OVERLAYS LAYER (SIGNATURES, SHAPES, TEXT BOXES)  */}
              {/* ============================================================== */}
              <div className="absolute inset-0 z-20 pointer-events-none">
                {activePageAnnotations.map((ann) => {
                  const isSelected = selectedAnnId === ann.id;
                  const isEraser = activeTool === 'eraser';
                  const isEditingAnn = editingAnnId === ann.id;
                  const isResizable =
                    ann.type === 'shape' ||
                    ann.type === 'whiteout' ||
                    ann.type === 'redact' ||
                    ann.type === 'highlight' ||
                    ann.type === 'image' ||
                    ann.type === 'signature' ||
                    ann.type === 'stamp';

                  return (
                    <div
                      key={ann.id}
                      onMouseDown={(e) => {
                        if (ann.type === 'draw') return;
                        handleStartDrag(ann.id, e);
                      }}
                      onDoubleClick={(e) => {
                        if (ann.type === 'text' || ann.type === 'link') {
                          e.stopPropagation();
                          setSelectedAnnId(ann.id);
                          setEditingAnnId(ann.id);
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isEraser) {
                          deleteAnnotation(ann.id);
                        } else if (ann.type !== 'draw') {
                          setSelectedAnnId(ann.id);
                        }
                      }}
                      className={`absolute transition-all ${
                        ann.type === 'draw'
                          ? 'pointer-events-none'
                          : isEraser
                          ? 'pointer-events-auto hover:ring-2 hover:ring-rose-500 hover:opacity-75 cursor-pointer'
                          : isSelected
                          ? 'pointer-events-auto ring-2 ring-blue-500 shadow-lg'
                          : 'pointer-events-auto hover:ring-1 hover:ring-blue-300'
                      }`}
                      style={{
                        left: ann.type === 'draw' ? 0 : `${ann.x}%`,
                        top: ann.type === 'draw' ? 0 : `${ann.y}%`,
                        width: ann.type === 'draw' ? '100%' : ann.width ? `${ann.width}%` : undefined,
                        height: ann.type === 'draw' ? '100%' : ann.height ? `${ann.height}%` : undefined,
                        opacity: ann.type === 'draw' ? 1 : ann.opacity ?? 1,
                        transform: ann.rotation ? `rotate(${ann.rotation}deg)` : 'translate(0, 0)',
                      }}
                    >
                      {/* Delete floating button when selected */}
                      {isSelected && !isEraser && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAnnotation(ann.id);
                          }}
                          className="absolute -top-3 -right-3 w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center shadow-md hover:bg-red-500 z-30"
                          title="Delete"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Bottom-right Drag Resize Handle for boxes, shapes, whiteouts & signatures */}
                      {isSelected && !isEraser && isResizable && (
                        <div
                          onMouseDown={(e) => handleStartResize(ann.id, e)}
                          className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-blue-600 border-2 border-white rounded-xs shadow cursor-nwse-resize z-30"
                          title="Drag to resize"
                        />
                      )}

                      {/* Text / Sticky Note / Form Mark Annotation (Double-click to edit inline) */}
                      {ann.type === 'text' &&
                        (isEditingAnn ? (
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white border-2 border-blue-500 rounded-lg p-1.5 shadow-lg space-y-1.5 min-w-[180px]"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={ann.content || ''}
                              onChange={(e) => handleUpdateAnnotation(ann.id, { content: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  setEditingAnnId(null);
                                  pushHistory(annotations, extractedPageTexts);
                                }
                              }}
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none text-slate-900"
                            />
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <div className="flex items-center gap-1">
                                {['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#854d0e'].map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => handleUpdateAnnotation(ann.id, { color: c })}
                                    className="w-3.5 h-3.5 rounded-full border border-slate-300 cursor-pointer"
                                    style={{ backgroundColor: c }}
                                  />
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAnnId(null);
                                  pushHistory(annotations, extractedPageTexts);
                                }}
                                className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`p-1 select-text cursor-move ${
                              ann.hasWhiteoutBg ? 'bg-amber-50 rounded shadow-2xs border border-amber-300 px-2 py-1' : ''
                            }`}
                            style={{
                              fontSize: `${(ann.fontSize || 14) * renderedScale}px`,
                              color: ann.color || '#111827',
                              backgroundColor: ann.fillColor || undefined,
                              textAlign: ann.textAlign || 'left',
                              fontWeight: ann.isBold ? 'bold' : 'normal',
                              fontStyle: ann.isItalic ? 'italic' : 'normal',
                              fontFamily:
                                ann.fontFamily === 'Times-Roman'
                                  ? '"Times New Roman", Times, Georgia, serif'
                                  : ann.fontFamily === 'Courier'
                                  ? '"Courier New", Courier, monospace'
                                  : 'Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif',
                            }}
                            title="Double-click to edit text"
                          >
                            {ann.content}
                          </div>
                        ))}

                      {/* Clickable Link Annotation */}
                      {ann.type === 'link' &&
                        (isEditingAnn ? (
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white border-2 border-blue-500 rounded-lg p-2 shadow-lg space-y-1.5 min-w-[210px]"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={ann.content || ''}
                              onChange={(e) => handleUpdateAnnotation(ann.id, { content: e.target.value })}
                              placeholder="Link text"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none text-slate-900"
                            />
                            <input
                              type="url"
                              value={ann.linkUrl || ''}
                              onChange={(e) => handleUpdateAnnotation(ann.id, { linkUrl: e.target.value })}
                              placeholder="https://..."
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none font-mono text-slate-900"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAnnId(null);
                                  pushHistory(annotations, extractedPageTexts);
                                }}
                                className="px-2.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Save Link
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className="p-0.5 text-blue-600 underline cursor-move whitespace-nowrap"
                            style={{ fontSize: `${(ann.fontSize || 13) * renderedScale}px` }}
                            title={`Links to ${ann.linkUrl || ''} (double-click to edit)`}
                          >
                            {ann.content}
                          </div>
                        ))}

                      {/* Whiteout Patch */}
                      {ann.type === 'whiteout' && (
                        <div className="w-full h-full bg-white border border-slate-300/60 rounded-xs shadow-2xs flex items-center justify-center">
                          {isEraser && (
                            <span className="text-[9px] text-rose-500 font-bold select-none opacity-50">whiteout</span>
                          )}
                        </div>
                      )}

                      {/* Blackout Redaction Box */}
                      {ann.type === 'redact' && (
                        <div className="w-full h-full bg-slate-950 border border-slate-900 rounded-none flex items-center justify-center">
                          <span className="text-[8px] font-bold tracking-widest uppercase text-slate-400/50 select-none">
                            REDACTED
                          </span>
                        </div>
                      )}

                      {/* Box Highlight Annotation */}
                      {ann.type === 'highlight' && (
                        <div
                          className="w-full h-full rounded-xs"
                          style={{
                            backgroundColor: ann.color || '#FFE500',
                            opacity: ann.opacity ?? 0.45,
                          }}
                        />
                      )}

                      {/* Signature / Stamp Image */}
                      {(ann.type === 'signature' || ann.type === 'image' || ann.type === 'stamp') && (
                        <img
                          src={ann.content}
                          alt="Annotation"
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      )}

                      {/* Shapes: Rectangle, Circle, Line, Arrow */}
                      {ann.type === 'shape' && (
                        <div className="w-full h-full relative">
                          {ann.shapeType === 'circle' && (
                            <div
                              className="w-full h-full rounded-full border-2"
                              style={{
                                borderColor: ann.color || '#2563eb',
                                backgroundColor: ann.fillColor || 'transparent',
                                borderWidth: `${ann.strokeWidth || 2}px`,
                              }}
                            />
                          )}
                          {ann.shapeType === 'rectangle' && (
                            <div
                              className="w-full h-full rounded-sm border-2"
                              style={{
                                borderColor: ann.color || '#2563eb',
                                backgroundColor: ann.fillColor || 'transparent',
                                borderWidth: `${ann.strokeWidth || 2}px`,
                              }}
                            />
                          )}
                          {ann.shapeType === 'line' && (
                            <div
                              className="w-full h-0.5 absolute top-1/2 -translate-y-1/2"
                              style={{
                                backgroundColor: ann.color || '#2563eb',
                                height: `${ann.strokeWidth || 2}px`,
                              }}
                            />
                          )}
                          {ann.shapeType === 'arrow' && (
                            <div className="w-full h-full flex items-center">
                              <div
                                className="flex-1"
                                style={{
                                  backgroundColor: ann.color || '#2563eb',
                                  height: `${ann.strokeWidth || 2}px`,
                                }}
                              />
                              <div
                                className="w-0 h-0 border-t-4 border-t-transparent border-b-4 border-b-transparent border-l-8"
                                style={{
                                  borderLeftColor: ann.color || '#2563eb',
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Freehand Pencil / Highlighter Stroke Render */}
                      {ann.type === 'draw' && ann.points && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                        >
                          <polyline
                            points={ann.points.map((p) => `${p.x},${p.y}`).join(' ')}
                            fill="none"
                            stroke={ann.color || '#1e293b'}
                            strokeWidth={ann.strokeWidth || 2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                            opacity={ann.opacity ?? 1}
                          />
                        </svg>
                      )}
                    </div>
                  );
                })}
              </div>

            </div>
          )}
        </main>

        {/* RIGHT SIDEBAR: PROPERTIES INSPECTOR & LAYERS PANEL */}
        {file && inspectorOpen && (
          <aside className="w-64 lg:w-72 bg-white border-l border-slate-200 flex flex-col shrink-0 z-10">
            {/* Inspector Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-2 pt-2 gap-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setInspectorTab('properties')}
                className={`flex-1 py-2 border-b-2 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  inspectorTab === 'properties'
                    ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-md'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Properties
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('layers')}
                className={`flex-1 py-2 border-b-2 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  inspectorTab === 'layers'
                    ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-md'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Layers
                <span className="text-[10px] font-mono tabular-nums bg-slate-200 text-slate-700 px-1.5 rounded-full">
                  {activePageAnnotations.length}
                </span>
              </button>
            </div>

            {inspectorTab === 'properties' ? (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
                {selectedAnnotation ? (
                  <>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="font-bold text-slate-800 capitalize">
                        {selectedAnnotation.type} Object
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => duplicateAnnotation(selectedAnnotation.id)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-600"
                          title="Duplicate (Ctrl+D)"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => reorderAnnotationZ(selectedAnnotation.id, 'up')}
                          className="p-1 rounded hover:bg-slate-100 text-slate-600"
                          title="Bring Forward"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => reorderAnnotationZ(selectedAnnotation.id, 'down')}
                          className="p-1 rounded hover:bg-slate-100 text-slate-600"
                          title="Send Backward"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAnnotation(selectedAnnotation.id)}
                          className="p-1 rounded hover:bg-rose-50 text-rose-600"
                          title="Delete Object"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Coordinates & Dimensions (%) */}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">X (%)</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="98"
                          value={Math.round(selectedAnnotation.x * 10) / 10}
                          onChange={(e) =>
                            handleUpdateAnnotation(selectedAnnotation.id, { x: Number(e.target.value) })
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono tabular-nums text-xs outline-none focus:border-indigo-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Y (%)</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="98"
                          value={Math.round(selectedAnnotation.y * 10) / 10}
                          onChange={(e) =>
                            handleUpdateAnnotation(selectedAnnotation.id, { y: Number(e.target.value) })
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono tabular-nums text-xs outline-none focus:border-indigo-500"
                        />
                      </label>
                      {selectedAnnotation.width !== undefined && (
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Width (%)</span>
                          <input
                            type="number"
                            step="0.5"
                            min="2"
                            max="100"
                            value={Math.round((selectedAnnotation.width || 15) * 10) / 10}
                            onChange={(e) =>
                              handleUpdateAnnotation(selectedAnnotation.id, { width: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono tabular-nums text-xs outline-none focus:border-indigo-500"
                          />
                        </label>
                      )}
                      {selectedAnnotation.height !== undefined && (
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Height (%)</span>
                          <input
                            type="number"
                            step="0.5"
                            min="1"
                            max="100"
                            value={Math.round((selectedAnnotation.height || 10) * 10) / 10}
                            onChange={(e) =>
                              handleUpdateAnnotation(selectedAnnotation.id, { height: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono tabular-nums text-xs outline-none focus:border-indigo-500"
                          />
                        </label>
                      )}
                    </div>

                    {/* Opacity Slider */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-bold text-slate-600">Opacity</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {Math.round((selectedAnnotation.opacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        value={Math.round((selectedAnnotation.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          handleUpdateAnnotation(selectedAnnotation.id, {
                            opacity: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>

                    {/* Text-specific styling */}
                    {selectedAnnotation.type === 'text' && (
                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Font Family</span>
                          <select
                            value={selectedAnnotation.fontFamily || 'Helvetica'}
                            onChange={(e) =>
                              handleUpdateAnnotation(selectedAnnotation.id, { fontFamily: e.target.value })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white text-xs outline-none"
                          >
                            <option value="Helvetica">Helvetica</option>
                            <option value="Times-Roman">Times New Roman</option>
                            <option value="Courier">Courier</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2 items-end">
                          <label className="space-y-1">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Size (pt)</span>
                            <input
                              type="number"
                              min="8"
                              max="72"
                              value={selectedAnnotation.fontSize || 14}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnnotation.id, {
                                  fontSize: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 border border-slate-200 rounded bg-slate-50 font-mono tabular-nums text-xs outline-none"
                            />
                          </label>
                          <div className="flex items-center border border-slate-200 rounded p-0.5 justify-between bg-slate-50">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAnnotation(selectedAnnotation.id, {
                                  isBold: !selectedAnnotation.isBold,
                                })
                              }
                              className={`p-1 rounded ${
                                selectedAnnotation.isBold ? 'bg-indigo-600 text-white' : 'text-slate-600'
                              }`}
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAnnotation(selectedAnnotation.id, {
                                  isItalic: !selectedAnnotation.isItalic,
                                })
                              }
                              className={`p-1 rounded ${
                                selectedAnnotation.isItalic ? 'bg-indigo-600 text-white' : 'text-slate-600'
                              }`}
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>
                            {(['left', 'center', 'right'] as const).map((al) => (
                              <button
                                key={al}
                                type="button"
                                onClick={() =>
                                  handleUpdateAnnotation(selectedAnnotation.id, { textAlign: al })
                                }
                                className={`p-1 rounded ${
                                  (selectedAnnotation.textAlign || 'left') === al
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                {al === 'left' ? (
                                  <AlignLeft className="w-3 h-3" />
                                ) : al === 'center' ? (
                                  <AlignCenter className="w-3 h-3" />
                                ) : (
                                  <AlignRight className="w-3 h-3" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                            <span>Text</span>
                            <input
                              type="color"
                              value={selectedAnnotation.color || '#111827'}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnnotation.id, { color: e.target.value })
                              }
                              className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                            <span>Fill</span>
                            <input
                              type="color"
                              value={selectedAnnotation.fillColor || '#ffffff'}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnnotation.id, { fillColor: e.target.value })
                              }
                              className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                            />
                            {selectedAnnotation.fillColor && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAnnotation(selectedAnnotation.id, { fillColor: '' })}
                                className="text-[10px] text-slate-400 hover:text-slate-700"
                              >
                                Clear
                              </button>
                            )}
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Shape-specific styling */}
                    {selectedAnnotation.type === 'shape' && (
                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-bold text-slate-600">Stroke Width</span>
                            <span className="font-mono tabular-nums text-slate-500">
                              {selectedAnnotation.strokeWidth || 2}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min="1"
                            max="12"
                            value={selectedAnnotation.strokeWidth || 2}
                            onChange={(e) =>
                              handleUpdateAnnotation(selectedAnnotation.id, {
                                strokeWidth: Number(e.target.value),
                              })
                            }
                            className="w-full accent-indigo-600"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                            <span>Border</span>
                            <input
                              type="color"
                              value={selectedAnnotation.color || '#2563eb'}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnnotation.id, { color: e.target.value })
                              }
                              className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                            <span>Fill</span>
                            <input
                              type="color"
                              value={selectedAnnotation.fillColor || '#ffffff'}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnnotation.id, { fillColor: e.target.value })
                              }
                              className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                            />
                            {selectedAnnotation.fillColor && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAnnotation(selectedAnnotation.id, { fillColor: '' })}
                                className="text-[10px] text-slate-400 hover:text-slate-700"
                              >
                                None
                              </button>
                            )}
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Multi-page apply & Duplicate buttons */}
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      {numPages > 1 && (
                        <button
                          type="button"
                          onClick={() => applyAnnotationToAllPages(selectedAnnotation.id)}
                          className="w-full py-1.5 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                          Apply to All {numPages} Pages
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteAnnotation(selectedAnnotation.id)}
                        className="w-full py-1.5 px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Element
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8 px-2 space-y-2 text-slate-500">
                    <SlidersHorizontal className="w-6 h-6 mx-auto text-slate-300" />
                    <p className="font-semibold text-slate-700">No Object Selected</p>
                    <p className="text-[11px] leading-relaxed">
                      Click any text box, signature, shape, highlight, or redaction on the page to inspect and fine-tune coordinates, opacity, and styling.
                    </p>
                    {(acroFormFields[currentPage] || []).length > 0 && (
                      <div className="mt-4 p-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-left text-[11px] text-indigo-900">
                        <span className="font-bold block">
                          {(acroFormFields[currentPage] || []).length} Fillable Form Fields Detected
                        </span>
                        Click directly inside highlighted form fields on the page to fill them.
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-bold uppercase pb-1 border-b border-slate-100">
                  <span>Page {currentPage} Layers</span>
                  <span className="font-mono tabular-nums">{activePageAnnotations.length} items</span>
                </div>
                {activePageAnnotations.length === 0 &&
                activePageTexts.filter((t) => t.isModified || t.isDeleted).length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-[11px]">
                    No overlays or text edits on page {currentPage} yet.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activePageAnnotations.map((ann) => (
                      <div
                        key={ann.id}
                        onClick={() => setSelectedAnnId(ann.id)}
                        className={`p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          selectedAnnId === ann.id
                            ? 'border-indigo-500 bg-indigo-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800 capitalize truncate">
                            {ann.type}
                            {ann.shapeType ? ` (${ann.shapeType})` : ''}
                          </div>
                          {ann.content && !ann.content.startsWith('data:') && (
                            <div className="text-[10px] text-slate-500 truncate">{ann.content}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAnnotation(ann.id);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Layer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {activePageTexts
                      .filter((t) => t.isModified || t.isDeleted)
                      .map((txt) => (
                        <div
                          key={txt.id}
                          onClick={() => !txt.isDeleted && setEditingTextId(txt.id)}
                          className="p-2 rounded-lg border border-blue-200 bg-blue-50/50 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-blue-800 text-[11px]">
                              {txt.isDeleted ? 'Erased Text' : 'Edited Text'}
                            </div>
                            <div className="text-[10px] text-slate-600 truncate">
                              {txt.isDeleted ? txt.originalText : txt.currentText}
                            </div>
                          </div>
                          {!txt.isDeleted && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTextItem(txt.id);
                              }}
                              className="p-1 rounded text-slate-400 hover:text-rose-600"
                              title="Erase Text"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* 3. SIGNATURE CREATION MODAL */}
      {showSigModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <PenTool className="w-4 h-4 text-blue-600" />
                <span>Create Signature or Official Stamp</span>
              </h3>
              <button
                onClick={() => setShowSigModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-2 gap-2 text-xs font-bold">
              <button
                onClick={() => setSigType('draw')}
                className={`px-3 py-2 border-b-2 transition-colors ${
                  sigType === 'draw' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                }`}
              >
                Draw
              </button>
              <button
                onClick={() => setSigType('type')}
                className={`px-3 py-2 border-b-2 transition-colors ${
                  sigType === 'type' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                }`}
              >
                Type
              </button>
              <button
                onClick={() => setSigType('upload')}
                className={`px-3 py-2 border-b-2 transition-colors ${
                  sigType === 'upload' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                }`}
              >
                Upload
              </button>
              <button
                onClick={() => setSigType('stamp')}
                className={`px-3 py-2 border-b-2 transition-colors ${
                  sigType === 'stamp' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                }`}
              >
                Stamps
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Saved Signatures Reuse Bar */}
              {savedSignatures.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                    Saved Signatures (1-Click Insert)
                  </span>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {savedSignatures.map((sigUrl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => insertSignatureDataUrl(sigUrl)}
                        className="h-12 w-24 shrink-0 border border-slate-200 rounded-lg bg-slate-50 hover:border-blue-500 p-1 cursor-pointer transition-colors"
                        title="Click to insert saved signature"
                      >
                        <img src={sigUrl} alt={`Saved signature ${i + 1}`} className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Ink Color Swatches for Draw & Type */}
              {(sigType === 'draw' || sigType === 'type') && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">Ink Color:</span>
                  <div className="flex items-center gap-2">
                    {[
                      { hex: '#0f172a', label: 'Ink Black' },
                      { hex: '#1d4ed8', label: 'Royal Blue' },
                      { hex: '#334155', label: 'Slate Gray' },
                    ].map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setSigInkColor(swatch.hex)}
                        className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                          sigInkColor === swatch.hex ? 'border-slate-900 scale-115 ring-2 ring-blue-300' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                        title={swatch.label}
                      />
                    ))}
                  </div>
                </div>
              )}

              {sigType === 'draw' && (
                <div>
                  <p className="text-xs text-slate-500 mb-2">Draw your signature with your mouse or stylus:</p>
                  <canvas
                    ref={sigCanvasRef}
                    width={440}
                    height={160}
                    onMouseDown={(e) => {
                      const canvas = sigCanvasRef.current;
                      if (!canvas) return;
                      const ctx = canvas.getContext('2d');
                      if (!ctx) return;
                      const rect = canvas.getBoundingClientRect();
                      ctx.beginPath();
                      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                      ctx.strokeStyle = sigInkColor;
                      ctx.lineWidth = 2.5;
                      ctx.lineCap = 'round';
                      const onMove = (mv: MouseEvent) => {
                        ctx.lineTo(mv.clientX - rect.left, mv.clientY - rect.top);
                        ctx.stroke();
                      };
                      const onUp = () => {
                        window.removeEventListener('mousemove', onMove);
                        window.removeEventListener('mouseup', onUp);
                      };
                      window.addEventListener('mousemove', onMove);
                      window.addEventListener('mouseup', onUp);
                    }}
                    className="w-full h-40 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl cursor-crosshair"
                  />
                  <div className="flex justify-end mt-2">
                    <button
                      onClick={() => {
                        const canvas = sigCanvasRef.current;
                        const ctx = canvas?.getContext('2d');
                        if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 font-semibold"
                    >
                      Clear Pad
                    </button>
                  </div>
                </div>
              )}

              {sigType === 'type' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Your Full Name:</label>
                    <input
                      type="text"
                      value={sigTypedName}
                      onChange={(e) => setSigTypedName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {([
                      { id: 'cursive', label: 'Cursive' },
                      { id: 'serif', label: 'Serif' },
                      { id: 'sans', label: 'Clean Sans' },
                    ] as const).map((fs) => (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => setSigFontStyle(fs.id)}
                        className={`flex-1 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                          sigFontStyle === fs.id
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {fs.label}
                      </button>
                    ))}
                  </div>
                  <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center">
                    <span
                      className={`text-3xl font-semibold ${
                        sigFontStyle === 'cursive'
                          ? 'italic font-serif tracking-wide'
                          : sigFontStyle === 'serif'
                          ? 'italic font-serif'
                          : 'font-sans font-bold'
                      }`}
                      style={{ color: sigInkColor }}
                    >
                      {sigTypedName || 'Signature'}
                    </span>
                  </div>
                </div>
              )}

              {sigType === 'upload' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Upload a PNG or JPG image of your handwritten signature or company seal:
                  </p>
                  <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-6 text-center cursor-pointer bg-slate-50 transition-colors">
                    <Upload className="w-6 h-6 mx-auto text-blue-600 mb-2" />
                    <span className="text-xs font-bold text-slate-700">Choose Signature Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          const data = await readFileAsDataURL(f);
                          setSigUploadedUrl(data);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {sigUploadedUrl && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center">
                      <img src={sigUploadedUrl} alt="Uploaded signature" className="max-h-24 object-contain" />
                    </div>
                  )}
                </div>
              )}

              {sigType === 'stamp' && (
                <div className="grid grid-cols-2 gap-3">
                  {['APPROVED', 'CONFIDENTIAL', 'FINAL', 'DRAFT', 'PAID', 'RECEIVED'].map((st) => (
                    <button
                      key={st}
                      onClick={() => setSelectedStamp(st)}
                      className={`p-3 rounded-xl border-2 font-black text-sm tracking-wider transition-all ${
                        selectedStamp === st
                          ? 'border-red-600 bg-red-50 text-red-600 shadow-xs'
                          : 'border-slate-200 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowSigModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={applySignature}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/20"
              >
                Insert Signature
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
