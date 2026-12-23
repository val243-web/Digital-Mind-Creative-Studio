import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client (server-side only, never exposed to browser)
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

// Simple in-memory rate limit per IP for API routes
const requestBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = requestBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    requestBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

const AI_TASK_PROMPTS: Record<string, string> = {
  ideas:
    "Propose 5 idées concrètes de publications éditoriales et créatives pour les réseaux sociaux, avec angle, format recommandé et appel à l'action.",
  titles:
    "Propose 8 titres percutants, élégants et minimalistes (sans jargon publicitaire agressif) adaptés au sujet fourni.",
  carousel:
    "Structure un carrousel éditorial de 6 diapositives (Couverture, Problème, Principe, Méthode, Exemple, Conclusion/CTA) avec un titre court et 2 phrases concises par diapositive.",
  caption:
    "Réécris et améliore cette légende pour un ton éditorial professionnel, clair et engageant, puis propose 8 hashtags pertinents en français.",
  design:
    "Propose une direction artistique structurée (hiérarchie typographique, usage du blanc, noir #171717 et bordeaux #4F0000, rythme de mise en page, éléments graphiques) pour ce projet.",
  organize:
    "Transforme ce brief en plan de production éditorial structuré avec étapes, livrables et ordre de priorité.",
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Basic health endpoint (read-only booleans, never exposes secrets)
  app.get('/api/health', (_req, res) => {
    const isRealKey = (val?: string) =>
      Boolean(val && val.trim().length > 8 && !val.startsWith('MY_'));
    res.json({
      status: 'ok',
      defaultAiProvider: process.env.AI_DEFAULT_PROVIDER || 'gemini',
      aiConfigured: Boolean(getAiClient()),
      providers: {
        gemini: Boolean(getAiClient()),
        openai: isRealKey(process.env.OPENAI_API_KEY),
        anthropic: isRealKey(process.env.ANTHROPIC_API_KEY),
        mistral: isRealKey(process.env.MISTRAL_API_KEY),
        groq: isRealKey(process.env.GROQ_API_KEY),
        openrouter: isRealKey(process.env.OPENROUTER_API_KEY),
      },
      unsplashConfigured: isRealKey(process.env.UNSPLASH_ACCESS_KEY),
      pexelsConfigured: isRealKey(process.env.PEXELS_API_KEY),
      pixabayConfigured: isRealKey(process.env.PIXABAY_API_KEY),
      pinterestConfigured: isRealKey(process.env.PINTEREST_ACCESS_TOKEN),
    });
  });

  // Optional server-side Gemini Assistant endpoint
  app.post('/api/ai/suggest', async (req, res) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Trop de requêtes envoyées. Patientez une minute avant de réessayer.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Le fournisseur IA n'est pas configuré sur cet environnement. L'application reste pleinement utilisable hors ligne sans IA.",
      });
      return;
    }

    const { task, prompt, brandContext } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 4000) {
      res.status(400).json({
        error: 'Veuillez saisir un brief valide (1 à 4000 caractères).',
      });
      return;
    }

    const safeTask = typeof task === 'string' && AI_TASK_PROMPTS[task] ? task : 'ideas';
    const safeBrand = typeof brandContext === 'string' ? brandContext.slice(0, 800) : '';

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          "Tu es le directeur créatif et éditorial de Digital Mind Creative Studio. Réponds exclusivement en français, avec un ton clair, précis, structuré et professionnel. N'invente pas de statistiques ni de promesses irréalistes.",
        input: `${AI_TASK_PROMPTS[safeTask]}\n\nContexte de marque : ${safeBrand || 'Identité éditoriale minimaliste (Blanc #FFFFFF, Bordeaux #4F0000, Noir #171717, Gris clair #F5F5F5).'}\n\nDemande utilisateur :\n${prompt.trim()}`,
        generation_config: {
          thinking_level: 'low',
        },
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({
          error: "Le modèle n'a renvoyé aucun texte exploitable. Reformulez votre demande.",
        });
        return;
      }

      res.json({ result: text, task: safeTask, model: 'gemini-helium' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      console.error('Erreur Gemini API:', message);
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            "Quota IA temporairement atteint. Vous pouvez continuer à travailler normalement sans l'assistant optionnel.",
        });
        return;
      }
      res.status(502).json({
        error:
          "Impossible de joindre le service IA pour le moment. Vérifiez votre connexion ou les paramètres Secrets.",
      });
    }
  });

  // Multimodal Vision Reconstruction endpoint (extracts real editable layout & text from images)
  app.post('/api/ai/reconstruct', express.json({ limit: '8mb' }), async (req, res) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Trop de requêtes envoyées. Patientez une minute avant de réessayer.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "La reconstruction IA Vision n'est pas configurée. Utilisez l'analyse locale hors ligne ou l'import PSD/SVG/JSON.",
      });
      return;
    }

    const { imageDataUrl, width, height } = req.body ?? {};
    if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Image base64 invalide.' });
      return;
    }

    const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Format image non supporté pour la vision (PNG, JPEG ou WebP).' });
      return;
    }
    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const base64Data = match[2];
    const targetW = Math.max(400, Math.min(2400, Math.round(Number(width) || 1080)));
    const targetH = Math.max(400, Math.min(2400, Math.round(Number(height) || 1350)));

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          "Tu es un moteur expert de rétro-ingénierie de design graphique (comme Photoshop / Illustrator). Analyse l'image fournie et décompose-la en calques éditables fidèles (titres, sous-titres, paragraphes, blocs/rectangles, lignes, badges, images). Lis EXACTEMENT tout le texte visible dans l'image. Donne les coordonnées normalisées en pourcentage (0 à 100).",
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: `Décompose ce visuel (dimensions cibles ${targetW}x${targetH} px). Extrais le backgroundColor hex, 4 à 6 dominantColors hex, et jusqu'à 12 elements classés du fond vers le premier plan avec leurs coordonnées en pourcentage (xPct, yPct, wPct, hPct entre 0 et 100), type ('text_heading', 'text_body', 'shape', 'line', 'image', 'logo'), label court, estimatedColor hex, recognizedText EXACT si texte, et confidence (0.5 à 0.99).`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              backgroundColor: { type: 'string' },
              dominantColors: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
              elements: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: {
                      type: 'string',
                      enum: ['text_heading', 'text_body', 'shape', 'line', 'image', 'logo'],
                    },
                    label: { type: 'string' },
                    xPct: { type: 'number' },
                    yPct: { type: 'number' },
                    wPct: { type: 'number' },
                    hPct: { type: 'number' },
                    estimatedColor: { type: 'string' },
                    recognizedText: { type: 'string' },
                    confidence: { type: 'number' },
                  },
                  required: ['type', 'label', 'xPct', 'yPct', 'wPct', 'hPct', 'estimatedColor'],
                },
              },
            },
            required: ['backgroundColor', 'dominantColors', 'elements'],
          },
        },
        generation_config: { thinking_level: 'low' },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Aucune donnée retournée par la vision IA.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        backgroundColor?: string;
        dominantColors?: string[];
        summary?: string;
        elements?: Array<{
          type: string;
          label: string;
          xPct: number;
          yPct: number;
          wPct: number;
          hPct: number;
          estimatedColor: string;
          recognizedText?: string;
          confidence?: number;
        }>;
      };

      res.json({
        backgroundColor: parsed.backgroundColor || '#FFFFFF',
        dominantColors: Array.isArray(parsed.dominantColors) ? parsed.dominantColors.slice(0, 6) : ['#FFFFFF', '#4F0000', '#171717'],
        summary: parsed.summary || 'Structure, textes et palette extraits via Vision IA.',
        elements: (parsed.elements || []).slice(0, 16).map((el, i) => ({
          id: `ai-det-${i}-${Date.now()}`,
          type: el.type,
          label: el.label || `Élément ${i + 1}`,
          x: Math.round((Math.max(0, Math.min(96, el.xPct)) / 100) * targetW),
          y: Math.round((Math.max(0, Math.min(96, el.yPct)) / 100) * targetH),
          width: Math.max(40, Math.round((Math.max(4, Math.min(100, el.wPct)) / 100) * targetW)),
          height: Math.max(8, Math.round((Math.max(1, Math.min(100, el.hPct)) / 100) * targetH)),
          estimatedColor: el.estimatedColor || '#171717',
          recognizedText: el.recognizedText || undefined,
          confidence: typeof el.confidence === 'number' ? Math.max(0.4, Math.min(0.99, el.confidence)) : 0.86,
          editable: true,
        })),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      console.error('Erreur Vision Reconstruction:', message);
      res.status(502).json({
        error: "Échec de l'analyse IA Vision. Essayez l'analyse locale hors ligne.",
      });
    }
  });

  // Authorized external visual research (Wikimedia Commons public API + optional keyed providers)
  app.get('/api/inspirations/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const source = typeof req.query.source === 'string' ? req.query.source : 'wikimedia';

    if (!query) {
      res.status(400).json({ error: 'Saisissez un mot-clé de recherche.' });
      return;
    }

    if (source === 'pinterest') {
      res.status(501).json({
        error:
          "Le téléchargement automatique d'images Pinterest est désactivé afin de respecter les droits d'auteur et les conditions d'utilisation. Enregistrez vos références manuellement avec leur lien source.",
      });
      return;
    }

    if (source === 'unsplash' && !process.env.UNSPLASH_ACCESS_KEY) {
      res.status(503).json({
        error:
          "L'intégration Unsplash nécessite la variable serveur UNSPLASH_ACCESS_KEY. Utilisez Wikimedia Commons (sans clé) en attendant.",
      });
      return;
    }

    if (source === 'pexels' && !process.env.PEXELS_API_KEY) {
      res.status(503).json({
        error:
          "L'intégration Pexels nécessite la variable serveur PEXELS_API_KEY. Utilisez Wikimedia Commons (sans clé) en attendant.",
      });
      return;
    }

    if (source === 'pixabay' && !process.env.PIXABAY_API_KEY) {
      res.status(503).json({
        error:
          "L'intégration Pixabay nécessite la variable serveur PIXABAY_API_KEY. Utilisez Wikimedia Commons (sans clé) en attendant.",
      });
      return;
    }

    try {
      if (source === 'wikimedia') {
        const apiUrl = new URL('https://commons.wikimedia.org/w/api.php');
        apiUrl.searchParams.set('action', 'query');
        apiUrl.searchParams.set('format', 'json');
        apiUrl.searchParams.set('generator', 'search');
        apiUrl.searchParams.set('gsrnamespace', '6');
        apiUrl.searchParams.set('gsrlimit', '12');
        apiUrl.searchParams.set('gsrsearch', `${query} filetype:bitmap`);
        apiUrl.searchParams.set('prop', 'imageinfo');
        apiUrl.searchParams.set('iiprop', 'url|extmetadata|mime|size');
        apiUrl.searchParams.set('iiurlwidth', '640');

        const upstream = await fetch(apiUrl.toString(), {
          headers: {
            'User-Agent': 'DigitalMindCreativeStudio/1.0 (https://github.com)',
          },
        });

        if (!upstream.ok) {
          throw new Error(`HTTP ${upstream.status}`);
        }

        const data = (await upstream.json()) as {
          query?: {
            pages?: Record<
              string,
              {
                pageid: number;
                title: string;
                imageinfo?: Array<{
                  thumburl?: string;
                  url?: string;
                  descriptionurl?: string;
                  mime?: string;
                  width?: number;
                  height?: number;
                  extmetadata?: {
                    Artist?: { value?: string };
                    LicenseShortName?: { value?: string };
                  };
                }>;
              }
            >;
          };
        };

        const pages = Object.values(data.query?.pages ?? {});
        const stripHtml = (input?: string) =>
          (input ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

        const results = pages
          .map((page) => {
            const info = page.imageinfo?.[0];
            if (!info || !info.thumburl) return null;
            if (!info.mime?.startsWith('image/')) return null;
            const title = page.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '');
            return {
              id: `wm-${page.pageid}`,
              title: title.slice(0, 80),
              source: 'Wikimedia Commons',
              imageUrl: info.thumburl,
              sourceUrl: info.descriptionurl || info.url || '',
              author: stripHtml(info.extmetadata?.Artist?.value) || 'Auteur Wikimedia',
              license: stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Vérifier licence',
              width: info.width || 0,
              height: info.height || 0,
            };
          })
          .filter(Boolean);

        res.json({ results, source: 'wikimedia' });
        return;
      }

      if (source === 'unsplash') {
        const apiUrl = new URL('https://api.unsplash.com/search/photos');
        apiUrl.searchParams.set('query', query);
        apiUrl.searchParams.set('per_page', '12');
        const upstream = await fetch(apiUrl.toString(), {
          headers: {
            Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`,
          },
        });
        if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
        const data = (await upstream.json()) as {
          results?: Array<{
            id: string;
            alt_description?: string;
            description?: string;
            urls: { small: string };
            links: { html: string };
            user: { name: string };
            width: number;
            height: number;
          }>;
        };
        const results = (data.results ?? []).map((item) => ({
          id: `un-${item.id}`,
          title: item.alt_description || item.description || query,
          source: 'Unsplash',
          imageUrl: item.urls.small,
          sourceUrl: item.links.html,
          author: item.user.name,
          license: 'Unsplash License (attribution recommandée)',
          width: item.width,
          height: item.height,
        }));
        res.json({ results, source: 'unsplash' });
        return;
      }

      if (source === 'pexels') {
        const apiUrl = new URL('https://api.pexels.com/v1/search');
        apiUrl.searchParams.set('query', query);
        apiUrl.searchParams.set('per_page', '12');
        const upstream = await fetch(apiUrl.toString(), {
          headers: { Authorization: process.env.PEXELS_API_KEY || '' },
        });
        if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
        const data = (await upstream.json()) as {
          photos?: Array<{
            id: number;
            alt?: string;
            src: { medium: string };
            url: string;
            photographer: string;
            width: number;
            height: number;
          }>;
        };
        const results = (data.photos ?? []).map((item) => ({
          id: `px-${item.id}`,
          title: item.alt || query,
          source: 'Pexels',
          imageUrl: item.src.medium,
          sourceUrl: item.url,
          author: item.photographer,
          license: 'Pexels License',
          width: item.width,
          height: item.height,
        }));
        res.json({ results, source: 'pexels' });
        return;
      }

      if (source === 'pixabay') {
        const apiUrl = new URL('https://pixabay.com/api/');
        apiUrl.searchParams.set('key', process.env.PIXABAY_API_KEY || '');
        apiUrl.searchParams.set('q', query);
        apiUrl.searchParams.set('image_type', 'photo');
        apiUrl.searchParams.set('per_page', '12');
        const upstream = await fetch(apiUrl.toString());
        if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
        const data = (await upstream.json()) as {
          hits?: Array<{
            id: number;
            tags: string;
            webformatURL: string;
            pageURL: string;
            user: string;
            imageWidth: number;
            imageHeight: number;
          }>;
        };
        const results = (data.hits ?? []).map((item) => ({
          id: `pb-${item.id}`,
          title: item.tags || query,
          source: 'Pixabay',
          imageUrl: item.webformatURL,
          sourceUrl: item.pageURL,
          author: item.user,
          license: 'Pixabay Content License',
          width: item.imageWidth,
          height: item.imageHeight,
        }));
        res.json({ results, source: 'pixabay' });
        return;
      }

      res.status(400).json({ error: 'Source de recherche non prise en charge.' });
    } catch (err) {
      console.error('Erreur recherche inspirations:', err);
      res.status(502).json({
        error:
          "Impossible de récupérer les résultats externes pour le moment. Vérifiez la connexion Internet.",
      });
    }
  });

  // Serve Vite middleware in dev, or built static bundle in prod
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Digital Mind Creative Studio prêt sur http://localhost:${PORT}`);
  });
}

startServer();
