import React, { useState } from 'react';
import { CalendarDays, List, Plus, Trash2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { ContentPost, PublicationStatus } from '../../types/studio';
import { createId, formatDateFr } from '../../lib/formats';
import { EditorialModal } from '../ui/Primitives';

const STATUSES: PublicationStatus[] = ['Idée', 'Brouillon', 'En révision', 'Planifié', 'Publié'];

export const ContentStudioView: React.FC = () => {
  const { db, addContentPost, updateContentPost, deleteContentPost, addCampaign, showToast } =
    useStudioStore();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'Tous' | PublicationStatus>('Tous');
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<ContentPost['platform']>('Instagram');
  const [format, setFormat] = useState('Portrait 4:5');
  const [series, setSeries] = useState('Éditorial');
  const [scheduledDate, setScheduledDate] = useState('2027-01-05');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [newCampName, setNewCampName] = useState('');

  const filtered = db.contentPosts
    .filter((p) => (statusFilter === 'Tous' ? true : p.status === statusFilter))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addContentPost({
      id: createId('post'),
      title: title.trim(),
      platform,
      format,
      series: series.trim() || 'Général',
      campaignId: db.contentCampaigns[0]?.id,
      scheduledDate,
      status: 'Brouillon',
      caption: caption.trim(),
      hashtags: hashtags.trim(),
    });
    setTitle('');
    setCaption('');
    setHashtags('');
    setCreateOpen(false);
    showToast('Publication ajoutée au calendrier éditorial.', 'success');
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampName.trim()) return;
    addCampaign({
      id: createId('camp'),
      name: newCampName.trim(),
      objective: 'Campagne éditoriale multi-formats.',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '2027-02-28',
      status: 'Planifiée',
    });
    setNewCampName('');
    showToast('Campagne ajoutée.', 'success');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Content Studio</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Calendrier éditorial, campagnes, légendes, hashtags et suivi des statuts de publication.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex border border-[#D4D4D4] dark:border-neutral-700 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 cursor-pointer ${
                viewMode === 'list' ? 'bg-[#171717] text-white dark:bg-white dark:text-[#171717]' : 'bg-white dark:bg-[#171717]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 cursor-pointer ${
                viewMode === 'calendar' ? 'bg-[#171717] text-white dark:bg-white dark:text-[#171717]' : 'bg-white dark:bg-[#171717]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Calendrier
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Nouvelle publication
          </button>
        </div>
      </div>

      {/* Campagnes */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {db.contentCampaigns.map((camp) => (
          <div
            key={camp.id}
            className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-5"
          >
            <div className="text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3]">
              {camp.status} · {formatDateFr(camp.startDate)} → {formatDateFr(camp.endDate)}
            </div>
            <div className="mt-1.5 font-editorial text-xl font-semibold">{camp.name}</div>
            <p className="mt-1 text-xs text-neutral-500 leading-relaxed">{camp.objective}</p>
          </div>
        ))}
        <form
          onSubmit={handleAddCampaign}
          className="bg-[#F5F5F5] dark:bg-neutral-900 border border-dashed border-neutral-300 dark:border-neutral-700 p-5 flex flex-col justify-between gap-3"
        >
          <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
            Ajouter une campagne
          </span>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCampName}
              onChange={(e) => setNewCampName(e.target.value)}
              placeholder="Nom de la campagne"
              className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-[#171717] border border-[#D4D4D4] dark:border-neutral-700"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs bg-[#171717] dark:bg-white text-white dark:text-[#171717] cursor-pointer"
            >
              Créer
            </button>
          </div>
        </form>
      </section>

      {/* Filtre par statut */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['Tous', ...STATUSES] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
              statusFilter === st
                ? 'bg-[#4F0000] text-white border-[#4F0000]'
                : 'bg-white dark:bg-[#171717] border-[#E5E5E5] dark:border-neutral-800'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {viewMode === 'list' ? (
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E5E5E5] dark:border-neutral-800 text-[11px] font-medium text-neutral-500">
                <th className="px-4 py-3">Publication</th>
                <th className="px-4 py-3">Canal / Format</th>
                <th className="px-4 py-3">Date prévue</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] dark:divide-neutral-800 text-xs">
              {filtered.map((post) => (
                <tr key={post.id} className="hover:bg-[#FAFAFA] dark:hover:bg-neutral-800/40">
                  <td className="px-4 py-3.5 max-w-sm">
                    <div className="font-semibold text-[#171717] dark:text-white">{post.title}</div>
                    <div className="mt-1 text-neutral-500 line-clamp-1">{post.caption || 'Sans légende'}</div>
                    {post.hashtags ? (
                      <div className="mt-0.5 text-[11px] text-[#4F0000] dark:text-[#e5b3b3] truncate">
                        {post.hashtags}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {post.platform} · {post.format}
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums whitespace-nowrap">
                    {formatDateFr(post.scheduledDate)}
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={post.status}
                      onChange={(e) =>
                        updateContentPost(post.id, { status: e.target.value as PublicationStatus })
                      }
                      className="px-2 py-1 text-xs border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => deleteContentPost(post.id)}
                      className="text-neutral-400 hover:text-[#4F0000] cursor-pointer"
                      aria-label="Supprimer publication"
                    >
                      <Trash2 className="w-4 h-4 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((post) => (
            <div
              key={post.id}
              className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3] tabular-nums">
                <span>{formatDateFr(post.scheduledDate)}</span>
                <span>{post.platform}</span>
              </div>
              <div className="font-semibold text-sm">{post.title}</div>
              <div className="text-xs text-neutral-500">
                {post.format} · Série {post.series} · {post.status}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-3 leading-relaxed">
                {post.caption}
              </p>
            </div>
          ))}
        </div>
      )}

      <EditorialModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Planifier une publication"
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Titre</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Plateforme</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as ContentPost['platform'])}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                <option value="Instagram">Instagram</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Facebook">Facebook</option>
                <option value="Story">Story</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date prévue</label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Format</label>
              <input
                type="text"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Série</label>
              <input
                type="text"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Légende</label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Hashtags</label>
            <input
              type="text"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#DesignEditorial #DigitalMind"
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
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
