import React, { useState } from 'react';
import { Keyboard, LayoutPanelLeft, RotateCcw } from 'lucide-react';
import { DEFAULT_PERSONALIZATION, useStudioStore } from '../../store/useStudioStore';
import { PersonalizationSettings } from '../../types/studio';

const LAYOUT_PRESETS: Array<{
  id: PersonalizationSettings['workspaceLayout'];
  label: string;
  desc: string;
  left: boolean;
  right: boolean;
  rulers: boolean;
}> = [
  { id: 'design', label: 'Design', desc: 'Outils + propriétés complets', left: true, right: true, rulers: true },
  { id: 'photo', label: 'Retouche photo', desc: 'Focus réglages et canevas', left: true, right: true, rulers: false },
  { id: 'carousel', label: 'Carrousel', desc: 'Espace large multi-diapos', left: false, right: true, rulers: false },
  { id: 'branding', label: 'Branding', desc: 'Règles et précision typographique', left: true, right: true, rulers: true },
  { id: 'minimal', label: 'Minimaliste', desc: 'Canevas plein écran épuré', left: false, right: false, rulers: false },
];

export const PersonalizationCenterView: React.FC = () => {
  const { db, updatePersonalization, updateSettings, showToast } = useStudioStore();
  const prefs = db.personalization ?? DEFAULT_PERSONALIZATION;
  const [editingShortcut, setEditingShortcut] = useState<string | null>(null);

  const applyThemePreset = (preset: PersonalizationSettings['themePreset']) => {
    updatePersonalization({ themePreset: preset });
    if (preset === 'dark') updateSettings({ theme: 'dark' });
    else if (preset === 'light') updateSettings({ theme: 'light' });
    else if (preset === 'system') {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      updateSettings({ theme: prefersDark ? 'dark' : 'light' });
    }
    showToast(`Thème « ${preset} » appliqué.`, 'success');
  };

  const applyLayout = (preset: (typeof LAYOUT_PRESETS)[number]) => {
    updatePersonalization({
      workspaceLayout: preset.id,
      leftPanelVisible: preset.left,
      rightPanelVisible: preset.right,
      showRulers: preset.rulers,
    });
    showToast(`Disposition « ${preset.label} » enregistrée.`, 'success');
  };

  const handleShortcutChange = (id: string, combo: string) => {
    const clean = combo.trim();
    const conflict = prefs.shortcuts.find(
      (s) => s.id !== id && s.combo.toLowerCase() === clean.toLowerCase()
    );
    if (conflict) {
      showToast(`Conflit détecté : ${clean} est déjà utilisé par « ${conflict.label} ».`, 'error');
      return;
    }
    updatePersonalization({
      shortcuts: prefs.shortcuts.map((s) => (s.id === id ? { ...s, combo: clean } : s)),
    });
    setEditingShortcut(null);
    showToast('Raccourci mis à jour.', 'success');
  };

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
            Centre de personnalisation
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Adaptez l’apparence, les panneaux et les raccourcis sans jamais modifier votre Brand Kit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            updatePersonalization(DEFAULT_PERSONALIZATION);
            updateSettings({ theme: 'light' });
            showToast('Préférences visuelles restaurées par défaut.', 'info');
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Restaurer défauts
        </button>
      </div>

      {/* Thèmes de l'interface */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-5">
        <h2 className="font-editorial text-2xl font-semibold">Thème de l’interface</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { id: 'light' as const, label: 'Clair', desc: 'Galerie blanche & bordeaux' },
            { id: 'dark' as const, label: 'Sombre', desc: 'Atelier contraste élevé' },
            { id: 'system' as const, label: 'Système', desc: 'Suit le réglage OS' },
            { id: 'custom' as const, label: 'Personnalisé', desc: 'Palette libre locale' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyThemePreset(t.id)}
              className={`p-4 text-left border cursor-pointer ${
                prefs.themePreset === t.id
                  ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]'
                  : 'border-[#E5E5E5] dark:border-neutral-800'
              }`}
            >
              <div className="text-sm font-semibold">{t.label}</div>
              <div className="text-xs text-neutral-500 mt-1">{t.desc}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 text-xs">
          <div>
            <label className="block text-neutral-500 mb-1.5">Couleur d’accent principale</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={prefs.customAccent}
                onChange={(e) =>
                  updatePersonalization({ customAccent: e.target.value, themePreset: 'custom' })
                }
                className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
              />
              <span className="font-mono">{prefs.customAccent}</span>
            </div>
          </div>
          <div>
            <label className="block text-neutral-500 mb-1.5">Échelle de l’interface</label>
            <select
              value={prefs.interfaceScale}
              onChange={(e) =>
                updatePersonalization({
                  interfaceScale: e.target.value as PersonalizationSettings['interfaceScale'],
                })
              }
              className="w-full px-3 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            >
              <option value="compact">Compacte</option>
              <option value="normal">Standard</option>
              <option value="comfortable">Confortable</option>
            </select>
          </div>
          <div>
            <label className="block text-neutral-500 mb-1.5">Intervalle de sauvegarde auto (sec)</label>
            <input
              type="number"
              min={2}
              max={120}
              value={prefs.autosaveIntervalSec}
              onChange={(e) =>
                updatePersonalization({ autosaveIntervalSec: Math.max(2, Number(e.target.value) || 5) })
              }
              className="w-full px-3 py-2 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
        </div>
      </section>

      {/* Dispositions de l'espace de travail */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <LayoutPanelLeft className="w-4 h-4 text-[#4F0000]" />
          <h2 className="font-editorial text-2xl font-semibold">Dispositions du Design Studio</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {LAYOUT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyLayout(preset)}
              className={`p-3.5 text-left border cursor-pointer ${
                prefs.workspaceLayout === preset.id
                  ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]'
                  : 'border-[#E5E5E5] dark:border-neutral-800'
              }`}
            >
              <div className="text-xs font-semibold">{preset.label}</div>
              <div className="text-[11px] text-neutral-500 mt-1">{preset.desc}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-6 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.leftPanelVisible}
              onChange={(e) => updatePersonalization({ leftPanelVisible: e.target.checked })}
              className="accent-[#4F0000]"
            />
            <span>Afficher la barre d’outils gauche</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.rightPanelVisible}
              onChange={(e) => updatePersonalization({ rightPanelVisible: e.target.checked })}
              className="accent-[#4F0000]"
            />
            <span>Afficher le panneau droit (Calques / Propriétés)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.showRulers}
              onChange={(e) => updatePersonalization({ showRulers: e.target.checked })}
              className="accent-[#4F0000]"
            />
            <span>Afficher les règles du canevas</span>
          </label>
        </div>
      </section>

      {/* Raccourcis clavier */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-[#4F0000]" />
          <h2 className="font-editorial text-2xl font-semibold">Raccourcis clavier</h2>
        </div>

        <div className="divide-y divide-[#E5E5E5] dark:divide-neutral-800 text-xs">
          {prefs.shortcuts.map((sc) => (
            <div key={sc.id} className="py-3 flex items-center justify-between gap-4">
              <span className="font-medium">{sc.label}</span>
              {editingShortcut === sc.id ? (
                <input
                  type="text"
                  autoFocus
                  defaultValue={sc.combo}
                  onBlur={(e) => handleShortcutChange(sc.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleShortcutChange(sc.id, (e.target as HTMLInputElement).value);
                    if (e.key === 'Escape') setEditingShortcut(null);
                  }}
                  className="w-32 px-2 py-1 font-mono text-center border border-[#4F0000] bg-white dark:bg-neutral-900"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingShortcut(sc.id)}
                  className="px-3 py-1 font-mono border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                >
                  {sc.combo}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
