import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, Upload } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateSalt, hashSecret } from '../lib/crypto';
import { MEDIA_ASSETS } from '../lib/seedData';
import { AuthMethod, BrandAsset, DesignFormatId } from '../types/studio';
import { createId, DESIGN_FORMATS } from '../lib/formats';
import { SafeImage } from './ui/Primitives';

const STEPS = [
  { id: 0, label: 'Bienvenue' },
  { id: 1, label: 'Profil' },
  { id: 2, label: 'Sécurité' },
  { id: 3, label: 'Brand Kit' },
  { id: 4, label: 'Espace' },
  { id: 5, label: 'Accès' },
];

export const OnboardingWizard: React.FC = () => {
  const {
    db,
    updateProfile,
    updateWorkspace,
    updateBrandKit,
    completeOnboarding,
    showToast,
  } = useStudioStore();

  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(db.userProfile.fullName);
  const [roleTitle, setRoleTitle] = useState(db.userProfile.roleTitle);
  const [email, setEmail] = useState(db.userProfile.email);

  const [authMethod, setAuthMethod] = useState<AuthMethod>('pin');
  const [secretValue, setSecretValue] = useState('');
  const [secretConfirm, setSecretConfirm] = useState('');
  const [securityError, setSecurityError] = useState('');

  const [brandName, setBrandName] = useState(db.brandKit.brandName);
  const [brandTagline, setBrandTagline] = useState(db.brandKit.tagline);
  const [primaryHex, setPrimaryHex] = useState(db.brandKit.colors[0]?.hex || '#4F0000');
  const [importedAssets, setImportedAssets] = useState<BrandAsset[]>(db.brandKit.assets);

  const [wsName, setWsName] = useState(db.workspace.name);
  const [defaultFormat, setDefaultFormat] = useState<DesignFormatId>(db.workspace.defaultFormat);
  const [autosaveEnabled, setAutosaveEnabled] = useState(db.workspace.autosaveEnabled);
  const [saving, setSaving] = useState(false);

  const handleBrandFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: BrandAsset['kind']
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Fichier limité à 4 Mo dans la version navigateur.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const newAsset: BrandAsset = {
        id: createId('ba'),
        name: file.name,
        kind,
        url: result,
        mimeType: file.type || 'application/octet-stream',
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} Ko`,
        createdAt: new Date().toISOString(),
      };
      setImportedAssets((prev) => [newAsset, ...prev]);
      showToast(`${file.name} ajouté au Brand Kit.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleNext = async () => {
    if (step === 2 && authMethod !== 'none') {
      if (authMethod === 'pin' && !/^\d{4,6}$/.test(secretValue)) {
        setSecurityError('Le code PIN doit contenir entre 4 et 6 chiffres.');
        return;
      }
      if (authMethod === 'password' && secretValue.length < 6) {
        setSecurityError('Le mot de passe local doit contenir au moins 6 caractères.');
        return;
      }
      if (secretValue !== secretConfirm) {
        setSecurityError('La confirmation ne correspond pas.');
        return;
      }
      setSecurityError('');
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      let credentialHash: string | null = null;
      let credentialSalt: string | null = null;

      if (authMethod !== 'none' && secretValue) {
        credentialSalt = await generateSalt();
        credentialHash = await hashSecret(secretValue, credentialSalt);
      }

      updateProfile({
        fullName: fullName.trim() || 'Créateur Digital Mind',
        roleTitle: roleTitle.trim() || 'Directeur de création',
        email: email.trim() || 'studio@digitalmind.local',
        authMethod,
        credentialHash,
        credentialSalt,
      });

      const updatedColors = db.brandKit.colors.map((c, idx) =>
        idx === 0 ? { ...c, hex: primaryHex } : c
      );

      updateBrandKit({
        brandName: brandName.trim() || 'Digital Mind',
        tagline: brandTagline.trim(),
        colors: updatedColors,
        assets: importedAssets,
      });

      updateWorkspace({
        name: wsName.trim() || 'Digital Mind Creative Studio',
        defaultFormat,
        autosaveEnabled,
      });

      completeOnboarding();
      showToast('Espace personnel initialisé et enregistré localement.', 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex flex-col">
      {/* Barre supérieure épurée */}
      <header className="flex items-center justify-between gap-6 px-6 md:px-10 py-5 border-b border-[#E5E5E5]">
        <span className="font-editorial text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0">
          Digital Mind Creative Studio
        </span>
        <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-500 whitespace-nowrap shrink-0">
          <span>Configuration locale</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Étape {step + 1} sur {STEPS.length}
          </span>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Colonne éditoriale gauche */}
        <div className="lg:col-span-5 relative bg-[#F5F5F5] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] flex flex-col justify-between overflow-hidden">
          <div className="p-8 md:p-12 z-10 relative">
            <p className="text-xs font-mono text-[#4F0000] tracking-wider mb-3">
              Système créatif personnel
            </p>
            <h1 className="font-editorial text-4xl md:text-5xl font-semibold leading-[1.08] text-[#171717] max-w-md">
              Un atelier conçu pour votre exigence éditoriale.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-neutral-600 max-w-sm">
              Aucun abonnement, aucune inscription cloud obligatoire. Vos designs, carrousels,
              projets et éléments de marque restent sous votre contrôle local.
            </p>
          </div>
          <div className="relative h-64 lg:h-80 w-full mt-auto">
            <SafeImage
              src={MEDIA_ASSETS.heroDesk}
              alt="Bureau du studio Digital Mind Creative Studio"
              className="w-full h-full object-cover"
              fallbackTitle="Atelier éditorial"
            />
          </div>
        </div>

        {/* Colonne formulaire droite */}
        <div className="lg:col-span-7 flex flex-col justify-between p-6 md:p-12 lg:p-16 max-w-3xl w-full mx-auto">
          <div>
            {/* Progression épurée */}
            <nav aria-label="Étapes de configuration" className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-8 border-b border-[#E5E5E5]">
              {STEPS.map((s) => {
                const active = s.id === step;
                const done = s.id < step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => s.id <= step && setStep(s.id)}
                    className={`flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-[#4F0000] font-semibold'
                        : done
                          ? 'text-[#171717] cursor-pointer'
                          : 'text-neutral-400 cursor-default'
                    }`}
                  >
                    <span className="font-mono tabular-nums">
                      {done ? '✓' : `0${s.id + 1}.`}
                    </span>
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Contenu de l'étape */}
            <div className="py-8">
              {step === 0 && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl md:text-4xl font-semibold text-[#171717]">
                    Bienvenue dans votre studio personnel
                  </h2>
                  <p className="text-[15px] leading-relaxed text-neutral-600 max-w-xl">
                    En quelques instants, vous allez configurer votre profil local, choisir votre
                    protection d’accès et importer les bases de votre identité visuelle. Tout est
                    modifiable ultérieurement dans les Paramètres.
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#E5E5E5]">
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Mode de stockage</dt>
                      <dd className="mt-1 text-sm font-medium text-[#171717]">
                        Local-first, utilisable hors ligne
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Multiplateforme</dt>
                      <dd className="mt-1 text-sm font-medium text-[#171717]">
                        Web, bureau et mobile adaptatif
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Confidentialité</dt>
                      <dd className="mt-1 text-sm font-medium text-[#171717]">
                        Aucun compte distant requis
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Assistant IA</dt>
                      <dd className="mt-1 text-sm font-medium text-[#171717]">
                        Optionnel et désactivable
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <h2 className="font-editorial text-3xl font-semibold">Profil personnel</h2>
                  <p className="text-sm text-neutral-600">
                    Ces informations personnalisent votre tableau de bord et vos métadonnées locales.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Nom complet
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Rôle créatif
                      </label>
                      <input
                        type="text"
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Adresse locale de référence (optionnel)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <h2 className="font-editorial text-3xl font-semibold">Compte local & verrouillage</h2>
                  <p className="text-sm text-neutral-600">
                    Protégez l’ouverture de votre espace sur cet appareil. Le secret est haché localement
                    via PBKDF2-SHA256 et n’est jamais conservé en clair.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    {[
                      { id: 'pin', label: 'Code PIN', desc: '4 à 6 chiffres' },
                      { id: 'password', label: 'Mot de passe', desc: '6 caractères min.' },
                      { id: 'none', label: 'Sans verrou', desc: 'Accès direct' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAuthMethod(opt.id as AuthMethod);
                          setSecretValue('');
                          setSecretConfirm('');
                          setSecurityError('');
                        }}
                        className={`p-4 text-left border transition-colors cursor-pointer ${
                          authMethod === opt.id
                            ? 'border-[#4F0000] bg-[#F6EFEF]'
                            : 'border-[#E5E5E5] hover:border-neutral-400'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#171717]">{opt.label}</div>
                        <div className="text-xs text-neutral-500 mt-1">{opt.desc}</div>
                      </button>
                    ))}
                  </div>

                  {authMethod !== 'none' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                          {authMethod === 'pin' ? 'Définir votre code PIN' : 'Définir votre mot de passe'}
                        </label>
                        <input
                          type="password"
                          inputMode={authMethod === 'pin' ? 'numeric' : 'text'}
                          maxLength={authMethod === 'pin' ? 6 : 64}
                          value={secretValue}
                          onChange={(e) => setSecretValue(e.target.value)}
                          placeholder={authMethod === 'pin' ? 'Ex. 2027' : '••••••••'}
                          className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                          Confirmer
                        </label>
                        <input
                          type="password"
                          inputMode={authMethod === 'pin' ? 'numeric' : 'text'}
                          maxLength={authMethod === 'pin' ? 6 : 64}
                          value={secretConfirm}
                          onChange={(e) => setSecretConfirm(e.target.value)}
                          placeholder="Répéter la saisie"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {securityError ? (
                    <p className="text-xs font-medium text-[#4F0000]" role="alert">
                      {securityError}
                    </p>
                  ) : null}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <h2 className="font-editorial text-3xl font-semibold">Import du Brand Kit</h2>
                  <p className="text-sm text-neutral-600">
                    Définissez le nom de marque, la couleur principale et importez vos logos, charte PDF
                    ou visuels. Vous pourrez compléter la bibliothèque plus tard.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Nom de la marque
                      </label>
                      <input
                        type="text"
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Couleur signature
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryHex}
                          onChange={(e) => setPrimaryHex(e.target.value)}
                          className="w-11 h-10 border border-[#D4D4D4] p-0.5 cursor-pointer bg-white"
                        />
                        <input
                          type="text"
                          value={primaryHex}
                          onChange={(e) => setPrimaryHex(e.target.value)}
                          className="flex-1 px-3 py-2.5 text-sm font-mono border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Signature / Accroche
                      </label>
                      <input
                        type="text"
                        value={brandTagline}
                        onChange={(e) => setBrandTagline(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    {[
                      { kind: 'logo_primary' as const, label: 'Logo principal', accept: 'image/*' },
                      { kind: 'logo_secondary' as const, label: 'Variation logo', accept: 'image/*' },
                      { kind: 'guideline_pdf' as const, label: 'Charte PDF', accept: 'application/pdf' },
                    ].map((item) => (
                      <label
                        key={item.kind}
                        className="flex flex-col items-center justify-center gap-1.5 p-4 border border-dashed border-neutral-300 hover:border-[#4F0000] text-center cursor-pointer transition-colors"
                      >
                        <Upload className="w-4 h-4 text-neutral-500" strokeWidth={1.6} />
                        <span className="text-xs font-medium text-[#171717]">{item.label}</span>
                        <input
                          type="file"
                          accept={item.accept}
                          onChange={(e) => handleBrandFileUpload(e, item.kind)}
                          className="hidden"
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-neutral-500">
                    {importedAssets.length} élément(s) prêts dans le Brand Kit.
                  </p>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <h2 className="font-editorial text-3xl font-semibold">Configuration de l’espace</h2>
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Nom de l’espace de travail
                      </label>
                      <input
                        type="text"
                        value={wsName}
                        onChange={(e) => setWsName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] focus:border-[#4F0000] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                        Format par défaut du Design Studio
                      </label>
                      <select
                        value={defaultFormat}
                        onChange={(e) => setDefaultFormat(e.target.value as DesignFormatId)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] bg-white focus:border-[#4F0000] focus:outline-none"
                      >
                        {DESIGN_FORMATS.filter((f) => f.id !== 'custom').map((fmt) => (
                          <option key={fmt.id} value={fmt.id}>
                            {fmt.label} — {fmt.width} × {fmt.height} px ({fmt.ratioLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-start gap-3 pt-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autosaveEnabled}
                        onChange={(e) => setAutosaveEnabled(e.target.checked)}
                        className="mt-0.5 accent-[#4F0000] w-4 h-4"
                      />
                      <div>
                        <div className="text-sm font-medium text-[#171717]">
                          Activer la sauvegarde automatique locale
                        </div>
                        <div className="text-xs text-neutral-500">
                          Toutes vos modifications sont conservées instantanément même sans Internet.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="space-y-5">
                  <h2 className="font-editorial text-3xl font-semibold">
                    Votre studio est prêt
                  </h2>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Vous pouvez maintenant accéder au tableau de bord et commencer à créer vos
                    designs, carrousels, campagnes et automatisations locales.
                  </p>
                  <div className="border-t border-b border-[#E5E5E5] py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-xs text-neutral-500 block">Titulaire</span>
                      <span className="font-medium">{fullName || 'Créateur Digital Mind'}</span>
                    </div>
                    <div>
                      <span className="text-xs text-neutral-500 block">Sécurité locale</span>
                      <span className="font-medium">
                        {authMethod === 'pin'
                          ? 'Code PIN activé'
                          : authMethod === 'password'
                            ? 'Mot de passe local activé'
                            : 'Accès direct sans verrou'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-neutral-500 block">Marque</span>
                      <span className="font-medium flex items-center gap-2">
                        <span
                          className="inline-block w-3 h-3 border border-black/15"
                          style={{ backgroundColor: primaryHex }}
                        />
                        {brandName || 'Digital Mind'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-neutral-500 block">Sauvegarde auto</span>
                      <span className="font-medium">{autosaveEnabled ? 'Activée' : 'Désactivée'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Actions de bas de page */}
          <div className="flex items-center justify-between gap-4 pt-6 border-t border-[#E5E5E5]">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-neutral-700 disabled:opacity-30 hover:text-[#171717] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Précédent
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Continuer
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Initialisation…' : 'Accéder au tableau de bord'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export const LockScreen: React.FC = () => {
  const { db, setLocked, showToast } = useStudioStore();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db.userProfile.credentialHash || !db.userProfile.credentialSalt) {
      setLocked(false);
      return;
    }
    setChecking(true);
    setError('');
    try {
      const { verifySecret } = await import('../lib/crypto');
      const ok = await verifySecret(
        input,
        db.userProfile.credentialHash,
        db.userProfile.credentialSalt
      );
      if (ok) {
        setLocked(false);
        showToast('Session locale déverrouillée.', 'success');
      } else {
        setError(
          db.userProfile.authMethod === 'pin'
            ? 'Code PIN incorrect.'
            : 'Mot de passe incorrect.'
        );
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] dark:bg-[#111111] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-neutral-800 p-8 md:p-10">
        <div className="flex items-center gap-2 text-xs font-mono text-[#4F0000] dark:text-[#e0a8a8] mb-3">
          <Lock className="w-3.5 h-3.5" />
          <span>Espace personnel verrouillé</span>
        </div>
        <h1 className="font-editorial text-3xl font-semibold text-[#171717] dark:text-white">
          Digital Mind Creative Studio
        </h1>
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
          Bonjour {db.userProfile.fullName}. Saisissez votre{' '}
          {db.userProfile.authMethod === 'pin' ? 'code PIN' : 'mot de passe local'} pour reprendre.
        </p>

        <form onSubmit={handleUnlock} className="mt-6 space-y-4">
          <input
            type="password"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={db.userProfile.authMethod === 'pin' ? 'Code PIN' : 'Mot de passe'}
            className="w-full px-4 py-3 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-[#141414] text-[#171717] dark:text-white focus:border-[#4F0000] focus:outline-none"
          />
          {error ? <p className="text-xs font-medium text-[#4F0000] dark:text-red-400">{error}</p> : null}
          <button
            type="submit"
            disabled={checking || !input}
            className="w-full py-3 text-sm font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            {checking ? 'Vérification…' : 'Déverrouiller'}
          </button>
        </form>
      </div>
    </div>
  );
};
