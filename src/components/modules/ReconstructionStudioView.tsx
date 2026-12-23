import React, { useState } from 'react';
import {
  Eye,
  FileJson,
  FolderOpen,
  Palette,
  Plus,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { inspectImportedFile } from '../../services/documentImport';
import { analyzeImageLocally, buildElementsFromReconstruction } from '../../services/imageAnalysis';
import { Design, DetectedElement, ReconstructionReport } from '../../types/studio';
import { createId } from '../../lib/formats';
import { SafeImage } from '../ui/Primitives';

export const ReconstructionStudioView: React.FC = () => {
  const {
    db,
    activeReconstructionId,
    openReconstruction,
    addReconstruction,
    updateReconstruction,
    addImportRecord,
    addDesign,
    openDesign,
    showToast,
  } = useStudioStore();

  const reports = db.reconstructions ?? [];
  const current = reports.find((r) => r.id === activeReconstructionId) ?? reports[0] ?? null;

  const [analyzing, setAnalyzing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [includeRefLayer, setIncludeRefLayer] = useState(true);
  const [engineMode, setEngineMode] = useState<'auto' | 'local'>('auto');

  const runVisionReconstruction = async (
    imageDataUrl: string,
    title: string,
    targetW: number,
    targetH: number
  ): Promise<ReconstructionReport | null> => {
    const resp = await fetch('/api/ai/reconstruct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl, width: targetW, height: targetH }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Vision IA indisponible.');
    }
    return {
      id: createId('rec'),
      sourceTitle: title,
      sourceImageUrl: imageDataUrl,
      width: targetW,
      height: targetH,
      backgroundColor: data.backgroundColor || '#FFFFFF',
      dominantColors: data.dominantColors || ['#FFFFFF', '#4F0000', '#171717'],
      detectedElements: data.elements || [],
      analysisNotes: `Vision IA : ${data.summary || 'textes, palette et calques détectés.'} Vérifiez les éléments puis cliquez sur « Ouvrir dans le Design Studio ».`,
      analyzedAt: new Date().toISOString(),
    };
  };

  const handleDirectUpload = async (file: File) => {
    setAnalyzing(true);
    try {
      const parsed = await inspectImportedFile(file);
      addImportRecord(parsed.record);

      // JSON, PSD ou SVG avec calques extraits -> ouverture immédiate dans le Design Studio !
      if (
        (parsed.record.format === 'JSON' ||
          parsed.record.format === 'PSD' ||
          parsed.record.format === 'SVG') &&
        parsed.extractedElements.length > 0
      ) {
        const design: Design = {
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
        addDesign(design);
        openDesign(design.id);
        showToast(
          `${parsed.extractedElements.length} calque(s) ${parsed.record.format} reconstruit(s) et ouvert(s) pour modification.`,
          'success'
        );
        return;
      }

      // Image aplatie (PNG, JPEG, WebP, BMP, GIF) -> analyse IA Vision ou locale
      if (parsed.record.previewUrl && parsed.record.format !== 'PDF') {
        const targetW = Math.min(1600, Math.max(600, parsed.record.width));
        const targetH = Math.min(1600, Math.max(600, parsed.record.height));
        const title = file.name.replace(/\.[^.]+$/, '');
        let report: ReconstructionReport | null = null;

        if (engineMode === 'auto' && parsed.record.previewUrl.startsWith('data:image/')) {
          try {
            report = await runVisionReconstruction(parsed.record.previewUrl, title, targetW, targetH);
            showToast('Reconstruction Vision IA terminée avec lecture des textes.', 'success');
          } catch {
            // Repli explicite vers l'analyse locale hors ligne
            report = await analyzeImageLocally(parsed.record.previewUrl, title, targetW, targetH);
            showToast(
              'Vision IA indisponible : analyse locale exécutée. Ouvrez le design pour ajuster les textes.',
              'info'
            );
          }
        } else {
          report = await analyzeImageLocally(parsed.record.previewUrl, title, targetW, targetH);
          showToast('Analyse locale terminée.', 'success');
        }

        if (report) {
          addReconstruction(report);
          openReconstruction(report.id);
        }
        return;
      }

      showToast(parsed.record.reportSummary, 'error');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible d’importer ce fichier.';
      showToast(msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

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
        ? 'Design recréé avec votre Brand Kit et ouvert dans le Studio.'
        : 'Design éditable ouvert dans le Studio.',
      'success'
    );
  };

  const handleRerunVisionOnCurrent = async () => {
    if (!current || !current.sourceImageUrl.startsWith('data:image/')) {
      showToast('Importez un fichier image local (PNG/JPG/WebP) pour utiliser Vision IA.', 'info');
      return;
    }
    setAnalyzing(true);
    try {
      const updated = await runVisionReconstruction(
        current.sourceImageUrl,
        current.sourceTitle,
        current.width,
        current.height
      );
      if (updated) {
        addReconstruction(updated);
        showToast('Re-analyse Vision IA terminée avec extraction des textes.', 'success');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Vision IA indisponible sur cet environnement.',
        'error'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
            Reconstruction & Import direct
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Déposez un <strong>JSON</strong>, un <strong>PSD</strong>, un <strong>SVG</strong> ou
            une <strong>image</strong> pour le transformer immédiatement en fichier modifiable dans
            le Design Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={engineMode}
            onChange={(e) => setEngineMode(e.target.value as 'auto' | 'local')}
            className="text-xs px-3 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            aria-label="Moteur d’analyse"
          >
            <option value="auto">Images : Vision IA + repli local</option>
            <option value="local">Images : Analyse locale hors ligne</option>
          </select>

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
      </div>

      {/* Zone d'import directe TOUJOURS visible */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleDirectUpload(file);
        }}
        className={`bg-white dark:bg-[#171717] border border-dashed p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 transition-colors ${
          dragging ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]' : 'border-neutral-300 dark:border-neutral-700'
        }`}
      >
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 bg-[#F6EFEF] dark:bg-[#2a1515] flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5 text-[#4F0000] dark:text-[#e5b3b3]" />
          </div>
          <div>
            <h2 className="font-editorial text-2xl font-semibold">
              {analyzing ? 'Reconstruction en cours…' : 'Importer un design à modifier'}
            </h2>
            <p className="text-xs text-neutral-500 mt-1 max-w-xl leading-relaxed">
              Les fichiers <strong>.json</strong>, <strong>.psd</strong> et <strong>.svg</strong>{' '}
              sont convertis en calques éditables et ouverts automatiquement dans le{' '}
              <strong>Design Studio</strong>. Les images (<strong>PNG/JPEG/WebP</strong>) sont
              analysées pour détecter textes, formes et palette.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer shrink-0">
          <FolderOpen className="w-4 h-4" />
          {analyzing ? 'Analyse…' : 'Choisir un fichier (JSON / PSD / SVG / Image)'}
          <input
            type="file"
            accept=".json,.psd,.svg,.png,.jpg,.jpeg,.webp,.bmp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleDirectUpload(f);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
      </div>

      {!current ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono text-[#4F0000]">
              <ScanSearch className="w-4 h-4" />
              <span>Ou tester sur un visuel de votre Médiathèque</span>
            </div>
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
                      className="w-full h-32 object-cover"
                      fallbackTitle={asset.name}
                    />
                    <div className="p-2 text-xs font-medium truncate">{asset.name}</div>
                  </button>
                ))}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#171717] dark:text-white">
              <FileJson className="w-4 h-4 text-[#4F0000]" />
              <span>Format JSON reconnu</span>
            </div>
            <p className="text-neutral-500 leading-relaxed">
              Tout fichier exporté depuis le Design Studio (<code>.design.json</code>) ou un modèle
              JSON contenant <code>width</code>, <code>height</code>, <code>backgroundColor</code>{' '}
              et un tableau <code>elements</code> / <code>layers</code> se reconstruit en un clic.
            </p>
            <div className="bg-[#F5F5F5] dark:bg-neutral-900 p-3 font-mono text-[10px] leading-relaxed overflow-x-auto">
              {`{ "title": "Affiche", "width": 1080, "height": 1350, "elements": [{ "type": "text", "text": "Titre", "x": 80, "y": 140 }] }`}
            </div>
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
                        det.type === 'image' ? 'rgba(79,0,0,0.08)' : 'rgba(255,255,255,0.72)',
                    }}
                    className="p-1 overflow-hidden flex items-start"
                    title={`${det.label} (${Math.round(det.confidence * 100)}%)`}
                  >
                    <span className="text-[10px] font-mono leading-tight text-[#4F0000] bg-white/90 px-1 truncate">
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

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer mr-1">
                <input
                  type="checkbox"
                  checked={includeRefLayer}
                  onChange={(e) => setIncludeRefLayer(e.target.checked)}
                  className="accent-[#4F0000]"
                />
                <Eye className="w-3.5 h-3.5" />
                <span>Calque de référence</span>
              </label>

              <button
                type="button"
                disabled={analyzing}
                onClick={handleRerunVisionOnCurrent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Lire avec Vision IA
              </button>

              <button
                type="button"
                onClick={() => openReconstructedDesign(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Ouvrir dans le Studio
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
                            className="w-52 px-2 py-1 border border-[#E5E5E5] dark:border-neutral-700 bg-transparent"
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
                          title="Supprimer"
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
