import React, { useState } from 'react';
import { Eye, Palette, Plus, ScanSearch, Trash2, Wand2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { analyzeImageLocally, buildElementsFromReconstruction } from '../../services/imageAnalysis';
import { Design, DetectedElement } from '../../types/studio';
import { createId } from '../../lib/formats';
import { SafeImage } from '../ui/Primitives';

export const ReconstructionStudioView: React.FC = () => {
  const {
    db,
    activeReconstructionId,
    openReconstruction,
    addReconstruction,
    updateReconstruction,
    addDesign,
    openDesign,
    showToast,
  } = useStudioStore();

  const reports = db.reconstructions ?? [];
  const current = reports.find((r) => r.id === activeReconstructionId) ?? reports[0] ?? null;
  const [analyzing, setAnalyzing] = useState(false);
  const [includeRefLayer, setIncludeRefLayer] = useState(true);

  const handleAnalyzeAsset = async (assetUrl: string, name: string) => {
    setAnalyzing(true);
    try {
      const report = await analyzeImageLocally(assetUrl, name, 1080, 1350);
      addReconstruction(report);
      showToast('Nouvelle analyse locale terminée.', 'success');
    } finally {
      setAnalyzing(false);
    }
  };

  const updateElement = (detId: string, patch: Partial<DetectedElement>) => {
    if (!current) return;
    updateReconstruction(current.id, {
      detectedElements: current.detectedElements.map((d) =>
        d.id === detId ? { ...d, ...patch } : d
      ),
    });
  };

  const removeElement = (detId: string) => {
    if (!current) return;
    updateReconstruction(current.id, {
      detectedElements: current.detectedElements.filter((d) => d.id !== detId),
    });
  };

  const addMissingElement = () => {
    if (!current) return;
    updateReconstruction(current.id, {
      detectedElements: [
        ...current.detectedElements,
        {
          id: createId('det'),
          type: 'text_heading',
          label: 'Nouveau titre ajouté',
          x: 80,
          y: 120,
          width: 720,
          height: 140,
          estimatedColor: '#171717',
          confidence: 1,
          editable: true,
          recognizedText: 'Votre titre éditorial',
        },
      ],
    });
  };

  const openReconstructedDesign = (withBrandKit: boolean) => {
    if (!current) return;
    const elements = buildElementsFromReconstruction(current, {
      includeReferenceLayer: includeRefLayer,
      brandKit: withBrandKit ? db.brandKit : undefined,
    });
    const bg = withBrandKit
      ? db.brandKit.colors.find((c) => c.role === 'Fond')?.hex || '#FFFFFF'
      : current.backgroundColor;

    const design: Design = {
      id: createId('des'),
      title: withBrandKit
        ? `${current.sourceTitle} — Brand Kit`
        : `${current.sourceTitle} — Reconstruit`,
      formatId: 'custom',
      width: current.width,
      height: current.height,
      backgroundColor: bg,
      elements,
      tags: withBrandKit ? ['Brand Kit', 'Recréé'] : ['Reconstruit'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    addDesign(design);
    openDesign(design.id);
    showToast(
      withBrandKit
        ? 'Composition originale recréée avec votre Brand Kit.'
        : 'Document éditable généré avec calque de référence.',
      'success'
    );
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
            Moteur de reconstruction
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Analyse locale sans IA payante : palette, régions visuelles, blocs texte et recréation
            fidèle à votre Brand Kit.
          </p>
        </div>

        {reports.length > 1 && (
          <select
            value={current?.id || ''}
            onChange={(e) => openReconstruction(e.target.value)}
            className="text-xs px-3 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          >
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                {r.sourceTitle}
              </option>
            ))}
          </select>
        )}
      </div>

      {!current ? (
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-8 space-y-5">
          <div className="flex items-center gap-2 text-xs font-mono text-[#4F0000]">
            <ScanSearch className="w-4 h-4" />
            <span>Démarrer une analyse locale</span>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-xl">
            Sélectionnez une image existante de votre Médiathèque ci-dessous ou importez un nouveau
            fichier dans le Centre d’import.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {db.assets
              .filter((a) => a.kind === 'image')
              .slice(0, 4)
              .map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  disabled={analyzing}
                  onClick={() => handleAnalyzeAsset(asset.url, asset.name)}
                  className="border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] text-left overflow-hidden cursor-pointer"
                >
                  <SafeImage
                    src={asset.url}
                    alt={asset.name}
                    className="w-full h-36 object-cover"
                    fallbackTitle={asset.name}
                  />
                  <div className="p-2.5 text-xs font-medium truncate">{asset.name}</div>
                </button>
              ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Comparaison Original vs Carte reconstruite */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Référence originale</span>
                <span className="font-mono text-neutral-500 tabular-nums">
                  {current.width} × {current.height} px
                </span>
              </div>
              <div className="bg-[#F5F5F5] dark:bg-neutral-900 aspect-[4/5] max-h-[420px] flex items-center justify-center overflow-hidden mx-auto">
                <SafeImage
                  src={current.sourceImageUrl}
                  alt={current.sourceTitle}
                  className="w-full h-full object-contain"
                  fallbackTitle={current.sourceTitle}
                />
              </div>
            </div>

            <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Carte d’éléments reconstruits</span>
                <span className="font-mono text-[#4F0000] dark:text-[#e5b3b3] tabular-nums">
                  {current.detectedElements.length} zone(s)
                </span>
              </div>
              <div
                className="relative aspect-[4/5] max-h-[420px] mx-auto border border-black/10 overflow-hidden"
                style={{ backgroundColor: current.backgroundColor }}
              >
                {current.detectedElements.map((det) => (
                  <div
                    key={det.id}
                    style={{
                      position: 'absolute',
                      left: `${(det.x / current.width) * 100}%`,
                      top: `${(det.y / current.height) * 100}%`,
                      width: `${(det.width / current.width) * 100}%`,
                      height: `${(det.height / current.height) * 100}%`,
                      border: '1.5px dashed #4F0000',
                      backgroundColor:
                        det.type === 'image' ? 'rgba(79,0,0,0.08)' : 'rgba(255,255,255,0.65)',
                    }}
                    className="p-1 overflow-hidden flex items-start"
                    title={`${det.label} (${Math.round(det.confidence * 100)}%)`}
                  >
                    <span className="text-[10px] font-mono leading-tight text-[#4F0000] bg-white/85 px-1 truncate">
                      {det.recognizedText || det.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Palette extraite & actions principales */}
          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-neutral-500">Palette détectée :</span>
              <div className="flex items-center gap-1.5">
                {current.dominantColors.map((hex) => (
                  <div key={hex} className="flex items-center gap-1 text-[10px] font-mono">
                    <span
                      className="w-5 h-5 border border-black/15 inline-block"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="hidden sm:inline">{hex}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRefLayer}
                  onChange={(e) => setIncludeRefLayer(e.target.checked)}
                  className="accent-[#4F0000]"
                />
                <Eye className="w-3.5 h-3.5" />
                <span>Garder l’image en calque de référence</span>
              </label>

              <button
                type="button"
                onClick={() => openReconstructedDesign(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Ouvrir le design reconstruit
              </button>

              <button
                type="button"
                onClick={() => openReconstructedDesign(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                Recréer avec mon Brand Kit
              </button>
            </div>
          </div>

          <p className="text-xs text-neutral-500 leading-relaxed">{current.analysisNotes}</p>

          {/* Table d'inspection et correction manuelle */}
          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-semibold">Éléments détectés</h2>
              <button
                type="button"
                onClick={addMissingElement}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter un élément manquant
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E5E5E5] dark:border-neutral-800 text-neutral-500">
                    <th className="py-2 pr-3 font-medium">Type & Libellé</th>
                    <th className="py-2 px-3 font-medium">Texte corrigé</th>
                    <th className="py-2 px-3 font-medium">Couleur</th>
                    <th className="py-2 px-3 font-medium">Position / Taille</th>
                    <th className="py-2 px-3 font-medium">Confiance</th>
                    <th className="py-2 pl-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] dark:divide-neutral-800">
                  {current.detectedElements.map((det) => (
                    <tr key={det.id}>
                      <td className="py-2.5 pr-3">
                        <input
                          type="text"
                          value={det.label}
                          onChange={(e) => updateElement(det.id, { label: e.target.value })}
                          className="w-44 px-2 py-1 border border-[#E5E5E5] dark:border-neutral-700 bg-transparent"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        {det.type.startsWith('text') ? (
                          <input
                            type="text"
                            value={det.recognizedText || ''}
                            onChange={(e) =>
                              updateElement(det.id, { recognizedText: e.target.value })
                            }
                            className="w-48 px-2 py-1 border border-[#E5E5E5] dark:border-neutral-700 bg-transparent"
                          />
                        ) : (
                          <span className="text-neutral-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={det.estimatedColor}
                            onChange={(e) =>
                              updateElement(det.id, { estimatedColor: e.target.value })
                            }
                            className="w-6 h-6 border border-black/15 cursor-pointer"
                          />
                          <span className="font-mono">{det.estimatedColor}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-500">
                        {det.x},{det.y} · {det.width}×{det.height}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        {Math.round(det.confidence * 100)}%
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeElement(det.id)}
                          className="text-neutral-400 hover:text-[#4F0000] cursor-pointer"
                          title="Supprimer faux positif"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
