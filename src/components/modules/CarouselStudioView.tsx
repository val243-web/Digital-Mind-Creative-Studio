import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Image as ImageIcon,
  Italic,
  Layers,
  Lock,
  Minus,
  Plus,
  Shapes,
  Trash2,
  Type,
  Underline,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { CarouselProject, CarouselSlide, DesignElement, DesignElementType } from '../../types/studio';
import { createId } from '../../lib/formats';
import { exportCarouselPdf, exportCarouselPngSequence } from '../../lib/exportEngine';
import { isShapeType, STUDIO_FONTS } from '../../lib/shapes';
import { DesignCanvasStage } from './DesignStudioView';
import { EditorialModal } from '../ui/Primitives';

type InspectorTab = 'slide' | 'element' | 'layers';

const SHAPE_PRESETS: Array<{ type: DesignElementType; label: string; borderRadius?: number }> = [
  { type: 'rect', label: 'Rectangle' },
  { type: 'rect', label: 'Arrondi', borderRadius: 36 },
  { type: 'circle', label: 'Cercle' },
  { type: 'triangle', label: 'Triangle' },
  { type: 'diamond', label: 'Losange' },
  { type: 'star', label: 'Étoile' },
  { type: 'arrow', label: 'Flèche' },
  { type: 'line', label: 'Ligne' },
];

export const CarouselStudioView: React.FC = () => {
  const {
    db,
    activeCarouselId,
    openCarousel,
    addCarousel,
    updateCarousel,
    updateCarouselSlide,
    recordExport,
    showToast,
  } = useStudioStore();

  const current = db.carousels.find((c) => c.id === activeCarouselId) ?? db.carousels[0] ?? null;
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('slide');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [zoom, setZoom] = useState(0.78);
  const [showGrid, setShowGrid] = useState(false);
  const [openMenu, setOpenMenu] = useState<'text' | 'shape' | 'image' | null>(null);

  const imageUploadRef = useRef<HTMLInputElement>(null);
  const replaceImageRef = useRef<HTMLInputElement>(null);

  const safeIndex = current ? Math.min(slideIndex, Math.max(0, current.slides.length - 1)) : 0;
  const activeSlide = current?.slides[safeIndex] ?? null;
  const selectedElement = activeSlide?.elements.find((e) => e.id === selectedElementId) ?? null;

  const accentHex = db.personalization?.customAccent || '#4F0000';
  const brandColors = db.brandKit.colors.map((c) => c.hex);

  const selectElement = (id: string | null) => {
    setSelectedElementId(id);
    if (id) setInspectorTab('element');
  };

  const updateSlideElements = (updater: (els: DesignElement[]) => DesignElement[]) => {
    if (!current || !activeSlide) return;
    updateCarouselSlide(current.id, activeSlide.id, {
      elements: updater(activeSlide.elements),
    });
  };

  const patchElement = (elId: string, patch: Partial<DesignElement>) => {
    updateSlideElements((els) => els.map((el) => (el.id === elId ? { ...el, ...patch } : el)));
  };

  const addElementToSlide = (el: DesignElement) => {
    updateSlideElements((els) => [...els, el]);
    setSelectedElementId(el.id);
    setInspectorTab('element');
    setOpenMenu(null);
  };

  const handleAddText = (variant: 'title' | 'subtitle' | 'body' | 'badge') => {
    if (!current || !activeSlide) return;
    const isDarkBg = activeSlide.backgroundColor.toLowerCase() !== '#ffffff' && activeSlide.backgroundColor.toLowerCase() !== '#f5f5f5';
    const textColor = isDarkBg ? '#FFFFFF' : '#171717';
    const presets: Record<typeof variant, Partial<DesignElement>> = {
      title: {
        name: 'Titre',
        text: 'Votre titre fort',
        fontSize: 82,
        fontFamily: 'Cormorant Garamond',
        fontWeight: 600,
        width: Math.round(current.width * 0.82),
        height: 180,
        y: Math.round(current.height * 0.22),
        fill: textColor,
        lineHeight: 1.08,
      },
      subtitle: {
        name: 'Sous-titre',
        text: 'Sous-titre clair et concis',
        fontSize: 40,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: 500,
        width: Math.round(current.width * 0.78),
        height: 100,
        y: Math.round(current.height * 0.42),
        fill: isDarkBg ? '#F5F5F5' : accentHex,
        lineHeight: 1.25,
      },
      body: {
        name: 'Paragraphe',
        text: 'Ajoutez ici votre explication ou vos points clés pour engager votre audience.',
        fontSize: 32,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: 400,
        width: Math.round(current.width * 0.8),
        height: 220,
        y: Math.round(current.height * 0.56),
        fill: textColor,
        lineHeight: 1.45,
      },
      badge: {
        name: 'Badge',
        text: 'POINT CLÉ',
        fontSize: 22,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 600,
        textTransform: 'uppercase',
        width: 280,
        height: 58,
        y: 96,
        fill: '#FFFFFF',
        textBackground: accentHex,
        textAlign: 'center',
        lineHeight: 1.6,
        letterSpacing: 2,
      },
    };
    const p = presets[variant];
    addElementToSlide({
      id: createId('el'),
      type: 'text',
      name: p.name || 'Texte',
      x: Math.round((current.width - (p.width || 600)) / 2),
      y: p.y ?? 200,
      width: p.width || 600,
      height: p.height || 140,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      textAlign: 'left',
      ...p,
    });
  };

  const handleAddShape = (type: DesignElementType, label: string, borderRadius?: number) => {
    if (!current) return;
    const isLine = type === 'line';
    const w = isLine ? Math.round(current.width * 0.55) : 280;
    const h = isLine ? 8 : 280;
    addElementToSlide({
      id: createId('el'),
      type,
      name: label,
      x: Math.round((current.width - w) / 2),
      y: Math.round((current.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: isLine ? accentHex : accentHex,
      stroke: isLine ? 'none' : '#171717',
      strokeWidth: isLine ? 0 : 3,
      strokeDash: 'solid',
      borderRadius: borderRadius ?? 0,
    });
  };

  const handleImageFile = (file: File, replaceId?: string) => {
    if (!current) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      if (replaceId) {
        patchElement(replaceId, { src });
        showToast('Image remplacée.', 'success');
      } else {
        const w = Math.round(current.width * 0.65);
        const h = Math.round(w * 0.72);
        addElementToSlide({
          id: createId('el'),
          type: 'image',
          name: file.name.replace(/\.[^.]+$/, '') || 'Image',
          x: Math.round((current.width - w) / 2),
          y: Math.round((current.height - h) / 2),
          width: w,
          height: h,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src,
          objectFit: 'cover',
          borderRadius: 0,
        });
        showToast('Image ajoutée à la diapositive.', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickAssetImage = (url: string, name: string) => {
    if (!current) return;
    const w = Math.round(current.width * 0.65);
    const h = Math.round(w * 0.72);
    addElementToSlide({
      id: createId('el'),
      type: 'image',
      name,
      x: Math.round((current.width - w) / 2),
      y: Math.round((current.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      src: url,
      objectFit: 'cover',
      borderRadius: 0,
    });
  };

  const handleDuplicateElement = (elId: string) => {
    if (!activeSlide) return;
    const target = activeSlide.elements.find((e) => e.id === elId);
    if (!target) return;
    const copy: DesignElement = {
      ...JSON.parse(JSON.stringify(target)),
      id: createId('el'),
      name: `${target.name} (copie)`,
      x: target.x + 28,
      y: target.y + 28,
    };
    addElementToSlide(copy);
  };

  const handleDeleteElement = (elId: string) => {
    updateSlideElements((els) => els.filter((el) => el.id !== elId));
    if (selectedElementId === elId) {
      setSelectedElementId(null);
    }
  };

  const handleMoveElementOrder = (elId: string, dir: 'up' | 'down') => {
    if (!activeSlide) return;
    const idx = activeSlide.elements.findIndex((e) => e.id === elId);
    if (idx === -1) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= activeSlide.elements.length) return;
    const next = [...activeSlide.elements];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateSlideElements(() => next);
  };

  const handleNewCarousel = () => {
    const newCar: CarouselProject = {
      id: createId('car'),
      title: `Nouveau carrousel ${db.carousels.length + 1}`,
      platform: 'Instagram',
      formatId: 'ig_portrait',
      width: 1080,
      height: 1350,
      showPageNumber: true,
      updatedAt: new Date().toISOString(),
      slides: [
        {
          id: createId('sl'),
          order: 0,
          title: 'Couverture',
          backgroundColor: accentHex,
          elements: [
            {
              id: createId('el'),
              type: 'text',
              name: 'Titre',
              x: 84,
              y: 380,
              width: 912,
              height: 300,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              text: 'Titre du carrousel',
              fontSize: 92,
              fontFamily: 'Cormorant Garamond',
              fontWeight: 600,
              textAlign: 'left',
              fill: '#FFFFFF',
              lineHeight: 1.1,
            },
          ],
        },
        {
          id: createId('sl'),
          order: 1,
          title: 'Contenu',
          backgroundColor: '#FFFFFF',
          elements: [
            {
              id: createId('el'),
              type: 'text',
              name: 'Texte',
              x: 84,
              y: 260,
              width: 900,
              height: 360,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              text: 'Développez ici votre idée principale avec clarté et concision.',
              fontSize: 44,
              fontFamily: 'Plus Jakarta Sans',
              fontWeight: 400,
              textAlign: 'left',
              fill: '#171717',
              lineHeight: 1.45,
            },
          ],
        },
      ],
    };
    addCarousel(newCar);
    setSlideIndex(0);
    setSelectedElementId(null);
    showToast('Nouveau carrousel créé.', 'success');
  };

  const handleAddSlide = () => {
    if (!current) return;
    const newSlide: CarouselSlide = {
      id: createId('sl'),
      order: current.slides.length,
      title: `Diapositive ${current.slides.length + 1}`,
      backgroundColor: current.slides.length % 2 === 0 ? '#FFFFFF' : '#F5F5F5',
      elements: [
        {
          id: createId('el'),
          type: 'text',
          name: 'Sous-titre',
          x: 84,
          y: 140,
          width: 440,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: `0${current.slides.length} · POINT CLÉ`,
          fontSize: 24,
          fontFamily: 'IBM Plex Mono',
          fontWeight: 500,
          textAlign: 'left',
          fill: accentHex,
        },
        {
          id: createId('el'),
          type: 'text',
          name: 'Titre',
          x: 84,
          y: 260,
          width: 900,
          height: 200,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Nouvelle idée',
          fontSize: 80,
          fontFamily: 'Cormorant Garamond',
          fontWeight: 600,
          textAlign: 'left',
          fill: '#171717',
        },
      ],
    };
    updateCarousel(current.id, { slides: [...current.slides, newSlide] });
    setSlideIndex(current.slides.length);
    setSelectedElementId(null);
  };

  const handleDuplicateSlide = () => {
    if (!current || !activeSlide) return;
    const copy: CarouselSlide = {
      ...JSON.parse(JSON.stringify(activeSlide)),
      id: createId('sl'),
      title: `${activeSlide.title} (copie)`,
    };
    const nextSlides = [...current.slides];
    nextSlides.splice(safeIndex + 1, 0, copy);
    updateCarousel(current.id, {
      slides: nextSlides.map((s, i) => ({ ...s, order: i })),
    });
    setSlideIndex(safeIndex + 1);
  };

  const handleDeleteSlide = () => {
    if (!current || current.slides.length <= 1) return;
    const nextSlides = current.slides
      .filter((_, i) => i !== safeIndex)
      .map((s, i) => ({ ...s, order: i }));
    updateCarousel(current.id, { slides: nextSlides });
    setSlideIndex(Math.max(0, safeIndex - 1));
    setSelectedElementId(null);
  };

  const handleMoveSlide = (dir: -1 | 1) => {
    if (!current) return;
    const target = safeIndex + dir;
    if (target < 0 || target >= current.slides.length) return;
    const nextSlides = [...current.slides];
    [nextSlides[safeIndex], nextSlides[target]] = [nextSlides[target], nextSlides[safeIndex]];
    updateCarousel(current.id, {
      slides: nextSlides.map((s, i) => ({ ...s, order: i })),
    });
    setSlideIndex(target);
  };

  const applyBgToAllSlides = () => {
    if (!current || !activeSlide) return;
    updateCarousel(current.id, {
      slides: current.slides.map((s) => ({ ...s, backgroundColor: activeSlide.backgroundColor })),
    });
    showToast('Fond appliqué à toutes les diapositives.', 'success');
  };

  const applyBrandPresetGlobally = (presetId: string) => {
    if (!current) return;
    const preset = db.brandKit.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const nextSlides = current.slides.map((slide, idx) => ({
      ...slide,
      backgroundColor: idx === 0 ? preset.accentColor : preset.backgroundColor,
      elements: slide.elements.map((el) =>
        el.type === 'text'
          ? {
              ...el,
              fill: idx === 0 ? '#FFFFFF' : preset.primaryTextColor,
            }
          : el.type === 'line'
            ? { ...el, fill: idx === 0 ? '#FFFFFF' : preset.accentColor }
            : el
      ),
    }));
    updateCarousel(current.id, { slides: nextSlides, brandPresetId: presetId });
    showToast(`Branding « ${preset.name} » appliqué à tout le carrousel.`, 'success');
  };

  const handleExportPdf = async () => {
    if (!current) return;
    setExporting(true);
    try {
      await exportCarouselPdf(
        current.title,
        current.width,
        current.height,
        current.slides,
        current.showPageNumber
      );
      recordExport({
        itemTitle: current.title,
        kind: 'Carrousel',
        format: 'PDF',
        dimensions: `${current.width}×${current.height} · ${current.slides.length} slides`,
        quality: 92,
      });
      showToast('Carrousel exporté en PDF multi-pages.', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPngs = async () => {
    if (!current) return;
    setExporting(true);
    try {
      await exportCarouselPngSequence(
        current.title,
        current.width,
        current.height,
        current.slides,
        current.showPageNumber
      );
      recordExport({
        itemTitle: current.title,
        kind: 'Carrousel',
        format: 'PNG',
        dimensions: `${current.width}×${current.height} · ${current.slides.length} PNG`,
        quality: 100,
      });
      showToast(`${current.slides.length} diapositives PNG exportées.`, 'success');
    } finally {
      setExporting(false);
    }
  };

  if (!current || !activeSlide) return null;

  const imageAssets = db.assets.filter((a) => a.kind === 'image' || a.kind === 'svg');
  const reversedLayers = [...activeSlide.elements].reverse();

  return (
    <div className="max-w-[1520px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Input caché pour upload image */}
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceImageRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && selectedElement) handleImageFile(f, selectedElement.id);
          e.target.value = '';
        }}
      />

      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold leading-none">
              Carousel Studio
            </h1>
            <p className="text-[11px] text-neutral-500 mt-1">
              Éditeur complet : textes, formes vectorielles, images, fonds, contours et calques.
            </p>
          </div>
          <select
            value={current.id}
            onChange={(e) => {
              openCarousel(e.target.value);
              setSlideIndex(0);
              setSelectedElementId(null);
            }}
            className="text-xs bg-white dark:bg-neutral-900 border border-[#D4D4D4] dark:border-neutral-700 px-2.5 py-1.5"
          >
            {db.carousels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={current.title}
            onChange={(e) => updateCarousel(current.id, { title: e.target.value })}
            aria-label="Titre du carrousel"
            className="text-xs bg-white dark:bg-neutral-900 border border-[#D4D4D4] dark:border-neutral-700 px-2.5 py-1.5 w-44"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewCarousel}
            className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-neutral-900 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer"
          >
            Nouveau
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Aperçu
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            style={{ backgroundColor: 'var(--color-dm-burgundy)' }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer disabled:opacity-60 hover:opacity-90"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPngs}
            style={{ borderColor: 'var(--color-dm-burgundy)', color: 'var(--color-dm-burgundy)' }}
            className="px-3 py-1.5 text-xs font-medium border bg-white dark:bg-neutral-900 cursor-pointer disabled:opacity-60"
          >
            Lot PNG
          </button>
        </div>
      </div>

      {/* Corps éditeur */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Bande des diapositives */}
        <div className="lg:col-span-2 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 tabular-nums">
              Diapos ({current.slides.length})
            </span>
            <button
              type="button"
              onClick={handleAddSlide}
              style={{ color: 'var(--color-dm-burgundy)' }}
              className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter
            </button>
          </div>

          <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:max-h-[560px] pb-1">
            {current.slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => {
                  setSlideIndex(idx);
                  setSelectedElementId(null);
                }}
                style={idx === safeIndex ? { borderColor: 'var(--color-dm-burgundy)' } : undefined}
                className={`min-w-[130px] lg:min-w-0 p-2 text-left border transition-colors cursor-pointer ${
                  idx === safeIndex
                    ? 'bg-[#F6EFEF] dark:bg-[#2a1515]'
                    : 'border-[#E5E5E5] dark:border-neutral-800 bg-white dark:bg-neutral-900/60 hover:border-neutral-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 mb-1.5">
                  <span>{String(idx + 1).padStart(2, '0')}</span>
                  <span>{slide.elements.length} él.</span>
                </div>
                <div
                  className="w-full h-12 border border-black/10 mb-1.5 flex items-center justify-center overflow-hidden px-1"
                  style={{ backgroundColor: slide.backgroundColor }}
                >
                  <span
                    className="text-[9px] truncate font-medium opacity-75"
                    style={{
                      color:
                        slide.backgroundColor.toLowerCase() === '#ffffff' ||
                        slide.backgroundColor.toLowerCase() === '#f5f5f5'
                          ? '#171717'
                          : '#FFFFFF',
                    }}
                  >
                    {slide.elements.find((e) => e.type === 'text')?.text?.slice(0, 22) || slide.title}
                  </span>
                </div>
                <div className="text-[11px] font-medium truncate">{slide.title}</div>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800 mt-auto">
            <button
              type="button"
              onClick={() => handleMoveSlide(-1)}
              disabled={safeIndex === 0}
              className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
              title="Déplacer avant"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveSlide(1)}
              disabled={safeIndex === current.slides.length - 1}
              className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
              title="Déplacer après"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDuplicateSlide}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer"
              title="Dupliquer la diapositive"
            >
              <Copy className="w-3 h-3" /> Dupl.
            </button>
            <button
              type="button"
              onClick={handleDeleteSlide}
              disabled={current.slides.length <= 1}
              className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 text-[#4F0000] dark:text-[#f0baba] disabled:opacity-30 cursor-pointer"
              title="Supprimer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Zone centrale : barre de création + canevas */}
        <div className="lg:col-span-6 flex flex-col gap-2">
          {/* Barre d'outils d'ajout rapide */}
          <div className="relative bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Menu + Texte */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === 'text' ? null : 'text')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer font-medium"
                >
                  <Type className="w-3.5 h-3.5" /> + Texte
                </button>
                {openMenu === 'text' && (
                  <div className="absolute left-0 top-full mt-1 z-30 w-44 bg-white dark:bg-[#1E1E1E] border border-[#D4D4D4] dark:border-neutral-700 shadow-lg p-1 flex flex-col">
                    <button
                      type="button"
                      onClick={() => handleAddText('title')}
                      className="text-left px-2.5 py-1.5 text-xs hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer font-semibold"
                    >
                      Titre éditorial
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddText('subtitle')}
                      className="text-left px-2.5 py-1.5 text-xs hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      Sous-titre
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddText('body')}
                      className="text-left px-2.5 py-1.5 text-xs hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      Paragraphe
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddText('badge')}
                      className="text-left px-2.5 py-1.5 text-xs hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      Badge / Étiquette
                    </button>
                  </div>
                )}
              </div>

              {/* Menu + Formes vectorielles */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === 'shape' ? null : 'shape')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer font-medium"
                >
                  <Shapes className="w-3.5 h-3.5" /> + Forme
                </button>
                {openMenu === 'shape' && (
                  <div className="absolute left-0 top-full mt-1 z-30 w-56 bg-white dark:bg-[#1E1E1E] border border-[#D4D4D4] dark:border-neutral-700 shadow-lg p-1.5 grid grid-cols-2 gap-1">
                    {SHAPE_PRESETS.map((sh) => (
                      <button
                        key={sh.label}
                        type="button"
                        onClick={() => handleAddShape(sh.type, sh.label, sh.borderRadius)}
                        className="text-left px-2 py-1.5 text-xs hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5"
                      >
                        {sh.type === 'line' ? (
                          <Minus className="w-3 h-3 shrink-0" />
                        ) : (
                          <Shapes className="w-3 h-3 shrink-0" />
                        )}
                        {sh.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Menu + Image */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === 'image' ? null : 'image')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer font-medium"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> + Image
                </button>
                {openMenu === 'image' && (
                  <div className="absolute left-0 top-full mt-1 z-30 w-64 bg-white dark:bg-[#1E1E1E] border border-[#D4D4D4] dark:border-neutral-700 shadow-lg p-2 space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        imageUploadRef.current?.click();
                      }}
                      style={{ backgroundColor: 'var(--color-dm-burgundy)' }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-white cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Importer depuis l’ordinateur
                    </button>
                    {imageAssets.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] uppercase tracking-wide text-neutral-500">
                          Bibliothèque locale
                        </div>
                        <div className="grid grid-cols-3 gap-1 max-h-36 overflow-y-auto">
                          {imageAssets.slice(0, 9).map((asset) => (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() => handlePickAssetImage(asset.url, asset.name)}
                              className="h-12 border border-[#E5E5E5] dark:border-neutral-700 overflow-hidden cursor-pointer hover:border-[var(--color-dm-burgundy)]"
                              title={asset.name}
                            >
                              <img
                                src={asset.url}
                                alt={asset.name}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Grille & Zoom */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                style={
                  showGrid
                    ? { borderColor: 'var(--color-dm-burgundy)', color: 'var(--color-dm-burgundy)' }
                    : undefined
                }
                className={`p-1.5 border cursor-pointer ${
                  showGrid
                    ? 'bg-[#F6EFEF] dark:bg-[#2a1515]'
                    : 'border-[#E5E5E5] dark:border-neutral-700'
                }`}
                title="Afficher / masquer la grille"
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
                title="Zoom arrière"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] w-11 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
                title="Zoom avant"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Canevas éditable */}
          <div
            onClick={() => setOpenMenu(null)}
            className="bg-[#EAEAEA] dark:bg-[#0D0D0D] border border-[#E5E5E5] dark:border-neutral-800 flex items-center justify-center overflow-auto min-h-[520px] p-4"
          >
            <DesignCanvasStage
              width={current.width}
              height={current.height}
              backgroundColor={activeSlide.backgroundColor}
              elements={activeSlide.elements}
              selectedId={selectedElementId}
              zoom={zoom}
              showGrid={showGrid}
              onSelect={selectElement}
              onUpdateElement={patchElement}
              onCommitHistory={() => {}}
              onZoomChange={(next) => setZoom(Math.min(1.4, Math.max(0.5, next)))}
            />
          </div>
        </div>

        {/* Inspecteur droit à 3 onglets */}
        <div className="lg:col-span-4 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 flex flex-col max-h-[680px]">
          <div className="grid grid-cols-3 border-b border-[#E5E5E5] dark:border-neutral-800 text-xs font-medium">
            {(
              [
                { id: 'slide', label: 'Diapo' },
                { id: 'element', label: 'Élément' },
                { id: 'layers', label: `Calques (${activeSlide.elements.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                style={
                  inspectorTab === tab.id
                    ? { borderBottomColor: 'var(--color-dm-burgundy)', color: 'var(--color-dm-burgundy)' }
                    : undefined
                }
                className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
                  inspectorTab === tab.id
                    ? 'bg-[#FBF9F9] dark:bg-[#221616]'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 overflow-y-auto flex-1 space-y-4 text-xs">
            {/* ONGLET DIAPO */}
            {inspectorTab === 'slide' && (
              <>
                <div>
                  <label className="block text-neutral-500 mb-1">Titre de la diapositive</label>
                  <input
                    type="text"
                    value={activeSlide.title}
                    onChange={(e) =>
                      updateCarouselSlide(current.id, activeSlide.id, { title: e.target.value })
                    }
                    className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Format du carrousel</label>
                  <select
                    value={current.formatId}
                    onChange={(e) => {
                      const fmt = e.target.value as 'ig_portrait' | 'ig_square';
                      updateCarousel(current.id, {
                        formatId: fmt,
                        width: 1080,
                        height: fmt === 'ig_portrait' ? 1350 : 1080,
                      });
                    }}
                    className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  >
                    <option value="ig_portrait">4:5 Portrait (1080×1350)</option>
                    <option value="ig_square">1:1 Carré (1080×1080)</option>
                  </select>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                  <label className="block font-medium">Fond de la diapositive</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activeSlide.backgroundColor}
                      onChange={(e) =>
                        updateCarouselSlide(current.id, activeSlide.id, {
                          backgroundColor: e.target.value,
                        })
                      }
                      className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={activeSlide.backgroundColor}
                      onChange={(e) =>
                        updateCarouselSlide(current.id, activeSlide.id, {
                          backgroundColor: e.target.value,
                        })
                      }
                      className="flex-1 px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...new Set(['#FFFFFF', '#F5F5F5', '#171717', accentHex, ...brandColors])].map(
                      (hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            updateCarouselSlide(current.id, activeSlide.id, {
                              backgroundColor: hex,
                            })
                          }
                          className="w-6 h-6 border border-black/15 cursor-pointer"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={applyBgToAllSlides}
                    className="w-full py-1.5 text-[11px] font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer"
                  >
                    Appliquer ce fond à toutes les diapos
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
                  <div className="font-medium">Appliquer un thème Brand Kit</div>
                  {db.brandKit.presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyBrandPresetGlobally(preset.id)}
                      className="w-full p-2 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[var(--color-dm-burgundy)] flex items-center justify-between cursor-pointer"
                    >
                      <span>{preset.name}</span>
                      <span className="flex items-center gap-1">
                        <span
                          className="w-3.5 h-3.5 border border-black/15"
                          style={{ backgroundColor: preset.backgroundColor }}
                        />
                        <span
                          className="w-3.5 h-3.5 border border-black/15"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={current.showPageNumber}
                      onChange={(e) =>
                        updateCarousel(current.id, { showPageNumber: e.target.checked })
                      }
                      style={{ accentColor: 'var(--color-dm-burgundy)' }}
                    />
                    <span>Numérotation des pages à l’export</span>
                  </label>
                </div>
              </>
            )}

            {/* ONGLET ÉLÉMENT */}
            {inspectorTab === 'element' && (
              <>
                {!selectedElement ? (
                  <div className="py-10 text-center space-y-3 text-neutral-500">
                    <p>Sélectionnez un élément sur le canevas pour le personnaliser.</p>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddText('title')}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 cursor-pointer"
                      >
                        + Titre
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape('rect', 'Rectangle')}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 cursor-pointer"
                      >
                        + Rectangle
                      </button>
                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 cursor-pointer"
                      >
                        + Image
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Nom + Actions rapides */}
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={selectedElement.name}
                        onChange={(e) => patchElement(selectedElement.id, { name: e.target.value })}
                        className="w-full px-2.5 py-1.5 font-medium border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                      />
                      <div className="grid grid-cols-6 gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateElement(selectedElement.id)}
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 flex justify-center cursor-pointer"
                          title="Dupliquer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchElement(selectedElement.id, { flipX: !selectedElement.flipX })
                          }
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 flex justify-center cursor-pointer"
                          title="Retourner horizontalement"
                        >
                          <FlipHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchElement(selectedElement.id, { flipY: !selectedElement.flipY })
                          }
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 flex justify-center cursor-pointer"
                          title="Retourner verticalement"
                        >
                          <FlipVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchElement(selectedElement.id, { visible: !selectedElement.visible })
                          }
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 flex justify-center cursor-pointer"
                          title="Afficher / masquer"
                        >
                          {selectedElement.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchElement(selectedElement.id, { locked: !selectedElement.locked })
                          }
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 flex justify-center cursor-pointer"
                          title="Verrouiller"
                        >
                          {selectedElement.locked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteElement(selectedElement.id)}
                          className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 text-[#4F0000] dark:text-[#f0baba] flex justify-center cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Transformation */}
                    <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
                      <div className="font-semibold">Transformation</div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            ['X', 'x'],
                            ['Y', 'y'],
                            ['Largeur', 'width'],
                            ['Hauteur', 'height'],
                          ] as const
                        ).map(([lbl, key]) => (
                          <label key={key} className="block">
                            <span className="text-[10px] text-neutral-500">{lbl} (px)</span>
                            <input
                              type="number"
                              value={Math.round(selectedElement[key])}
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  [key]: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </label>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[10px] text-neutral-500">Rotation (°)</span>
                          <input
                            type="number"
                            value={Math.round(selectedElement.rotation)}
                            onChange={(e) =>
                              patchElement(selectedElement.id, {
                                rotation: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-neutral-500">
                            Opacité ({Math.round(selectedElement.opacity * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={selectedElement.opacity}
                            onChange={(e) =>
                              patchElement(selectedElement.id, {
                                opacity: Number(e.target.value),
                              })
                            }
                            style={{ accentColor: 'var(--color-dm-burgundy)' }}
                            className="w-full mt-2"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Fond & Contour (Vectoriel) */}
                    {isShapeType(selectedElement.type) && (
                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2.5">
                        <div className="font-semibold">Fond & Contour (Vectoriel)</div>

                        {/* Fond */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-neutral-500">
                            <span>Couleur de fond</span>
                            <button
                              type="button"
                              onClick={() =>
                                patchElement(selectedElement.id, { fill: 'transparent' })
                              }
                              className="underline cursor-pointer hover:text-neutral-900 dark:hover:text-white"
                            >
                              Aucun
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={
                                selectedElement.fill &&
                                selectedElement.fill !== 'transparent' &&
                                selectedElement.fill !== 'none'
                                  ? selectedElement.fill
                                  : '#ffffff'
                              }
                              onChange={(e) =>
                                patchElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="w-8 h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={selectedElement.fill || ''}
                              onChange={(e) =>
                                patchElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="flex-1 px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                        </div>

                        {/* Dégradé */}
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedElement.gradientEnabled)}
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  gradientEnabled: e.target.checked,
                                  gradientColor2: selectedElement.gradientColor2 || '#171717',
                                  gradientAngle: selectedElement.gradientAngle ?? 135,
                                })
                              }
                              style={{ accentColor: 'var(--color-dm-burgundy)' }}
                            />
                            <span>Dégradé</span>
                          </label>
                          {selectedElement.gradientEnabled && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={selectedElement.gradientColor2 || '#171717'}
                                onChange={(e) =>
                                  patchElement(selectedElement.id, {
                                    gradientColor2: e.target.value,
                                  })
                                }
                                className="w-7 h-6 border border-[#D4D4D4] p-0.5 cursor-pointer"
                              />
                              <input
                                type="number"
                                value={selectedElement.gradientAngle ?? 135}
                                onChange={(e) =>
                                  patchElement(selectedElement.id, {
                                    gradientAngle: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-14 px-1.5 py-0.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                title="Angle (°)"
                              />
                            </div>
                          )}
                        </div>

                        {/* Contour */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-neutral-500">
                            <span>Couleur de bordure</span>
                            <button
                              type="button"
                              onClick={() =>
                                patchElement(selectedElement.id, {
                                  stroke: 'none',
                                  strokeWidth: 0,
                                })
                              }
                              className="underline cursor-pointer hover:text-neutral-900 dark:hover:text-white"
                            >
                              Aucun
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={
                                selectedElement.stroke &&
                                selectedElement.stroke !== 'none' &&
                                selectedElement.stroke !== 'transparent'
                                  ? selectedElement.stroke
                                  : '#171717'
                              }
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  stroke: e.target.value,
                                  strokeWidth: Math.max(1, selectedElement.strokeWidth || 2),
                                })
                              }
                              className="w-8 h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={selectedElement.stroke || 'none'}
                              onChange={(e) =>
                                patchElement(selectedElement.id, { stroke: e.target.value })
                              }
                              className="flex-1 px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <label className="block">
                              <span className="text-[10px] text-neutral-500">Épaisseur (px)</span>
                              <input
                                type="number"
                                min={0}
                                max={60}
                                value={selectedElement.strokeWidth ?? 0}
                                onChange={(e) =>
                                  patchElement(selectedElement.id, {
                                    strokeWidth: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-neutral-500">Style</span>
                              <select
                                value={selectedElement.strokeDash || 'solid'}
                                onChange={(e) =>
                                  patchElement(selectedElement.id, {
                                    strokeDash: e.target.value as 'solid' | 'dashed' | 'dotted',
                                  })
                                }
                                className="w-full px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              >
                                <option value="solid">Plein</option>
                                <option value="dashed">Tirets</option>
                                <option value="dotted">Pointillés</option>
                              </select>
                            </label>
                          </div>
                        </div>

                        {selectedElement.type === 'rect' && (
                          <label className="block">
                            <span className="text-[10px] text-neutral-500">
                              Rayon des coins ({selectedElement.borderRadius ?? 0}px)
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={200}
                              value={selectedElement.borderRadius ?? 0}
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  borderRadius: Number(e.target.value),
                                })
                              }
                              style={{ accentColor: 'var(--color-dm-burgundy)' }}
                              className="w-full"
                            />
                          </label>
                        )}

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedElement.shadowEnabled)}
                            onChange={(e) =>
                              patchElement(selectedElement.id, {
                                shadowEnabled: e.target.checked,
                                shadowColor: selectedElement.shadowColor || 'rgba(0,0,0,0.28)',
                                shadowBlur: selectedElement.shadowBlur ?? 18,
                                shadowX: selectedElement.shadowX ?? 0,
                                shadowY: selectedElement.shadowY ?? 8,
                              })
                            }
                            style={{ accentColor: 'var(--color-dm-burgundy)' }}
                          />
                          <span>Ombre portée</span>
                        </label>
                      </div>
                    )}

                    {/* Typographie */}
                    {selectedElement.type === 'text' && (
                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2.5">
                        <div className="font-semibold">Typographie</div>
                        <textarea
                          rows={3}
                          value={selectedElement.text || ''}
                          onChange={(e) =>
                            patchElement(selectedElement.id, { text: e.target.value })
                          }
                          className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />

                        <select
                          value={selectedElement.fontFamily || 'Plus Jakarta Sans'}
                          onChange={(e) =>
                            patchElement(selectedElement.id, { fontFamily: e.target.value })
                          }
                          className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          {STUDIO_FONTS.map((font) => (
                            <option key={font} value={font}>
                              {font}
                            </option>
                          ))}
                        </select>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className="text-[10px] text-neutral-500">Taille (px)</span>
                            <input
                              type="number"
                              min={8}
                              max={280}
                              value={selectedElement.fontSize ?? 40}
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  fontSize: Math.max(8, Number(e.target.value) || 12),
                                })
                              }
                              className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-neutral-500">Graisse</span>
                            <select
                              value={selectedElement.fontWeight ?? 400}
                              onChange={(e) =>
                                patchElement(selectedElement.id, {
                                  fontWeight: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              {[400, 500, 600, 700, 800].map((w) => (
                                <option key={w} value={w}>
                                  {w}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              patchElement(selectedElement.id, {
                                fontWeight: (selectedElement.fontWeight ?? 400) >= 700 ? 400 : 700,
                              })
                            }
                            className={`p-1.5 border cursor-pointer ${
                              (selectedElement.fontWeight ?? 400) >= 700
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'border-[#D4D4D4] dark:border-neutral-700'
                            }`}
                            title="Gras"
                          >
                            <Bold className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchElement(selectedElement.id, {
                                fontStyle:
                                  selectedElement.fontStyle === 'italic' ? 'normal' : 'italic',
                              })
                            }
                            className={`p-1.5 border cursor-pointer ${
                              selectedElement.fontStyle === 'italic'
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'border-[#D4D4D4] dark:border-neutral-700'
                            }`}
                            title="Italique"
                          >
                            <Italic className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchElement(selectedElement.id, {
                                textUnderline: !selectedElement.textUnderline,
                              })
                            }
                            className={`p-1.5 border cursor-pointer ${
                              selectedElement.textUnderline
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'border-[#D4D4D4] dark:border-neutral-700'
                            }`}
                            title="Souligné"
                          >
                            <Underline className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchElement(selectedElement.id, {
                                textTransform:
                                  selectedElement.textTransform === 'uppercase'
                                    ? 'none'
                                    : 'uppercase',
                              })
                            }
                            className={`px-2 py-1 text-[10px] font-bold border cursor-pointer ${
                              selectedElement.textTransform === 'uppercase'
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'border-[#D4D4D4] dark:border-neutral-700'
                            }`}
                            title="Majuscules"
                          >
                            AA
                          </button>
                          <span className="w-px bg-[#E5E5E5] dark:bg-neutral-700 mx-0.5" />
                          {(['left', 'center', 'right'] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() => patchElement(selectedElement.id, { textAlign: al })}
                              className={`p-1.5 border cursor-pointer ${
                                (selectedElement.textAlign || 'left') === al
                                  ? 'bg-[#171717] text-white border-[#171717]'
                                  : 'border-[#D4D4D4] dark:border-neutral-700'
                              }`}
                            >
                              {al === 'left' ? (
                                <AlignLeft className="w-3.5 h-3.5" />
                              ) : al === 'center' ? (
                                <AlignCenter className="w-3.5 h-3.5" />
                              ) : (
                                <AlignRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] text-neutral-500">Couleur du texte</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedElement.fill || '#171717'}
                              onChange={(e) =>
                                patchElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="w-8 h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={selectedElement.fill || '#171717'}
                              onChange={(e) =>
                                patchElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="flex-1 px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {[...new Set(['#FFFFFF', '#171717', accentHex, ...brandColors])].map(
                              (hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => patchElement(selectedElement.id, { fill: hex })}
                                  className="w-5 h-5 border border-black/15 cursor-pointer"
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                />
                              )
                            )}
                          </div>
                        </div>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedElement.textShadow)}
                            onChange={(e) =>
                              patchElement(selectedElement.id, { textShadow: e.target.checked })
                            }
                            style={{ accentColor: 'var(--color-dm-burgundy)' }}
                          />
                          <span>Ombre portée sur le texte</span>
                        </label>
                      </div>
                    )}

                    {/* Image */}
                    {selectedElement.type === 'image' && (
                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2.5">
                        <div className="font-semibold">Image</div>
                        <button
                          type="button"
                          onClick={() => replaceImageRef.current?.click()}
                          className="w-full py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer"
                        >
                          Remplacer l’image
                        </button>
                        <label className="block">
                          <span className="text-[10px] text-neutral-500">Ajustement</span>
                          <select
                            value={selectedElement.objectFit || 'cover'}
                            onChange={(e) =>
                              patchElement(selectedElement.id, {
                                objectFit: e.target.value as 'cover' | 'contain',
                              })
                            }
                            className="w-full px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            <option value="cover">Remplir (Cover)</option>
                            <option value="contain">Ajuster (Contain)</option>
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-neutral-500">
                            Rayon des coins ({selectedElement.borderRadius ?? 0}px)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={200}
                            value={selectedElement.borderRadius ?? 0}
                            onChange={(e) =>
                              patchElement(selectedElement.id, {
                                borderRadius: Number(e.target.value),
                              })
                            }
                            style={{ accentColor: 'var(--color-dm-burgundy)' }}
                            className="w-full"
                          />
                        </label>
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* ONGLET CALQUES */}
            {inspectorTab === 'layers' && (
              <div className="space-y-1.5">
                {reversedLayers.length === 0 ? (
                  <div className="py-8 text-center text-neutral-500">
                    Aucun calque sur cette diapositive.
                  </div>
                ) : (
                  reversedLayers.map((el) => {
                    const isSel = el.id === selectedElementId;
                    return (
                      <div
                        key={el.id}
                        onClick={() => setSelectedElementId(el.id)}
                        style={isSel ? { borderColor: 'var(--color-dm-burgundy)' } : undefined}
                        className={`flex items-center gap-2 p-2 border cursor-pointer ${
                          isSel
                            ? 'bg-[#F6EFEF] dark:bg-[#2a1515]'
                            : 'border-[#E5E5E5] dark:border-neutral-800 hover:border-neutral-400'
                        }`}
                      >
                        <div className="w-6 h-6 shrink-0 border border-black/15 flex items-center justify-center bg-[#F5F5F5] dark:bg-neutral-800">
                          {el.type === 'text' ? (
                            <Type className="w-3 h-3" />
                          ) : el.type === 'image' ? (
                            <ImageIcon className="w-3 h-3" />
                          ) : (
                            <Layers className="w-3 h-3" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate text-[11px]">{el.name}</div>
                          <div className="text-[10px] text-neutral-500 capitalize">{el.type}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleMoveElementOrder(el.id, 'up')}
                            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            title="Monter"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveElementOrder(el.id, 'down')}
                            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            title="Descendre"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateElement(el.id)}
                            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            title="Dupliquer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => patchElement(el.id, { visible: !el.visible })}
                            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            title="Visibilité"
                          >
                            {el.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => patchElement(el.id, { locked: !el.locked })}
                            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            title="Verrouiller"
                          >
                            {el.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3 opacity-40" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteElement(el.id)}
                            className="p-1 text-[#4F0000] dark:text-[#f0baba] hover:bg-black/5 cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modale de prévisualisation swipe */}
      <EditorialModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`Aperçu · ${current.title}`}
        subtitle={`Diapositive ${safeIndex + 1} sur ${current.slides.length}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="bg-[#EAEAEA] dark:bg-[#0D0D0D] flex items-center justify-center p-4 overflow-hidden">
            <DesignCanvasStage
              width={current.width}
              height={current.height}
              backgroundColor={activeSlide.backgroundColor}
              elements={activeSlide.elements}
              selectedId={null}
              zoom={0.85}
              showGrid={false}
              onSelect={() => {}}
              onUpdateElement={() => {}}
              onCommitHistory={() => {}}
            />
          </div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
            >
              Précédente
            </button>
            <span className="text-xs font-mono tabular-nums">
              {String(safeIndex + 1).padStart(2, '0')} / {String(current.slides.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setSlideIndex((i) => Math.min(current.slides.length - 1, i + 1))}
              disabled={safeIndex === current.slides.length - 1}
              className="px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
            >
              Suivante
            </button>
          </div>
        </div>
      </EditorialModal>
    </div>
  );
};
