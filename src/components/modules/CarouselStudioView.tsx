import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Eye,
  Plus,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { CarouselProject, CarouselSlide } from '../../types/studio';
import { createId } from '../../lib/formats';
import { exportCarouselPdf, exportCarouselPngSequence } from '../../lib/exportEngine';
import { DesignCanvasStage } from './DesignStudioView';
import { EditorialModal } from '../ui/Primitives';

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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const safeIndex = current ? Math.min(slideIndex, Math.max(0, current.slides.length - 1)) : 0;
  const activeSlide = current?.slides[safeIndex] ?? null;
  const selectedElement = activeSlide?.elements.find((e) => e.id === selectedElementId) ?? null;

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
          backgroundColor: '#4F0000',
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
          width: 400,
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
          fill: '#4F0000',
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Carousel Studio</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Créez, réorganisez, appliquez votre Brand Kit et exportez vos séquences en lot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={current.id}
            onChange={(e) => {
              openCarousel(e.target.value);
              setSlideIndex(0);
            }}
            className="text-xs bg-white dark:bg-neutral-900 border border-[#D4D4D4] dark:border-neutral-700 px-3 py-2"
          >
            {db.carousels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleNewCarousel}
            className="px-3 py-2 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
          >
            Nouveau
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Aperçu
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPngs}
            className="px-3 py-2 text-xs font-medium border border-[#4F0000] text-[#4F0000] dark:text-[#f0baba] hover:bg-[#F6EFEF] dark:hover:bg-[#2a1515] cursor-pointer disabled:opacity-60"
          >
            Lot PNG
          </button>
        </div>
      </div>

      {/* Corps éditeur */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Bande des diapositives */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500 tabular-nums">
              Diapositives ({current.slides.length})
            </span>
            <button
              type="button"
              onClick={handleAddSlide}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4F0000] dark:text-[#f0baba] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter
            </button>
          </div>

          <div className="flex lg:flex-col gap-2 overflow-x-auto pb-2">
            {current.slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => {
                  setSlideIndex(idx);
                  setSelectedElementId(null);
                }}
                className={`min-w-[140px] lg:min-w-0 p-3 text-left border transition-colors cursor-pointer ${
                  idx === safeIndex
                    ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]'
                    : 'border-[#E5E5E5] dark:border-neutral-800 bg-white dark:bg-[#171717]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                  <span>{String(idx + 1).padStart(2, '0')}</span>
                  <span
                    className="w-3.5 h-3.5 border border-black/15"
                    style={{ backgroundColor: slide.backgroundColor }}
                  />
                </div>
                <div className="mt-1 text-xs font-medium truncate">{slide.title}</div>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => handleMoveSlide(-1)}
              disabled={safeIndex === 0}
              className="p-2 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
              title="Déplacer avant"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveSlide(1)}
              disabled={safeIndex === current.slides.length - 1}
              className="p-2 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
              title="Déplacer après"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDuplicateSlide}
              className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Dupliquer
            </button>
            <button
              type="button"
              onClick={handleDeleteSlide}
              disabled={current.slides.length <= 1}
              className="p-2 border border-[#E5E5E5] dark:border-neutral-700 text-[#4F0000] disabled:opacity-30 cursor-pointer"
              title="Supprimer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Aperçu central éditable */}
        <div className="lg:col-span-6 bg-[#EAEAEA] dark:bg-[#0D0D0D] border border-[#E5E5E5] dark:border-neutral-800 flex items-center justify-center overflow-auto">
          <DesignCanvasStage
            width={current.width}
            height={current.height}
            backgroundColor={activeSlide.backgroundColor}
            elements={activeSlide.elements}
            selectedId={selectedElementId}
            zoom={0.88}
            showGrid={false}
            onSelect={setSelectedElementId}
            onUpdateElement={(elId, patch) => {
              const nextEls = activeSlide.elements.map((el) =>
                el.id === elId ? { ...el, ...patch } : el
              );
              updateCarouselSlide(current.id, activeSlide.id, { elements: nextEls });
            }}
            onCommitHistory={() => {}}
          />
        </div>

        {/* Paramètres de la slide & Branding global */}
        <div className="lg:col-span-3 space-y-5 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-4 text-xs">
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
            <label className="block text-neutral-500 mb-1">Fond de la slide</label>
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
              <span className="font-mono">{activeSlide.backgroundColor}</span>
            </div>
          </div>

          {selectedElement && selectedElement.type === 'text' && (
            <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
              <label className="block font-medium">Texte sélectionné</label>
              <textarea
                rows={4}
                value={selectedElement.text || ''}
                onChange={(e) => {
                  const nextEls = activeSlide.elements.map((el) =>
                    el.id === selectedElement.id ? { ...el, text: e.target.value } : el
                  );
                  updateCarouselSlide(current.id, activeSlide.id, { elements: nextEls });
                }}
                className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
          )}

          <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={current.showPageNumber}
                onChange={(e) =>
                  updateCarousel(current.id, { showPageNumber: e.target.checked })
                }
                className="accent-[#4F0000]"
              />
              <span>Numérotation des pages à l’export</span>
            </label>
          </div>

          <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
            <div className="font-medium">Appliquer un thème Brand Kit</div>
            {db.brandKit.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyBrandPresetGlobally(preset.id)}
                className="w-full p-2 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] flex items-center justify-between cursor-pointer"
              >
                <span>{preset.name}</span>
                <span
                  className="w-4 h-4 border border-black/15"
                  style={{ backgroundColor: preset.accentColor }}
                />
              </button>
            ))}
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
