import React, { useState } from 'react';
import {
  FileCheck2,
  FolderOpen,
  Layers,
  ScanSearch,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { inspectImportedFile, ParsedImportResult } from '../../services/documentImport';
import { analyzeImageLocally } from '../../services/imageAnalysis';
import { Design, ImportRecord } from '../../types/studio';
import { createId, formatBytes, formatDateTimeFr } from '../../lib/formats';
import { SafeImage } from '../ui/Primitives';

const FORMAT_MATRIX: Array<{ group: string; formats: string; status: string }> = [
  { group: 'Images matricielles', formats: 'PNG, JPEG, JPG, WebP, BMP, GIF', status: 'Prise en charge complète (calque image)' },
  { group: 'Vectoriel ouvert', formats: 'SVG', status: 'Conversion éditable sécurisée (formes, ellipses, textes)' },
  { group: 'Documents', formats: 'PDF, TIFF', status: 'Partiel (aperçu/référence ; calques natifs via Tauri)' },
  { group: 'Formats propriétaires', formats: 'PSD, PSB, AI, ORA', status: 'Détection d’en-tête + adaptateur natif / conversion conseillée' },
];

export const ImportCenterView: React.FC = () => {
  const {
    db,
    addImportRecord,
    deleteImportRecord,
    addAsset,
    addDesign,
    openDesign,
    addReconstruction,
    openReconstruction,
    showToast,
  } = useStudioStore();

  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [latestParsed, setLatestParsed] = useState<ParsedImportResult | null>(null);

  const imports = db.imports ?? [];

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    setProcessing(true);
    try {
      let last: ParsedImportResult | null = null;
      for (const file of files) {
        const parsed = await inspectImportedFile(file);
        addImportRecord(parsed.record);
        last = parsed;

        if (parsed.record.previewUrl && file.size <= 4 * 1024 * 1024) {
          addAsset({
            id: createId('as'),
            name: file.name,
            folder: 'Imports',
            kind:
              parsed.record.format === 'SVG'
                ? 'svg'
                : parsed.record.format === 'PDF'
                  ? 'pdf'
                  : 'image',
            url: parsed.record.previewUrl,
            mimeType: parsed.record.mimeType,
            sizeBytes: parsed.record.sizeBytes,
            dimensions: `${parsed.record.width} × ${parsed.record.height}`,
            tags: ['Importé', parsed.record.format],
            collection: 'Centre d’import',
            createdAt: new Date().toISOString(),
          });
        }
      }
      if (last) setLatestParsed(last);
      showToast(`${files.length} fichier(s) analysé(s) et préservé(s).`, 'success');
    } finally {
      setProcessing(false);
    }
  };

  const openAsOriginalImage = (record: ImportRecord) => {
    if (!record.previewUrl || record.format === 'PDF') {
      showToast(
        'Ce format nécessite une conversion préalable en PNG, JPEG, WebP ou SVG.',
        'error'
      );
      return;
    }
    const design: Design = {
      id: createId('des'),
      title: record.fileName.replace(/\.[^.]+$/, ''),
      formatId: 'custom',
      width: Math.min(2400, Math.max(400, record.width)),
      height: Math.min(2400, Math.max(400, record.height)),
      backgroundColor: '#FFFFFF',
      tags: ['Importé', record.format],
      sourceImportId: record.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: [
        {
          id: createId('el'),
          type: 'image',
          name: `Original — ${record.fileName}`,
          x: 0,
          y: 0,
          width: Math.min(2400, Math.max(400, record.width)),
          height: Math.min(2400, Math.max(400, record.height)),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src: record.previewUrl,
          objectFit: 'contain',
        },
      ],
    };
    addDesign(design);
    openDesign(design.id);
    showToast('Document ouvert comme image originale.', 'success');
  };

  const openAsEditableSvg = (parsed: ParsedImportResult) => {
    const design: Design = {
      id: createId('des'),
      title: `${parsed.record.fileName.replace(/\.[^.]+$/, '')} (éditable)`,
      formatId: 'custom',
      width: parsed.record.width,
      height: parsed.record.height,
      backgroundColor: parsed.backgroundColor,
      tags: ['SVG', 'Éditable'],
      sourceImportId: parsed.record.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: parsed.extractedElements,
    };
    addDesign(design);
    openDesign(design.id);
    showToast(`${parsed.extractedElements.length} calque(s) vectoriel(s) importé(s).`, 'success');
  };

  const analyzeAndReconstruct = async (record: ImportRecord) => {
    if (!record.previewUrl || record.format === 'PDF') {
      showToast(
        'Exportez d’abord ce fichier en PNG/JPEG/WebP pour lancer l’analyse visuelle locale.',
        'error'
      );
      return;
    }
    setProcessing(true);
    try {
      const report = await analyzeImageLocally(
        record.previewUrl,
        record.fileName.replace(/\.[^.]+$/, ''),
        Math.min(1600, Math.max(600, record.width)),
        Math.min(1600, Math.max(600, record.height))
      );
      addReconstruction(report);
      openReconstruction(report.id);
      showToast('Analyse locale terminée. Inspectez la carte d’éléments.', 'success');
    } finally {
      setProcessing(false);
    }
  };

  const supportLabel: Record<ImportRecord['editableSupport'], string> = {
    full: 'Éditable complet',
    partial: 'Partiel (référence)',
    flattened: 'Image aplatie',
    adapter_required: 'Adaptateur requis',
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
          Centre d’import créatif
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Validez vos fichiers, inspectez leur structure réelle et choisissez comment les ouvrir
          sans jamais aplatir un document en silence.
        </p>
      </div>

      {/* Zone glisser-déposer */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
        }}
        className={`border border-dashed p-8 sm:p-12 text-center transition-colors bg-white dark:bg-[#171717] ${
          dragging ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]' : 'border-neutral-300 dark:border-neutral-700'
        }`}
      >
        <Upload className="w-7 h-7 mx-auto text-[#4F0000] mb-3" strokeWidth={1.6} />
        <h2 className="font-editorial text-2xl font-semibold">
          {processing ? 'Analyse locale en cours…' : 'Déposez vos visuels et documents créatifs'}
        </h2>
        <p className="text-xs text-neutral-500 mt-1.5 max-w-lg mx-auto">
          PNG, JPEG, WebP, BMP, GIF, SVG, PDF, TIFF, PSD, PSB, AI, ORA. Le fichier original est
          systématiquement conservé tel quel.
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <label className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer">
            <FolderOpen className="w-3.5 h-3.5" />
            Sélectionner des fichiers
            <input
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.bmp,.gif,.svg,.pdf,.tif,.tiff,.psd,.psb,.ai,.ora"
              onChange={(e) => {
                if (e.target.files) handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Dernier rapport d'import + 3 modes d'ouverture */}
      {latestParsed && (
        <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 bg-[#F5F5F5] dark:bg-neutral-900 min-h-[220px] flex items-center justify-center border-b lg:border-b-0 lg:border-r border-[#E5E5E5] dark:border-neutral-800">
            <SafeImage
              src={latestParsed.record.previewUrl}
              alt={latestParsed.record.fileName}
              className="w-full h-64 object-contain p-4"
              fallbackTitle={`${latestParsed.record.format} · ${latestParsed.record.fileName}`}
            />
          </div>
          <div className="lg:col-span-8 p-6 space-y-4">
            <div>
              <div className="text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3]">
                Rapport d’import · {latestParsed.record.format} · {supportLabel[latestParsed.record.editableSupport]}
              </div>
              <h3 className="font-editorial text-2xl font-semibold mt-1">
                {latestParsed.record.fileName}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                {latestParsed.record.reportSummary}
              </p>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-[#E5E5E5] dark:border-neutral-800 text-xs">
              <div>
                <dt className="text-neutral-500">Dimensions</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums">
                  {latestParsed.record.width} × {latestParsed.record.height}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Taille</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums">
                  {formatBytes(latestParsed.record.sizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Calques détectés</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums">
                  {latestParsed.record.estimatedLayers}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Validation</dt>
                <dd className="font-medium mt-0.5 truncate">{latestParsed.record.signatureNote}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openAsOriginalImage(latestParsed.record)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Ouvrir comme image originale
              </button>
              {latestParsed.record.hasEditableLayers && (
                <button
                  type="button"
                  onClick={() => openAsEditableSvg(latestParsed)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#171717] dark:bg-white text-white dark:text-[#171717] cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Ouvrir en document éditable
                </button>
              )}
              <button
                type="button"
                disabled={processing}
                onClick={() => analyzeAndReconstruct(latestParsed.record)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                Analyser et reconstruire
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Historique des imports & Import depuis la médiathèque */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-3">
          <h2 className="font-editorial text-2xl font-semibold border-b border-[#E5E5E5] dark:border-neutral-800 pb-2">
            Imports récents ({imports.length})
          </h2>
          {imports.length === 0 ? (
            <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 text-xs text-neutral-500">
              Aucun fichier importé pour le moment. Vous pouvez aussi analyser directement une image
              de votre Médiathèque ci-contre.
            </div>
          ) : (
            <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
              {imports.map((rec) => (
                <div key={rec.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{rec.fileName}</div>
                    <div className="text-neutral-500 tabular-nums mt-0.5">
                      {rec.format} · {rec.width}×{rec.height} · {formatBytes(rec.sizeBytes)} ·{' '}
                      {supportLabel[rec.editableSupport]} · {formatDateTimeFr(rec.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAsOriginalImage(rec)}
                      className="px-2.5 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                    >
                      Ouvrir
                    </button>
                    <button
                      type="button"
                      onClick={() => analyzeAndReconstruct(rec)}
                      className="px-2.5 py-1.5 bg-[#4F0000] text-white cursor-pointer"
                    >
                      Reconstruire
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteImportRecord(rec.id)}
                      className="p-1.5 text-neutral-400 hover:text-[#4F0000] cursor-pointer"
                      aria-label="Supprimer rapport"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-editorial text-2xl font-semibold border-b border-[#E5E5E5] dark:border-neutral-800 pb-2">
            Analyser depuis la médiathèque
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {db.assets
              .filter((a) => a.kind === 'image')
              .slice(0, 4)
              .map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={async () => {
                    setProcessing(true);
                    try {
                      const report = await analyzeImageLocally(asset.url, asset.name, 1080, 1350);
                      addReconstruction(report);
                      openReconstruction(report.id);
                      showToast(`Analyse locale lancée sur ${asset.name}.`, 'success');
                    } finally {
                      setProcessing(false);
                    }
                  }}
                  className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] text-left overflow-hidden cursor-pointer"
                >
                  <div className="h-28 bg-[#F5F5F5] dark:bg-neutral-800">
                    <SafeImage
                      src={asset.url}
                      alt={asset.name}
                      className="w-full h-full object-cover"
                      fallbackTitle={asset.name}
                    />
                  </div>
                  <div className="p-2.5 text-[11px] font-medium truncate">{asset.name}</div>
                </button>
              ))}
          </div>
        </div>
      </section>

      {/* Matrice honnête de compatibilité des formats */}
      <section className="space-y-3">
        <h2 className="font-editorial text-2xl font-semibold border-b border-[#E5E5E5] dark:border-neutral-800 pb-2">
          Compatibilité des formats
        </h2>
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-[#E5E5E5] dark:border-neutral-800 text-neutral-500">
                <th className="px-4 py-3 font-medium">Famille</th>
                <th className="px-4 py-3 font-medium">Extensions</th>
                <th className="px-4 py-3 font-medium">Niveau réel de prise en charge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] dark:divide-neutral-800">
              {FORMAT_MATRIX.map((row) => (
                <tr key={row.group}>
                  <td className="px-4 py-3 font-medium">{row.group}</td>
                  <td className="px-4 py-3 font-mono">{row.formats}</td>
                  <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
