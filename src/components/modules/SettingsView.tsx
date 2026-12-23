import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Lock, RefreshCw, Shield, Upload } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { generateSalt, hashSecret } from '../../lib/crypto';
import { formatDateTimeFr } from '../../lib/formats';
import { triggerDownload } from '../../lib/exportEngine';

interface HealthStatus {
  aiConfigured: boolean;
  defaultAiProvider?: string;
  providers?: {
    gemini: boolean;
    openai: boolean;
    anthropic: boolean;
    mistral: boolean;
    groq: boolean;
    openrouter: boolean;
  };
  unsplashConfigured: boolean;
  pexelsConfigured: boolean;
  pixabayConfigured: boolean;
  pinterestConfigured: boolean;
}

const ENV_TEMPLATE = `# Fournisseur IA par défaut (gemini | openai | anthropic | mistral | groq | openrouter)
AI_DEFAULT_PROVIDER=gemini

# Clés API IA (configurées uniquement côté serveur)
GEMINI_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
MISTRAL_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=

# Banques d'images optionnelles
UNSPLASH_ACCESS_KEY=
PEXELS_API_KEY=
PIXABAY_API_KEY=`;

export const SettingsView: React.FC = () => {
  const {
    db,
    connectivity,
    updateProfile,
    updateSettings,
    setLocked,
    createBackupRecord,
    restoreFromBackupJson,
    resetWorkspaceData,
    showToast,
  } = useStudioStore();

  const [fullName, setFullName] = useState(db.userProfile.fullName);
  const [roleTitle, setRoleTitle] = useState(db.userProfile.roleTitle);
  const [newPin, setNewPin] = useState('');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopiedEnv(true);
      showToast('Modèle .env copié dans le presse-papiers.', 'success');
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      showToast('Copiez le bloc .env manuellement.', 'info');
    }
  };

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ fullName: fullName.trim(), roleTitle: roleTitle.trim() });
    showToast('Profil mis à jour.', 'success');
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4) {
      showToast('Saisissez au moins 4 caractères ou chiffres.', 'error');
      return;
    }
    const salt = await generateSalt();
    const hash = await hashSecret(newPin, salt);
    updateProfile({
      authMethod: /^\d{4,6}$/.test(newPin) ? 'pin' : 'password',
      credentialHash: hash,
      credentialSalt: salt,
    });
    setNewPin('');
    showToast('Protection locale mise à jour (hachée PBKDF2).', 'success');
  };

  const handleBackupDownload = async () => {
    const { backup, payload } = await createBackupRecord();
    triggerDownload(
      new Blob([payload], { type: 'application/json;charset=utf-8' }),
      `digital-mind-sauvegarde-${backup.checksum}.json`
    );
    showToast(`Sauvegarde créée (${backup.sizeKb} Ko).`, 'success');
  };

  const handleRestoreUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = restoreFromBackupJson(String(reader.result), restoreMode);
      showToast(result.message, result.ok ? 'success' : 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-10">
      <div className="border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Paramètres</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Profil, sécurité locale, apparence, stockage hors ligne, sauvegardes et état des intégrations.
        </p>
      </div>

      {/* Profil & Sécurité */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4"
        >
          <h2 className="font-editorial text-2xl font-semibold">Profil personnel</h2>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Nom complet</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Rôle créatif</label>
            <input
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
          >
            Enregistrer le profil
          </button>
        </form>

        <form
          onSubmit={handleUpdatePin}
          className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold">Sécurité locale</h2>
            <Shield className="w-4 h-4 text-[#4F0000]" />
          </div>
          <p className="text-xs text-neutral-500 leading-relaxed">
            Protection actuelle :{' '}
            <strong>
              {db.userProfile.authMethod === 'pin'
                ? 'Code PIN'
                : db.userProfile.authMethod === 'password'
                  ? 'Mot de passe local'
                  : 'Aucune'}
            </strong>
            . Stockage haché via PBKDF2-SHA256.
          </p>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Nouveau code PIN (4–6 chiffres) ou mot de passe
            </label>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#171717] dark:bg-white text-white dark:text-[#171717] cursor-pointer"
            >
              Mettre à jour
            </button>
            {db.userProfile.credentialHash && (
              <button
                type="button"
                onClick={() => setLocked(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#4F0000] text-[#4F0000] dark:text-[#f0baba] cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> Verrouiller maintenant
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Apparence, Langue & Hors ligne */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div>
          <label className="block text-xs text-neutral-500 mb-1.5">Thème</label>
          <select
            value={db.settings.theme}
            onChange={(e) => updateSettings({ theme: e.target.value as 'light' | 'dark' })}
            className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          >
            <option value="light">Clair (Galerie)</option>
            <option value="dark">Sombre (Atelier)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-neutral-500 mb-1.5">Format d’export par défaut</label>
          <select
            value={db.settings.defaultExportFormat}
            onChange={(e) =>
              updateSettings({
                defaultExportFormat: e.target.value as 'PNG' | 'JPEG' | 'SVG' | 'PDF',
              })
            }
            className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
          >
            <option value="PNG">PNG</option>
            <option value="JPEG">JPEG</option>
            <option value="SVG">SVG</option>
            <option value="PDF">PDF</option>
          </select>
        </div>
        <div>
          <div className="text-xs text-neutral-500 mb-1.5">Connectivité & Version</div>
          <div className="text-sm font-medium py-2">
            {connectivity === 'online' ? 'En ligne' : 'Hors ligne'} · Version {db.settings.appVersion}
          </div>
        </div>
      </section>

      {/* Sauvegardes portables */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">Sauvegarde & Restauration</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Export portable JSON avec empreinte SHA-256 et mode fusion pour éviter les conflits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={restoreMode}
              onChange={(e) => setRestoreMode(e.target.value as 'merge' | 'replace')}
              className="px-2.5 py-2 text-xs border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            >
              <option value="merge">Restaurer en fusionnant</option>
              <option value="replace">Remplacer l’espace entier</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Importer JSON
              <input type="file" accept=".json,application/json" onChange={handleRestoreUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleBackupDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Sauvegarder
            </button>
          </div>
        </div>

        {db.backups.length > 0 && (
          <div className="border-t border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800 text-xs">
            {db.backups.slice(0, 5).map((b) => (
              <div key={b.id} className="py-2.5 flex flex-wrap justify-between gap-2 tabular-nums">
                <span className="font-medium">{b.label}</span>
                <span className="font-mono text-neutral-500">
                  {b.sizeKb} Ko · SHA-256 {b.checksum} · {formatDateTimeFr(b.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Clés API & Fournisseurs IA serveur (lecture seule) */}
      <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">
              Clés API & Fournisseurs IA (serveur .env)
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              Par sécurité, aucune clé API n’est saisie ni stockée dans le navigateur. Configurez vos
              fournisseurs IA (Gemini, OpenAI, Claude, Mistral, Groq, OpenRouter) uniquement dans le
              fichier serveur <code className="font-mono">.env</code> ou vos Secrets.
            </p>
          </div>
          {health?.defaultAiProvider && (
            <div className="text-[11px] font-mono px-2.5 py-1 border border-[#E5E5E5] dark:border-neutral-700 bg-[#F9F9F9] dark:bg-neutral-900">
              Défaut : <strong>{health.defaultAiProvider}</strong>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {[
            { name: 'Google Gemini', env: 'GEMINI_API_KEY', active: Boolean(health?.providers?.gemini || health?.aiConfigured) },
            { name: 'OpenAI', env: 'OPENAI_API_KEY', active: Boolean(health?.providers?.openai) },
            { name: 'Anthropic (Claude)', env: 'ANTHROPIC_API_KEY', active: Boolean(health?.providers?.anthropic) },
            { name: 'Mistral AI', env: 'MISTRAL_API_KEY', active: Boolean(health?.providers?.mistral) },
            { name: 'Groq', env: 'GROQ_API_KEY', active: Boolean(health?.providers?.groq) },
            { name: 'OpenRouter', env: 'OPENROUTER_API_KEY', active: Boolean(health?.providers?.openrouter) },
            { name: 'Wikimedia Commons', env: 'Sans clé', active: true, alwaysOpen: true },
            { name: 'Unsplash', env: 'UNSPLASH_ACCESS_KEY', active: Boolean(health?.unsplashConfigured) },
            { name: 'Pexels', env: 'PEXELS_API_KEY', active: Boolean(health?.pexelsConfigured) },
            { name: 'Pixabay', env: 'PIXABAY_API_KEY', active: Boolean(health?.pixabayConfigured) },
            { name: 'Pinterest', env: 'Liens manuels uniquement', active: Boolean(health?.pinterestConfigured) },
          ].map((item) => (
            <div
              key={item.name}
              className="p-3 border border-[#E5E5E5] dark:border-neutral-800 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-semibold truncate">{item.name}</div>
                <div className="text-[10px] font-mono text-neutral-500 mt-0.5 truncate">
                  {item.env}
                </div>
              </div>
              <span
                className={`text-[10px] shrink-0 font-medium ${
                  item.active
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-neutral-400'
                }`}
              >
                {item.alwaysOpen
                  ? 'Actif'
                  : item.active
                    ? 'Configuré'
                    : 'Non configuré'}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-neutral-500">
              Copiez <code className="font-mono">.env.example</code> en{' '}
              <code className="font-mono">.env</code> à la racine du projet et ajoutez vos clés pour
              lancer l’application en local (
              <code className="font-mono">npm run build && npm start</code>).
            </p>
            <button
              type="button"
              onClick={handleCopyEnv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4D4D4] dark:border-neutral-700 hover:border-[var(--color-dm-burgundy)] cursor-pointer shrink-0"
            >
              {copiedEnv ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedEnv ? 'Copié' : 'Copier le modèle .env'}
            </button>
          </div>
          <pre className="p-3 text-[11px] font-mono bg-[#F5F5F5] dark:bg-[#0D0D0D] border border-[#E5E5E5] dark:border-neutral-800 overflow-x-auto leading-relaxed text-neutral-700 dark:text-neutral-300">
            {ENV_TEMPLATE}
          </pre>
        </div>
      </section>

      {/* Historique d'exports & Réinitialisation */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-3">
          <h2 className="font-editorial text-2xl font-semibold">Historique des exports</h2>
          <div className="divide-y divide-[#E5E5E5] dark:divide-neutral-800 text-xs max-h-64 overflow-y-auto">
            {db.exportHistory.map((exp) => (
              <div key={exp.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-medium">{exp.itemTitle}</span>
                  <span className="text-neutral-400 mx-1.5">·</span>
                  <span className="text-neutral-500">{exp.kind}</span>
                </div>
                <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                  {exp.format} · {exp.dimensions} · {formatDateTimeFr(exp.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">Réinitialisation</h2>
            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
              Efface l’état local et relance l’assistant de premier démarrage. Pensez à exporter
              une sauvegarde JSON au préalable.
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#4F0000] text-[#4F0000] dark:text-[#f0baba] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Réinitialiser le studio
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  resetWorkspaceData();
                  setConfirmReset(false);
                }}
                className="flex-1 py-2 text-xs bg-[#4F0000] text-white cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
