import React, { useState } from 'react';
import { Copy, Sparkles, WifiOff } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';

const TASKS = [
  { id: 'ideas', label: 'Idées de contenu' },
  { id: 'titles', label: 'Titres éditoriaux' },
  { id: 'carousel', label: 'Plan de carrousel' },
  { id: 'caption', label: 'Améliorer une légende' },
  { id: 'design', label: 'Direction artistique' },
  { id: 'organize', label: 'Plan de production' },
];

export const AiAssistantView: React.FC = () => {
  const { db, connectivity, showToast } = useStudioStore();
  const [task, setTask] = useState('carousel');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (connectivity === 'offline') {
      setError("L'assistant IA est optionnel et nécessite Internet. Le reste du studio fonctionne hors ligne.");
      return;
    }

    setLoading(true);
    setError('');
    setResult('');

    try {
      const resp = await fetch('/api/ai/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task,
          prompt,
          brandContext: `${db.brandKit.brandName} — ${db.brandKit.tagline}. Ton : ${db.brandKit.voiceTone}.`,
        }),
      });
      const data = (await resp.json()) as { result?: string; error?: string };
      if (!resp.ok) {
        setError(data.error || 'Le service IA a renvoyé une erreur.');
        return;
      }
      setResult(data.result || '');
    } catch {
      setError('Impossible de joindre le serveur IA pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <p className="text-xs font-mono text-[#4F0000] dark:text-[#e5b3b3]">
          Module optionnel · Non obligatoire
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-semibold mt-1">
          Assistant créatif IA
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Aide ponctuelle pour structurer un carrousel, affiner une légende ou préparer un plan de
          production. Le studio reste 100 % utilisable sans IA.
        </p>
      </div>

      {connectivity === 'offline' && (
        <div className="bg-[#F6EFEF] dark:bg-[#2a1515] border border-[#4F0000]/30 p-4 text-xs text-[#4F0000] dark:text-[#f0baba] flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          Mode hors ligne détecté : cette fonctionnalité requiert une connexion Internet active.
        </div>
      )}

      <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-5">
        <div className="flex flex-wrap gap-1.5">
          {TASKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTask(t.id)}
              className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                task === t.id
                  ? 'bg-[#4F0000] text-white border-[#4F0000]'
                  : 'border-[#E5E5E5] dark:border-neutral-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
              Votre brief créatif
            </label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ex. Prépare un carrousel pédagogique de 6 slides expliquant l’importance du contraste typographique pour les marques indépendantes…"
              className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900 focus:border-[#4F0000] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[11px] text-neutral-500">
              Les clés API sont gérées exclusivement côté serveur.
            </span>
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loading ? 'Rédaction…' : 'Générer une proposition'}
            </button>
          </div>
        </form>

        {error && (
          <p className="text-xs text-[#4F0000] dark:text-red-400 font-medium">{error}</p>
        )}
      </div>

      {result && (
        <div className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E5E5] dark:border-neutral-800 pb-3">
            <span className="text-xs font-semibold">Proposition générée</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(result);
                showToast('Texte copié dans le presse-papiers.', 'success');
              }}
              className="inline-flex items-center gap-1 text-xs text-[#4F0000] dark:text-[#e5b3b3] hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copier
            </button>
          </div>
          <div className="text-sm leading-relaxed whitespace-pre-wrap text-[#171717] dark:text-neutral-200 max-w-prose">
            {result}
          </div>
        </div>
      )}
    </div>
  );
};
