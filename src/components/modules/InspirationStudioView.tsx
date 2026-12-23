import React, { useState } from 'react';
import { BookmarkPlus, ExternalLink, FolderPlus, Search, Trash2, WifiOff } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { Inspiration } from '../../types/studio';
import { createId, isSafeMediaUrl } from '../../lib/formats';
import { EditorialModal, SafeImage } from '../ui/Primitives';

interface ExternalResult {
  id: string;
  title: string;
  source: string;
  imageUrl: string;
  sourceUrl: string;
  author: string;
  license: string;
}

export const InspirationStudioView: React.FC = () => {
  const {
    db,
    connectivity,
    addInspiration,
    deleteInspiration,
    addInspirationCollection,
    showToast,
  } = useStudioStore();

  const [tab, setTab] = useState<'saved' | 'search'>('saved');
  const [selectedCollection, setSelectedCollection] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('minimalist architecture');
  const [source, setSource] = useState<'wikimedia' | 'unsplash' | 'pexels' | 'pixabay' | 'pinterest'>('wikimedia');
  const [results, setResults] = useState<ExternalResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSourceUrl, setManualSourceUrl] = useState('');
  const [manualAuthor, setManualAuthor] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [manualTags, setManualTags] = useState('');
  const [newColName, setNewColName] = useState('');

  const filteredSaved = db.inspirations.filter((item) =>
    selectedCollection === 'all' ? true : item.collectionId === selectedCollection
  );

  const handleExternalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    if (connectivity === 'offline') {
      setSearchError(
        'Vous êtes hors ligne. La recherche externe nécessite Internet, mais vos références enregistrées restent accessibles.'
      );
      return;
    }
    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      const resp = await fetch(
        `/api/inspirations/search?q=${encodeURIComponent(searchQuery)}&source=${encodeURIComponent(source)}`
      );
      const data = (await resp.json()) as { results?: ExternalResult[]; error?: string };
      if (!resp.ok) {
        setSearchError(data.error || 'Recherche impossible.');
        return;
      }
      setResults(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setSearchError('Aucun résultat trouvé pour cette recherche.');
      }
    } catch {
      setSearchError('Erreur réseau lors de la recherche.');
    } finally {
      setSearching(false);
    }
  };

  const handleSaveResult = (res: ExternalResult) => {
    addInspiration({
      id: createId('ins'),
      title: res.title,
      source: res.source as Inspiration['source'],
      imageUrl: res.imageUrl,
      sourceUrl: res.sourceUrl,
      author: res.author,
      license: res.license,
      tags: searchQuery.split(' ').slice(0, 3),
      collectionId: db.inspirationCollections[0]?.id || 'col-editorial',
      notes: 'Ajouté depuis la recherche visuelle autorisée.',
      savedOffline: true,
      createdAt: new Date().toISOString(),
    });
    showToast('Référence enregistrée avec son attribution.', 'success');
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    const safeUrl = manualSourceUrl.trim();
    if (safeUrl && !isSafeMediaUrl(safeUrl)) {
      showToast('URL source invalide (http ou https requis).', 'error');
      return;
    }
    addInspiration({
      id: createId('ins'),
      title: manualTitle.trim(),
      source: safeUrl.includes('pinterest') ? 'Pinterest (lien)' : 'Local',
      imageUrl: '',
      sourceUrl: safeUrl,
      author: manualAuthor.trim() || 'Référence externe',
      license: 'Lien de référence uniquement (droits conservés par l’auteur)',
      tags: manualTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      collectionId: db.inspirationCollections[0]?.id || 'col-editorial',
      notes: manualNotes.trim(),
      savedOffline: true,
      createdAt: new Date().toISOString(),
    });
    setManualTitle('');
    setManualSourceUrl('');
    setManualAuthor('');
    setManualNotes('');
    setManualTags('');
    setManualOpen(false);
    showToast('Lien de référence sauvegardé sans copie d’image protégée.', 'success');
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    addInspirationCollection({
      id: createId('col'),
      name: newColName.trim(),
      description: 'Collection de références visuelles.',
      createdAt: new Date().toISOString(),
    });
    setNewColName('');
    showToast('Collection créée.', 'success');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Inspiration Studio</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Veille visuelle respectueuse des licences, collections, moodboards et accès hors ligne.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-[#D4D4D4] dark:border-neutral-700 text-xs">
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`px-3.5 py-2 cursor-pointer ${
                tab === 'saved'
                  ? 'bg-[#4F0000] text-white font-medium'
                  : 'bg-white dark:bg-[#171717]'
              }`}
            >
              Moodboard local ({db.inspirations.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`px-3.5 py-2 cursor-pointer ${
                tab === 'search'
                  ? 'bg-[#4F0000] text-white font-medium'
                  : 'bg-white dark:bg-[#171717]'
              }`}
            >
              Recherche externe
            </button>
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Ajouter un lien
          </button>
        </div>
      </div>

      {tab === 'saved' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCollection('all')}
                className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                  selectedCollection === 'all'
                    ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717]'
                    : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800'
                }`}
              >
                Toutes ({db.inspirations.length})
              </button>
              {db.inspirationCollections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSelectedCollection(col.id)}
                  className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                    selectedCollection === col.id
                      ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717]'
                      : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800'
                  }`}
                >
                  {col.name}
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateCollection} className="flex items-center gap-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Nouvelle collection"
                className="px-3 py-1.5 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Créer
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSaved.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 flex flex-col justify-between"
              >
                <div className="h-56 bg-[#F5F5F5] dark:bg-neutral-800 overflow-hidden">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover"
                    fallbackTitle={item.title}
                  />
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-snug">{item.title}</h3>
                    <button
                      type="button"
                      onClick={() => deleteInspiration(item.id)}
                      className="text-neutral-400 hover:text-[#4F0000] cursor-pointer shrink-0"
                      aria-label="Supprimer référence"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    {item.source} · {item.author} · {item.license}
                  </div>
                  {item.notes ? (
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {item.notes}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E5E5] dark:border-neutral-800 text-[11px]">
                    <span className="text-neutral-500 truncate">{item.tags.join(' · ')}</span>
                    {item.sourceUrl && isSafeMediaUrl(item.sourceUrl) ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#4F0000] dark:text-[#e5b3b3] hover:underline shrink-0"
                      >
                        Source <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-5 space-y-4">
            <form onSubmit={handleExternalSearch} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ex. brutalist architecture, editorial typography, ceramic..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                />
              </div>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as typeof source)}
                className="px-3 py-2.5 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                <option value="wikimedia">Wikimedia Commons (sans clé)</option>
                <option value="unsplash">Unsplash (clé API requise)</option>
                <option value="pexels">Pexels (clé API requise)</option>
                <option value="pixabay">Pixabay (clé API requise)</option>
                <option value="pinterest">Pinterest (lien manuel uniquement)</option>
              </select>
              <button
                type="submit"
                disabled={searching}
                className="px-5 py-2.5 text-sm font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {searching ? 'Recherche…' : 'Rechercher'}
              </button>
            </form>

            <p className="text-xs text-neutral-500">
              Respect des droits d’auteur : seules les sources ouvertes ou autorisées par API
              officielle sont interrogées. Aucune image Pinterest protégée n’est téléchargée
              automatiquement.
            </p>

            {connectivity === 'offline' && (
              <div className="flex items-center gap-2 text-xs text-[#4F0000] font-medium">
                <WifiOff className="w-4 h-4" />
                Connexion Internet indisponible. Basculez sur votre moodboard local.
              </div>
            )}

            {searchError && (
              <p className="text-xs text-[#4F0000] dark:text-red-400 font-medium">{searchError}</p>
            )}
          </div>

          {results.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {results.map((res) => (
                <div
                  key={res.id}
                  className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 flex flex-col justify-between"
                >
                  <div className="h-52 bg-[#F5F5F5] dark:bg-neutral-800 overflow-hidden">
                    <SafeImage
                      src={res.imageUrl}
                      alt={res.title}
                      className="w-full h-full object-cover"
                      fallbackTitle={res.title}
                    />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-sm font-medium line-clamp-2">{res.title}</div>
                    <div className="text-[11px] text-neutral-500">
                      {res.source} · {res.author} · {res.license}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                      <button
                        type="button"
                        onClick={() => handleSaveResult(res)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
                      >
                        Sauvegarder
                      </button>
                      {res.sourceUrl && isSafeMediaUrl(res.sourceUrl) ? (
                        <a
                          href={res.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-neutral-600 dark:text-neutral-300 hover:underline inline-flex items-center gap-1"
                        >
                          Fiche source <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modale d'ajout manuel (Pinterest, blog, magazine, lien externe) */}
      <EditorialModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Enregistrer une référence externe"
        subtitle="Conservez le lien source et votre note créative sans copier de contenu protégé."
      >
        <form onSubmit={handleAddManual} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Titre de la référence</label>
            <input
              type="text"
              required
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Lien source (https://…)</label>
            <input
              type="url"
              value={manualSourceUrl}
              onChange={(e) => setManualSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Auteur / Source</label>
              <input
                type="text"
                value={manualAuthor}
                onChange={(e) => setManualAuthor(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tags (séparés par virgule)</label>
              <input
                type="text"
                value={manualTags}
                onChange={(e) => setManualTags(e.target.value)}
                placeholder="Typo, Affiche, Noir"
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes d’intention</label>
            <textarea
              rows={3}
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="px-4 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
};
