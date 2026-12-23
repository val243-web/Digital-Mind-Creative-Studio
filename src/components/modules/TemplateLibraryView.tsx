import React, { useState } from 'react';
import { Copy, Download, Plus, Search, Star, Trash2, Upload } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { Design, Template } from '../../types/studio';
import { createId, formatDateFr } from '../../lib/formats';
import { downloadJson } from '../../lib/exportEngine';

const CATEGORIES: Array<'Tous' | Template['category']> = [
  'Tous',
  'Instagram',
  'Branding',
  'Éditorial',
  'Facebook',
  'Carrousel',
];

export const TemplateLibraryView: React.FC = () => {
  const {
    db,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    addDesign,
    openDesign,
    recordExport,
    showToast,
  } = useStudioStore();

  const [category, setCategory] = useState<'Tous' | Template['category']>('Tous');
  const [query, setQuery] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);

  const filtered = db.templates.filter((tpl) => {
    if (category !== 'Tous' && tpl.category !== category) return false;
    if (onlyFav && !tpl.favorite) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        tpl.title.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleUseTemplate = (tpl: Template) => {
    const design: Design = {
      id: createId('des'),
      title: tpl.title,
      formatId: tpl.formatId,
      width: tpl.width,
      height: tpl.height,
      backgroundColor: tpl.backgroundColor,
      elements: JSON.parse(JSON.stringify(tpl.elements)),
      tags: [...tpl.tags],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    addDesign(design);
    openDesign(design.id);
    showToast(`Modèle « ${tpl.title} » ouvert dans le Design Studio.`, 'success');
  };

  const handleDuplicate = (tpl: Template) => {
    addTemplate({
      ...JSON.parse(JSON.stringify(tpl)),
      id: createId('tpl'),
      title: `${tpl.title} (copie)`,
      updatedAt: new Date().toISOString(),
    });
    showToast('Modèle dupliqué.', 'success');
  };

  const handleExportTemplate = (tpl: Template) => {
    downloadJson(tpl, `modele-${tpl.id}.json`);
    recordExport({
      itemTitle: tpl.title,
      kind: 'Template',
      format: 'JSON',
      dimensions: `${tpl.width}×${tpl.height}`,
      quality: 100,
    });
    showToast('Structure JSON exportée.', 'success');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<Template>;
        if (!parsed.title || !Array.isArray(parsed.elements)) {
          showToast('JSON invalide : champs title et elements requis.', 'error');
          return;
        }
        addTemplate({
          id: createId('tpl'),
          title: parsed.title,
          description: parsed.description || 'Modèle importé en JSON.',
          category: parsed.category || 'Éditorial',
          tags: Array.isArray(parsed.tags) ? parsed.tags : ['Importé'],
          favorite: false,
          formatId: parsed.formatId || 'ig_portrait',
          width: parsed.width || 1080,
          height: parsed.height || 1350,
          backgroundColor: parsed.backgroundColor || '#FFFFFF',
          elements: parsed.elements,
          updatedAt: new Date().toISOString(),
        });
        showToast(`Modèle « ${parsed.title} » importé.`, 'success');
      } catch {
        showToast('Impossible de lire le fichier JSON.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateFromCurrentDesign = () => {
    const source = db.designs[0];
    if (!source) return;
    addTemplate({
      id: createId('tpl'),
      title: `Modèle — ${source.title}`,
      description: 'Créé à partir de votre dernier design local.',
      category: 'Éditorial',
      tags: ['Personnalisé'],
      favorite: false,
      formatId: source.formatId,
      width: source.width,
      height: source.height,
      backgroundColor: source.backgroundColor,
      elements: JSON.parse(JSON.stringify(source.elements)),
      updatedAt: new Date().toISOString(),
    });
    showToast('Design enregistré comme nouveau modèle.', 'success');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Bibliothèque de modèles</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Structures JSON éditables, réutilisables hors ligne et partageables par export local.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Importer JSON
            <input type="file" accept=".json,application/json" onChange={handleImportJson} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleCreateFromCurrentDesign}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Convertir le design actif
          </button>
        </div>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors ${
                category === cat
                  ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717] dark:border-white'
                  : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyFav((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border cursor-pointer ${
              onlyFav
                ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Star className="w-3.5 h-3.5" fill={onlyFav ? 'currentColor' : 'none'} />
            Favoris
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un modèle ou tag…"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700 focus:border-[#4F0000] focus:outline-none"
          />
        </div>
      </div>

      {/* Grille */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-10 text-center text-sm text-neutral-500">
          Aucun modèle ne correspond à ce filtre.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tpl) => {
            const darkBg = tpl.backgroundColor === '#4F0000' || tpl.backgroundColor === '#171717';
            return (
              <div
                key={tpl.id}
                className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 flex flex-col justify-between"
              >
                <div
                  className="h-44 p-6 flex flex-col justify-between border-b border-[#E5E5E5] dark:border-neutral-800"
                  style={{ backgroundColor: tpl.backgroundColor }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[11px] font-mono ${darkBg ? 'text-white/75' : 'text-[#4F0000]'}`}
                    >
                      {tpl.category} · {tpl.width}×{tpl.height}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateTemplate(tpl.id, { favorite: !tpl.favorite })}
                      className={`cursor-pointer ${darkBg ? 'text-white' : 'text-[#4F0000]'}`}
                      aria-label="Basculer favori"
                    >
                      <Star className="w-4 h-4" fill={tpl.favorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div
                    className={`font-editorial text-2xl font-semibold leading-tight ${
                      darkBg ? 'text-white' : 'text-[#171717]'
                    }`}
                  >
                    {tpl.title}
                  </div>
                </div>

                <div className="p-4 flex flex-col gap-3">
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {tpl.description}
                  </p>
                  <div className="text-[11px] text-neutral-500">
                    {tpl.tags.join(' · ')} — Maj {formatDateFr(tpl.updatedAt)}
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() => handleUseTemplate(tpl)}
                      className="flex-1 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
                    >
                      Utiliser
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tpl)}
                      title="Dupliquer"
                      className="p-2 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportTemplate(tpl)}
                      title="Exporter JSON"
                      className="p-2 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteTemplate(tpl.id);
                        showToast('Modèle supprimé.', 'info');
                      }}
                      title="Supprimer"
                      className="p-2 border border-[#E5E5E5] dark:border-neutral-700 text-[#4F0000] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
