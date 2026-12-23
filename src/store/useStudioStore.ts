import { create } from 'zustand';
import {
  ApplicationSettings,
  Asset,
  AutomationRule,
  AutomationRun,
  BackupRecord,
  BrandKit,
  CarouselProject,
  CarouselSlide,
  ConnectivityState,
  ContentCampaign,
  ContentPost,
  Design,
  ExportHistoryItem,
  ExportPreset,
  ImportRecord,
  Inspiration,
  InspirationCollection,
  ModuleRoute,
  PersonalizationSettings,
  Project,
  ReconstructionReport,
  StudioDatabase,
  Task,
  Template,
  UserProfile,
  Workspace,
} from '../types/studio';
import { createSeedDatabase } from '../lib/seedData';
import { createId } from '../lib/formats';
import { computeChecksum } from '../lib/crypto';

const STORAGE_KEY = 'dmcs_studio_db_v1';

export const DEFAULT_PERSONALIZATION: PersonalizationSettings = {
  themePreset: 'light',
  customAccent: '#4F0000',
  customBg: '#F5F5F5',
  customSurface: '#FFFFFF',
  customSidebar: '#FFFFFF',
  customText: '#171717',
  workspaceLayout: 'design',
  leftPanelVisible: true,
  rightPanelVisible: true,
  showRulers: true,
  interfaceScale: 'normal',
  autosaveIntervalSec: 5,
  shortcuts: [
    { id: 'undo', label: 'Annuler', combo: 'Ctrl+Z' },
    { id: 'redo', label: 'Rétablir', combo: 'Ctrl+Y' },
    { id: 'dup', label: 'Dupliquer le calque', combo: 'Ctrl+D' },
    { id: 'del', label: 'Supprimer le calque', combo: 'Delete' },
    { id: 'grid', label: 'Afficher la grille', combo: 'G' },
    { id: 'rulers', label: 'Afficher les règles', combo: 'R' },
  ],
};

export const DEFAULT_EXPORT_PRESETS: ExportPreset[] = [
  { id: 'ep-ig', name: 'Instagram HD', format: 'PNG', quality: 95, scale: 1, dpi: 72, colorProfile: 'RGB', transparentBg: false, includeCropMarks: false },
  { id: 'ep-web', name: 'Web optimisé', format: 'WebP', quality: 84, scale: 1, dpi: 72, colorProfile: 'RGB', transparentBg: false, includeCropMarks: false },
  { id: 'ep-fb', name: 'Facebook / LinkedIn', format: 'JPEG', quality: 90, scale: 1, dpi: 72, colorProfile: 'RGB', transparentBg: false, includeCropMarks: false },
  { id: 'ep-arch', name: 'Archive 2×', format: 'PNG', quality: 100, scale: 2, dpi: 150, colorProfile: 'RGB', transparentBg: true, includeCropMarks: false },
  { id: 'ep-print', name: 'Impression PDF', format: 'PDF', quality: 96, scale: 1, dpi: 300, colorProfile: 'CMYK', transparentBg: false, includeCropMarks: true },
];

function loadPersistedDb(): StudioDatabase {
  const seed = createSeedDatabase();
  const baseV2: StudioDatabase = {
    ...seed,
    schemaVersion: 2,
    imports: [],
    reconstructions: [],
    personalization: DEFAULT_PERSONALIZATION,
    exportPresets: DEFAULT_EXPORT_PRESETS,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return baseV2;
    const parsed = JSON.parse(raw) as Partial<StudioDatabase>;
    if (!parsed || typeof parsed !== 'object' || !parsed.userProfile || !parsed.workspace) {
      return baseV2;
    }
    return {
      ...baseV2,
      ...parsed,
      schemaVersion: 2,
      imports: parsed.imports ?? [],
      reconstructions: parsed.reconstructions ?? [],
      personalization: { ...DEFAULT_PERSONALIZATION, ...(parsed.personalization ?? {}) },
      exportPresets: parsed.exportPresets?.length ? parsed.exportPresets : DEFAULT_EXPORT_PRESETS,
    };
  } catch {
    return baseV2;
  }
}

function persistDb(db: StudioDatabase) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Stockage local saturé ou indisponible :', err);
  }
}

export interface StudioStore {
  db: StudioDatabase;
  activeRoute: ModuleRoute;
  activeDesignId: string | null;
  activeCarouselId: string | null;
  activeReconstructionId: string | null;
  connectivity: ConnectivityState;
  isLocked: boolean;
  lastAutosaveAt: string | null;
  toast: { id: string; message: string; tone: 'info' | 'success' | 'error' } | null;

  // Navigation & UI
  setRoute: (route: ModuleRoute) => void;
  openDesign: (designId: string) => void;
  openCarousel: (carouselId: string) => void;
  openReconstruction: (reportId: string) => void;
  setConnectivity: (state: ConnectivityState) => void;
  setLocked: (locked: boolean) => void;
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  dismissToast: () => void;

  // Onboarding / Profile / Workspace / Brand Kit
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateWorkspace: (patch: Partial<Workspace>) => void;
  completeOnboarding: () => void;
  updateBrandKit: (patch: Partial<BrandKit>) => void;
  updateSettings: (patch: Partial<ApplicationSettings>) => void;
  updatePersonalization: (patch: Partial<PersonalizationSettings>) => void;

  // V3 Imports & Reconstruction
  addImportRecord: (record: ImportRecord) => void;
  deleteImportRecord: (id: string) => void;
  addReconstruction: (report: ReconstructionReport) => void;
  updateReconstruction: (id: string, patch: Partial<ReconstructionReport>) => void;

  // Designs
  addDesign: (design: Design) => void;
  updateDesign: (id: string, patch: Partial<Design>) => void;
  deleteDesign: (id: string) => void;
  duplicateDesign: (id: string) => Design | null;

  // Carousels
  addCarousel: (carousel: CarouselProject) => void;
  updateCarousel: (id: string, patch: Partial<CarouselProject>) => void;
  updateCarouselSlide: (carouselId: string, slideId: string, patch: Partial<CarouselSlide>) => void;
  deleteCarousel: (id: string) => void;

  // Templates
  addTemplate: (template: Template) => void;
  updateTemplate: (id: string, patch: Partial<Template>) => void;
  deleteTemplate: (id: string) => void;

  // Inspirations
  addInspiration: (item: Inspiration) => void;
  deleteInspiration: (id: string) => void;
  addInspirationCollection: (col: InspirationCollection) => void;

  // Assets
  addAsset: (asset: Asset) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  deleteAsset: (id: string) => void;

  // Content Studio
  addContentPost: (post: ContentPost) => void;
  updateContentPost: (id: string, patch: Partial<ContentPost>) => void;
  deleteContentPost: (id: string) => void;
  addCampaign: (campaign: ContentCampaign) => void;

  // Projects & Tasks
  addProject: (project: Project) => void;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;

  // Automations
  toggleAutomationRule: (id: string) => void;
  recordAutomationRun: (ruleId: string, status: AutomationRun['status'], summary: string) => void;
  addAutomationRule: (rule: AutomationRule) => void;

  // Export & Backups
  recordExport: (item: Omit<ExportHistoryItem, 'id' | 'createdAt'>) => void;
  createBackupRecord: (label?: string) => Promise<{ backup: BackupRecord; payload: string }>;
  restoreFromBackupJson: (jsonText: string, mode: 'replace' | 'merge') => { ok: boolean; message: string };
  resetWorkspaceData: () => void;
}

const initialDb = loadPersistedDb();
const initiallyLocked = Boolean(
  initialDb.workspace.onboardingCompleted &&
    initialDb.userProfile.authMethod !== 'none' &&
    initialDb.userProfile.credentialHash
);

export const useStudioStore = create<StudioStore>((set, get) => {
  const commit = (updater: (db: StudioDatabase) => StudioDatabase) => {
    set((state) => {
      const nextDb = updater(state.db);
      persistDb(nextDb);
      return {
        db: nextDb,
        lastAutosaveAt: new Date().toISOString(),
      };
    });
  };

  return {
    db: initialDb,
    activeRoute: 'dashboard',
    activeDesignId: initialDb.designs[0]?.id ?? null,
    activeCarouselId: initialDb.carousels[0]?.id ?? null,
    activeReconstructionId: initialDb.reconstructions?.[0]?.id ?? null,
    connectivity: typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline',
    isLocked: initiallyLocked,
    lastAutosaveAt: null,
    toast: null,

    setRoute: (route) => set({ activeRoute: route }),
    openDesign: (designId) => set({ activeDesignId: designId, activeRoute: 'design' }),
    openCarousel: (carouselId) => set({ activeCarouselId: carouselId, activeRoute: 'carousel' }),
    openReconstruction: (reportId) =>
      set({ activeReconstructionId: reportId, activeRoute: 'reconstruct' }),
    setConnectivity: (connectivity) => set({ connectivity }),
    setLocked: (isLocked) => set({ isLocked }),

    showToast: (message, tone = 'info') => {
      const id = createId('toast');
      set({ toast: { id, message, tone } });
      setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 3600);
    },
    dismissToast: () => set({ toast: null }),

    updateProfile: (patch) =>
      commit((db) => ({
        ...db,
        userProfile: {
          ...db.userProfile,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      })),

    updateWorkspace: (patch) =>
      commit((db) => ({
        ...db,
        workspace: {
          ...db.workspace,
          ...patch,
        },
      })),

    completeOnboarding: () =>
      commit((db) => ({
        ...db,
        workspace: {
          ...db.workspace,
          onboardingCompleted: true,
        },
      })),

    updateBrandKit: (patch) =>
      commit((db) => ({
        ...db,
        brandKit: {
          ...db.brandKit,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      })),

    updateSettings: (patch) =>
      commit((db) => ({
        ...db,
        settings: {
          ...db.settings,
          ...patch,
        },
      })),

    updatePersonalization: (patch) =>
      commit((db) => ({
        ...db,
        personalization: {
          ...(db.personalization ?? DEFAULT_PERSONALIZATION),
          ...patch,
        },
      })),

    addImportRecord: (record) =>
      commit((db) => ({
        ...db,
        imports: [record, ...(db.imports ?? [])].slice(0, 40),
      })),

    deleteImportRecord: (id) =>
      commit((db) => ({
        ...db,
        imports: (db.imports ?? []).filter((r) => r.id !== id),
      })),

    addReconstruction: (report) => {
      commit((db) => ({
        ...db,
        reconstructions: [report, ...(db.reconstructions ?? [])].slice(0, 20),
      }));
      set({ activeReconstructionId: report.id });
    },

    updateReconstruction: (id, patch) =>
      commit((db) => ({
        ...db,
        reconstructions: (db.reconstructions ?? []).map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      })),

    addDesign: (design) => {
      commit((db) => ({
        ...db,
        designs: [design, ...db.designs],
      }));
      set({ activeDesignId: design.id });
    },

    updateDesign: (id, patch) =>
      commit((db) => ({
        ...db,
        designs: db.designs.map((d) =>
          d.id === id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d
        ),
      })),

    deleteDesign: (id) =>
      commit((db) => ({
        ...db,
        designs: db.designs.filter((d) => d.id !== id),
      })),

    duplicateDesign: (id) => {
      const source = get().db.designs.find((d) => d.id === id);
      if (!source) return null;
      const copy: Design = {
        ...JSON.parse(JSON.stringify(source)),
        id: createId('des'),
        title: `${source.title} (copie)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      get().addDesign(copy);
      return copy;
    },

    addCarousel: (carousel) => {
      commit((db) => ({
        ...db,
        carousels: [carousel, ...db.carousels],
      }));
      set({ activeCarouselId: carousel.id });
    },

    updateCarousel: (id, patch) =>
      commit((db) => ({
        ...db,
        carousels: db.carousels.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
        ),
      })),

    updateCarouselSlide: (carouselId, slideId, patch) =>
      commit((db) => ({
        ...db,
        carousels: db.carousels.map((c) =>
          c.id === carouselId
            ? {
                ...c,
                updatedAt: new Date().toISOString(),
                slides: c.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
              }
            : c
        ),
      })),

    deleteCarousel: (id) =>
      commit((db) => ({
        ...db,
        carousels: db.carousels.filter((c) => c.id !== id),
      })),

    addTemplate: (template) =>
      commit((db) => ({
        ...db,
        templates: [template, ...db.templates],
      })),

    updateTemplate: (id, patch) =>
      commit((db) => ({
        ...db,
        templates: db.templates.map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
        ),
      })),

    deleteTemplate: (id) =>
      commit((db) => ({
        ...db,
        templates: db.templates.filter((t) => t.id !== id),
      })),

    addInspiration: (item) =>
      commit((db) => ({
        ...db,
        inspirations: [item, ...db.inspirations],
      })),

    deleteInspiration: (id) =>
      commit((db) => ({
        ...db,
        inspirations: db.inspirations.filter((i) => i.id !== id),
      })),

    addInspirationCollection: (col) =>
      commit((db) => ({
        ...db,
        inspirationCollections: [...db.inspirationCollections, col],
      })),

    addAsset: (asset) =>
      commit((db) => ({
        ...db,
        assets: [asset, ...db.assets],
      })),

    updateAsset: (id, patch) =>
      commit((db) => ({
        ...db,
        assets: db.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      })),

    deleteAsset: (id) =>
      commit((db) => ({
        ...db,
        assets: db.assets.filter((a) => a.id !== id),
      })),

    addContentPost: (post) =>
      commit((db) => ({
        ...db,
        contentPosts: [post, ...db.contentPosts],
      })),

    updateContentPost: (id, patch) =>
      commit((db) => ({
        ...db,
        contentPosts: db.contentPosts.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })),

    deleteContentPost: (id) =>
      commit((db) => ({
        ...db,
        contentPosts: db.contentPosts.filter((p) => p.id !== id),
      })),

    addCampaign: (campaign) =>
      commit((db) => ({
        ...db,
        contentCampaigns: [campaign, ...db.contentCampaigns],
      })),

    addProject: (project) =>
      commit((db) => ({
        ...db,
        projects: [project, ...db.projects],
      })),

    updateProject: (id, patch) =>
      commit((db) => ({
        ...db,
        projects: db.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })),

    deleteProject: (id) =>
      commit((db) => ({
        ...db,
        projects: db.projects.filter((p) => p.id !== id),
        tasks: db.tasks.filter((t) => t.projectId !== id),
      })),

    addTask: (task) =>
      commit((db) => ({
        ...db,
        tasks: [task, ...db.tasks],
      })),

    updateTask: (id, patch) =>
      commit((db) => ({
        ...db,
        tasks: db.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      })),

    deleteTask: (id) =>
      commit((db) => ({
        ...db,
        tasks: db.tasks.filter((t) => t.id !== id),
      })),

    toggleAutomationRule: (id) =>
      commit((db) => ({
        ...db,
        automationRules: db.automationRules.map((r) =>
          r.id === id ? { ...r, enabled: !r.enabled } : r
        ),
      })),

    recordAutomationRun: (ruleId, status, summary) => {
      const rule = get().db.automationRules.find((r) => r.id === ruleId);
      if (!rule) return;
      const run: AutomationRun = {
        id: createId('run'),
        ruleId,
        ruleName: rule.name,
        status,
        summary,
        executedAt: new Date().toISOString(),
      };
      commit((db) => ({
        ...db,
        automationRuns: [run, ...db.automationRuns].slice(0, 40),
        automationRules: db.automationRules.map((r) =>
          r.id === ruleId
            ? { ...r, lastRunAt: run.executedAt, runCount: r.runCount + 1 }
            : r
        ),
      }));
    },

    addAutomationRule: (rule) =>
      commit((db) => ({
        ...db,
        automationRules: [rule, ...db.automationRules],
      })),

    recordExport: (item) => {
      const entry: ExportHistoryItem = {
        ...item,
        id: createId('exp'),
        createdAt: new Date().toISOString(),
      };
      commit((db) => ({
        ...db,
        exportHistory: [entry, ...db.exportHistory].slice(0, 60),
      }));
    },

    createBackupRecord: async (label) => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          application: 'Digital Mind Creative Studio',
          schemaVersion: get().db.schemaVersion,
          data: get().db,
        },
        null,
        2
      );
      const checksum = await computeChecksum(payload);
      const backup: BackupRecord = {
        id: createId('bkp'),
        label: label || `Sauvegarde locale (${new Date().toLocaleDateString('fr-FR')})`,
        sizeKb: Math.max(1, Math.round(new Blob([payload]).size / 1024)),
        checksum,
        createdAt: new Date().toISOString(),
      };
      commit((db) => ({
        ...db,
        backups: [backup, ...db.backups].slice(0, 20),
      }));
      return { backup, payload };
    },

    restoreFromBackupJson: (jsonText, mode) => {
      try {
        const parsed = JSON.parse(jsonText) as { data?: StudioDatabase };
        const candidate = parsed?.data ?? (parsed as unknown as StudioDatabase);
        if (!candidate || !candidate.workspace || !candidate.brandKit) {
          return { ok: false, message: 'Fichier de sauvegarde invalide ou incomplet.' };
        }
        if (mode === 'replace') {
          commit(() => ({
            ...candidate,
            schemaVersion: 2,
            personalization: { ...DEFAULT_PERSONALIZATION, ...(candidate.personalization ?? {}) },
            exportPresets: candidate.exportPresets?.length
              ? candidate.exportPresets
              : DEFAULT_EXPORT_PRESETS,
          }));
          return { ok: true, message: 'Espace intégralement restauré depuis la sauvegarde.' };
        }
        commit((db) => {
          const mergeById = <T extends { id: string }>(existing: T[], incoming: T[] = []) => {
            const ids = new Set(existing.map((i) => i.id));
            return [...existing, ...incoming.filter((i) => !ids.has(i.id))];
          };
          return {
            ...db,
            designs: mergeById(db.designs, candidate.designs),
            templates: mergeById(db.templates, candidate.templates),
            carousels: mergeById(db.carousels, candidate.carousels),
            projects: mergeById(db.projects, candidate.projects),
            tasks: mergeById(db.tasks, candidate.tasks),
            assets: mergeById(db.assets, candidate.assets),
            inspirations: mergeById(db.inspirations, candidate.inspirations),
            contentPosts: mergeById(db.contentPosts, candidate.contentPosts),
            imports: mergeById(db.imports ?? [], candidate.imports ?? []),
            reconstructions: mergeById(db.reconstructions ?? [], candidate.reconstructions ?? []),
          };
        });
        return { ok: true, message: 'Sauvegarde fusionnée sans écraser les éléments existants.' };
      } catch {
        return { ok: false, message: 'Impossible de lire le fichier JSON sélectionné.' };
      }
    },

    resetWorkspaceData: () => {
      const fresh: StudioDatabase = {
        ...createSeedDatabase(),
        schemaVersion: 2,
        imports: [],
        reconstructions: [],
        personalization: DEFAULT_PERSONALIZATION,
        exportPresets: DEFAULT_EXPORT_PRESETS,
      };
      persistDb(fresh);
      set({
        db: fresh,
        activeRoute: 'dashboard',
        activeDesignId: fresh.designs[0]?.id ?? null,
        activeCarouselId: fresh.carousels[0]?.id ?? null,
        activeReconstructionId: null,
        isLocked: false,
      });
    },
  };
});
