import React, { useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { AutomationRule } from '../../types/studio';
import { formatDateTimeFr } from '../../lib/formats';
import { exportCarouselPdf, triggerDownload } from '../../lib/exportEngine';

export const AutomationCenterView: React.FC = () => {
  const {
    db,
    toggleAutomationRule,
    recordAutomationRun,
    createBackupRecord,
    updateCarousel,
    recordExport,
    showToast,
  } = useStudioStore();

  const [runningId, setRunningId] = useState<string | null>(null);

  const executeRule = async (rule: AutomationRule) => {
    if (!rule.enabled) {
      showToast('Activez la règle et ses permissions avant exécution.', 'error');
      return;
    }
    setRunningId(rule.id);
    try {
      if (rule.actionType === 'backup_json') {
        const { backup, payload } = await createBackupRecord(`Auto — ${rule.name}`);
        triggerDownload(
          new Blob([payload], { type: 'application/json;charset=utf-8' }),
          `digital-mind-sauvegarde-${backup.checksum}.json`
        );
        recordExport({
          itemTitle: backup.label,
          kind: 'Sauvegarde',
          format: 'JSON',
          dimensions: `${backup.sizeKb} Ko`,
          quality: 100,
        });
        recordAutomationRun(
          rule.id,
          'Réussi',
          `Sauvegarde JSON générée (${backup.sizeKb} Ko, SHA-256 ${backup.checksum}).`
        );
        showToast('Sauvegarde locale exécutée et téléchargée.', 'success');
      } else if (rule.actionType === 'apply_brand_kit') {
        const carousel = db.carousels[0];
        const preset = db.brandKit.presets[0];
        if (!carousel || !preset) {
          recordAutomationRun(rule.id, 'Attention', 'Aucun carrousel ou préréglage trouvé.');
        } else {
          const nextSlides = carousel.slides.map((s, idx) => ({
            ...s,
            backgroundColor: idx === 0 ? preset.accentColor : preset.backgroundColor,
            elements: s.elements.map((el) =>
              el.type === 'text'
                ? { ...el, fill: idx === 0 ? '#FFFFFF' : preset.primaryTextColor }
                : el
            ),
          }));
          updateCarousel(carousel.id, { slides: nextSlides });
          recordAutomationRun(
            rule.id,
            'Réussi',
            `Palette « ${preset.name} » appliquée sur ${carousel.slides.length} diapositives.`
          );
          showToast('Brand Kit synchronisé sur le carrousel actif.', 'success');
        }
      } else if (rule.actionType === 'carousel_package') {
        const carousel = db.carousels[0];
        if (!carousel) {
          recordAutomationRun(rule.id, 'Attention', 'Aucun carrousel disponible.');
        } else {
          await exportCarouselPdf(
            carousel.title,
            carousel.width,
            carousel.height,
            carousel.slides,
            carousel.showPageNumber
          );
          recordExport({
            itemTitle: carousel.title,
            kind: 'Carrousel',
            format: 'PDF',
            dimensions: `${carousel.width}×${carousel.height} · ${carousel.slides.length} slides`,
            quality: 92,
          });
          recordAutomationRun(
            rule.id,
            'Réussi',
            `Package PDF généré pour « ${carousel.title} ».`
          );
          showToast('Package PDF du carrousel exporté.', 'success');
        }
      } else {
        recordAutomationRun(
          rule.id,
          'Réussi',
          `${db.designs.length} design(s) inventorié(s) et prêt(s) pour export multi-formats (PNG, JPEG, SVG, PDF).`
        );
        showToast('Inventaire multi-formats journalisé.', 'success');
      }
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
          Centre d’automatisation
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Workflows locaux supervisés avec contrôle explicite des permissions et historique d’exécution.
        </p>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {db.automationRules.map((rule) => (
          <div
            key={rule.id}
            className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-[#4F0000] dark:text-[#e5b3b3]">
                  {rule.category} · {rule.triggerLabel}
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() => toggleAutomationRule(rule.id)}
                    className="accent-[#4F0000]"
                  />
                  <span>{rule.enabled ? 'Activée' : 'Désactivée'}</span>
                </label>
              </div>
              <h2 className="font-editorial text-2xl font-semibold">{rule.name}</h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {rule.description}
              </p>
            </div>

            <div className="pt-4 border-t border-[#E5E5E5] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{rule.requiresPermission}</span>
              </div>
              <button
                type="button"
                disabled={!rule.enabled || runningId === rule.id}
                onClick={() => executeRule(rule)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5" />
                {runningId === rule.id ? 'Exécution…' : 'Exécuter'}
              </button>
            </div>
            <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
              Dernière exécution : {formatDateTimeFr(rule.lastRunAt)} · {rule.runCount} fois
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-editorial text-2xl font-semibold border-b border-[#E5E5E5] dark:border-neutral-800 pb-2">
          Journal des exécutions
        </h2>
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
          {db.automationRuns.length === 0 ? (
            <div className="p-6 text-xs text-neutral-500">
              Aucune automatisation exécutée pour le moment.
            </div>
          ) : (
            db.automationRuns.map((run) => (
              <div
                key={run.id}
                className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{run.ruleName}</span>
                  <span className="mx-2 text-neutral-300">·</span>
                  <span className="text-neutral-600 dark:text-neutral-300">{run.summary}</span>
                </div>
                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {run.status} · {formatDateTimeFr(run.executedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
