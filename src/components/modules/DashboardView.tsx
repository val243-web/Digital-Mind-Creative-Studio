import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Download,
  GalleryHorizontalEnd,
  PenTool,
  Plus,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { MEDIA_ASSETS } from '../../lib/seedData';
import { createId, formatDateFr } from '../../lib/formats';
import { SafeImage } from '../ui/Primitives';

export const DashboardView: React.FC = () => {
  const { db, setRoute, openDesign, openCarousel, addDesign, showToast } = useStudioStore();

  const activeTasks = db.tasks.filter((t) => t.status !== 'Terminé').slice(0, 5);
  const upcomingPosts = [...db.contentPosts]
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .slice(0, 4);

  const handleQuickNewDesign = () => {
    const newDesign = {
      id: createId('des'),
      title: 'Nouvelle composition éditoriale',
      formatId: db.workspace.defaultFormat,
      width: 1080,
      height: db.workspace.defaultFormat === 'ig_square' ? 1080 : 1350,
      backgroundColor: '#FFFFFF',
      tags: ['Brouillon'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: [
        {
          id: createId('el'),
          type: 'rect' as const,
          name: 'Accent bordeaux',
          x: 72,
          y: 72,
          width: 120,
          height: 6,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: db.brandKit.colors[0]?.hex || '#4F0000',
        },
        {
          id: createId('el'),
          type: 'text' as const,
          name: 'Titre principal',
          x: 72,
          y: 120,
          width: 900,
          height: 220,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Votre titre éditorial\ncommence ici.',
          fontSize: 82,
          fontFamily: 'Cormorant Garamond',
          fontWeight: 600,
          textAlign: 'left' as const,
          fill: '#171717',
          lineHeight: 1.08,
        },
      ],
    };
    addDesign(newDesign);
    setRoute('design');
    showToast('Nouveau design créé et ouvert dans le studio.', 'success');
  };

  const todayFormatted = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-10">
      {/* Hero éditorial 2 colonnes équilibrées */}
      <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800">
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-mono text-[#4F0000] dark:text-[#e5b3b3] capitalize">
              {todayFormatted}
            </p>
            <h1 className="mt-2 font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold leading-[1.08] text-[#171717] dark:text-white">
              Bonjour, {db.userProfile.fullName.split(' ')[0]}.
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-300 max-w-xl">
              Centralisez votre direction artistique, vos carrousels, vos références visuelles et
              votre calendrier éditorial depuis un espace personnel rapide et disponible hors ligne.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleQuickNewDesign}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau design
            </button>
            <button
              type="button"
              onClick={() => setRoute('carousel')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#171717] dark:border-neutral-400 text-[#171717] dark:text-white hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GalleryHorizontalEnd className="w-4 h-4" strokeWidth={1.6} />
              Carrousels
            </button>
            <button
              type="button"
              onClick={() => setRoute('inspiration')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#4F0000] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-4 h-4" strokeWidth={1.6} />
              Rechercher
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-0 border-t lg:border-t-0 lg:border-l border-[#E5E5E5] dark:border-neutral-800">
          <SafeImage
            src={MEDIA_ASSETS.heroDesk}
            alt="Atelier de travail Digital Mind"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
            fallbackTitle="Studio éditorial"
          />
        </div>
      </section>

      {/* Bande de repères synthétiques */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E5E5] dark:border-neutral-800 bg-white dark:bg-[#171717] divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5] dark:divide-neutral-800">
        {[
          { label: 'Designs locaux', value: db.designs.length, note: `${db.templates.length} modèles prêts` },
          { label: 'Carrousels', value: db.carousels.length, note: `${db.carousels.reduce((n, c) => n + c.slides.length, 0)} diapositives` },
          { label: 'Projets actifs', value: db.projects.filter((p) => p.status === 'En cours').length, note: `${activeTasks.length} tâches ouvertes` },
          { label: 'Publications planifiées', value: db.contentPosts.length, note: `${db.inspirations.length} références sauvées` },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            className={`p-5 sm:p-6 ${idx % 2 === 1 ? 'border-l border-[#E5E5E5] dark:border-neutral-800 lg:border-l-0' : ''}`}
          >
            <div className="text-xs text-neutral-500 dark:text-neutral-400">{metric.label}</div>
            <div className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-[#171717] dark:text-white tabular-nums">
              {metric.value}
            </div>
            <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              {metric.note}
            </div>
          </div>
        ))}
      </section>

      {/* Designs récents & Carrousels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-end justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">Designs récents</h2>
            <button
              type="button"
              onClick={() => setRoute('design')}
              className="text-xs font-medium text-[#4F0000] dark:text-[#e5b3b3] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Ouvrir le studio <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {db.designs.slice(0, 4).map((design) => (
              <button
                key={design.id}
                type="button"
                onClick={() => openDesign(design.id)}
                className="group text-left bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] transition-colors cursor-pointer overflow-hidden"
              >
                <div
                  className="h-44 flex items-center justify-center p-5 border-b border-[#E5E5E5] dark:border-neutral-800"
                  style={{ backgroundColor: design.backgroundColor }}
                >
                  <span
                    className="font-editorial text-xl font-semibold text-center line-clamp-2"
                    style={{
                      color:
                        design.backgroundColor === '#FFFFFF' || design.backgroundColor === '#F5F5F5'
                          ? '#171717'
                          : '#FFFFFF',
                    }}
                  >
                    {design.elements.find((e) => e.type === 'text' && (e.fontSize ?? 0) > 40)?.text ||
                      design.title}
                  </span>
                </div>
                <div className="p-4">
                  <div className="text-sm font-medium text-[#171717] dark:text-white truncate group-hover:text-[#4F0000] dark:group-hover:text-[#e5b3b3]">
                    {design.title}
                  </div>
                  <div className="mt-1 text-xs text-neutral-500 tabular-nums">
                    {design.width} × {design.height} px · {formatDateFr(design.updatedAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Tâches actives & Projets */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-end justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">Tâches en cours</h2>
            <button
              type="button"
              onClick={() => setRoute('projects')}
              className="text-xs font-medium text-[#4F0000] dark:text-[#e5b3b3] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Voir le Kanban <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
            {activeTasks.length === 0 ? (
              <div className="p-6 text-sm text-neutral-500">Aucune tâche en attente.</div>
            ) : (
              activeTasks.map((task) => {
                const project = db.projects.find((p) => p.id === task.projectId);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setRoute('projects')}
                    className="w-full p-4 text-left hover:bg-[#F5F5F5] dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-medium text-[#171717] dark:text-white leading-snug">
                        {task.title}
                      </span>
                      <span className="text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3] whitespace-nowrap shrink-0">
                        {task.priority}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-neutral-500 tabular-nums">
                      {project?.name || 'Projet'} · {task.status} · Échéance {formatDateFr(task.dueDate)}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Carrousel actif */}
          {db.carousels[0] && (
            <button
              type="button"
              onClick={() => openCarousel(db.carousels[0].id)}
              className="w-full p-5 text-left bg-[#4F0000] text-white hover:bg-[#3A0000] transition-colors flex items-center justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="text-[11px] font-mono text-white/75">Carrousel actif</div>
                <div className="mt-1 font-editorial text-2xl font-semibold leading-tight">
                  {db.carousels[0].title}
                </div>
                <div className="mt-1 text-xs text-white/80 tabular-nums">
                  {db.carousels[0].slides.length} diapositives · {db.carousels[0].platform}
                </div>
              </div>
              <PenTool className="w-5 h-5 shrink-0 opacity-85" strokeWidth={1.6} />
            </button>
          )}
        </div>
      </section>

      {/* Calendrier éditorial, Inspirations & Historique d'exports */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-end justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <h2 className="font-editorial text-2xl font-semibold">Calendrier éditorial</h2>
            <button
              type="button"
              onClick={() => setRoute('content')}
              className="text-xs font-medium text-[#4F0000] dark:text-[#e5b3b3] hover:underline cursor-pointer"
            >
              Planifier
            </button>
          </div>
          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
            {upcomingPosts.map((post) => (
              <div key={post.id} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#171717] dark:text-white truncate">
                    {post.title}
                  </div>
                  <div className="mt-0.5 text-xs text-neutral-500">
                    {post.platform} · {post.format} · {post.status}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono text-neutral-600 dark:text-neutral-300 tabular-nums shrink-0">
                  <CalendarDays className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {formatDateFr(post.scheduledDate)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-end justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <h2 className="font-editorial text-2xl font-semibold">Inspirations récentes</h2>
            <button
              type="button"
              onClick={() => setRoute('inspiration')}
              className="text-xs font-medium text-[#4F0000] dark:text-[#e5b3b3] hover:underline cursor-pointer"
            >
              Explorer
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {db.inspirations.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute('inspiration')}
                className="aspect-square bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 overflow-hidden cursor-pointer group"
                title={item.title}
              >
                <SafeImage
                  src={item.imageUrl}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  fallbackTitle={item.title}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-end justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <h2 className="font-editorial text-2xl font-semibold">Exports</h2>
            <button
              type="button"
              onClick={() => setRoute('settings')}
              className="text-xs font-medium text-[#4F0000] dark:text-[#e5b3b3] hover:underline cursor-pointer"
            >
              Historique
            </button>
          </div>
          <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
            {db.exportHistory.slice(0, 4).map((exp) => (
              <div key={exp.id} className="p-3.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{exp.itemTitle}</div>
                  <div className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                    {exp.format} · {exp.dimensions}
                  </div>
                </div>
                <Download className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
