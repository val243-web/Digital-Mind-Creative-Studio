import React, { useState } from 'react';
import {
  CalendarDays,
  Compass,
  FolderKanban,
  GalleryHorizontalEnd,
  Home,
  Image,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  Menu,
  Moon,
  Palette,
  PenTool,
  ScanSearch,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  Wifi,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { ConnectivityState, ModuleRoute } from '../types/studio';

interface NavItem {
  id: ModuleRoute;
  label: string;
  shortLabel: string;
  group: 'Création' | 'Stratégie' | 'Système';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', group: 'Création', icon: Home },
  { id: 'design', label: 'Design Studio', shortLabel: 'Design', group: 'Création', icon: PenTool },
  { id: 'carousel', label: 'Carousel Studio', shortLabel: 'Carrousel', group: 'Création', icon: GalleryHorizontalEnd },
  { id: 'production', label: 'Production créative', shortLabel: 'Prod.', group: 'Création', icon: LayoutTemplate },
  { id: 'import', label: 'Centre d’import', shortLabel: 'Import', group: 'Création', icon: Upload },
  { id: 'reconstruct', label: 'Reconstruction', shortLabel: 'Analyse', group: 'Création', icon: ScanSearch },
  { id: 'templates', label: 'Modèles', shortLabel: 'Modèles', group: 'Création', icon: LayoutGrid },
  { id: 'brand', label: 'Brand Kit', shortLabel: 'Marque', group: 'Création', icon: Palette },
  { id: 'inspiration', label: 'Inspiration Studio', shortLabel: 'Veille', group: 'Stratégie', icon: Compass },
  { id: 'content', label: 'Content Studio', shortLabel: 'Contenu', group: 'Stratégie', icon: CalendarDays },
  { id: 'projects', label: 'Projets & Tâches', shortLabel: 'Projets', group: 'Stratégie', icon: FolderKanban },
  { id: 'assets', label: 'Médiathèque', shortLabel: 'Assets', group: 'Stratégie', icon: Image },
  { id: 'automation', label: 'Automatisations', shortLabel: 'Auto', group: 'Système', icon: Workflow },
  { id: 'ai', label: 'Assistant IA (opt.)', shortLabel: 'IA', group: 'Système', icon: Sparkles },
  { id: 'personalize', label: 'Personnalisation', shortLabel: 'Thème', group: 'Système', icon: SlidersHorizontal },
  { id: 'settings', label: 'Paramètres', shortLabel: 'Réglages', group: 'Système', icon: Settings },
];

const CONNECTIVITY_META: Record<ConnectivityState, { label: string; className: string }> = {
  online: { label: 'En ligne', className: 'text-emerald-700 dark:text-emerald-400' },
  offline: { label: 'Hors ligne', className: 'text-[#4F0000] dark:text-red-400' },
  reconnecting: { label: 'Reconnexion', className: 'text-amber-700 dark:text-amber-400' },
  limited: { label: 'Connexion limitée', className: 'text-amber-700 dark:text-amber-400' },
};

interface ShellProps {
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ children }) => {
  const {
    db,
    activeRoute,
    setRoute,
    connectivity,
    setLocked,
    updateSettings,
    updatePersonalization,
    toast,
    dismissToast,
  } = useStudioStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((n) => n.id === activeRoute) ?? NAV_ITEMS[0];
  const conn = CONNECTIVITY_META[connectivity];
  const isDark =
    db.personalization?.themePreset === 'dark' ||
    (db.personalization?.themePreset !== 'light' &&
      db.personalization?.themePreset !== 'custom' &&
      db.settings.theme === 'dark');

  const groups: Array<NavItem['group']> = ['Création', 'Stratégie', 'Système'];

  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    updateSettings({ theme: next });
    updatePersonalization({ themePreset: next });
  };

  const canLock = db.userProfile.authMethod !== 'none' && Boolean(db.userProfile.credentialHash);

  const mobilePrimary: ModuleRoute[] = ['dashboard', 'design', 'carousel', 'projects'];

  return (
    <div className="min-h-screen flex bg-[#F5F5F5] dark:bg-[#111111] text-[#171717] dark:text-neutral-100">
      {/* Sidebar bureau */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#171717] border-r border-[#E5E5E5] dark:border-neutral-800 z-30">
        <div className="px-6 py-5 border-b border-[#E5E5E5] dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="text-left group cursor-pointer"
          >
            <div className="font-editorial text-[22px] font-semibold leading-none tracking-tight text-[#171717] dark:text-white">
              Digital Mind
            </div>
            <div className="mt-1 text-[11px] font-mono tracking-wider text-[#4F0000] dark:text-[#e5b3b3]">
              Creative Studio
            </div>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Navigation principale">
          {groups.map((group) => (
            <div key={group}>
              <div className="px-3 mb-2 text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                {group}
              </div>
              <ul className="space-y-0.5">
                {NAV_ITEMS.filter((n) => n.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeRoute;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setRoute(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#4F0000] text-white font-medium'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="px-5 py-4 border-t border-[#E5E5E5] dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-medium text-[#171717] dark:text-neutral-100 truncate">
              {db.userProfile.fullName}
            </div>
            <div className="text-[11px] text-neutral-500 truncate">{db.userProfile.roleTitle}</div>
          </div>
          {canLock ? (
            <button
              type="button"
              onClick={() => setLocked(true)}
              title="Verrouiller la session"
              className="p-2 text-neutral-500 hover:text-[#4F0000] dark:hover:text-white cursor-pointer"
            >
              <Lock className="w-4 h-4" strokeWidth={1.6} />
            </button>
          ) : null}
        </div>
      </aside>

      {/* Colonne principale */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 pb-16 lg:pb-0">
        {/* Barre supérieure compacte (respect strict < 15% mobile) */}
        <header className="sticky top-0 z-20 h-14 px-4 md:px-6 bg-white/95 dark:bg-[#171717]/95 backdrop-blur-sm border-b border-[#E5E5E5] dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setRoute('dashboard')}
              className="lg:hidden font-editorial text-lg font-semibold text-[#171717] dark:text-white whitespace-nowrap shrink-0"
            >
              Digital Mind
            </button>
            <span className="hidden lg:inline text-xs text-neutral-400 whitespace-nowrap shrink-0">
              {db.workspace.name}
            </span>
            <span className="hidden lg:inline text-xs text-neutral-300 dark:text-neutral-600" aria-hidden="true">
              /
            </span>
            <span className="text-sm font-medium text-[#171717] dark:text-white truncate">
              {currentItem.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className={`hidden sm:flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${conn.className}`}>
              {connectivity === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" strokeWidth={1.8} />
              ) : (
                <Wifi className="w-3.5 h-3.5" strokeWidth={1.8} />
              )}
              <span>{conn.label}</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
              className="p-2 text-neutral-600 dark:text-neutral-300 hover:text-[#171717] dark:hover:text-white cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" strokeWidth={1.7} /> : <Moon className="w-4 h-4" strokeWidth={1.7} />}
            </button>

            <button
              type="button"
              onClick={() => setRoute('design')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" strokeWidth={1.7} />
              Ouvrir le studio
            </button>
          </div>
        </header>

        {/* Contenu de la vue active */}
        <main className="flex-1 min-w-0">
          {connectivity === 'offline' && (
            <div className="bg-[#4F0000] text-white text-xs px-4 md:px-6 py-2 flex items-center justify-between gap-4">
              <span>
                Mode hors ligne actif : vos créations, projets, modèles et exports locaux restent
                disponibles sans interruption.
              </span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Navigation mobile basse (adaptée au pouce) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-[#171717] border-t border-[#E5E5E5] dark:border-neutral-800 grid grid-cols-5"
      >
        {mobilePrimary.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setRoute(id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#4F0000] dark:text-[#f0baba]' : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={active ? 2 : 1.6} />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            mobileMenuOpen ? 'text-[#4F0000] dark:text-[#f0baba]' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          <span>Plus</span>
        </button>
      </nav>

      {/* Tiroir mobile complet */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/45 flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-[#171717] border-t border-[#E5E5E5] dark:border-neutral-800 p-5 pb-20 max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-editorial text-xl font-semibold">Tous les modules</span>
              <span className={`text-xs font-medium ${conn.className}`}>{conn.label}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 text-left text-xs font-medium border cursor-pointer ${
                      active
                        ? 'bg-[#4F0000] text-white border-[#4F0000]'
                        : 'border-[#E5E5E5] dark:border-neutral-800 text-[#171717] dark:text-neutral-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Notifications toast */}
      {toast && (
        <div className="fixed bottom-16 lg:bottom-6 right-4 z-50 max-w-sm bg-[#171717] dark:bg-white text-white dark:text-[#171717] px-4 py-3 text-xs shadow-lg flex items-center justify-between gap-4 border border-black/10">
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            className="text-neutral-400 hover:text-white dark:hover:text-black cursor-pointer shrink-0"
            aria-label="Fermer la notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
