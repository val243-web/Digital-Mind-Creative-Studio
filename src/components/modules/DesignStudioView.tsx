import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bold,
  Brush,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileJson,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Group,
  Hexagon,
  History,
  Image as ImageIcon,
  Italic,
  Layers,
  Lock,
  Minus,
  MousePointer2,
  Palette,
  Pentagon,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Shapes,
  Sliders,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
  Circle,
  Diamond,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  Design,
  DesignElement,
  DesignFormatId,
  ImageAdjustments,
  LayerBlendMode,
} from '../../types/studio';
import { createId, DESIGN_FORMATS, getFormatById } from '../../lib/formats';
import {
  DEFAULT_ADJUSTMENTS,
  estimateExportSizeKb,
  exportDesignAsJson,
  exportScene,
} from '../../lib/exportEngine';
import { isShapeType, STUDIO_FONTS } from '../../lib/shapes';
import { inspectImportedFile } from '../../services/documentImport';
import { EditorialModal } from '../ui/Primitives';
import { DesignCanvasStage, StudioTool } from '../studio/DesignCanvasStage';

// Réexport pour compatibilité totale avec CarouselStudioView
export { DesignCanvasStage } from '../studio/DesignCanvasStage';

type DrawerTab = 'select' | 'shapes' | 'text' | 'brush' | 'import' | 'filters' | 'colors';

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

const QUICK_GRADIENTS = [
  { label: 'Bordeaux royal', c1: '#4F0000', c2: '#9E1B1B', angle: 135 },
  { label: 'Encre & nuit', c1: '#171717', c2: '#3F3F46', angle: 135 },
  { label: 'Sable éditorial', c1: '#F5EFE6', c2: '#D8C3A5', angle: 120 },
  { label: 'Océan profond', c1: '#0F172A', c2: '#1D4ED8', angle: 145 },
  { label: 'Or doux', c1: '#B45309', c2: '#F59E0B', angle: 135 },
  { label: 'Émeraude', c1: '#064E3B', c2: '#10B981', angle: 135 },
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
  const [showGrid, setShowGrid] = useState(db.settings.gridSnapDefault);
  const [showRulers, setShowRulers] = useState(personalization?.showRulers ?? true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('shapes');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [rightTab, setRightTab] = useState<'layers' | 'props' | 'history'>('layers');
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const [activeTool, setActiveTool] = useState<StudioTool>('move');
  const [brushColor, setBrushColor] = useState('#4F0000');
  const [brushSize, setBrushSize] = useState(14);
  const [importing, setImporting] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF' | 'JSON'>(
    db.settings.defaultExportFormat
  );
  const [exportQuality, setExportQuality] = useState(db.settings.defaultExportQuality);
  const [exportScale, setExportScale] = useState(1);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportCropMarks, setExportCropMarks] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [historyPast, setHistoryPast] = useState<HistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistoryEntry[]>([]);
  const lastSnapshotRef = useRef<string>('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowRulers(personalization?.showRulers ?? true);
  }, [personalization?.showRulers]);

  useEffect(() => {
    if (currentDesign) {
      lastSnapshotRef.current = JSON.stringify(currentDesign.elements);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedId(null);
      setExportCropMarks(Boolean(currentDesign.showCropMarks));
    }
  }, [currentDesign?.id]);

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
    if (el.type !== 'brush') {
      setActiveTool('move');
    }
  };

  const removeSelected = () => {
    if (!currentDesign || !selectedId) return;
    pushHistory('Suppression de calque');
    updateDesign(currentDesign.id, {
      elements: currentDesign.elements.filter((e) => e.id !== selectedId),
    });
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!currentDesign || !selectedElement) return;
    const copy: DesignElement = {
      ...JSON.parse(JSON.stringify(selectedElement)),
      id: createId('el'),
      name: `${selectedElement.name} (copie)`,
      x: selectedElement.x + 32,
      y: selectedElement.y + 32,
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

  const selectRailTool = (tab: DrawerTab) => {
    if (tab === 'brush') {
      setActiveTool('brush');
    } else if (tab === 'colors') {
      setActiveTool('move');
    } else {
      setActiveTool('move');
    }
    if (drawerTab === tab && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setDrawerTab(tab);
      setDrawerOpen(true);
    }
  };

  // Import direct (JSON / PSD / SVG / Image) depuis le Design Studio !
  const handleDirectStudioImport = async (file: File) => {
    setImporting(true);
    try {
      const parsed = await inspectImportedFile(file);
      addImportRecord(parsed.record);

      // Si JSON, PSD ou SVG éditable -> ouvre un nouvel onglet de document avec tous les calques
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
          tags: [parsed.record.format, 'Importé'],
          sourceImportId: parsed.record.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        addDesign(d);
        openDesign(d.id);
        setRightTab('layers');
        showToast(
          `${parsed.extractedElements.length} calque(s) ${parsed.record.format} importé(s) et prêt(s) à modifier.`,
          'success'
        );
        return;
      }

      // Image standard -> ajoute directement comme nouveau calque sur le canevas actuel
      if (parsed.record.previewUrl && currentDesign) {
        const ratio = Math.min(
          (currentDesign.width * 0.78) / Math.max(1, parsed.record.width),
          (currentDesign.height * 0.72) / Math.max(1, parsed.record.height)
        );
        const w = Math.max(80, Math.round(parsed.record.width * ratio));
        const h = Math.max(80, Math.round(parsed.record.height * ratio));
        addElement(
          {
            id: createId('el'),
            type: 'image',
            name: file.name.slice(0, 28),
            x: Math.round((currentDesign.width - w) / 2),
            y: Math.round((currentDesign.height - h) / 2),
            width: w,
            height: h,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            src: parsed.record.previewUrl,
            objectFit: 'contain',
          },
          `Image : ${file.name.slice(0, 18)}`
        );
        showToast('Image ajoutée comme calque éditable.', 'success');
        return;
      }

      showToast(parsed.record.reportSummary, 'error');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erreur lors de l’importation du fichier.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  };

  // Raccourcis clavier Photoshop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedElement) {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      const key = e.key.toLowerCase();
      if (!e.ctrlKey && !e.metaKey) {
        if (key === 'v') {
          setActiveTool('move');
          setDrawerTab('select');
        } else if (key === 'u') {
          setActiveTool('move');
          setDrawerTab('shapes');
          setDrawerOpen(true);
        } else if (key === 't') {
          setActiveTool('move');
          setDrawerTab('text');
          setDrawerOpen(true);
        } else if (key === 'b') {
          setActiveTool('brush');
          setDrawerTab('brush');
          setDrawerOpen(true);
        } else if (key === 'e') {
          setActiveTool('eraser');
          setDrawerTab('brush');
          setDrawerOpen(true);
        } else if (key === 'g') {
          setShowGrid((v) => !v);
        } else if (key === 'r') {
          toggleRulers();
        }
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
          height: 200,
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

  const handlePickColor = (hex: string) => {
    setBrushColor(hex);
    if (selectedElement && selectedElement.type !== 'image') {
      updateElement(selectedElement.id, { fill: hex });
    }
    setActiveTool('move');
    showToast(`Couleur prélevée : ${hex}`, 'info');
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
      showToast(`Export ${exportFormat} téléchargé avec succès.`, 'success');
    } finally {
      setExporting(false);
    }
  };

  const applyExportPreset = (presetId: string) => {
    const preset = db.exportPresets?.find((p) => p.id === presetId);
    if (!preset) return;
    setExportFormat(preset.format);
    setExportQuality(preset.quality);
    setExportScale(preset.scale);
    setExportTransparent(preset.transparentBg);
    setExportCropMarks(preset.includeCropMarks);
    showToast(`Préréglage « ${preset.name} » chargé.`, 'info');
  };

  if (!currentDesign) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-neutral-500 mb-4">Aucun design dans votre espace.</p>
        <button
          type="button"
          onClick={handleCreateNew}
          className="px-5 py-2.5 text-sm font-medium bg-[#4F0000] text-white cursor-pointer"
        >
          Créer mon premier design
        </button>
      </div>
    );
  }

  const estimatedKb =
    exportFormat === 'JSON'
      ? Math.max(1, Math.round(JSON.stringify(currentDesign.elements).length / 1024))
      : estimateExportSizeKb(
          currentDesign.width,
          currentDesign.height,
          exportFormat,
          exportQuality,
          exportScale
        );

  const currentAdj = selectedElement?.adjustments ?? DEFAULT_ADJUSTMENTS;
  const cx = Math.round(currentDesign.width / 2);
  const cy = Math.round(currentDesign.height / 2);

  const addShapePreset = (kind: string) => {
    const primary = db.brandKit.colors[0]?.hex || '#4F0000';
    const base = {
      id: createId('el'),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };

    switch (kind) {
      case 'rect':
        addElement({ ...base, type: 'rect', name: 'Rectangle', x: cx - 180, y: cy - 110, width: 360, height: 220, fill: primary });
        break;
      case 'rounded':
        addElement({ ...base, type: 'rect', name: 'Rectangle arrondi', x: cx - 180, y: cy - 110, width: 360, height: 220, fill: primary, borderRadius: 28 });
        break;
      case 'circle':
        addElement({ ...base, type: 'circle', name: 'Cercle', x: cx - 130, y: cy - 130, width: 260, height: 260, fill: '#171717' });
        break;
      case 'triangle':
        addElement({ ...base, type: 'triangle', name: 'Triangle', x: cx - 140, y: cy - 130, width: 280, height: 260, fill: primary });
        break;
      case 'diamond':
        addElement({ ...base, type: 'diamond', name: 'Losange', x: cx - 130, y: cy - 130, width: 260, height: 260, fill: primary });
        break;
      case 'pentagon':
        addElement({ ...base, type: 'pentagon', name: 'Pentagone', x: cx - 130, y: cy - 130, width: 260, height: 260, fill: '#171717' });
        break;
      case 'hexagon':
        addElement({ ...base, type: 'hexagon', name: 'Hexagone', x: cx - 140, y: cy - 130, width: 280, height: 260, fill: primary });
        break;
      case 'star':
        addElement({ ...base, type: 'star', name: 'Étoile', x: cx - 120, y: cy - 120, width: 240, height: 240, fill: '#B45309' });
        break;
      case 'arrow':
        addElement({ ...base, type: 'arrow', name: 'Flèche', x: cx - 160, y: cy - 70, width: 320, height: 140, fill: primary });
        break;
      case 'line':
        addElement({ ...base, type: 'line', name: 'Ligne', x: cx - 240, y: cy - 2, width: 480, height: 4, fill: primary });
        break;
      case 'frame':
        addElement({ ...base, type: 'rect', name: 'Cadre bordure', x: cx - 220, y: cy - 160, width: 440, height: 320, fill: 'transparent', stroke: '#171717', strokeWidth: 6 });
        break;
      case 'pill':
        addElement({ ...base, type: 'rect', name: 'Badge pilule', x: cx - 150, y: cy - 38, width: 300, height: 76, fill: primary, borderRadius: 999 });
        break;
      case 'card':
        addElement({ ...base, type: 'rect', name: 'Carte ombrée', x: cx - 220, y: cy - 150, width: 440, height: 300, fill: '#FFFFFF', borderRadius: 16, stroke: '#E5E5E5', strokeWidth: 2, shadowEnabled: true, shadowColor: 'rgba(0,0,0,0.2)', shadowBlur: 28, shadowX: 0, shadowY: 14 });
        break;
    }
  };

  const addTextPreset = (preset: 'heading' | 'subtitle' | 'body' | 'quote' | 'badge' | 'stat') => {
    const base = {
      id: createId('el'),
      type: 'text' as const,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };
    if (preset === 'heading') {
      addElement({ ...base, name: 'Titre éditorial', x: 84, y: 180, width: Math.min(900, currentDesign.width - 168), height: 180, text: 'Votre titre éditorial', fontSize: 84, fontFamily: 'Cormorant Garamond', fontWeight: 700, textAlign: 'left', fill: '#171717', lineHeight: 1.05 });
    } else if (preset === 'subtitle') {
      addElement({ ...base, name: 'Sous-titre', x: 84, y: 380, width: 780, height: 100, text: 'Sous-titre clair et percutant', fontSize: 38, fontFamily: 'Plus Jakarta Sans', fontWeight: 600, textAlign: 'left', fill: '#4F0000', lineHeight: 1.25 });
    } else if (preset === 'body') {
      addElement({ ...base, name: 'Paragraphe', x: 84, y: 500, width: 760, height: 180, text: 'Double-cliquez sur ce texte pour le modifier directement sur le canevas.', fontSize: 28, fontFamily: 'Plus Jakarta Sans', fontWeight: 400, textAlign: 'left', fill: '#333333', lineHeight: 1.45 });
    } else if (preset === 'quote') {
      addElement({ ...base, name: 'Citation', x: 100, y: 420, width: 840, height: 220, text: '« Le design est l’ambassadeur silencieux de votre marque. »', fontSize: 52, fontFamily: 'Playfair Display', fontWeight: 500, fontStyle: 'italic', textAlign: 'center', fill: '#171717', lineHeight: 1.3 });
    } else if (preset === 'badge') {
      addElement({ ...base, name: 'Étiquette', x: 84, y: 90, width: 320, height: 52, text: 'NOUVELLE ÉDITION', fontSize: 18, fontFamily: 'IBM Plex Mono', fontWeight: 500, textAlign: 'center', fill: '#FFFFFF', textBackground: '#4F0000', letterSpacing: 2, lineHeight: 2.6 });
    } else {
      addElement({ ...base, name: 'Chiffre clé', x: 84, y: 320, width: 420, height: 160, text: '94%', fontSize: 132, fontFamily: 'Oswald', fontWeight: 700, textAlign: 'left', fill: '#4F0000', lineHeight: 1 });
    }
  };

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
        { label: 'Importer JSON / PSD / SVG / Image…', action: () => importInputRef.current?.click() },
        { label: 'Dupliquer le document', action: () => duplicateDesign(currentDesign.id) },
        { label: 'Ouvrir Reconstruction', action: () => setRoute('reconstruct') },
        { label: 'Exporter JSON éditable (.json)', action: () => exportDesignAsJson(currentDesign) },
        { label: 'Export avancé (PNG / WebP / PDF)…', action: () => setExportOpen(true) },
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
      ],
    },
    {
      id: 'layer',
      label: 'Calque',
      items: [
        { label: 'Mettre au premier plan', action: () => selectedElement && moveLayer(selectedElement.id, 'top'), disabled: !selectedElement },
        { label: 'Mettre à l’arrière-plan', action: () => selectedElement && moveLayer(selectedElement.id, 'bottom'), disabled: !selectedElement },
        { label: selectedElement?.locked ? 'Déverrouiller' : 'Verrouiller', action: () => selectedElement && updateElement(selectedElement.id, { locked: !selectedElement.locked }), disabled: !selectedElement },
        { label: selectedElement?.maskEnabled ? 'Retirer le masque' : 'Appliquer un masque arrondi', action: () => selectedElement && updateElement(selectedElement.id, { maskEnabled: !selectedElement.maskEnabled, maskShape: selectedElement.maskShape || 'rounded' }), disabled: !selectedElement },
        { label: selectedElement?.groupId ? 'Dégrouper' : 'Grouper', action: toggleGroupSelected, disabled: !selectedElement },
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
        { label: showGrid ? 'Masquer la grille (G)' : 'Afficher la grille (G)', action: () => setShowGrid((v) => !v) },
        { label: showRulers ? 'Masquer les règles (R)' : 'Afficher les règles (R)', action: toggleRulers },
        { label: 'Zoom 100 %', action: () => setZoom(1) },
      ],
    },
  ];

  const railTools: Array<{ id: DrawerTab; label: string; key: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
    { id: 'select', label: 'Sélect.', key: 'V', icon: MousePointer2 },
    { id: 'shapes', label: 'Formes', key: 'U', icon: Shapes },
    { id: 'text', label: 'Texte', key: 'T', icon: Type },
    { id: 'brush', label: 'Pinceau', key: 'B', icon: Brush },
    { id: 'import', label: 'Import', key: 'I', icon: Upload },
    { id: 'filters', label: 'Filtres', key: 'F', icon: Sliders },
    { id: 'colors', label: 'Couleur', key: 'C', icon: Palette },
  ];

  return (
    <div
      className="flex flex-col h-[calc(100vh-3.5rem)]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Input caché d'import global JSON / PSD / SVG / Image */}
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

      {/* Barre de menus style Photoshop */}
      <div className="hidden md:flex items-center justify-between px-4 h-8 bg-[#FAFAFA] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-neutral-800 text-[11px] z-30">
        <div className="flex items-center gap-1">
          {menuDefs.map((menu) => (
            <div key={menu.id} className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setOpenMenu((cur) => (cur === menu.id ? null : menu.id))}
                className={`px-2.5 py-1 hover:bg-[#EAEAEA] dark:hover:bg-neutral-800 cursor-pointer ${
                  openMenu === menu.id ? 'bg-[#EAEAEA] dark:bg-neutral-800 font-medium' : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {menu.label}
              </button>
              {openMenu === menu.id && (
                <div className="absolute left-0 top-full mt-0.5 w-64 bg-white dark:bg-[#1b1b1b] border border-[#D4D4D4] dark:border-neutral-700 shadow-lg py-1 z-50">
                  {menu.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        item.action();
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-[#F6EFEF] dark:hover:bg-neutral-800 hover:text-[#4F0000] dark:hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-neutral-400 tabular-nums">
          <span>
            {currentDesign.width}×{currentDesign.height} px · {currentDesign.dpi ?? 72} DPI ·{' '}
            {currentDesign.colorProfile ?? 'RGB'}
          </span>
        </div>
      </div>

      {/* Barre d'onglets documents (multi-documents style Photoshop) + actions rapides */}
      <div className="bg-white dark:bg-[#171717] border-b border-[#E5E5E5] dark:border-neutral-800 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-0">
          {db.designs.slice(0, 6).map((d) => {
            const active = d.id === currentDesign.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => openDesign(d.id)}
                className={`px-3 py-1.5 text-xs border-b-2 whitespace-nowrap max-w-[170px] truncate cursor-pointer ${
                  active
                    ? 'border-[#4F0000] bg-[#F6EFEF]/60 dark:bg-[#2a1515] font-medium text-[#4F0000] dark:text-[#f0baba]'
                    : 'border-transparent text-neutral-500 hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                {d.title}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleCreateNew}
            title="Nouveau document"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer shrink-0 ml-1"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => importInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer shrink-0"
          >
            <Upload className="w-3 h-3" />
            {importing ? 'Import…' : 'Importer JSON / PSD / SVG'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={currentDesign.formatId}
            onChange={(e) => handleFormatChange(e.target.value as DesignFormatId)}
            className="hidden xl:block text-[11px] bg-white dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-700 px-2 py-1"
          >
            {DESIGN_FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({f.ratioLabel})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            title="Annuler (Ctrl+Z)"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            title="Rétablir (Ctrl+Y)"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Grille (G)"
            className={`p-1.5 border cursor-pointer ${
              showGrid ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleRulers}
            title="Règles (R)"
            className={`p-1.5 border cursor-pointer ${
              showRulers ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
          </button>
          <div className="hidden sm:flex items-center border border-[#E5E5E5] dark:border-neutral-700 px-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
              className="p-1 cursor-pointer"
              aria-label="Zoom arrière"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-mono tabular-nums w-9 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              className="p-1 cursor-pointer"
              aria-label="Zoom avant"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter
          </button>
        </div>
      </div>

      {/* Corps principal : Rail Outils | Tiroir dédié | Canevas | Dock Calques & Propriétés */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* 1. Rail vertical d'icônes (style Photoshop) */}
        <div className="bg-[#FAFAFA] dark:bg-[#141414] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] dark:border-neutral-800 p-1.5 lg:w-[66px] flex lg:flex-col items-center gap-1 overflow-x-auto shrink-0">
          {railTools.map((tool) => {
            const Icon = tool.icon;
            const active = drawerTab === tool.id && drawerOpen;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => selectRailTool(tool.id)}
                title={`${tool.label} (${tool.key})`}
                className={`w-14 lg:w-full flex flex-col items-center gap-0.5 py-2 text-[10px] cursor-pointer shrink-0 transition-colors ${
                  active
                    ? 'bg-[#4F0000] text-white font-medium'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-[#EAEAEA] dark:hover:bg-neutral-800'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.6} />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        {/* 2. Panneau d'outils dédié (un onglet complet par outil !) */}
        {drawerOpen && (
          <div className="bg-white dark:bg-[#171717] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] dark:border-neutral-800 w-full lg:w-[252px] max-h-[30vh] lg:max-h-none overflow-y-auto p-3.5 space-y-4 text-xs shrink-0">
            {drawerTab === 'select' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Sélection & Alignement
                </div>
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  Glissez un élément pour le déplacer, utilisez les <strong>8 poignées</strong> pour
                  le redimensionner, la <strong>poignée ronde</strong> pour pivoter, et{' '}
                  <strong>double-cliquez un texte</strong> pour l’éditer sur place.
                </p>
                {selectedElement ? (
                  <>
                    <div className="grid grid-cols-3 gap-1">
                      <button type="button" onClick={() => updateElement(selectedElement.id, { x: 48 })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Gauche</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { x: Math.round((currentDesign.width - selectedElement.width) / 2) })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Centre H</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { x: currentDesign.width - selectedElement.width - 48 })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Droite</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { y: 48 })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Haut</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { y: Math.round((currentDesign.height - selectedElement.height) / 2) })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Centre V</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { y: currentDesign.height - selectedElement.height - 48 })} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">Bas</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => updateElement(selectedElement.id, { flipX: !selectedElement.flipX })} className="py-1.5 flex items-center justify-center gap-1 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"><FlipHorizontal2 className="w-3.5 h-3.5" /> Miroir H</button>
                      <button type="button" onClick={() => updateElement(selectedElement.id, { flipY: !selectedElement.flipY })} className="py-1.5 flex items-center justify-center gap-1 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"><FlipVertical2 className="w-3.5 h-3.5" /> Miroir V</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => moveLayer(selectedElement.id, 'top')} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer">Premier plan</button>
                      <button type="button" onClick={() => moveLayer(selectedElement.id, 'bottom')} className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer">Arrière-plan</button>
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-neutral-400">
                    Cliquez sur un élément du canevas pour afficher les contrôles d’alignement.
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'shapes' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Bibliothèque de formes
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'rect', label: 'Rectangle', icon: Square },
                    { id: 'rounded', label: 'Arrondi', icon: Square },
                    { id: 'circle', label: 'Cercle', icon: Circle },
                    { id: 'triangle', label: 'Triangle', icon: Triangle },
                    { id: 'diamond', label: 'Losange', icon: Diamond },
                    { id: 'pentagon', label: 'Pentagone', icon: Pentagon },
                    { id: 'hexagon', label: 'Hexagone', icon: Hexagon },
                    { id: 'star', label: 'Étoile', icon: Star },
                    { id: 'arrow', label: 'Flèche', icon: ArrowRight },
                    { id: 'line', label: 'Ligne', icon: Minus },
                    { id: 'frame', label: 'Cadre', icon: Square },
                    { id: 'pill', label: 'Badge', icon: Circle },
                  ].map((sh) => {
                    const Icon = sh.icon;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => addShapePreset(sh.id)}
                        className="flex flex-col items-center gap-1 py-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] hover:bg-[#F6EFEF] dark:hover:bg-[#2a1515] cursor-pointer text-[10px]"
                      >
                        <Icon className="w-4 h-4 text-[#4F0000] dark:text-[#e5b3b3]" strokeWidth={1.6} />
                        <span>{sh.label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => addShapePreset('card')}
                  className="w-full py-2 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer text-[11px] font-medium"
                >
                  + Carte moderne avec ombre
                </button>

                {selectedElement && isShapeType(selectedElement.type) && (
                  <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2.5">
                    <div className="font-medium">Style de la forme sélectionnée</div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedElement.gradientEnabled)}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            gradientEnabled: e.target.checked,
                            gradientColor2: selectedElement.gradientColor2 || '#171717',
                            gradientAngle: selectedElement.gradientAngle ?? 135,
                          })
                        }
                        className="accent-[#4F0000]"
                      />
                      <span>Activer dégradé linéaire</span>
                    </label>
                    {selectedElement.gradientEnabled && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="color"
                          value={selectedElement.gradientColor2 || '#171717'}
                          onChange={(e) => updateElement(selectedElement.id, { gradientColor2: e.target.value })}
                          className="w-full h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                        />
                        <input
                          type="number"
                          value={selectedElement.gradientAngle ?? 135}
                          onChange={(e) => updateElement(selectedElement.id, { gradientAngle: Number(e.target.value) })}
                          className="px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                          placeholder="Angle °"
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-neutral-500">Bordure (px)</label>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={selectedElement.strokeWidth ?? 0}
                          onChange={(e) =>
                            updateElement(selectedElement.id, {
                              strokeWidth: Number(e.target.value),
                              stroke: selectedElement.stroke || '#171717',
                            })
                          }
                          className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-neutral-500">Couleur bord.</label>
                        <input
                          type="color"
                          value={selectedElement.stroke || '#171717'}
                          onChange={(e) => updateElement(selectedElement.id, { stroke: e.target.value })}
                          className="w-full h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                        />
                      </div>
                    </div>
                    <select
                      value={selectedElement.strokeDash || 'solid'}
                      onChange={(e) =>
                        updateElement(selectedElement.id, {
                          strokeDash: e.target.value as DesignElement['strokeDash'],
                        })
                      }
                      className="w-full px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    >
                      <option value="solid">Trait plein</option>
                      <option value="dashed">Tirets</option>
                      <option value="dotted">Pointillés</option>
                    </select>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedElement.shadowEnabled)}
                        onChange={(e) => updateElement(selectedElement.id, { shadowEnabled: e.target.checked })}
                        className="accent-[#4F0000]"
                      />
                      <span>Ombre portée</span>
                    </label>
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'text' && (
              <div className="space-y-2.5">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Styles typographiques
                </div>
                <button type="button" onClick={() => addTextPreset('heading')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <div className="font-editorial text-xl font-bold leading-none">Titre éditorial</div>
                  <div className="text-[10px] text-neutral-400 mt-1">Cormorant Garamond · 84 px</div>
                </button>
                <button type="button" onClick={() => addTextPreset('subtitle')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <div className="font-semibold text-sm text-[#4F0000] dark:text-[#f0baba]">Sous-titre marquant</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">Plus Jakarta Sans · 38 px</div>
                </button>
                <button type="button" onClick={() => addTextPreset('body')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <div className="text-xs">Paragraphe éditorial lisible…</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">Corps · 28 px</div>
                </button>
                <button type="button" onClick={() => addTextPreset('quote')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <div className="italic font-editorial text-base">« Citation inspirante »</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">Playfair Display</div>
                </button>
                <button type="button" onClick={() => addTextPreset('badge')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <span className="inline-block bg-[#4F0000] text-white text-[10px] font-mono px-2 py-0.5">NOUVELLE ÉDITION</span>
                </button>
                <button type="button" onClick={() => addTextPreset('stat')} className="w-full text-left p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] cursor-pointer">
                  <div className="font-bold text-2xl leading-none text-[#4F0000]">94%</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">Chiffre clé · Oswald</div>
                </button>
              </div>
            )}

            {drawerTab === 'brush' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Pinceau & Gomme
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTool('brush')}
                    className={`py-2 flex items-center justify-center gap-1.5 border cursor-pointer ${
                      activeTool === 'brush' ? 'bg-[#4F0000] text-white border-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'
                    }`}
                  >
                    <Brush className="w-3.5 h-3.5" /> Pinceau
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTool('eraser')}
                    className={`py-2 flex items-center justify-center gap-1.5 border cursor-pointer ${
                      activeTool === 'eraser' ? 'bg-[#4F0000] text-white border-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5" /> Gomme
                  </button>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Épaisseur ({brushSize} px)</label>
                  <input
                    type="range"
                    min={4}
                    max={64}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-[#4F0000]"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Couleur du trait</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
                    />
                    <span className="font-mono">{brushColor}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTool('move')}
                  className="w-full py-2 border border-[#D4D4D4] dark:border-neutral-700 cursor-pointer"
                >
                  Revenir à la sélection (V)
                </button>
              </div>
            )}

            {drawerTab === 'import' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Import & Médias
                </div>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importInputRef.current?.click()}
                  className="w-full py-3 border border-dashed border-[#4F0000] bg-[#F6EFEF]/60 dark:bg-[#2a1515] text-[#4F0000] dark:text-[#f0baba] font-medium cursor-pointer flex flex-col items-center gap-1"
                >
                  <Upload className="w-4 h-4" />
                  <span>{importing ? 'Décodage…' : 'JSON, PSD, SVG ou Image'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('reconstruct')}
                  className="w-full py-2 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer text-[11px]"
                >
                  Ouvrir la Reconstruction IA
                </button>
                <div>
                  <div className="text-[11px] text-neutral-500 mb-2">Médiathèque locale</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {db.assets
                      .filter((a) => a.kind === 'image')
                      .slice(0, 6)
                      .map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() =>
                            addElement(
                              {
                                id: createId('el'),
                                type: 'image',
                                name: asset.name.slice(0, 20),
                                x: 100,
                                y: 240,
                                width: 640,
                                height: 460,
                                rotation: 0,
                                opacity: 1,
                                visible: true,
                                locked: false,
                                src: asset.url,
                                objectFit: 'cover',
                              },
                              `Asset : ${asset.name.slice(0, 16)}`
                            )
                          }
                          className="aspect-square border border-[#E5E5E5] dark:border-neutral-800 overflow-hidden cursor-pointer hover:border-[#4F0000]"
                        >
                          <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {drawerTab === 'filters' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Filtres & Retouche
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FILTER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyFilterPreset(preset)}
                      className="px-2 py-2 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer text-left truncate"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {selectedElement && (
                  <div className="space-y-2 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
                    {[
                      { key: 'brightness' as const, label: 'Luminosité', min: 40, max: 180, unit: '%' },
                      { key: 'contrast' as const, label: 'Contraste', min: 40, max: 180, unit: '%' },
                      { key: 'saturation' as const, label: 'Saturation', min: 0, max: 200, unit: '%' },
                      { key: 'temperature' as const, label: 'Température', min: -50, max: 50, unit: '' },
                      { key: 'grayscale' as const, label: 'Noir & Blanc', min: 0, max: 100, unit: '%' },
                      { key: 'sepia' as const, label: 'Sépia', min: 0, max: 100, unit: '%' },
                      { key: 'blur' as const, label: 'Flou', min: 0, max: 20, unit: 'px' },
                      { key: 'vignette' as const, label: 'Vignette', min: 0, max: 100, unit: '%' },
                    ].map((ctrl) => (
                      <div key={ctrl.key}>
                        <div className="flex justify-between text-[10px]">
                          <span className="text-neutral-500">{ctrl.label}</span>
                          <span className="font-mono tabular-nums">
                            {currentAdj[ctrl.key]}
                            {ctrl.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          value={currentAdj[ctrl.key]}
                          onChange={(e) =>
                            updateAdjustments(selectedElement.id, {
                              [ctrl.key]: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#4F0000]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'colors' && (
              <div className="space-y-4">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-neutral-400">
                  Couleurs & Dégradés
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTool('eyedropper')}
                  className={`w-full py-2 flex items-center justify-center gap-2 border cursor-pointer ${
                    activeTool === 'eyedropper' ? 'bg-[#4F0000] text-white border-[#4F0000]' : 'border-[#D4D4D4] dark:border-neutral-700'
                  }`}
                >
                  <Pipette className="w-3.5 h-3.5" /> Activer la pipette
                </button>
                <div>
                  <div className="text-[11px] text-neutral-500 mb-1.5">Palette Brand Kit</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {db.brandKit.colors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name}
                        onClick={() => {
                          if (selectedElement && selectedElement.type !== 'image') {
                            updateElement(selectedElement.id, { fill: c.hex, gradientEnabled: false });
                          } else {
                            updateDesign(currentDesign.id, { backgroundColor: c.hex });
                          }
                        }}
                        className="h-9 border border-black/15 cursor-pointer"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 mb-1.5">Dégradés rapides</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {QUICK_GRADIENTS.map((g) => (
                      <button
                        key={g.label}
                        type="button"
                        onClick={() => {
                          if (selectedElement && isShapeType(selectedElement.type)) {
                            updateElement(selectedElement.id, {
                              fill: g.c1,
                              gradientEnabled: true,
                              gradientColor2: g.c2,
                              gradientAngle: g.angle,
                            });
                          } else {
                            showToast('Sélectionnez une forme pour appliquer ce dégradé.', 'info');
                          }
                        }}
                        className="h-10 border border-black/10 cursor-pointer relative overflow-hidden"
                        style={{ background: `linear-gradient(${g.angle}deg, ${g.c1}, ${g.c2})` }}
                        title={g.label}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 mb-1">Fond du canevas</div>
                  <input
                    type="color"
                    value={currentDesign.backgroundColor}
                    onChange={(e) => updateDesign(currentDesign.id, { backgroundColor: e.target.value })}
                    className="w-full h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Zone centrale canevas */}
        <div className="flex-1 bg-[#E5E5E5] dark:bg-[#0D0D0D] overflow-auto flex flex-col min-w-0">
          {activeTool === 'eyedropper' && (
            <div className="bg-[#4F0000] text-white px-4 py-1.5 flex items-center justify-between text-xs">
              <span>Cliquez sur un élément ou sur le fond pour prélever sa couleur.</span>
              <button type="button" onClick={() => setActiveTool('move')} className="underline cursor-pointer">Annuler</button>
            </div>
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
            brushColor={brushColor}
            brushSize={brushSize}
            onSelect={setSelectedId}
            onUpdateElement={updateElement}
            onCommitHistory={pushHistory}
            onAddBrushElement={(el) => addElement(el, el.name)}
            onPickColor={handlePickColor}
          />
        </div>

        {/* 4. Dock droit style Photoshop : Calques | Propriétés | Historique */}
        <aside className="bg-white dark:bg-[#171717] border-t lg:border-t-0 lg:border-l border-[#E5E5E5] dark:border-neutral-800 w-full lg:w-[320px] flex flex-col max-h-[38vh] lg:max-h-none overflow-hidden shrink-0">
          <div className="grid grid-cols-3 border-b border-[#E5E5E5] dark:border-neutral-800 text-xs font-medium">
            {[
              { id: 'layers', label: `Calques (${currentDesign.elements.length})` },
              { id: 'props', label: 'Propriétés' },
              { id: 'history', label: 'Historique' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id as 'layers' | 'props' | 'history')}
                className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                  rightTab === tab.id
                    ? 'border-[#4F0000] text-[#4F0000] dark:text-[#f0baba]'
                    : 'border-transparent text-neutral-500 hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {rightTab === 'layers' && (
              <>
                {selectedElement && (
                  <div className="pb-3 border-b border-[#E5E5E5] dark:border-neutral-800 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedElement.blendMode || 'normal'}
                        onChange={(e) => {
                          pushHistory('Mode de fusion');
                          updateElement(selectedElement.id, { blendMode: e.target.value as LayerBlendMode });
                        }}
                        className="px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                      >
                        {BLEND_MODE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-neutral-400">Op.</span>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={selectedElement.opacity ?? 1}
                          onChange={(e) => updateElement(selectedElement.id, { opacity: Number(e.target.value) })}
                          className="w-full accent-[#4F0000]"
                        />
                        <span className="font-mono text-[10px] w-7 text-right">
                          {Math.round((selectedElement.opacity ?? 1) * 100)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedElement.maskEnabled)}
                          onChange={(e) => {
                            pushHistory('Masque');
                            updateElement(selectedElement.id, {
                              maskEnabled: e.target.checked,
                              maskShape: selectedElement.maskShape || 'rounded',
                            });
                          }}
                          className="accent-[#4F0000]"
                        />
                        Masque
                      </label>
                      {selectedElement.maskEnabled && (
                        <select
                          value={selectedElement.maskShape || 'rounded'}
                          onChange={(e) =>
                            updateElement(selectedElement.id, {
                              maskShape: e.target.value as DesignElement['maskShape'],
                            })
                          }
                          className="text-[11px] px-1.5 py-0.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          <option value="rect">Rect.</option>
                          <option value="rounded">Arrondi</option>
                          <option value="circle">Cercle</option>
                          <option value="gradient">Dégradé</option>
                        </select>
                      )}
                      <div className="flex items-center gap-0.5">
                        <button type="button" onClick={duplicateSelected} title="Dupliquer" className="p-1 hover:text-[#4F0000] cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={removeSelected} title="Supprimer" className="p-1 text-[#4F0000] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  {[...currentDesign.elements].reverse().map((el) => {
                    const active = el.id === selectedId;
                    const isRenaming = renamingId === el.id;
                    return (
                      <div
                        key={el.id}
                        onClick={() => setSelectedId(el.id)}
                        onDoubleClick={() => setRenamingId(el.id)}
                        className={`p-2 border flex items-center justify-between gap-2 cursor-pointer ${
                          active
                            ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]'
                            : 'border-[#E5E5E5] dark:border-neutral-800 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="w-7 h-7 border border-black/10 shrink-0 flex items-center justify-center overflow-hidden bg-white dark:bg-neutral-900">
                            {el.type === 'image' && el.src ? (
                              <img src={el.src} alt="" className="w-full h-full object-cover" />
                            ) : el.type === 'text' ? (
                              <Type className="w-3.5 h-3.5 text-[#4F0000]" />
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
                                className="w-full px-1 py-0.5 border border-[#4F0000] bg-white dark:bg-neutral-900 text-xs"
                              />
                            ) : (
                              <div className="truncate font-medium">
                                {el.name}
                                {el.isReferenceLayer ? ' · Réf.' : ''}
                              </div>
                            )}
                            <div className="text-[10px] text-neutral-400">
                              {el.type}
                              {el.maskEnabled ? ' · Masque' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 'up'); }} className="p-1 hover:text-[#4F0000] cursor-pointer" title="Monter"><ArrowUp className="w-3 h-3" /></button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 'down'); }} className="p-1 hover:text-[#4F0000] cursor-pointer" title="Descendre"><ArrowDown className="w-3 h-3" /></button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); updateElement(el.id, { visible: !el.visible }); }} className="p-1 hover:text-[#4F0000] cursor-pointer" title="Masquer / Afficher">
                            {el.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-neutral-400" />}
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); updateElement(el.id, { locked: !el.locked }); }} className="p-1 hover:text-[#4F0000] cursor-pointer" title="Verrouiller">
                            {el.locked ? <Lock className="w-3 h-3 text-[#4F0000]" /> : <Unlock className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {rightTab === 'props' && (
              <>
                {!selectedElement ? (
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-neutral-500 mb-1">Titre du document</label>
                      <input
                        type="text"
                        value={currentDesign.title}
                        onChange={(e) => updateDesign(currentDesign.id, { title: e.target.value })}
                        className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-neutral-500 mb-1">Largeur (px)</label>
                        <input
                          type="number"
                          min={200}
                          max={6000}
                          value={currentDesign.width}
                          onChange={(e) =>
                            updateDesign(currentDesign.id, { formatId: 'custom', width: Math.max(200, Number(e.target.value) || 1080) })
                          }
                          className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-neutral-500 mb-1">Hauteur (px)</label>
                        <input
                          type="number"
                          min={200}
                          max={6000}
                          value={currentDesign.height}
                          onChange={(e) =>
                            updateDesign(currentDesign.id, { formatId: 'custom', height: Math.max(200, Number(e.target.value) || 1080) })
                          }
                          className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-neutral-500 mb-1">DPI</label>
                        <select
                          value={currentDesign.dpi ?? 72}
                          onChange={(e) => updateDesign(currentDesign.id, { dpi: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          <option value={72}>72 DPI</option>
                          <option value={150}>150 DPI</option>
                          <option value={300}>300 DPI</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-neutral-500 mb-1">Profil</label>
                        <select
                          value={currentDesign.colorProfile ?? 'RGB'}
                          onChange={(e) => updateDesign(currentDesign.id, { colorProfile: e.target.value as 'RGB' | 'CMYK' })}
                          className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          <option value="RGB">RVB (Écran)</option>
                          <option value="CMYK">CMJN (Prépresse)</option>
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(currentDesign.showCropMarks)}
                        onChange={(e) => updateDesign(currentDesign.id, { showCropMarks: e.target.checked })}
                        className="accent-[#4F0000]"
                      />
                      <span>Fond perdu & repères d’impression</span>
                    </label>
                    <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 flex gap-2">
                      <button type="button" onClick={() => duplicateDesign(currentDesign.id)} className="flex-1 py-2 border border-[#D4D4D4] dark:border-neutral-700 cursor-pointer">Dupliquer</button>
                      {db.designs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteDesign(currentDesign.id);
                            showToast('Design supprimé.', 'info');
                          }}
                          className="px-3 py-2 border border-[#E5E5E5] text-[#4F0000] cursor-pointer"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5] dark:border-neutral-800">
                      <span className="font-semibold truncate">{selectedElement.name}</span>
                      <div className="flex gap-1">
                        <button type="button" onClick={toggleGroupSelected} className="p-1 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer">
                          {selectedElement.groupId ? <Ungroup className="w-3.5 h-3.5" /> : <Group className="w-3.5 h-3.5" />}
                        </button>
                        <button type="button" onClick={duplicateSelected} className="p-1 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={removeSelected} className="p-1 text-[#4F0000] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-neutral-500 text-[10px]">X</label>
                        <input type="number" value={Math.round(selectedElement.x)} onChange={(e) => updateElement(selectedElement.id, { x: Number(e.target.value) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                      </div>
                      <div>
                        <label className="text-neutral-500 text-[10px]">Y</label>
                        <input type="number" value={Math.round(selectedElement.y)} onChange={(e) => updateElement(selectedElement.id, { y: Number(e.target.value) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                      </div>
                      <div>
                        <label className="text-neutral-500 text-[10px]">Largeur</label>
                        <input type="number" value={Math.round(selectedElement.width)} onChange={(e) => updateElement(selectedElement.id, { width: Math.max(8, Number(e.target.value)) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                      </div>
                      <div>
                        <label className="text-neutral-500 text-[10px]">Hauteur</label>
                        <input type="number" value={Math.round(selectedElement.height)} onChange={(e) => updateElement(selectedElement.id, { height: Math.max(2, Number(e.target.value)) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-neutral-500 text-[10px] flex items-center gap-1"><RotateCw className="w-3 h-3" /> Rotation (°)</label>
                        <input type="number" value={selectedElement.rotation} onChange={(e) => updateElement(selectedElement.id, { rotation: Number(e.target.value) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                      </div>
                      {selectedElement.type === 'rect' || selectedElement.type === 'image' ? (
                        <div>
                          <label className="text-neutral-500 text-[10px]">Arrondi (px)</label>
                          <input type="number" min={0} max={500} value={selectedElement.borderRadius ?? 0} onChange={(e) => updateElement(selectedElement.id, { borderRadius: Number(e.target.value) })} className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent" />
                        </div>
                      ) : null}
                    </div>

                    {selectedElement.type === 'text' && (
                      <div className="space-y-2.5 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                        <textarea
                          rows={3}
                          value={selectedElement.text || ''}
                          onChange={(e) => updateElement(selectedElement.id, { text: e.target.value })}
                          className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={selectedElement.fontFamily || 'Cormorant Garamond'}
                            onChange={(e) => updateElement(selectedElement.id, { fontFamily: e.target.value })}
                            className="px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            {STUDIO_FONTS.map((font) => (
                              <option key={font} value={font}>{font}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={10}
                            max={260}
                            value={selectedElement.fontSize ?? 42}
                            onChange={(e) => updateElement(selectedElement.id, { fontSize: Number(e.target.value) })}
                            className="px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                          />
                        </div>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => updateElement(selectedElement.id, { fontWeight: (selectedElement.fontWeight ?? 400) >= 600 ? 400 : 700 })} className={`p-1.5 border cursor-pointer ${(selectedElement.fontWeight ?? 400) >= 600 ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><Bold className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic' })} className={`p-1.5 border cursor-pointer ${selectedElement.fontStyle === 'italic' ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><Italic className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { textUnderline: !selectedElement.textUnderline })} className={`p-1.5 border cursor-pointer ${selectedElement.textUnderline ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><Underline className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { textTransform: selectedElement.textTransform === 'uppercase' ? 'none' : 'uppercase' })} className={`px-2 border text-[10px] font-bold cursor-pointer ${selectedElement.textTransform === 'uppercase' ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}>AA</button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'left' })} className={`p-1.5 border cursor-pointer ${selectedElement.textAlign === 'left' ? 'border-[#4F0000] bg-[#F6EFEF]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><AlignLeft className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'center' })} className={`p-1.5 border cursor-pointer ${selectedElement.textAlign === 'center' ? 'border-[#4F0000] bg-[#F6EFEF]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><AlignCenter className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => updateElement(selectedElement.id, { textAlign: 'right' })} className={`p-1.5 border cursor-pointer ${selectedElement.textAlign === 'right' ? 'border-[#4F0000] bg-[#F6EFEF]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}><AlignRight className="w-3.5 h-3.5" /></button>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={Boolean(selectedElement.textShadow)} onChange={(e) => updateElement(selectedElement.id, { textShadow: e.target.checked })} className="accent-[#4F0000]" />
                          <span>Ombre portée texte</span>
                        </label>
                      </div>
                    )}

                    {selectedElement.type === 'image' && (
                      <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                        <button type="button" onClick={() => updateElement(selectedElement.id, { objectFit: 'cover' })} className={`py-1.5 border cursor-pointer ${selectedElement.objectFit !== 'contain' ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}>Remplir</button>
                        <button type="button" onClick={() => updateElement(selectedElement.id, { objectFit: 'contain' })} className={`py-1.5 border cursor-pointer ${selectedElement.objectFit === 'contain' ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]' : 'border-[#E5E5E5] dark:border-neutral-700'}`}>Entier</button>
                      </div>
                    )}

                    {selectedElement.type !== 'image' && (
                      <div className="pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                        <label className="text-neutral-500 text-[10px] block mb-1">Couleur</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedElement.fill && selectedElement.fill !== 'transparent' ? selectedElement.fill : '#4F0000'}
                            onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })}
                            className="w-8 h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={selectedElement.fill || ''}
                            onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })}
                            className="flex-1 px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-transparent"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {rightTab === 'history' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-neutral-500 mb-2">
                  <History className="w-3.5 h-3.5" />
                  <span>Historique ({historyPast.length})</span>
                </div>
                {historyPast.length === 0 ? (
                  <p className="text-neutral-500 leading-relaxed">
                    Chaque déplacement, ajout, filtre ou redimensionnement est enregistré ici.
                  </p>
                ) : (
                  [...historyPast]
                    .map((entry, idx) => ({ entry, idx }))
                    .reverse()
                    .map(({ entry, idx }) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => restoreHistoryIndex(idx)}
                        className="w-full text-left px-2.5 py-2 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium">{entry.label}</span>
                        <span className="text-[10px] font-mono text-neutral-400 shrink-0">{entry.timestamp}</span>
                      </button>
                    ))
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Modale Export avancé (inclut JSON éditable !) */}
      <EditorialModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Exporter le design"
        subtitle={`${currentDesign.title} · ${Math.round(currentDesign.width * exportScale)} × ${Math.round(currentDesign.height * exportScale)} px`}
      >
        <div className="space-y-5">
          {db.exportPresets && db.exportPresets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {db.exportPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyExportPreset(preset.id)}
                  className="px-2.5 py-1.5 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          )}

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
                      ? 'bg-[#4F0000] text-white border-[#4F0000]'
                      : 'border-[#E5E5E5] dark:border-neutral-700'
                  }`}
                >
                  {fmt === 'JSON' && <FileJson className="w-3 h-3" />}
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          {exportFormat === 'JSON' ? (
            <div className="bg-[#F5F5F5] dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-800 p-3 text-xs text-neutral-600 dark:text-neutral-300">
              Exporte tous les calques, textes, formes, dégradés, ombres, masques et réglages en
              fichier <strong>.design.json</strong> ré-importable et reconstructible à l’infini.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
                    Échelle
                  </label>
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  >
                    <option value={1}>1× ({currentDesign.width}×{currentDesign.height})</option>
                    <option value={2}>2× ({currentDesign.width * 2}×{currentDesign.height * 2})</option>
                    <option value={3}>3× ({currentDesign.width * 3}×{currentDesign.height * 3})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
                    Qualité ({exportQuality}%)
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={exportQuality}
                    onChange={(e) => setExportQuality(Number(e.target.value))}
                    className="w-full accent-[#4F0000] mt-2"
                  />
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {(exportFormat === 'PNG' || exportFormat === 'WebP') && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={exportTransparent} onChange={(e) => setExportTransparent(e.target.checked)} className="accent-[#4F0000]" />
                    <span>Conserver le fond transparent</span>
                  </label>
                )}
                {exportFormat !== 'SVG' && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={exportCropMarks} onChange={(e) => setExportCropMarks(e.target.checked)} className="accent-[#4F0000]" />
                    <span>Inclure les traits de coupe d’impression</span>
                  </label>
                )}
              </div>
            </>
          )}

          <div className="bg-[#F5F5F5] dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-800 px-3.5 py-2 text-[11px] font-mono flex justify-between tabular-nums">
            <span>Taille estimée</span>
            <span>{estimatedKb >= 1024 ? `${(estimatedKb / 1024).toFixed(1)} Mo` : `${estimatedKb} Ko`}</span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button type="button" onClick={() => setExportOpen(false)} className="px-4 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer">
              Annuler
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-60"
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
