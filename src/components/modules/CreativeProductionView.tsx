import React, { useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  PRODUCTION_CATEGORIES,
  PRODUCTION_PRESETS,
  PRODUCTION_PRESETS_VERSION,
  ProductionCategory,
  ProductionPreset,
} from '../../lib/productionPresets';
import { Design } from '../../types/studio';
import { createId } from '../../lib/formats';

export const CreativeProductionView: React.FC = () => {
  const { db, addDesign, openDesign, showToast } = useStudioStore();
  const [category, setCategory] = useState<'Tous' | ProductionCategory>('Tous');
  const [query, setQuery] = useState('');

  const filtered = PRODUCTION_PRESETS.filter((p) => {
    if (category !== 'Tous' && p.category !== category) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q);
    }
    return true;
  });

  const handleCreateFromPreset = (preset: ProductionPreset) => {
    const isDarkBg = preset.backgroundColor === '#4F0000' || preset.backgroundColor === '#171717';
    const textColor = isDarkBg ? '#FFFFFF' : '#171717';
    const titleSize = Math.round(Math.min(preset.width, preset.height) * 0.082);
    const pad = preset.safeMarginPx;

    const design: Design = {
      id: createId('des'),
      title: preset.name,
      formatId: preset.formatId,
      width: preset.width,
      height: preset.height,
      backgroundColor: preset.backgroundColor,
      dpi: preset.dpi,
      bleedPx: preset.bleedPx,
      safeMarginPx: preset.safeMarginPx,
      showCropMarks: preset.colorProfile === 'CMYK',
      colorProfile: preset.colorProfile,
      tags: [preset.category],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: [
        {
          id: createId('el'),
          type: 'rect',
          name: 'Ligne d’accentuation',
          x: pad,
          y: pad,
          width: Math.min(180, Math.round(preset.width * 0.16)),
          height: Math.max(4, Math.round(preset.height * 0.006)),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: isDarkBg ? '#FFFFFF' : db.brandKit.colors[0]?.hex || preset.accentColor,
        },
        {
          id: createId('el'),
          type: 'text',
          name: 'Titre principal',
          x: pad,
          y: pad + Math.round(preset.height * 0.08),
          width: preset.width - pad * 2,
          height: Math.round(preset.height * 0.32),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: preset.name,
          fontSize: Math.max(32, Math.min(140, titleSize)),
          fontFamily: db.brandKit.fonts[0]?.family || 'Cormorant Garamond',
          fontWeight: 600,
          textAlign: 'left',
          fill: textColor,
          lineHeight: 1.08,
        },
        {
          id: createId('el'),
          type: 'text',
          name: 'Sous-titre',
          x: pad,
          y: pad + Math.round(preset.height * 0.44),
          width: Math.round((preset.width - pad * 2) * 0.85),
          height: Math.round(preset.height * 0.16),
          rotation: 0,
          opacity: 0.78,
          visible: true,
          locked: false,
          text: `${db.brandKit.brandName} · ${preset.subtitle}`,
          fontSize: Math.max(18, Math.round(titleSize * 0.38)),
          fontFamily: db.brandKit.fonts[1]?.family || 'Plus Jakarta Sans',
          fontWeight: 400,
          textAlign: 'left',
          fill: textColor,
          lineHeight: 1.35,
        },
      ],
    };

    addDesign(design);
    openDesign(design.id);
    showToast(`Document « ${preset.name} » prêt dans le Design Studio.`, 'success');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <p className="text-xs font-mono text-[#4F0000] dark:text-[#e5b3b3]">
            Catalogue versionné · Révision {PRODUCTION_PRESETS_VERSION}
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold mt-1">
            Studio de production créative
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Formats réseaux sociaux, branding, publicité, web, couvertures et supports imprimables
            avec fond perdu et repères de coupe.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un format…"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
          />
        </div>
      </div>

      {/* Filtres catégories */}
      <div className="flex flex-wrap gap-1.5">
        {(['Tous', ...PRODUCTION_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
              category === cat
                ? 'bg-[#4F0000] text-white border-[#4F0000]'
                : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grille des formats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((preset) => {
          const isPrint = preset.colorProfile === 'CMYK';
          const ratio = preset.width / preset.height;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleCreateFromPreset(preset)}
              className="group bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] p-5 text-left flex flex-col justify-between gap-4 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3]">
                    {preset.category}
                  </div>
                  <h2 className="font-editorial text-2xl font-semibold leading-tight group-hover:text-[#4F0000] dark:group-hover:text-[#e5b3b3]">
                    {preset.name}
                  </h2>
                  <p className="text-xs text-neutral-500">{preset.subtitle}</p>
                </div>

                {/* Aperçu géométrique à l'échelle */}
                <div
                  className="shrink-0 border border-black/15 flex items-center justify-center"
                  style={{
                    width: ratio >= 1 ? 56 : Math.max(26, Math.round(56 * ratio)),
                    height: ratio >= 1 ? Math.max(24, Math.round(56 / ratio)) : 56,
                    backgroundColor: preset.backgroundColor,
                  }}
                />
              </div>

              <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-500 tabular-nums">
                <span>
                  {preset.width} × {preset.height} px · {preset.dpi} DPI
                </span>
                <span className="inline-flex items-center gap-1">
                  {isPrint && <Printer className="w-3 h-3 text-[#4F0000]" />}
                  {preset.colorProfile}
                  {preset.bleedPx > 0 ? ` · Fond perdu ${preset.bleedPx}px` : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
