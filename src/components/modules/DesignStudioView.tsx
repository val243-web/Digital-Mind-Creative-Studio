import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FlipHorizontal2,
  FlipVertical2,
  FolderPlus,
  Grid,
  Home,
  Image as ImageIcon,
  Italic,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  Redo2,
  Ruler,
  Shapes,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Undo2,
  Unlink2,
  Unlock,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  BrushPoint,
  Design,
  DesignElement,
  DesignFormatId,
  ImageAdjustments,
  LayerBlendMode,
  ReconstructionReport,
} from '../../types/studio';
import { createId, DESIGN_FORMATS, getFormatById } from '../../lib/formats';
import {
  DEFAULT_ADJUSTMENTS,
  estimateExportSizeKb,
  exportDesignAsJson,
  exportScene,
  renderSceneToCanvas,
} from '../../lib/exportEngine';
import { isShapeType, STUDIO_FONTS } from '../../lib/shapes';
import { inspectImportedFile } from '../../services/documentImport';
import { analyzeImageLocally, buildElementsFromReconstruction } from '../../services/imageAnalysis';
import { EditorialModal } from '../ui/Primitives';
import {
  CropRect,
  DesignCanvasStage,
  SelectionMarquee,
  SliceLine,
} from '../studio/DesignCanvasStage';
import { PhotoshopToolbar, ToolGlyph } from '../studio/PhotoshopToolbar';
import { PhotoshopColorPanel } from '../studio/PhotoshopColorPanel';
import {
  getGroupForTool,
  getSubToolDef,
  isSelectionTool,
  isShapeDrawTool,
  isStrokeTool,
  PHOTOSHOP_TOOL_GROUPS,
  StudioTool,
} from '../studio/photoshopTools';

// Réexport pour compatibilité totale avec CarouselStudioView
export { DesignCanvasStage } from '../studio/DesignCanvasStage';

interface HistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  elements: DesignElement[];
}

interface FilterPreset {
  id: string;
  label: string;
  adjustments: ImageAdjustments;
}

const FILTER_PRESETS: FilterPreset[] = [
  { id: 'orig', label: 'Original', adjustments: { ...DEFAULT_ADJUSTMENTS } },
  {
    id: 'bw',
    label: 'N&B éditorial',
    adjustments: { ...DEFAULT_ADJUSTMENTS, grayscale: 100, contrast: 118, brightness: 102 },
  },
  {
    id: 'warm',
    label: 'Chaud atelier',
    adjustments: { ...DEFAULT_ADJUSTMENTS, temperature: 28, saturation: 108, contrast: 106 },
  },
  {
    id: 'cool',
    label: 'Cinéma froid',
    adjustments: { ...DEFAULT_ADJUSTMENTS, temperature: -24, contrast: 114, saturation: 90 },
  },
  {
    id: 'sepia',
    label: 'Sépia archive',
    adjustments: { ...DEFAULT_ADJUSTMENTS, sepia: 68, contrast: 108, vignette: 24 },
  },
  {
    id: 'punch',
    label: 'Contraste fort',
    adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 138, saturation: 116 },
  },
  {
    id: 'soft',
    label: 'Flou doux',
    adjustments: { ...DEFAULT_ADJUSTMENTS, blur: 4, brightness: 105 },
  },
  {
    id: 'vignette',
    label: 'Vignette studio',
    adjustments: { ...DEFAULT_ADJUSTMENTS, vignette: 58, contrast: 110 },
  },
];

const BLEND_MODE_OPTIONS: Array<{ value: LayerBlendMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Produit' },
  { value: 'screen', label: 'Superposition' },
  { value: 'overlay', label: 'Incrustation' },
  { value: 'darken', label: 'Obscurcir' },
  { value: 'lighten', label: 'Éclaircir' },
];

export const DesignStudioView: React.FC = () => {
  const {
    db,
    activeDesignId,
    openDesign,
    addDesign,
    updateDesign,
    deleteDesign,
    duplicateDesign,
    addImportRecord,
    addReconstruction,
    updateBrandKit,
    recordExport,
    showToast,
    setRoute,
    updatePersonalization,
  } = useStudioStore();

  const currentDesign = db.designs.find((d) => d.id === activeDesignId) ?? db.designs[0] ?? null;
  const personalization = db.personalization;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [viewRotation, setViewRotation] = useState(0);
  const [showGrid, setShowGrid] = useState(db.settings.gridSnapDefault);
  const [showRulers, setShowRulers] = useState(personalization?.showRulers ?? true);
  const [lockRatio, setLockRatio] = useState(true);
  const [autoSelect, setAutoSelect] = useState(true);
  const [autoAnalyzeOnDrop, setAutoAnalyzeOnDrop] = useState(true);
  const [middleTab, setMiddleTab] = useState<'props' | 'adjust' | 'ai'>('props');
  const [bottomTab, setBottomTab] = useState<'layers' | 'channels' | 'history'>('layers');
  const [layerFilter, setLayerFilter] = useState<'all' | 'text' | 'image' | 'shape'>('all');
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [dragOverCanvas, setDragOverCanvas] = useState(false);

  // Photoshop toolbar state
  const [activeTool, setActiveTool] = useState<StudioTool>('move');
  const [groupSelection, setGroupSelection] = useState<Record<string, StudioTool>>({});
  const [foregroundColor, setForegroundColor] = useState(
    db.brandKit.colors[0]?.hex || '#4F0000'
  );
  const [backgroundColor, setBackgroundColor] = useState('#FFFFFF');
  const [brushSize, setBrushSize] = useState(16);
  const [brushOpacity, setBrushOpacity] = useState(1);
  const [gradientType, setGradientType] = useState<'linear' | 'radial'>('linear');
  const [quickMaskMode, setQuickMaskMode] = useState(false);
  const [screenMode, setScreenMode] = useState<'standard' | 'menus' | 'fullscreen'>('standard');
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Selection, Crop, Slices, Clone source
  const [selection, setSelection] = useState<SelectionMarquee | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [slices, setSlices] = useState<SliceLine[]>([]);
  const [cloneSource, setCloneSource] = useState<BrushPoint | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{
    file: File;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  // Export modal
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF' | 'JSON'>(
    db.settings.defaultExportFormat
  );
  const [exportQuality, setExportQuality] = useState(db.settings.defaultExportQuality);
  const [exportScale, setExportScale] = useState(1);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportCropMarks, setExportCropMarks] = useState(false);
  const [exporting, setExporting] = useState(false);

  // History
  const [historyPast, setHistoryPast] = useState<HistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistoryEntry[]>([]);
  const lastSnapshotRef = useRef<string>('');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const frameImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowRulers(personalization?.showRulers ?? true);
  }, [personalization?.showRulers]);

  useEffect(() => {
    if (currentDesign) {
      lastSnapshotRef.current = JSON.stringify(currentDesign.elements);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedId(null);
      setSelection(null);
      setCropRect(null);
      setSlices([]);
      setExportCropMarks(Boolean(currentDesign.showCropMarks));
    }
  }, [currentDesign?.id]);

  const setToolWithGroup = (tool: StudioTool) => {
    const grp = getGroupForTool(tool);
    setGroupSelection((prev) => ({ ...prev, [grp.id]: tool }));
    setActiveTool(tool);
    if (tool === 'crop' && currentDesign && !cropRect) {
      setCropRect({
        x: Math.round(currentDesign.width * 0.08),
        y: Math.round(currentDesign.height * 0.08),
        width: Math.round(currentDesign.width * 0.84),
        height: Math.round(currentDesign.height * 0.84),
      });
    } else if (tool !== 'crop') {
      setCropRect(null);
    }
    setStatusMessage(getSubToolDef(tool).description);
  };

  const pushHistory = (label = 'Modification') => {
    if (!currentDesign) return;
    const snap = lastSnapshotRef.current;
    if (!snap) return;
    const entry: HistoryEntry = {
      id: createId('hist'),
      label,
      timestamp: new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      elements: JSON.parse(snap),
    };
    setHistoryPast((prev) => [...prev.slice(-29), entry]);
    setHistoryFuture([]);
    lastSnapshotRef.current = JSON.stringify(currentDesign.elements);
  };

  const handleUndo = () => {
    if (!currentDesign || historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [
      {
        id: createId('hist'),
        label: previous.label,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        elements: currentDesign.elements,
      },
      ...prev,
    ]);
    lastSnapshotRef.current = JSON.stringify(previous.elements);
    updateDesign(currentDesign.id, { elements: previous.elements });
    setStatusMessage(`Annulé : ${previous.label}`);
  };

  const handleRedo = () => {
    if (!currentDesign || historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [
      ...prev,
      {
        id: createId('hist'),
        label: next.label,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        elements: currentDesign.elements,
      },
    ]);
    lastSnapshotRef.current = JSON.stringify(next.elements);
    updateDesign(currentDesign.id, { elements: next.elements });
    setStatusMessage(`Rétabli : ${next.label}`);
  };

  const restoreHistoryIndex = (index: number) => {
    if (!currentDesign) return;
    const target = historyPast[index];
    if (!target) return;
    setHistoryPast(historyPast.slice(0, index));
    lastSnapshotRef.current = JSON.stringify(target.elements);
    updateDesign(currentDesign.id, { elements: target.elements });
    showToast(`État restauré : ${target.label}.`, 'info');
  };

  const restoreElementFromHistory = (id: string) => {
    if (!currentDesign || historyPast.length === 0) {
      setStatusMessage('Aucun état précédent à restaurer pour ce calque.');
      return;
    }
    const oldest = historyPast[historyPast.length - 1];
    const prevEl = oldest.elements.find((e) => e.id === id);
    if (!prevEl) {
      setStatusMessage('Ce calque n’existait pas dans l’état précédent.');
      return;
    }
    updateElement(id, prevEl);
    setStatusMessage(`Calque « ${prevEl.name} » restauré.`);
  };

  const selectedElement = currentDesign?.elements.find((e) => e.id === selectedId) ?? null;

  const updateElement = (id: string, patch: Partial<DesignElement>) => {
    if (!currentDesign) return;
    const next = currentDesign.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
    updateDesign(currentDesign.id, { elements: next });
  };

  const updateAdjustments = (id: string, patch: Partial<ImageAdjustments>) => {
    const target = currentDesign?.elements.find((e) => e.id === id);
    if (!target) return;
    updateElement(id, {
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        ...(target.adjustments ?? {}),
        ...patch,
      },
    });
  };

  const applyFilterPreset = (preset: FilterPreset) => {
    if (!currentDesign) return;
    const target = selectedElement ?? currentDesign.elements.find((e) => e.type === 'image');
    if (!target) {
      showToast('Sélectionnez un calque sur le canevas pour appliquer ce filtre.', 'info');
      return;
    }
    pushHistory(`Filtre : ${preset.label}`);
    updateElement(target.id, { adjustments: { ...preset.adjustments } });
    showToast(`Filtre « ${preset.label} » appliqué.`, 'success');
  };

  const addElement = (el: DesignElement, historyLabel?: string) => {
    if (!currentDesign) return;
    pushHistory(historyLabel || `Ajout : ${el.name}`);
    updateDesign(currentDesign.id, { elements: [...currentDesign.elements, el] });
    setSelectedId(el.id);
  };

  const deleteElementById = (id: string) => {
    if (!currentDesign) return;
    pushHistory('Suppression de calque');
    updateDesign(currentDesign.id, {
      elements: currentDesign.elements.filter((e) => e.id !== id),
    });
    if (selectedId === id) setSelectedId(null);
  };

  const removeSelected = () => {
    if (selectedId) deleteElementById(selectedId);
  };

  const duplicateSelected = () => {
    if (!currentDesign || !selectedElement) return;
    const copy: DesignElement = {
      ...JSON.parse(JSON.stringify(selectedElement)),
      id: createId('el'),
      name: `${selectedElement.name} (copie)`,
      x: selectedElement.x + 28,
      y: selectedElement.y + 28,
    };
    addElement(copy, `Duplication : ${selectedElement.name}`);
  };

  const moveLayer = (id: string, dir: 'up' | 'down' | 'top' | 'bottom') => {
    if (!currentDesign) return;
    const idx = currentDesign.elements.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const next = [...currentDesign.elements];
    if (dir === 'top') {
      const [item] = next.splice(idx, 1);
      next.push(item);
    } else if (dir === 'bottom') {
      const [item] = next.splice(idx, 1);
      next.unshift(item);
    } else {
      const target = dir === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= next.length) return;
      [next[idx], next[target]] = [next[target], next[idx]];
    }
    pushHistory('Ordre des calques');
    updateDesign(currentDesign.id, { elements: next });
  };

  const toggleGroupSelected = () => {
    if (!currentDesign || !selectedElement) return;
    pushHistory(selectedElement.groupId ? 'Dégroupement' : 'Groupement');
    updateElement(selectedElement.id, {
      groupId: selectedElement.groupId ? undefined : 'grp-principal',
    });
  };

  const toggleRulers = () => {
    const next = !showRulers;
    setShowRulers(next);
    updatePersonalization({ showRulers: next });
  };

  // --- Analyse & Reconstruction IA Vision + repli local hors ligne ---
  const runAiVisionReconstruction = async (
    imageDataUrl: string,
    title: string,
    width: number,
    height: number,
    useLocalOnly = false
  ) => {
    setBusyMessage(
      useLocalOnly ? 'Analyse locale des zones et couleurs…' : 'Analyse IA Vision des calques…'
    );
    try {
      let report: ReconstructionReport | null = null;
      let usedAi = false;

      if (!useLocalOnly && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(imageDataUrl)) {
        try {
          const resp = await fetch('/api/ai/reconstruct', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageDataUrl, width, height, sourceTitle: title }),
          });
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data.elements) && data.elements.length > 0) {
              report = {
                id: createId('rec'),
                sourceTitle: title,
                sourceImageUrl: imageDataUrl,
                width,
                height,
                backgroundColor: data.backgroundColor || '#FFFFFF',
                dominantColors: Array.isArray(data.dominantColors) ? data.dominantColors : ['#171717'],
                detectedElements: data.elements,
                analysisNotes: data.summary || 'Analyse IA Vision complétée.',
                analyzedAt: new Date().toISOString(),
              };
              usedAi = true;
            }
          }
        } catch {
          // Repli silencieux sur l'analyse locale
        }
      }

      if (!report) {
        report = await analyzeImageLocally(imageDataUrl, title, width, height);
      }

      addReconstruction(report);
      const rebuilt: Design = {
        id: createId('des'),
        title: `${title} (Calques)`,
        formatId: 'custom',
        width: Math.min(4000, Math.max(300, width)),
        height: Math.min(4000, Math.max(300, height)),
        backgroundColor: report.backgroundColor || '#FFFFFF',
        elements: buildElementsFromReconstruction(report),
        tags: [usedAi ? 'IA Vision' : 'Analyse locale', 'Reconstruit'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      addDesign(rebuilt);
      openDesign(rebuilt.id);
      setBottomTab('layers');
      setMiddleTab('props');
      showToast(
        usedAi
          ? `IA Vision : ${report.detectedElements.length} calque(s) éditable(s) reconstruit(s).`
          : `Analyse locale : ${report.detectedElements.length} zone(s) reconstruite(s) dans un nouvel onglet.`,
        'success'
      );
      setStatusMessage(
        usedAi
          ? 'Reconstruction IA Vision terminée.'
          : 'Reconstruction locale terminée (hors ligne).'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Impossible d’analyser ce visuel.',
        'error'
      );
    } finally {
      setBusyMessage(null);
      setPendingPhoto(null);
    }
  };

  // Analyser directement le document actuellement ouvert dans le studio
  const analyzeCurrentCanvasWithAi = async (localOnly = false) => {
    if (!currentDesign) return;
    setBusyMessage('Capture du canevas en cours…');
    try {
      const canvas = await renderSceneToCanvas(
        currentDesign.width,
        currentDesign.height,
        currentDesign.backgroundColor,
        currentDesign.elements,
        { scale: Math.min(1, 1024 / Math.max(currentDesign.width, currentDesign.height)) }
      );
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      await runAiVisionReconstruction(
        dataUrl,
        `${currentDesign.title} (IA)`,
        currentDesign.width,
        currentDesign.height,
        localOnly
      );
    } catch {
      setBusyMessage(null);
      showToast('Erreur lors de la capture du canevas.', 'error');
    }
  };

  // Extraire automatiquement la palette du document courant vers le Brand Kit
  const extractPaletteToBrandKit = async () => {
    if (!currentDesign) return;
    setBusyMessage('Extraction de la palette chromatique…');
    try {
      const canvas = await renderSceneToCanvas(
        currentDesign.width,
        currentDesign.height,
        currentDesign.backgroundColor,
        currentDesign.elements,
        { scale: 0.25 }
      );
      const report = await analyzeImageLocally(
        canvas.toDataURL('image/png'),
        currentDesign.title,
        currentDesign.width,
        currentDesign.height
      );
      if (report.dominantColors.length > 0) {
        const nextColors = [
          ...db.brandKit.colors,
          ...report.dominantColors
            .filter((hex: string) => !db.brandKit.colors.some((c) => c.hex.toLowerCase() === hex.toLowerCase()))
            .slice(0, 4)
            .map((hex: string, i: number) => ({
              id: createId('col'),
              name: `${currentDesign.title.slice(0, 12)} ${i + 1}`,
              hex,
              role: 'Accent' as const,
            })),
        ];
        updateBrandKit({ colors: nextColors });
        showToast(`${report.dominantColors.length} couleur(s) extraite(s) vers le Brand Kit.`, 'success');
      }
    } finally {
      setBusyMessage(null);
    }
  };

  // Auto-amélioration contraste / netteté en 1 clic
  const autoEnhanceSelectedOrImage = () => {
    if (!currentDesign) return;
    const target = selectedElement ?? currentDesign.elements.find((e) => e.type === 'image');
    if (!target) {
      showToast('Sélectionnez une image ou un calque à optimiser.', 'info');
      return;
    }
    pushHistory('Amélioration auto');
    updateElement(target.id, {
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        brightness: 106,
        contrast: 118,
        saturation: 110,
      },
    });
    showToast(`« ${target.name} » optimisé automatiquement.`, 'success');
  };

  // Import intelligent (JSON / PSD / SVG / Photo avec Analyse Auto)
  const handleDirectStudioImport = async (file: File) => {
    setBusyMessage(`Analyse du fichier ${file.name}…`);
    try {
      const parsed = await inspectImportedFile(file);
      addImportRecord(parsed.record);

      // JSON / PSD / SVG -> reconstruction immédiate en calques éditables !
      if (
        (parsed.record.format === 'JSON' ||
          parsed.record.format === 'PSD' ||
          parsed.record.format === 'SVG') &&
        parsed.extractedElements.length > 0
      ) {
        const d: Design = {
          id: createId('des'),
          title: parsed.suggestedTitle || file.name.replace(/\.[^.]+$/, ''),
          formatId: 'custom',
          width: Math.min(4000, Math.max(300, parsed.record.width)),
          height: Math.min(4000, Math.max(300, parsed.record.height)),
          backgroundColor: parsed.backgroundColor || '#FFFFFF',
          elements: parsed.extractedElements,
          tags: [parsed.record.format, 'Reconstruit'],
          sourceImportId: parsed.record.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        addDesign(d);
        openDesign(d.id);
        setBottomTab('layers');
        showToast(
          `${parsed.extractedElements.length} calque(s) ${parsed.record.format} importé(s) et éditable(s).`,
          'success'
        );
        return;
      }

      // Image (PNG/JPEG/WebP/BMP) -> propose ou lance directement l'analyse IA Vision
      if (parsed.record.previewUrl) {
        if (autoAnalyzeOnDrop) {
          setPendingPhoto({
            file,
            previewUrl: parsed.record.previewUrl,
            width: parsed.record.width,
            height: parsed.record.height,
          });
        } else {
          insertImageAsLayer(file.name, parsed.record.previewUrl, parsed.record.width, parsed.record.height);
        }
        return;
      }

      showToast(parsed.record.reportSummary, 'error');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erreur lors de l’importation du fichier.',
        'error'
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const insertImageAsLayer = (name: string, src: string, imgW: number, imgH: number) => {
    if (!currentDesign) return;
    const ratio = Math.min(
      (currentDesign.width * 0.8) / Math.max(1, imgW),
      (currentDesign.height * 0.78) / Math.max(1, imgH)
    );
    const w = Math.max(80, Math.round(imgW * ratio));
    const h = Math.max(80, Math.round(imgH * ratio));
    addElement(
      {
        id: createId('el'),
        type: 'image',
        name: name.slice(0, 28),
        x: Math.round((currentDesign.width - w) / 2),
        y: Math.round((currentDesign.height - h) / 2),
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src,
        objectFit: 'contain',
      },
      `Image : ${name.slice(0, 18)}`
    );
    setPendingPhoto(null);
    showToast('Image insérée comme calque.', 'success');
  };

  // Actions de sélection & recadrage
  const fillSelectionAsLayer = () => {
    if (!selection || !currentDesign) return;
    addElement(
      {
        id: createId('el'),
        type: selection.kind === 'ellipse' ? 'circle' : 'rect',
        name: 'Remplissage sélection',
        x: selection.x,
        y: selection.y,
        width: Math.max(16, selection.width),
        height: Math.max(16, selection.height),
        rotation: 0,
        opacity: brushOpacity,
        visible: true,
        locked: false,
        fill: foregroundColor,
      },
      'Remplissage sélection'
    );
    showToast('Zone remplie dans un nouveau calque.', 'success');
  };

  const applyCropRect = (rect: CropRect) => {
    if (!currentDesign) return;
    pushHistory('Recadrage');
    const nextElements = currentDesign.elements.map((el) => ({
      ...el,
      x: Math.round(el.x - rect.x),
      y: Math.round(el.y - rect.y),
    }));
    updateDesign(currentDesign.id, {
      formatId: 'custom',
      width: Math.max(120, rect.width),
      height: Math.max(120, rect.height),
      elements: nextElements,
    });
    setCropRect(null);
    setSelection(null);
    setToolWithGroup('move');
    showToast(`Canevas recadré en ${rect.width} × ${rect.height} px.`, 'success');
  };

  const setCropPresetRatio = (ratio: number | null) => {
    if (!currentDesign) return;
    if (!ratio) {
      setCropRect({
        x: Math.round(currentDesign.width * 0.08),
        y: Math.round(currentDesign.height * 0.08),
        width: Math.round(currentDesign.width * 0.84),
        height: Math.round(currentDesign.height * 0.84),
      });
      return;
    }
    const maxW = currentDesign.width * 0.9;
    const maxH = currentDesign.height * 0.9;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    setCropRect({
      x: Math.round((currentDesign.width - w) / 2),
      y: Math.round((currentDesign.height - h) / 2),
      width: Math.round(w),
      height: Math.round(h),
    });
  };

  const handleFillFrameImage = async (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl || !currentDesign) return;
      if (selectedElement && selectedElement.isFrame) {
        updateElement(selectedElement.id, { src: dataUrl, fill: 'transparent' });
        pushHistory('Image dans cadre');
        showToast('Image insérée dans le cadre.', 'success');
      } else {
        insertImageAsLayer(file.name, dataUrl, 800, 600);
      }
    };
    reader.readAsDataURL(file);
  };

  // Raccourcis clavier Photoshop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd') {
        e.preventDefault();
        if (selection) {
          setSelection(null);
          setStatusMessage('Sélection effacée.');
        } else if (selectedElement) {
          duplicateSelected();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'a' && currentDesign) {
        e.preventDefault();
        setSelection({ kind: 'rect', x: 0, y: 0, width: currentDesign.width, height: currentDesign.height });
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const map: Record<string, StudioTool> = {
          v: 'move',
          m: 'rect_marquee',
          l: 'mag_lasso',
          w: 'quick_select',
          c: 'crop',
          k: 'frame',
          i: 'eyedropper',
          j: 'spot_healing',
          b: 'brush',
          s: 'clone_stamp',
          y: 'history_brush',
          e: 'eraser',
          g: 'gradient',
          o: 'dodge',
          p: 'pen',
          t: 'text_h',
          a: 'path_select',
          u: 'rect_shape',
          h: 'hand',
          z: 'zoom_tool',
        };
        if (map[key]) {
          e.preventDefault();
          setToolWithGroup(map[key]);
          return;
        }
        if (key === 'd') {
          setForegroundColor('#000000');
          setBackgroundColor('#FFFFFF');
          return;
        }
        if (key === 'x') {
          setForegroundColor(backgroundColor);
          setBackgroundColor(foregroundColor);
          return;
        }
        if (key === 'q') {
          setQuickMaskMode((v) => !v);
          return;
        }
        if (key === 'f') {
          setScreenMode((m) => (m === 'standard' ? 'menus' : m === 'menus' ? 'fullscreen' : 'standard'));
          return;
        }
        if (key === 'r') {
          toggleRulers();
          return;
        }
        if (e.key === '[') setBrushSize((s) => Math.max(2, s - 4));
        if (e.key === ']') setBrushSize((s) => Math.min(120, s + 4));
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement && !selectedElement.locked) {
        e.preventDefault();
        removeSelected();
        return;
      }

      if (selectedElement && !selectedElement.locked) {
        const step = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowLeft') updateElement(selectedElement.id, { x: selectedElement.x - step });
        if (e.key === 'ArrowRight') updateElement(selectedElement.id, { x: selectedElement.x + step });
        if (e.key === 'ArrowUp') updateElement(selectedElement.id, { y: selectedElement.y - step });
        if (e.key === 'ArrowDown') updateElement(selectedElement.id, { y: selectedElement.y + step });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleFormatChange = (fmtId: DesignFormatId) => {
    if (!currentDesign) return;
    const fmt = getFormatById(fmtId);
    updateDesign(currentDesign.id, {
      formatId: fmtId,
      width: fmtId === 'custom' ? currentDesign.width : fmt.width,
      height: fmtId === 'custom' ? currentDesign.height : fmt.height,
    });
  };

  const handleCreateNew = () => {
    const d: Design = {
      id: createId('des'),
      title: `Composition ${db.designs.length + 1}`,
      formatId: 'ig_portrait',
      width: 1080,
      height: 1350,
      backgroundColor: '#FFFFFF',
      tags: ['Nouveau'],
      dpi: 72,
      colorProfile: 'RGB',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: [
        {
          id: createId('el'),
          type: 'text',
          name: 'Titre',
          x: 84,
          y: 160,
          width: 900,
          height: 180,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Titre principal',
          fontSize: 88,
          fontFamily: 'Cormorant Garamond',
          fontWeight: 600,
          textAlign: 'left',
          fill: '#171717',
          lineHeight: 1.1,
        },
      ],
    };
    addDesign(d);
    showToast('Nouveau document créé.', 'success');
  };

  const handleNewEmptyLayer = () => {
    if (!currentDesign) return;
    addElement(
      {
        id: createId('el'),
        type: 'rect',
        name: `Calque ${currentDesign.elements.length + 1}`,
        x: Math.round(currentDesign.width * 0.25),
        y: Math.round(currentDesign.height * 0.25),
        width: Math.round(currentDesign.width * 0.5),
        height: Math.round(currentDesign.height * 0.25),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: foregroundColor,
      },
      'Nouveau calque'
    );
  };

  const handleExport = async () => {
    if (!currentDesign) return;
    setExporting(true);
    try {
      if (exportFormat === 'JSON') {
        exportDesignAsJson(currentDesign);
        recordExport({
          itemTitle: currentDesign.title,
          kind: 'Design',
          format: 'JSON',
          dimensions: `${currentDesign.width} × ${currentDesign.height}`,
          quality: 100,
        });
        setExportOpen(false);
        showToast('Fichier JSON éditable téléchargé (.design.json).', 'success');
        return;
      }

      await exportScene({
        title: currentDesign.title,
        format: exportFormat,
        width: currentDesign.width,
        height: currentDesign.height,
        backgroundColor: currentDesign.backgroundColor,
        elements: currentDesign.elements,
        quality: exportQuality / 100,
        scale: exportScale,
        transparentBg: exportTransparent,
        showCropMarks: exportCropMarks,
        bleedPx: currentDesign.bleedPx ?? 35,
      });
      recordExport({
        itemTitle: currentDesign.title,
        kind: 'Design',
        format: exportFormat,
        dimensions: `${Math.round(currentDesign.width * exportScale)} × ${Math.round(
          currentDesign.height * exportScale
        )}`,
        quality: exportQuality,
      });
      setExportOpen(false);
      showToast(`Export ${exportFormat} téléchargé.`, 'success');
    } finally {
      setExporting(false);
    }
  };

  if (!currentDesign) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-neutral-500 mb-4">Aucun design dans votre espace.</p>
        <button
          type="button"
          onClick={handleCreateNew}
          className="px-5 py-2.5 text-sm font-medium bg-[var(--color-dm-burgundy)] text-white cursor-pointer"
        >
          Créer mon premier design
        </button>
      </div>
    );
  }

  const activeToolDef = getSubToolDef(activeTool);
  const currentAdj = selectedElement?.adjustments ?? DEFAULT_ADJUSTMENTS;
  const estimatedKb =
    exportFormat === 'JSON'
      ? Math.max(1, Math.round(JSON.stringify(currentDesign.elements).length / 1024))
      : estimateExportSizeKb(currentDesign.width, currentDesign.height, exportFormat, exportQuality, exportScale);

  const filteredLayers = [...currentDesign.elements].reverse().filter((el) => {
    if (layerFilter === 'text') return el.type === 'text';
    if (layerFilter === 'image') return el.type === 'image' || el.isFrame;
    if (layerFilter === 'shape') return isShapeType(el.type) || el.type === 'path' || el.type === 'line';
    return true;
  });

  // Menus complets Photoshop + IA Studio
  const menuDefs: Array<{
    id: string;
    label: string;
    items: Array<{ label: string; action: () => void; disabled?: boolean }>;
  }> = [
    {
      id: 'file',
      label: 'Fichier',
      items: [
        { label: 'Nouveau document', action: handleCreateNew },
        { label: 'Importer JSON / PSD / SVG / Photo…', action: () => importInputRef.current?.click() },
        { label: 'Dupliquer le document', action: () => duplicateDesign(currentDesign.id) },
        { label: 'Exporter JSON éditable (.json)', action: () => exportDesignAsJson(currentDesign) },
        { label: 'Exporter sous (PNG / WebP / PDF)…', action: () => setExportOpen(true) },
      ],
    },
    {
      id: 'edit',
      label: 'Édition',
      items: [
        { label: 'Annuler (Ctrl+Z)', action: handleUndo, disabled: historyPast.length === 0 },
        { label: 'Rétablir (Ctrl+Y)', action: handleRedo, disabled: historyFuture.length === 0 },
        { label: 'Dupliquer le calque (Ctrl+D)', action: duplicateSelected, disabled: !selectedElement },
        { label: 'Supprimer le calque', action: removeSelected, disabled: !selectedElement || selectedElement.locked },
        { label: 'Remplir la sélection', action: fillSelectionAsLayer, disabled: !selection },
      ],
    },
    {
      id: 'image',
      label: 'Image',
      items: [
        { label: 'Auto-contraste & netteté (IA)', action: autoEnhanceSelectedOrImage },
        { label: 'Outil Recadrage (C)', action: () => setToolWithGroup('crop') },
        { label: 'Miroir horizontal', action: () => selectedElement && updateElement(selectedElement.id, { flipX: !selectedElement.flipX }), disabled: !selectedElement },
        { label: 'Miroir vertical', action: () => selectedElement && updateElement(selectedElement.id, { flipY: !selectedElement.flipY }), disabled: !selectedElement },
      ],
    },
    {
      id: 'layer',
      label: 'Calque',
      items: [
        { label: 'Nouveau calque', action: handleNewEmptyLayer },
        { label: 'Mettre au premier plan', action: () => selectedElement && moveLayer(selectedElement.id, 'top'), disabled: !selectedElement },
        { label: 'Mettre à l’arrière-plan', action: () => selectedElement && moveLayer(selectedElement.id, 'bottom'), disabled: !selectedElement },
        { label: selectedElement?.maskEnabled ? 'Retirer le masque' : 'Appliquer un masque', action: () => selectedElement && updateElement(selectedElement.id, { maskEnabled: !selectedElement.maskEnabled, maskShape: selectedElement.maskShape || 'rounded' }), disabled: !selectedElement },
        { label: selectedElement?.groupId ? 'Dégrouper' : 'Grouper', action: toggleGroupSelected, disabled: !selectedElement },
      ],
    },
    {
      id: 'type',
      label: 'Texte',
      items: [
        { label: 'Texte horizontal (T)', action: () => setToolWithGroup('text_h') },
        { label: 'Texte vertical', action: () => setToolWithGroup('text_v') },
        { label: 'Gras / Normal', action: () => selectedElement?.type === 'text' && updateElement(selectedElement.id, { fontWeight: (selectedElement.fontWeight ?? 400) >= 600 ? 400 : 700 }), disabled: selectedElement?.type !== 'text' },
        { label: 'Majuscules / Normal', action: () => selectedElement?.type === 'text' && updateElement(selectedElement.id, { textTransform: selectedElement.textTransform === 'uppercase' ? 'none' : 'uppercase' }), disabled: selectedElement?.type !== 'text' },
      ],
    },
    {
      id: 'select',
      label: 'Sélection',
      items: [
        { label: 'Tout sélectionner (Ctrl+A)', action: () => setSelection({ kind: 'rect', x: 0, y: 0, width: currentDesign.width, height: currentDesign.height }) },
        { label: 'Désélectionner (Ctrl+D)', action: () => setSelection(null), disabled: !selection },
        { label: 'Remplir dans un calque', action: fillSelectionAsLayer, disabled: !selection },
        { label: quickMaskMode ? 'Quitter Masque rapide (Q)' : 'Mode Masque rapide (Q)', action: () => setQuickMaskMode((v) => !v) },
      ],
    },
    {
      id: 'filter',
      label: 'Filtre',
      items: FILTER_PRESETS.map((p) => ({ label: p.label, action: () => applyFilterPreset(p) })),
    },
    {
      id: 'view',
      label: 'Affichage',
      items: [
        { label: showGrid ? 'Masquer la grille' : 'Afficher la grille', action: () => setShowGrid((v) => !v) },
        { label: showRulers ? 'Masquer les règles (R)' : 'Afficher les règles (R)', action: toggleRulers },
        { label: 'Zoom 100 %', action: () => { setZoom(1); setViewRotation(0); } },
        { label: 'Mode d’écran suivant (F)', action: () => setScreenMode((m) => (m === 'standard' ? 'menus' : m === 'menus' ? 'fullscreen' : 'standard')) },
      ],
    },
    {
      id: 'ai',
      label: 'IA Studio',
      items: [
        { label: 'Analyser & reconstruire ce visuel (IA Vision)', action: () => analyzeCurrentCanvasWithAi(false) },
        { label: 'Analyse locale hors ligne (calques)', action: () => analyzeCurrentCanvasWithAi(true) },
        { label: 'Auto-optimiser contraste & netteté', action: autoEnhanceSelectedOrImage },
        { label: 'Extraire palette vers Brand Kit', action: extractPaletteToBrandKit },
        { label: 'Ouvrir Reconstruction Studio', action: () => setRoute('reconstruct') },
      ],
    },
    {
      id: 'window',
      label: 'Fenêtre',
      items: [
        { label: 'Panneau Propriétés', action: () => setMiddleTab('props') },
        { label: 'Panneau Réglages', action: () => setMiddleTab('adjust') },
        { label: 'Panneau IA & Auto', action: () => setMiddleTab('ai') },
        { label: 'Panneau Calques', action: () => setBottomTab('layers') },
        { label: 'Panneau Historique', action: () => setBottomTab('history') },
        { label: 'Personnaliser la barre d’outils…', action: () => setCustomizeOpen(true) },
      ],
    },
    {
      id: 'help',
      label: 'Aide',
      items: [
        { label: 'Raccourcis Photoshop & astuces', action: () => setHelpOpen(true) },
        { label: 'Thème & couleurs personnalisées', action: () => setRoute('personalize') },
      ],
    },
  ];

  // Barre d'options contextuelle (style exact de la capture Photoshop, thème clair/sombre)
  const renderOptionsBar = () => (
    <div className="bg-white dark:bg-[#2F2F2F] text-[#171717] dark:text-[#E5E5E5] border-b border-[#E5E5E5] dark:border-[#1E1E1E] px-2.5 min-h-[36px] py-1 flex items-center gap-2.5 overflow-x-auto text-[11px] shrink-0">
      <button
        type="button"
        onClick={() => setRoute('dashboard')}
        title="Tableau de bord"
        className="p-1 text-neutral-500 hover:text-[var(--color-dm-burgundy)] cursor-pointer shrink-0"
      >
        <Home className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#E5E5E5] dark:border-[#4B4B4B] shrink-0 text-[var(--color-dm-burgundy)] dark:text-white">
        <ToolGlyph tool={activeTool} size={15} />
        <span className="font-semibold text-[#171717] dark:text-white">{activeToolDef.label}</span>
      </div>

      {/* Déplacement / Plan de travail / Sélection de tracé */}
      {(activeTool === 'move' || activeTool === 'artboard' || activeTool === 'path_select' || activeTool === 'direct_select') && (
        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1 cursor-pointer text-neutral-600 dark:text-[#C8C8C8]">
            <input
              type="checkbox"
              checked={autoSelect}
              onChange={(e) => setAutoSelect(e.target.checked)}
              className="accent-[var(--color-dm-burgundy)]"
            />
            Sélection auto
          </label>
          {selectedElement && (
            <div className="flex items-center gap-0.5 pl-2 border-l border-[#E5E5E5] dark:border-[#4B4B4B]">
              <button type="button" onClick={() => updateElement(selectedElement.id, { x: 40 })} title="Aligner à gauche" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignStartVertical className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => updateElement(selectedElement.id, { x: Math.round((currentDesign.width - selectedElement.width) / 2) })} title="Centrer horizontalement" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignCenterVertical className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => updateElement(selectedElement.id, { x: currentDesign.width - selectedElement.width - 40 })} title="Aligner à droite" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignEndVertical className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => updateElement(selectedElement.id, { y: 40 })} title="Aligner en haut" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignStartHorizontal className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => updateElement(selectedElement.id, { y: Math.round((currentDesign.height - selectedElement.height) / 2) })} title="Centrer verticalement" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignCenterHorizontal className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => updateElement(selectedElement.id, { y: currentDesign.height - selectedElement.height - 40 })} title="Aligner en bas" className="p-1 hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"><AlignEndHorizontal className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>
      )}

      {/* Options Sélection */}
      {isSelectionTool(activeTool) && (
        <div className="flex items-center gap-2 shrink-0">
          {selection ? (
            <>
              <span className="font-mono text-[var(--color-dm-burgundy)] dark:text-[#9EC5FE]">
                {selection.width}×{selection.height} px
              </span>
              <button type="button" onClick={fillSelectionAsLayer} className="px-2 py-0.5 bg-[var(--color-dm-burgundy)] text-white cursor-pointer">
                Remplir (calque)
              </button>
              <button type="button" onClick={() => applyCropRect({ x: selection.x, y: selection.y, width: selection.width, height: selection.height })} className="px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] cursor-pointer">
                Recadrer
              </button>
              <button type="button" onClick={() => setSelection(null)} className="px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] cursor-pointer">
                Désélectionner
              </button>
            </>
          ) : (
            <span className="text-neutral-500 dark:text-[#A8A8A8]">
              Glissez sur le canevas ou cliquez un calque. Clic droit sur l’icône pour changer de forme de sélection.
            </span>
          )}
        </div>
      )}

      {/* Options Recadrage */}
      {activeTool === 'crop' && (
        <div className="flex items-center gap-1.5 shrink-0">
          {[{ l: 'Libre', r: null }, { l: '1:1', r: 1 }, { l: '4:5', r: 4 / 5 }, { l: '16:9', r: 16 / 9 }, { l: '9:16', r: 9 / 16 }].map((opt) => (
            <button key={opt.l} type="button" onClick={() => setCropPresetRatio(opt.r)} className="px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] hover:border-[var(--color-dm-burgundy)] cursor-pointer">
              {opt.l}
            </button>
          ))}
          {cropRect && (
            <>
              <button type="button" onClick={() => applyCropRect(cropRect)} className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-600 text-white cursor-pointer ml-1">
                <Check className="w-3 h-3" /> Appliquer
              </button>
              <button type="button" onClick={() => { setCropRect(null); setToolWithGroup('move'); }} className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] cursor-pointer">
                <X className="w-3 h-3" /> Annuler
              </button>
            </>
          )}
        </div>
      )}

      {/* Options Pinceau / Correcteur / Tampon / Gomme */}
      {(isStrokeTool(activeTool) || activeTool === 'freeform_pen') && (
        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-1.5">
            <span className="text-neutral-500 dark:text-[#A8A8A8]">Taille</span>
            <input type="range" min={2} max={100} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="w-20 accent-[var(--color-dm-burgundy)]" />
            <span className="font-mono w-8">{brushSize}px</span>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-neutral-500 dark:text-[#A8A8A8]">Opacité</span>
            <input type="range" min={0.1} max={1} step={0.05} value={brushOpacity} onChange={(e) => setBrushOpacity(Number(e.target.value))} className="w-16 accent-[var(--color-dm-burgundy)]" />
            <span className="font-mono w-8">{Math.round(brushOpacity * 100)}%</span>
          </label>
          <input type="color" value={foregroundColor} onChange={(e) => setForegroundColor(e.target.value)} className="w-6 h-5 border border-[#D4D4D4] cursor-pointer" />
          {activeTool === 'clone_stamp' && (
            <span className="text-[var(--color-dm-burgundy)] dark:text-[#9EC5FE]">
              {cloneSource ? `Source ${cloneSource.x},${cloneSource.y}` : 'Alt+clic pour source'}
            </span>
          )}
        </div>
      )}

      {/* Options Dégradé / Pot de peinture */}
      {(activeTool === 'gradient' || activeTool === 'paint_bucket') && (
        <div className="flex items-center gap-2 shrink-0">
          {activeTool === 'gradient' && (
            <div className="flex border border-[#D4D4D4] dark:border-[#555]">
              <button type="button" onClick={() => setGradientType('linear')} className={`px-2 py-0.5 cursor-pointer ${gradientType === 'linear' ? 'bg-[var(--color-dm-burgundy)] text-white' : ''}`}>Linéaire</button>
              <button type="button" onClick={() => setGradientType('radial')} className={`px-2 py-0.5 cursor-pointer ${gradientType === 'radial' ? 'bg-[var(--color-dm-burgundy)] text-white' : ''}`}>Radial</button>
            </div>
          )}
          <input type="color" value={foregroundColor} onChange={(e) => setForegroundColor(e.target.value)} className="w-6 h-5 border border-[#D4D4D4] cursor-pointer" />
          <span>→</span>
          <input type="color" value={backgroundColor} onChange={(e) => setBackgroundColor(e.target.value)} className="w-6 h-5 border border-[#D4D4D4] cursor-pointer" />
        </div>
      )}

      {/* Options Cadre */}
      {activeTool === 'frame' && (
        <button type="button" onClick={() => frameImageInputRef.current?.click()} className="px-2.5 py-0.5 bg-[var(--color-dm-burgundy)] text-white cursor-pointer shrink-0">
          Insérer une image dans le cadre…
        </button>
      )}

      {/* Options Formes (Fond + Contour + Épaisseur + Style) */}
      {(isShapeDrawTool(activeTool) || (selectedElement && (isShapeType(selectedElement.type) || selectedElement.type === 'path'))) && (
        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1 cursor-pointer" title="Couleur de fond (remplissage)">
            <span className="text-neutral-500 dark:text-[#A8A8A8]">Fond</span>
            <input
              type="color"
              value={
                selectedElement && selectedElement.fill && selectedElement.fill !== 'transparent'
                  ? selectedElement.fill
                  : foregroundColor
              }
              onChange={(e) => {
                setForegroundColor(e.target.value);
                if (selectedElement && (isShapeType(selectedElement.type) || selectedElement.type === 'path')) {
                  updateElement(selectedElement.id, { fill: e.target.value, gradientEnabled: false });
                }
              }}
              className="w-6 h-5 border border-[#D4D4D4] cursor-pointer"
            />
          </label>
          {selectedElement && (isShapeType(selectedElement.type) || selectedElement.type === 'path') && (
            <>
              <button
                type="button"
                onClick={() => updateElement(selectedElement.id, { fill: 'transparent', gradientEnabled: false })}
                className="px-1.5 py-0.5 border border-[#D4D4D4] dark:border-[#555] text-[10px] cursor-pointer"
                title="Fond transparent"
              >
                Sans fond
              </button>
              <label className="inline-flex items-center gap-1 cursor-pointer pl-1.5 border-l border-[#E5E5E5] dark:border-[#4B4B4B]" title="Couleur de bord (contour)">
                <span className="text-neutral-500 dark:text-[#A8A8A8]">Bord</span>
                <input
                  type="color"
                  value={selectedElement.stroke && selectedElement.stroke !== 'transparent' ? selectedElement.stroke : '#171717'}
                  onChange={(e) =>
                    updateElement(selectedElement.id, {
                      stroke: e.target.value,
                      strokeWidth: Math.max(1, selectedElement.strokeWidth ?? 4),
                    })
                  }
                  className="w-6 h-5 border border-[#D4D4D4] cursor-pointer"
                />
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={selectedElement.strokeWidth ?? 0}
                onChange={(e) =>
                  updateElement(selectedElement.id, {
                    strokeWidth: Math.max(0, Number(e.target.value) || 0),
                    stroke: selectedElement.stroke || '#171717',
                  })
                }
                title="Épaisseur du contour (px)"
                className="w-12 px-1 py-0.5 font-mono border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]"
              />
              <select
                value={selectedElement.strokeDash || 'solid'}
                onChange={(e) =>
                  updateElement(selectedElement.id, {
                    strokeDash: e.target.value as DesignElement['strokeDash'],
                  })
                }
                className="px-1 py-0.5 border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]"
              >
                <option value="solid">Plein</option>
                <option value="dashed">Tirets</option>
                <option value="dotted">Pointillés</option>
              </select>
            </>
          )}
        </div>
      )}

      {/* Options Texte / Plume / Retouche / Zoom */}
      {(activeTool === 'text_h' || activeTool === 'text_v') && (
        <span className="text-neutral-500 dark:text-[#A8A8A8] shrink-0">Cliquez sur le canevas pour saisir un texte ({activeTool === 'text_v' ? 'vertical' : 'horizontal'}).</span>
      )}
      {activeTool === 'pen' && (
        <span className="text-neutral-500 dark:text-[#A8A8A8] shrink-0">Cliquez pour placer les ancres · Entrée pour terminer.</span>
      )}
      {(activeTool === 'hand' || activeTool === 'rotate_view' || activeTool === 'zoom_tool') && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => { setZoom(1); setViewRotation(0); }} className="px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] cursor-pointer">100 %</button>
          <button type="button" onClick={() => setZoom(0.75)} className="px-2 py-0.5 border border-[#D4D4D4] dark:border-[#555] cursor-pointer">Adapter</button>
        </div>
      )}

      {/* Bouton rapide IA + Analyse auto à droite de la barre d'options */}
      <div className="ml-auto flex items-center gap-2 pl-3 border-l border-[#E5E5E5] dark:border-[#4B4B4B] shrink-0">
        <label className="hidden xl:inline-flex items-center gap-1.5 cursor-pointer text-neutral-500 dark:text-[#A8A8A8]">
          <input
            type="checkbox"
            checked={autoAnalyzeOnDrop}
            onChange={(e) => setAutoAnalyzeOnDrop(e.target.checked)}
            className="accent-[var(--color-dm-burgundy)]"
          />
          Analyse auto
        </label>
        <button
          type="button"
          disabled={Boolean(busyMessage)}
          onClick={() => analyzeCurrentCanvasWithAi(false)}
          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--color-dm-burgundy)] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-3 h-3" />
          Analyser IA
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="flex flex-col h-[calc(100vh-3.5rem)] bg-[#F5F5F5] dark:bg-[#222222] text-[#171717] dark:text-[#E5E5E5]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Inputs cachés */}
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.psd,.svg,.png,.jpg,.jpeg,.webp,.bmp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleDirectStudioImport(f);
          e.target.value = '';
        }}
      />
      <input
        ref={frameImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFillFrameImage(f);
          e.target.value = '';
        }}
      />

      {/* 1. Barre de menus Photoshop complète (Thème clair par défaut !) */}
      {screenMode !== 'fullscreen' && (
        <div className="hidden md:flex items-center justify-between px-2.5 h-7 bg-[#F5F5F5] dark:bg-[#2B2B2B] border-b border-[#E5E5E5] dark:border-[#1B1B1B] text-[11px] z-40 shrink-0">
          <div className="flex items-center gap-0.5">
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[var(--color-dm-burgundy)] text-white mr-1.5 shrink-0">
              DM
            </span>
            {menuDefs.map((menu) => {
              const alignRight = menu.id === 'ai' || menu.id === 'window' || menu.id === 'help';
              return (
                <div key={menu.id} className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setOpenMenu((cur) => (cur === menu.id ? null : menu.id))}
                    className={`px-2 py-0.5 hover:bg-[#E5E5E5] dark:hover:bg-[#444] cursor-pointer rounded-[2px] whitespace-nowrap ${
                      openMenu === menu.id ? 'bg-[#E5E5E5] dark:bg-[#444] font-medium' : ''
                    }`}
                  >
                    {menu.label}
                  </button>
                  {openMenu === menu.id && (
                    <div
                      className={`absolute top-full mt-0.5 w-64 bg-white dark:bg-[#2F2F2F] text-[#171717] dark:text-[#E5E5E5] border border-[#D4D4D4] dark:border-[#1A1A1A] shadow-2xl py-1 z-[120] rounded-[3px] ${
                        alignRight ? 'right-0' : 'left-0'
                      }`}
                    >
                      {menu.items.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={item.disabled}
                          onClick={() => {
                            item.action();
                            setOpenMenu(null);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--color-dm-burgundy)] hover:text-white disabled:opacity-35 cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRoute('personalize')}
              className="text-[10px] px-2 py-0.5 border border-[#D4D4D4] dark:border-[#4D4D4D] hover:border-[var(--color-dm-burgundy)] cursor-pointer"
              title="Changer le thème clair / sombre et la couleur d’accent"
            >
              Thème & couleur
            </button>
          </div>
        </div>
      )}

      {/* 2. Barre d'options contextuelle */}
      {screenMode !== 'fullscreen' && renderOptionsBar()}

      {/* 3. Barre d'onglets documents */}
      {screenMode !== 'fullscreen' && (
        <div className="bg-[#EFEFEF] dark:bg-[#232323] border-b border-[#E5E5E5] dark:border-[#181818] px-2 py-1 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            {db.designs.slice(0, 7).map((d) => {
              const active = d.id === currentDesign.id;
              return (
                <div
                  key={d.id}
                  onClick={() => openDesign(d.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] border-t-2 whitespace-nowrap max-w-[200px] cursor-pointer ${
                    active
                      ? 'border-[var(--color-dm-burgundy)] bg-white dark:bg-[#323232] text-[#171717] dark:text-white font-medium shadow-xs'
                      : 'border-transparent text-neutral-500 dark:text-[#9A9A9A] hover:bg-white/60 dark:hover:bg-[#2D2D2D]'
                  }`}
                >
                  <span className="truncate">
                    {d.title} @ {Math.round(zoom * 100)}% ({d.colorProfile === 'CMYK' ? 'CMJN' : 'RVB'}/8)
                  </span>
                  {db.designs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteDesign(d.id);
                      }}
                      className="text-neutral-400 hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Fermer l’onglet"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleCreateNew}
              title="Nouveau document"
              className="p-1 hover:bg-white dark:hover:bg-[#3A3A3A] cursor-pointer shrink-0 ml-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={Boolean(busyMessage)}
              onClick={() => importInputRef.current?.click()}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-[#363636] border border-[#D4D4D4] dark:border-[#4D4D4D] hover:border-[var(--color-dm-burgundy)] cursor-pointer shrink-0"
            >
              <Upload className="w-3 h-3" />
              Importer (JSON / PSD / SVG / Photo)
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              value={currentDesign.formatId}
              onChange={(e) => handleFormatChange(e.target.value as DesignFormatId)}
              className="hidden xl:block text-[11px] bg-white dark:bg-[#333] border border-[#D4D4D4] dark:border-[#4A4A4A] px-2 py-0.5"
            >
              {DESIGN_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.ratioLabel})
                </option>
              ))}
            </select>
            <button type="button" onClick={handleUndo} disabled={historyPast.length === 0} title="Annuler (Ctrl+Z)" className="p-1 hover:bg-white dark:hover:bg-[#3A3A3A] disabled:opacity-30 cursor-pointer"><Undo2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={handleRedo} disabled={historyFuture.length === 0} title="Rétablir (Ctrl+Y)" className="p-1 hover:bg-white dark:hover:bg-[#3A3A3A] disabled:opacity-30 cursor-pointer"><Redo2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setShowGrid((v) => !v)} title="Grille" className={`p-1 cursor-pointer ${showGrid ? 'bg-[var(--color-dm-burgundy)] text-white' : 'hover:bg-white dark:hover:bg-[#3A3A3A]'}`}><Grid className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={toggleRulers} title="Règles (R)" className={`p-1 cursor-pointer ${showRulers ? 'bg-[var(--color-dm-burgundy)] text-white' : 'hover:bg-white dark:hover:bg-[#3A3A3A]'}`}><Ruler className="w-3.5 h-3.5" /></button>
            <div className="hidden sm:flex items-center border border-[#D4D4D4] dark:border-[#444] bg-white dark:bg-[#2F2F2F] px-0.5">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))} className="p-1 cursor-pointer"><ZoomOut className="w-3 h-3" /></button>
              <span className="text-[10px] font-mono tabular-nums w-8 text-center">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))} className="p-1 cursor-pointer"><ZoomIn className="w-3 h-3" /></button>
            </div>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[var(--color-dm-burgundy)] text-white cursor-pointer whitespace-nowrap ml-0.5"
            >
              <Download className="w-3 h-3" />
              Exporter
            </button>
          </div>
        </div>
      )}

      {/* 4. Corps principal : Barre d'outils gauche | Canevas (glisser-déposer auto!) | Dock droit empilé 3 panneaux */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <PhotoshopToolbar
          activeTool={activeTool}
          groupSelection={groupSelection}
          foregroundColor={foregroundColor}
          backgroundColor={backgroundColor}
          quickMaskMode={quickMaskMode}
          screenMode={screenMode}
          hiddenGroups={hiddenGroups}
          onSelectTool={(tool) => setToolWithGroup(tool)}
          onChangeForeground={setForegroundColor}
          onChangeBackground={setBackgroundColor}
          onResetColors={() => { setForegroundColor('#000000'); setBackgroundColor('#FFFFFF'); }}
          onSwapColors={() => { setForegroundColor(backgroundColor); setBackgroundColor(foregroundColor); }}
          onToggleQuickMask={() => setQuickMaskMode((v) => !v)}
          onCycleScreenMode={() =>
            setScreenMode((m) => (m === 'standard' ? 'menus' : m === 'menus' ? 'fullscreen' : 'standard'))
          }
          onOpenCustomize={() => setCustomizeOpen(true)}
          onTriggerQuickAi={() => setMiddleTab('ai')}
        />

        {/* Canevas central avec glisser-déposer & analyse auto */}
        <div
          className={`flex-1 bg-[#E8E8E8] dark:bg-[#262626] overflow-auto flex flex-col min-w-0 relative ${
            dragOverCanvas ? 'ring-2 ring-inset ring-[var(--color-dm-burgundy)]' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverCanvas(true);
          }}
          onDragLeave={() => setDragOverCanvas(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverCanvas(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleDirectStudioImport(file);
          }}
        >
          {/* Bandeau de chargement IA / Import */}
          {busyMessage && (
            <div className="bg-[var(--color-dm-burgundy)] text-white px-4 py-1.5 flex items-center gap-2 text-xs shrink-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{busyMessage}</span>
            </div>
          )}

          {/* Bandeau choix intelligent lorsqu'une photo est déposée */}
          {pendingPhoto && (
            <div className="bg-white dark:bg-[#2E2E2E] border-b border-[var(--color-dm-burgundy)] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={pendingPhoto.previewUrl} alt="" className="w-8 h-8 object-cover border border-black/15 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold truncate">{pendingPhoto.file.name}</div>
                  <div className="text-[10px] text-neutral-500 dark:text-[#A0A0A0]">
                    {pendingPhoto.width}×{pendingPhoto.height} px — Comment ouvrir ce visuel ?
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runAiVisionReconstruction(pendingPhoto.previewUrl, pendingPhoto.file.name.replace(/\.[^.]+$/, ''), pendingPhoto.width, pendingPhoto.height, false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--color-dm-burgundy)] text-white font-medium cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Analyser & reconstruire (IA)
                </button>
                <button
                  type="button"
                  onClick={() => runAiVisionReconstruction(pendingPhoto.previewUrl, pendingPhoto.file.name.replace(/\.[^.]+$/, ''), pendingPhoto.width, pendingPhoto.height, true)}
                  className="px-2.5 py-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"
                >
                  Analyse locale
                </button>
                <button
                  type="button"
                  onClick={() => insertImageAsLayer(pendingPhoto.file.name, pendingPhoto.previewUrl, pendingPhoto.width, pendingPhoto.height)}
                  className="px-2.5 py-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"
                >
                  Insérer comme calque
                </button>
                <button type="button" onClick={() => setPendingPhoto(null)} className="p-1 text-neutral-400 hover:text-[#B91C1C] cursor-pointer"><X className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          )}

          {dragOverCanvas && (
            <div className="pointer-events-none absolute inset-4 z-50 border-2 border-dashed border-[var(--color-dm-burgundy)] bg-white/85 dark:bg-black/70 flex flex-col items-center justify-center text-sm font-medium">
              <Upload className="w-7 h-7 text-[var(--color-dm-burgundy)] mb-2" />
              Déposez un fichier JSON, PSD, SVG ou Photo pour l’analyser automatiquement
            </div>
          )}

          {screenMode === 'fullscreen' && (
            <button
              type="button"
              onClick={() => setScreenMode('standard')}
              className="absolute top-3 right-3 z-50 px-3 py-1.5 text-xs bg-white dark:bg-[#171717] text-[#171717] dark:text-white border border-[#D4D4D4] dark:border-white/20 shadow cursor-pointer"
            >
              Quitter plein écran (F)
            </button>
          )}

          <DesignCanvasStage
            width={currentDesign.width}
            height={currentDesign.height}
            backgroundColor={currentDesign.backgroundColor}
            elements={currentDesign.elements}
            selectedId={selectedId}
            zoom={zoom}
            showGrid={showGrid}
            showRulers={showRulers}
            showCropMarks={Boolean(currentDesign.showCropMarks)}
            bleedPx={currentDesign.bleedPx ?? 35}
            activeTool={activeTool}
            brushColor={foregroundColor}
            secondaryColor={backgroundColor}
            brushSize={brushSize}
            brushOpacity={brushOpacity}
            gradientType={gradientType}
            quickMaskMode={quickMaskMode}
            viewRotation={viewRotation}
            selection={selection}
            cropRect={cropRect}
            slices={slices}
            cloneSource={cloneSource}
            onSelect={setSelectedId}
            onUpdateElement={updateElement}
            onCommitHistory={pushHistory}
            onSetSelection={setSelection}
            onSetCropRect={setCropRect}
            onAddSlice={(sl) => setSlices((prev) => [...prev, sl])}
            onSetCloneSource={setCloneSource}
            onAddElement={(el, label) => addElement(el, label)}
            onAddBrushElement={(el) => addElement(el, el.name)}
            onDeleteElement={deleteElementById}
            onPickColor={(hex) => {
              setForegroundColor(hex);
              setStatusMessage(`Couleur prélevée : ${hex}`);
            }}
            onChangeBackground={(hex) => {
              updateDesign(currentDesign.id, { backgroundColor: hex });
              pushHistory('Couleur de fond');
            }}
            onZoomChange={setZoom}
            onViewRotationChange={setViewRotation}
            onHistoryRestoreElement={restoreElementFromHistory}
            onStatusMessage={setStatusMessage}
            onToolCompleteSwitch={(t) => setToolWithGroup(t)}
          />
        </div>

        {/* 5. Dock droit Photoshop EXACT : 3 panneaux empilés (Couleur / Propriétés+IA / Calques) */}
        {screenMode !== 'fullscreen' && (
          <aside className="bg-white dark:bg-[#2E2E2E] border-t lg:border-t-0 lg:border-l border-[#E5E5E5] dark:border-[#1B1B1B] w-full lg:w-[308px] flex flex-col max-h-[42vh] lg:max-h-none overflow-hidden shrink-0">
            {/* Panneau Empilé 1 : Couleur | Nuancier | Dégradés | Motifs */}
            <PhotoshopColorPanel
              foregroundColor={foregroundColor}
              backgroundColor={backgroundColor}
              brandColors={db.brandKit.colors}
              onChangeForeground={setForegroundColor}
              onChangeBackground={setBackgroundColor}
              onApplyColorToSelected={(hex) => {
                if (selectedElement && selectedElement.type !== 'image') {
                  updateElement(selectedElement.id, { fill: hex, gradientEnabled: false });
                }
              }}
              onApplyGradientToSelected={(c1, c2, angle) => {
                if (selectedElement && selectedElement.type !== 'image') {
                  updateElement(selectedElement.id, {
                    fill: c1,
                    gradientEnabled: true,
                    gradientColor2: c2,
                    gradientAngle: angle,
                  });
                }
              }}
            />

            {/* Panneau Empilé 2 : Propriétés | Réglages | IA & Auto */}
            <div className="border-b border-[#E5E5E5] dark:border-[#1B1B1B] flex flex-col max-h-[34%] min-h-[168px] shrink-0">
              <div className="grid grid-cols-3 bg-[#F5F5F5] dark:bg-[#2A2A2A] border-b border-[#E5E5E5] dark:border-[#1E1E1E] text-[10px] font-medium shrink-0">
                {[
                  { id: 'props', label: 'Propriétés' },
                  { id: 'adjust', label: 'Réglages' },
                  { id: 'ai', label: 'IA & Auto' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMiddleTab(t.id as 'props' | 'adjust' | 'ai')}
                    className={`py-1.5 text-center border-b-2 cursor-pointer ${
                      middleTab === t.id
                        ? 'bg-white dark:bg-[#323232] border-[var(--color-dm-burgundy)] text-[var(--color-dm-burgundy)] dark:text-white font-semibold'
                        : 'border-transparent text-neutral-500 dark:text-[#A0A0A0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 text-[11px] bg-white dark:bg-[#323232]">
                {middleTab === 'props' && (
                  !selectedElement ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={currentDesign.title}
                        onChange={(e) => updateDesign(currentDesign.id, { title: e.target.value })}
                        className="w-full px-2 py-1 border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="flex items-center justify-between gap-1 border border-[#E5E5E5] dark:border-[#4D4D4D] px-2 py-1">
                          <span className="text-neutral-400">L</span>
                          <input type="number" value={currentDesign.width} onChange={(e) => updateDesign(currentDesign.id, { formatId: 'custom', width: Math.max(120, Number(e.target.value) || 1080) })} className="w-16 text-right font-mono bg-transparent outline-none" />
                        </label>
                        <label className="flex items-center justify-between gap-1 border border-[#E5E5E5] dark:border-[#4D4D4D] px-2 py-1">
                          <span className="text-neutral-400">H</span>
                          <input type="number" value={currentDesign.height} onChange={(e) => updateDesign(currentDesign.id, { formatId: 'custom', height: Math.max(120, Number(e.target.value) || 1080) })} className="w-16 text-right font-mono bg-transparent outline-none" />
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-500">Fond canevas</span>
                        <input type="color" value={currentDesign.backgroundColor} onChange={(e) => updateDesign(currentDesign.id, { backgroundColor: e.target.value })} className="w-10 h-6 border border-[#D4D4D4] cursor-pointer" />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                        Transformation
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 grid grid-cols-2 gap-1.5">
                          <label className="flex items-center justify-between border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                            <span className="text-neutral-400">L</span>
                            <input
                              type="number"
                              value={Math.round(selectedElement.width)}
                              onChange={(e) => {
                                const w = Math.max(8, Number(e.target.value) || 8);
                                const patch: Partial<DesignElement> = { width: w };
                                if (lockRatio && selectedElement.width > 0) {
                                  patch.height = Math.max(2, Math.round((w * selectedElement.height) / selectedElement.width));
                                }
                                updateElement(selectedElement.id, patch);
                              }}
                              className="w-12 text-right font-mono bg-transparent outline-none"
                            />
                          </label>
                          <label className="flex items-center justify-between border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                            <span className="text-neutral-400">X</span>
                            <input type="number" value={Math.round(selectedElement.x)} onChange={(e) => updateElement(selectedElement.id, { x: Number(e.target.value) })} className="w-12 text-right font-mono bg-transparent outline-none" />
                          </label>
                          <label className="flex items-center justify-between border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                            <span className="text-neutral-400">H</span>
                            <input
                              type="number"
                              value={Math.round(selectedElement.height)}
                              onChange={(e) => {
                                const h = Math.max(2, Number(e.target.value) || 2);
                                const patch: Partial<DesignElement> = { height: h };
                                if (lockRatio && selectedElement.height > 0) {
                                  patch.width = Math.max(8, Math.round((h * selectedElement.width) / selectedElement.height));
                                }
                                updateElement(selectedElement.id, patch);
                              }}
                              className="w-12 text-right font-mono bg-transparent outline-none"
                            />
                          </label>
                          <label className="flex items-center justify-between border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                            <span className="text-neutral-400">Y</span>
                            <input type="number" value={Math.round(selectedElement.y)} onChange={(e) => updateElement(selectedElement.id, { y: Number(e.target.value) })} className="w-12 text-right font-mono bg-transparent outline-none" />
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLockRatio((v) => !v)}
                          title={lockRatio ? 'Proportions liées' : 'Proportions libres'}
                          className={`p-1.5 border cursor-pointer ${lockRatio ? 'border-[var(--color-dm-burgundy)] text-[var(--color-dm-burgundy)] dark:text-white' : 'border-[#D4D4D4] dark:border-[#555]'}`}
                        >
                          {lockRatio ? <Link2 className="w-3.5 h-3.5" /> : <Unlink2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1 border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                          <span className="text-neutral-400">∠</span>
                          <input type="number" value={selectedElement.rotation} onChange={(e) => updateElement(selectedElement.id, { rotation: Number(e.target.value) })} className="w-12 font-mono bg-transparent outline-none" />
                          <span className="text-neutral-400">°</span>
                        </label>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => updateElement(selectedElement.id, { flipX: !selectedElement.flipX })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer" title="Miroir H"><FlipHorizontal2 className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { flipY: !selectedElement.flipY })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer" title="Miroir V"><FlipVertical2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>

                      {(isShapeType(selectedElement.type) || selectedElement.type === 'path') && (
                        <div className="pt-2 border-t border-[#EFEFEF] dark:border-[#444] space-y-2">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                            Fond & Contour (Vectoriel)
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <div className="border border-[#D4D4D4] dark:border-[#555] p-1.5 bg-[#FAFAFA] dark:bg-[#262626] space-y-1">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-neutral-500">Fond</span>
                                <button
                                  type="button"
                                  onClick={() => updateElement(selectedElement.id, { fill: 'transparent', gradientEnabled: false })}
                                  className="text-[9px] text-[var(--color-dm-burgundy)] hover:underline cursor-pointer"
                                >
                                  Aucun
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <input
                                  type="color"
                                  value={selectedElement.fill && selectedElement.fill !== 'transparent' ? selectedElement.fill : '#4F0000'}
                                  onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value, gradientEnabled: false })}
                                  className="w-6 h-5 border border-black/15 cursor-pointer shrink-0"
                                />
                                <input
                                  type="text"
                                  value={selectedElement.fill || 'transparent'}
                                  onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })}
                                  className="w-full min-w-0 text-[10px] font-mono bg-transparent outline-none"
                                />
                              </div>
                            </div>

                            <div className="border border-[#D4D4D4] dark:border-[#555] p-1.5 bg-[#FAFAFA] dark:bg-[#262626] space-y-1">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-neutral-500">Bord</span>
                                <button
                                  type="button"
                                  onClick={() => updateElement(selectedElement.id, { strokeWidth: 0, stroke: 'none' })}
                                  className="text-[9px] text-[var(--color-dm-burgundy)] hover:underline cursor-pointer"
                                >
                                  Aucun
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <input
                                  type="color"
                                  value={selectedElement.stroke && selectedElement.stroke !== 'none' && selectedElement.stroke !== 'transparent' ? selectedElement.stroke : '#171717'}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      stroke: e.target.value,
                                      strokeWidth: Math.max(1, selectedElement.strokeWidth ?? 4),
                                    })
                                  }
                                  className="w-6 h-5 border border-black/15 cursor-pointer shrink-0"
                                />
                                <input
                                  type="text"
                                  value={selectedElement.stroke || 'none'}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      stroke: e.target.value,
                                      strokeWidth: Math.max(1, selectedElement.strokeWidth ?? 4),
                                    })
                                  }
                                  className="w-full min-w-0 text-[10px] font-mono bg-transparent outline-none"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="flex items-center justify-between border border-[#D4D4D4] dark:border-[#555] px-1.5 py-0.5 bg-[#FAFAFA] dark:bg-[#262626]">
                              <span className="text-neutral-400">Ép.</span>
                              <input
                                type="number"
                                min={0}
                                max={60}
                                value={selectedElement.strokeWidth ?? 0}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    strokeWidth: Math.max(0, Number(e.target.value) || 0),
                                    stroke: selectedElement.stroke && selectedElement.stroke !== 'none' ? selectedElement.stroke : '#171717',
                                  })
                                }
                                className="w-10 text-right font-mono bg-transparent outline-none"
                              />
                              <span className="text-[9px] text-neutral-400">px</span>
                            </label>
                            <select
                              value={selectedElement.strokeDash || 'solid'}
                              onChange={(e) => updateElement(selectedElement.id, { strokeDash: e.target.value as DesignElement['strokeDash'] })}
                              className="px-1.5 py-0.5 border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]"
                            >
                              <option value="solid">Plein</option>
                              <option value="dashed">Tirets</option>
                              <option value="dotted">Pointillés</option>
                            </select>
                          </div>

                          {selectedElement.type === 'rect' && (
                            <label className="flex items-center gap-2 text-[10px]">
                              <span className="text-neutral-500 w-12">Arrondi</span>
                              <input
                                type="range"
                                min={0}
                                max={220}
                                value={selectedElement.borderRadius ?? 0}
                                onChange={(e) => updateElement(selectedElement.id, { borderRadius: Number(e.target.value) })}
                                className="flex-1 accent-[var(--color-dm-burgundy)]"
                              />
                              <span className="font-mono w-8 text-right">{selectedElement.borderRadius ?? 0}</span>
                            </label>
                          )}

                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedElement.gradientEnabled)}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    gradientEnabled: e.target.checked,
                                    gradientColor2: selectedElement.gradientColor2 || backgroundColor,
                                  })
                                }
                                className="accent-[var(--color-dm-burgundy)]"
                              />
                              Dégradé
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedElement.shadowEnabled)}
                                onChange={(e) => updateElement(selectedElement.id, { shadowEnabled: e.target.checked })}
                                className="accent-[var(--color-dm-burgundy)]"
                              />
                              Ombre
                            </label>
                          </div>
                        </div>
                      )}

                      {selectedElement.type === 'text' && (
                        <div className="pt-2 border-t border-[#EFEFEF] dark:border-[#444] space-y-1.5">
                          <div className="grid grid-cols-3 gap-1">
                            <select value={selectedElement.fontFamily || 'Cormorant Garamond'} onChange={(e) => updateElement(selectedElement.id, { fontFamily: e.target.value })} className="col-span-2 px-1.5 py-0.5 border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]">
                              {STUDIO_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                            </select>
                            <input type="number" min={10} max={260} value={selectedElement.fontSize ?? 42} onChange={(e) => updateElement(selectedElement.id, { fontSize: Number(e.target.value) })} className="px-1.5 py-0.5 font-mono border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]" />
                          </div>
                          <div className="flex gap-1 items-center">
                            <button type="button" onClick={() => updateElement(selectedElement.id, { fontWeight: (selectedElement.fontWeight ?? 400) >= 600 ? 400 : 700 })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><Bold className="w-3 h-3" /></button>
                            <button type="button" onClick={() => updateElement(selectedElement.id, { fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic' })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><Italic className="w-3 h-3" /></button>
                            <button type="button" onClick={() => updateElement(selectedElement.id, { textUnderline: !selectedElement.textUnderline })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><Underline className="w-3 h-3" /></button>
                            <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'left' })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><AlignLeft className="w-3 h-3" /></button>
                            <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'center' })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><AlignCenter className="w-3 h-3" /></button>
                            <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'right' })} className="p-1 border border-[#D4D4D4] dark:border-[#555] cursor-pointer"><AlignRight className="w-3 h-3" /></button>
                            <input type="color" value={selectedElement.fill || '#171717'} onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })} className="w-6 h-5 border border-[#D4D4D4] cursor-pointer ml-auto" title="Couleur du texte" />
                          </div>
                        </div>
                      )}

                      {selectedElement.isFrame && (
                        <button type="button" onClick={() => frameImageInputRef.current?.click()} className="w-full py-1.5 bg-[var(--color-dm-burgundy)] text-white cursor-pointer">
                          Insérer une image dans ce cadre…
                        </button>
                      )}
                    </div>
                  )
                )}

                {middleTab === 'adjust' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1">
                      {FILTER_PRESETS.slice(0, 6).map((p) => (
                        <button key={p.id} type="button" onClick={() => applyFilterPreset(p)} className="px-1.5 py-1 border border-[#E5E5E5] dark:border-[#4D4D4D] hover:border-[var(--color-dm-burgundy)] truncate text-left cursor-pointer">
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {selectedElement && (
                      <div className="space-y-1.5 pt-1.5 border-t border-[#EFEFEF] dark:border-[#444]">
                        {[
                          { key: 'brightness' as const, label: 'Luminosité', min: 20, max: 200 },
                          { key: 'contrast' as const, label: 'Contraste', min: 20, max: 200 },
                          { key: 'saturation' as const, label: 'Saturation', min: 0, max: 200 },
                          { key: 'blur' as const, label: 'Flou', min: 0, max: 24 },
                        ].map((c) => (
                          <div key={c.key} className="flex items-center gap-2 text-[10px]">
                            <span className="w-16 text-neutral-500">{c.label}</span>
                            <input type="range" min={c.min} max={c.max} value={currentAdj[c.key]} onChange={(e) => updateAdjustments(selectedElement.id, { [c.key]: Number(e.target.value) })} className="flex-1 accent-[var(--color-dm-burgundy)]" />
                            <span className="font-mono w-7 text-right">{currentAdj[c.key]}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {middleTab === 'ai' && (
                  <div className="space-y-2">
                    <p className="text-[10px] text-neutral-500 dark:text-[#A8A8A8] leading-snug">
                      Automatisez l’analyse de vos fichiers, photos et calques directement depuis Photoshop Studio.
                    </p>
                    <button
                      type="button"
                      disabled={Boolean(busyMessage)}
                      onClick={() => analyzeCurrentCanvasWithAi(false)}
                      className="w-full py-1.5 flex items-center justify-center gap-1.5 bg-[var(--color-dm-burgundy)] text-white font-medium cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Reconstruire en calques (IA Vision)
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyMessage)}
                      onClick={() => analyzeCurrentCanvasWithAi(true)}
                      className="w-full py-1.5 border border-[#D4D4D4] dark:border-[#555] hover:border-[var(--color-dm-burgundy)] cursor-pointer"
                    >
                      Analyse locale hors ligne
                    </button>
                    <button
                      type="button"
                      onClick={autoEnhanceSelectedOrImage}
                      className="w-full py-1.5 flex items-center justify-center gap-1.5 border border-[#D4D4D4] dark:border-[#555] hover:border-[var(--color-dm-burgundy)] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> Auto-contraste & netteté
                    </button>
                    <button
                      type="button"
                      onClick={extractPaletteToBrandKit}
                      className="w-full py-1.5 border border-[#D4D4D4] dark:border-[#555] hover:border-[var(--color-dm-burgundy)] cursor-pointer"
                    >
                      Extraire palette → Brand Kit
                    </button>
                    <label className="flex items-center gap-1.5 pt-1 text-[10px] cursor-pointer">
                      <input type="checkbox" checked={autoAnalyzeOnDrop} onChange={(e) => setAutoAnalyzeOnDrop(e.target.checked)} className="accent-[var(--color-dm-burgundy)]" />
                      Proposer l’analyse IA au glisser-déposer
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Panneau Empilé 3 : Calques | Couches | Historique */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="grid grid-cols-3 bg-[#F5F5F5] dark:bg-[#2A2A2A] border-b border-[#E5E5E5] dark:border-[#1E1E1E] text-[10px] font-medium shrink-0">
                {[
                  { id: 'layers', label: `Calques (${currentDesign.elements.length})` },
                  { id: 'channels', label: 'Couches' },
                  { id: 'history', label: 'Historique' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBottomTab(t.id as 'layers' | 'channels' | 'history')}
                    className={`py-1.5 text-center border-b-2 cursor-pointer ${
                      bottomTab === t.id
                        ? 'bg-white dark:bg-[#323232] border-[var(--color-dm-burgundy)] text-[var(--color-dm-burgundy)] dark:text-white font-semibold'
                        : 'border-transparent text-neutral-500 dark:text-[#A0A0A0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {bottomTab === 'layers' && (
                <>
                  {/* Barre filtre + Mode fusion + Opacité Photoshop */}
                  <div className="p-2 border-b border-[#EFEFEF] dark:border-[#404040] space-y-1.5 bg-white dark:bg-[#323232] text-[10px] shrink-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-neutral-400">Filtre</span>
                      <div className="flex items-center gap-0.5">
                        {[
                          { id: 'all', icon: Layers, title: 'Tous' },
                          { id: 'text', icon: Type, title: 'Textes' },
                          { id: 'image', icon: ImageIcon, title: 'Images / Cadres' },
                          { id: 'shape', icon: Shapes, title: 'Formes / Tracés' },
                        ].map((f) => {
                          const Icon = f.icon;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              title={f.title}
                              onClick={() => setLayerFilter(f.id as 'all' | 'text' | 'image' | 'shape')}
                              className={`p-1 cursor-pointer border ${
                                layerFilter === f.id
                                  ? 'border-[var(--color-dm-burgundy)] text-[var(--color-dm-burgundy)] dark:text-white'
                                  : 'border-transparent text-neutral-400 hover:text-neutral-700'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedElement && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={selectedElement.blendMode || 'normal'}
                          onChange={(e) => {
                            pushHistory('Mode de fusion');
                            updateElement(selectedElement.id, { blendMode: e.target.value as LayerBlendMode });
                          }}
                          className="px-1.5 py-0.5 border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626]"
                        >
                          {BLEND_MODE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1">
                          <span className="text-neutral-400">Op.</span>
                          <input
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            value={selectedElement.opacity ?? 1}
                            onChange={(e) => updateElement(selectedElement.id, { opacity: Number(e.target.value) })}
                            className="flex-1 accent-[var(--color-dm-burgundy)]"
                          />
                          <span className="font-mono w-7 text-right">{Math.round((selectedElement.opacity ?? 1) * 100)}%</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Liste des calques */}
                  <div className="flex-1 overflow-y-auto p-1.5 space-y-1 bg-[#FAFAFA] dark:bg-[#262626]">
                    {filteredLayers.map((el) => {
                      const active = el.id === selectedId;
                      const isRenaming = renamingId === el.id;
                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedId(el.id)}
                          onDoubleClick={() => setRenamingId(el.id)}
                          className={`p-1.5 border flex items-center justify-between gap-1.5 cursor-pointer text-[11px] ${
                            active
                              ? 'border-[var(--color-dm-burgundy)] bg-white dark:bg-[#444] shadow-xs'
                              : 'border-[#E5E5E5] dark:border-[#3A3A3A] bg-white dark:bg-[#2F2F2F] hover:bg-[#F5F5F5] dark:hover:bg-[#3A3A3A]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateElement(el.id, { visible: !el.visible });
                              }}
                              className="p-0.5 text-neutral-500 hover:text-[#171717] dark:hover:text-white cursor-pointer"
                            >
                              {el.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                            </button>
                            <div className="w-7 h-7 border border-black/15 shrink-0 flex items-center justify-center overflow-hidden bg-white">
                              {el.type === 'image' && el.src ? (
                                <img src={el.src} alt="" className="w-full h-full object-cover" />
                              ) : el.type === 'text' ? (
                                <Type className="w-3.5 h-3.5 text-[#171717]" />
                              ) : (
                                <div className="w-4 h-4" style={{ backgroundColor: el.fill || '#4F0000' }} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              {isRenaming ? (
                                <input
                                  autoFocus
                                  value={el.name}
                                  onChange={(e) => updateElement(el.id, { name: e.target.value })}
                                  onBlur={() => setRenamingId(null)}
                                  onKeyDown={(e) => e.key === 'Enter' && setRenamingId(null)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full px-1 py-0.5 border border-[var(--color-dm-burgundy)] bg-white dark:bg-[#1F1F1F]"
                                />
                              ) : (
                                <div className="truncate font-medium">{el.name}</div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 'up'); }} className="p-0.5 hover:text-[var(--color-dm-burgundy)] cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 'down'); }} className="p-0.5 hover:text-[var(--color-dm-burgundy)] cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); updateElement(el.id, { locked: !el.locked }); }} className="p-0.5 cursor-pointer">
                              {el.locked ? <Lock className="w-3 h-3 text-[var(--color-dm-burgundy)]" /> : <Unlock className="w-3 h-3 text-neutral-400" />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Barre d'actions inférieure Photoshop (fx, Masque, Réglage, Groupe, +, Corbeille) */}
                  <div className="h-8 bg-[#F5F5F5] dark:bg-[#2A2A2A] border-t border-[#E5E5E5] dark:border-[#1E1E1E] px-2 flex items-center justify-end gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={!selectedElement}
                      onClick={() => selectedElement && updateElement(selectedElement.id, { shadowEnabled: !selectedElement.shadowEnabled })}
                      title="Style de calque (Ombre portée)"
                      className="px-1.5 py-0.5 text-[11px] font-serif italic hover:bg-[#E5E5E5] dark:hover:bg-[#444] disabled:opacity-35 cursor-pointer"
                    >
                      fx
                    </button>
                    <button
                      type="button"
                      disabled={!selectedElement}
                      onClick={() => selectedElement && updateElement(selectedElement.id, { maskEnabled: !selectedElement.maskEnabled, maskShape: 'rounded' })}
                      title="Ajouter / Retirer un masque de fusion"
                      className="p-1 hover:bg-[#E5E5E5] dark:hover:bg-[#444] disabled:opacity-35 cursor-pointer"
                    >
                      <span className="w-3.5 h-3 border border-current flex items-center justify-center">
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMiddleTab('adjust')}
                      title="Calque de réglage"
                      className="p-1 hover:bg-[#E5E5E5] dark:hover:bg-[#444] cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!selectedElement}
                      onClick={toggleGroupSelected}
                      title="Grouper / Dégrouper"
                      className="p-1 hover:bg-[#E5E5E5] dark:hover:bg-[#444] disabled:opacity-35 cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={duplicateSelected}
                      disabled={!selectedElement}
                      title="Dupliquer le calque"
                      className="p-1 hover:bg-[#E5E5E5] dark:hover:bg-[#444] disabled:opacity-35 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNewEmptyLayer}
                      title="Nouveau calque"
                      className="p-1 hover:bg-[#E5E5E5] dark:hover:bg-[#444] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!selectedElement}
                      onClick={removeSelected}
                      title="Supprimer le calque"
                      className="p-1 text-[#B91C1C] hover:bg-[#FEE2E2] dark:hover:bg-[#444] disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}

              {bottomTab === 'channels' && (
                <div className="p-2.5 space-y-1.5 text-[11px] bg-white dark:bg-[#323232] flex-1">
                  {['RVB', 'Rouge', 'Vert', 'Bleu'].map((ch, i) => (
                    <div key={ch} className="flex items-center gap-2 p-1.5 border border-[#E5E5E5] dark:border-[#444]">
                      <Eye className="w-3.5 h-3.5 text-[var(--color-dm-burgundy)]" />
                      <span className="w-5 h-5 border border-black/15" style={{ background: ['#333', '#dc2626', '#16a34a', '#2563eb'][i] }} />
                      <span className="font-medium">{ch}</span>
                    </div>
                  ))}
                </div>
              )}

              {bottomTab === 'history' && (
                <div className="flex-1 overflow-y-auto p-2 space-y-1 text-[11px] bg-white dark:bg-[#323232]">
                  {historyPast.length === 0 ? (
                    <p className="text-neutral-400 p-1">Aucune action enregistrée.</p>
                  ) : (
                    [...historyPast]
                      .map((entry, idx) => ({ entry, idx }))
                      .reverse()
                      .map(({ entry, idx }) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => restoreHistoryIndex(idx)}
                          className="w-full text-left px-2 py-1.5 border border-[#E5E5E5] dark:border-[#444] hover:border-[var(--color-dm-burgundy)] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate">{entry.label}</span>
                          <span className="text-[9px] font-mono text-neutral-400">{entry.timestamp}</span>
                        </button>
                      ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* 6. Barre d'état inférieure Photoshop */}
      <div className="h-6 bg-white dark:bg-[#242424] border-t border-[#E5E5E5] dark:border-[#161616] px-3 flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-[#A0A0A0] shrink-0">
        <div className="truncate">
          {Math.round(zoom * 100)}% · {currentDesign.width} × {currentDesign.height} px ({currentDesign.dpi ?? 72} ppp) ·{' '}
          {statusMessage || activeToolDef.description}
        </div>
        <div className="hidden sm:block shrink-0">
          Clic droit sur un outil : variantes · D/X : couleurs · Q : masque · F : écran
        </div>
      </div>

      {/* Modale Personnaliser la barre d'outils */}
      <EditorialModal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Personnaliser la barre d’outils"
        subtitle="Affichez ou masquez des groupes d’outils et consultez les raccourcis clavier."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto">
          {PHOTOSHOP_TOOL_GROUPS.map((g) => {
            const lead = g.tools[0];
            const hidden = hiddenGroups.includes(g.id);
            return (
              <label key={g.id} className="flex items-center justify-between gap-2 p-2.5 border border-[#E5E5E5] dark:border-neutral-800 cursor-pointer text-xs">
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={!hidden}
                    onChange={(e) =>
                      setHiddenGroups((prev) =>
                        e.target.checked ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                      )
                    }
                    className="accent-[var(--color-dm-burgundy)]"
                  />
                  <span className="truncate font-medium">{lead.label}</span>
                </span>
                {lead.shortcut && (
                  <span className="text-[10px] font-mono bg-[#F5F5F5] dark:bg-neutral-800 px-1.5 py-0.5">{lead.shortcut}</span>
                )}
              </label>
            );
          })}
        </div>
      </EditorialModal>

      {/* Modale Aide & Raccourcis */}
      <EditorialModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Guide Photoshop + IA Studio"
        subtitle="Astuces rapides pour travailler efficacement"
      >
        <div className="space-y-3 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          <p><strong>Variantes d’outils :</strong> faites un <strong>clic droit</strong>, un appui long ou cliquez sur le petit <strong>triangle en bas à droite</strong> d’un outil pour ouvrir toutes ses options (ex. Rectangle / Ellipse / Rangée, Pinceau / Crayon, 10 formes…).</p>
          <p><strong>Analyse automatique :</strong> glissez un fichier <strong>JSON, PSD, SVG ou Photo</strong> directement sur le canevas pour le transformer en calques éditables.</p>
          <p><strong>Thème & couleurs :</strong> ouvrez <strong>Thème & couleur</strong> (en haut à droite) pour passer en clair, sombre ou définir votre propre couleur d’accent.</p>
        </div>
      </EditorialModal>

      {/* Modale Export */}
      <EditorialModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Exporter le design"
        subtitle={`${currentDesign.title} · ${Math.round(currentDesign.width * exportScale)} × ${Math.round(currentDesign.height * exportScale)} px`}
      >
        <div className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-2">
              Format de fichier
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(['PNG', 'JPEG', 'WebP', 'SVG', 'PDF', 'JSON'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`py-2.5 text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1 ${
                    exportFormat === fmt
                      ? 'bg-[var(--color-dm-burgundy)] text-white border-[var(--color-dm-burgundy)]'
                      : 'border-[#E5E5E5] dark:border-neutral-700'
                  }`}
                >
                  {fmt === 'JSON' && <FileJson className="w-3 h-3" />}
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          {exportFormat !== 'JSON' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Échelle</label>
                <select value={exportScale} onChange={(e) => setExportScale(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900">
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                  <option value={3}>3×</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Qualité ({exportQuality}%)</label>
                <input type="range" min={50} max={100} value={exportQuality} onChange={(e) => setExportQuality(Number(e.target.value))} className="w-full accent-[var(--color-dm-burgundy)] mt-2" />
              </div>
            </div>
          )}

          {exportFormat !== 'JSON' && (
            <div className="space-y-2 text-xs">
              {(exportFormat === 'PNG' || exportFormat === 'WebP') && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={exportTransparent} onChange={(e) => setExportTransparent(e.target.checked)} className="accent-[var(--color-dm-burgundy)]" />
                  <span>Fond transparent</span>
                </label>
              )}
              {exportFormat !== 'SVG' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={exportCropMarks} onChange={(e) => setExportCropMarks(e.target.checked)} className="accent-[var(--color-dm-burgundy)]" />
                  <span>Inclure les traits de coupe</span>
                </label>
              )}
            </div>
          )}

          <div className="bg-[#F5F5F5] dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-800 px-3.5 py-2 text-[11px] font-mono flex justify-between tabular-nums">
            <span>Taille estimée</span>
            <span>{estimatedKb >= 1024 ? `${(estimatedKb / 1024).toFixed(1)} Mo` : `${estimatedKb} Ko`}</span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button type="button" onClick={() => setExportOpen(false)} className="px-4 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer">Annuler</button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[var(--color-dm-burgundy)] text-white cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Génération…' : `Télécharger en ${exportFormat}`}
            </button>
          </div>
        </div>
      </EditorialModal>
    </div>
  );
};
