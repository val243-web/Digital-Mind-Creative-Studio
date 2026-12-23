import React, { useState } from 'react';
import { Check, Copy, FileText, Plus, Trash2, Upload } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { BrandAsset, BrandColor } from '../../types/studio';
import { createId, getContrastRatio } from '../../lib/formats';
import { downloadJson } from '../../lib/exportEngine';
import { SafeImage } from '../ui/Primitives';

export const BrandKitView: React.FC = () => {
  const { db, updateBrandKit, recordExport, showToast } = useStudioStore();
  const { brandKit } = db;

  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#4F0000');
  const [newColorRole, setNewColorRole] = useState<BrandColor['role']>('Accent');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1600);
    showToast(`Couleur ${hex} copiée.`, 'info');
  };

  const handleAddColor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColorName.trim()) return;
    updateBrandKit({
      colors: [
        ...brandKit.colors,
        { id: createId('c'), name: newColorName.trim(), hex: newColorHex.toUpperCase(), role: newColorRole },
      ],
    });
    setNewColorName('');
    showToast('Couleur ajoutée à la palette.', 'success');
  };

  const handleUploadAsset = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: BrandAsset['kind']
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Taille limitée à 4 Mo dans le navigateur.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      updateBrandKit({
        assets: [
          {
            id: createId('ba'),
            name: file.name,
            kind,
            url,
            mimeType: file.type || 'application/octet-stream',
            sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} Ko`,
            createdAt: new Date().toISOString(),
          },
          ...brandKit.assets,
        ],
      });
      showToast(`${file.name} ajouté au Brand Kit.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleExportBrandKit = () => {
    downloadJson(brandKit, 'digital-mind-brand-kit.json');
    recordExport({
      itemTitle: brandKit.brandName,
      kind: 'Brand Kit',
      format: 'JSON',
      dimensions: `${brandKit.colors.length} couleurs · ${brandKit.fonts.length} polices`,
      quality: 100,
    });
    showToast('Brand Kit exporté au format JSON.', 'success');
  };

  const kindLabels: Record<BrandAsset['kind'], string> = {
    logo_primary: 'Logo principal',
    logo_secondary: 'Logo secondaire',
    logo_variation: 'Variation',
    guideline_pdf: 'Charte PDF',
    illustration: 'Illustration',
    background: 'Fond',
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Brand Kit</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Identité de marque, palettes vérifiées WCAG, typographies, logos et charte éditoriale.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportBrandKit}
          className="px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
        >
          Exporter le Brand Kit (JSON)
        </button>
      </div>

      {/* Identité éditoriale */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6">
        <div>
          <label className="block text-xs text-neutral-500 mb-1.5">Nom de marque</label>
          <input
            type="text"
            value={brandKit.brandName}
            onChange={(e) => updateBrandKit({ brandName: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-500 mb-1.5">Signature</label>
          <input
            type="text"
            value={brandKit.tagline}
            onChange={(e) => updateBrandKit({ tagline: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-500 mb-1.5">Ton éditorial</label>
          <input
            type="text"
            value={brandKit.voiceTone}
            onChange={(e) => updateBrandKit({ voiceTone: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          />
        </div>
      </section>

      {/* Palette de couleurs + contraste */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">Palette chromatique</h2>
          <form onSubmit={handleAddColor} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newColorName}
              onChange={(e) => setNewColorName(e.target.value)}
              placeholder="Nom de la teinte"
              className="px-3 py-1.5 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
            />
            <input
              type="color"
              value={newColorHex}
              onChange={(e) => setNewColorHex(e.target.value)}
              className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer bg-white"
            />
            <select
              value={newColorRole}
              onChange={(e) => setNewColorRole(e.target.value as BrandColor['role'])}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
            >
              <option value="Primaire">Primaire</option>
              <option value="Accent">Accent</option>
              <option value="Texte">Texte</option>
              <option value="Fond">Fond</option>
              <option value="Neutre">Neutre</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#171717] dark:bg-white text-white dark:text-[#171717] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter
            </button>
          </form>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {brandKit.colors.map((color) => {
            const ratioWhite = getContrastRatio(color.hex, '#FFFFFF');
            const ratioBlack = getContrastRatio(color.hex, '#171717');
            return (
              <div
                key={color.id}
                className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800"
              >
                <div
                  className="h-28 border-b border-[#E5E5E5] dark:border-neutral-800"
                  style={{ backgroundColor: color.hex }}
                />
                <div className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">{color.name}</div>
                      <div className="text-[11px] text-neutral-500">{color.role}</div>
                    </div>
                    {brandKit.colors.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateBrandKit({
                            colors: brandKit.colors.filter((c) => c.id !== color.id),
                          })
                        }
                        className="text-neutral-400 hover:text-[#4F0000] cursor-pointer"
                        aria-label="Supprimer couleur"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyHex(color.hex)}
                    className="w-full py-1.5 px-2 text-xs font-mono border border-[#E5E5E5] dark:border-neutral-700 flex items-center justify-between hover:border-[#4F0000] cursor-pointer"
                  >
                    <span>{color.hex}</span>
                    {copiedHex === color.hex ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3 text-neutral-400" />
                    )}
                  </button>
                  <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
                    Blanc {ratioWhite.toFixed(1)}:1 · Noir {ratioBlack.toFixed(1)}:1
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Typographies */}
      <section className="space-y-4">
        <h2 className="font-editorial text-2xl sm:text-3xl font-semibold border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
          Typographies
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {brandKit.fonts.map((font) => (
            <div
              key={font.id}
              className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-3"
            >
              <div className="text-xs font-mono text-[#4F0000] dark:text-[#e5b3b3]">
                {font.usage} · {font.weights}
              </div>
              <div
                className="text-3xl leading-tight text-[#171717] dark:text-white"
                style={{ fontFamily: `"${font.family}", sans-serif` }}
              >
                {font.name}
              </div>
              <p
                className="text-sm text-neutral-500"
                style={{ fontFamily: `"${font.family}", sans-serif` }}
              >
                Aa Bb Cc · 0123456789 — L’élégance éditoriale naît de la précision.
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Logos & Assets de marque */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">
            Logos, charte PDF & ressources
          </h2>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Importer logo
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUploadAsset(e, 'logo_primary')}
                className="hidden"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">
              <FileText className="w-3.5 h-3.5" /> Importer charte PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => handleUploadAsset(e, 'guideline_pdf')}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {brandKit.assets.map((asset) => (
            <div
              key={asset.id}
              className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 overflow-hidden"
            >
              <div className="h-40 bg-[#F5F5F5] dark:bg-neutral-800 flex items-center justify-center">
                {asset.kind === 'guideline_pdf' ? (
                  <div className="text-center p-4 text-neutral-600 dark:text-neutral-300">
                    <FileText className="w-8 h-8 mx-auto mb-2 text-[#4F0000]" strokeWidth={1.5} />
                    <span className="text-xs font-mono">PDF · {asset.sizeLabel}</span>
                  </div>
                ) : (
                  <SafeImage
                    src={asset.url}
                    alt={asset.name}
                    className="w-full h-full object-cover"
                    fallbackTitle={asset.name}
                  />
                )}
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{asset.name}</div>
                  <div className="text-[11px] text-neutral-500">
                    {kindLabels[asset.kind]} · {asset.sizeLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateBrandKit({
                      assets: brandKit.assets.filter((a) => a.id !== asset.id),
                    })
                  }
                  className="text-neutral-400 hover:text-[#4F0000] cursor-pointer shrink-0"
                  aria-label="Supprimer ressource"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
