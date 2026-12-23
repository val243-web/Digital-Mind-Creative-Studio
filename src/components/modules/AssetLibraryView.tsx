import React, { useState } from 'react';
import { FileText, Search, Trash2, Upload } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { Asset } from '../../types/studio';
import { createId, formatBytes, formatDateFr } from '../../lib/formats';
import { SafeImage } from '../ui/Primitives';

export const AssetLibraryView: React.FC = () => {
  const { db, addAsset, deleteAsset, showToast } = useStudioStore();
  const [folder, setFolder] = useState('Tous');
  const [query, setQuery] = useState('');

  const folders = ['Tous', ...Array.from(new Set(db.assets.map((a) => a.folder)))];

  const filtered = db.assets.filter((asset) => {
    if (folder !== 'Tous' && asset.folder !== folder) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.tags.some((t) => t.toLowerCase().includes(q)) ||
        asset.collection.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.forEach((file) => {
      if (file.size > 4 * 1024 * 1024) {
        showToast(`${file.name} dépasse 4 Mo (limite navigateur).`, 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === 'string' ? reader.result : '';
        if (!url) return;
        const kind: Asset['kind'] = file.type.includes('pdf')
          ? 'pdf'
          : file.type.includes('svg')
            ? 'svg'
            : file.type.startsWith('image/')
              ? 'image'
              : 'document';
        addAsset({
          id: createId('as'),
          name: file.name,
          folder: folder === 'Tous' ? 'Imports' : folder,
          kind,
          url,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          tags: ['Local'],
          collection: 'Atelier',
          createdAt: new Date().toISOString(),
        });
      };
      reader.readAsDataURL(file);
    });
    if (files.length > 0) showToast(`${files.length} fichier(s) importé(s).`, 'success');
    e.target.value = '';
  };

  const totalSize = db.assets.reduce((acc, a) => acc + a.sizeBytes, 0);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Médiathèque centrale</h1>
          <p className="text-sm text-neutral-500 mt-1 tabular-nums">
            {db.assets.length} ressource(s) · {formatBytes(totalSize)} stockés localement.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          Importer des fichiers
          <input
            type="file"
            multiple
            accept="image/*,application/pdf,.svg"
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                folder === f
                  ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717]'
                  : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher fichier, tag…"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filtered.map((asset) => (
          <div
            key={asset.id}
            className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 overflow-hidden flex flex-col justify-between"
          >
            <div className="h-44 bg-[#F5F5F5] dark:bg-neutral-800 flex items-center justify-center">
              {asset.kind === 'pdf' || asset.kind === 'document' ? (
                <div className="text-center p-4 text-neutral-500">
                  <FileText className="w-8 h-8 mx-auto mb-1 text-[#4F0000]" strokeWidth={1.5} />
                  <span className="text-[11px] font-mono uppercase">{asset.kind}</span>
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
            <div className="p-3.5 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold truncate">{asset.name}</div>
                <button
                  type="button"
                  onClick={() => {
                    deleteAsset(asset.id);
                    showToast('Ressource supprimée.', 'info');
                  }}
                  className="text-neutral-400 hover:text-[#4F0000] cursor-pointer shrink-0"
                  aria-label="Supprimer fichier"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[11px] text-neutral-500 tabular-nums">
                {asset.folder} · {formatBytes(asset.sizeBytes)}
                {asset.dimensions ? ` · ${asset.dimensions}` : ''}
              </div>
              <div className="text-[11px] text-neutral-400">
                {asset.tags.join(' · ')} — {formatDateFr(asset.createdAt)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
