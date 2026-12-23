import { BrandKit, DesignElement, DetectedElement, ReconstructionReport } from '../types/studio';
import { createId } from '../lib/formats';

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

/**
 * Moteur local d'analyse d'image (sans API payante requise) :
 * - Détecte le fond dominant
 * - Extrait la palette chromatique principale (quantization locale)
 * - Repère les bandes horizontales à fort contraste (titres, textes, lignes, zones visuelles)
 * - Génère une carte d'éléments éditables + un score de confiance honnête
 */
export async function analyzeImageLocally(
  imageUrl: string,
  title: string,
  targetWidth: number,
  targetHeight: number
): Promise<ReconstructionReport> {
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = imageUrl;
  });

  if (!img) {
    return {
      id: createId('rec'),
      sourceTitle: title,
      sourceImageUrl: imageUrl,
      width: targetWidth,
      height: targetHeight,
      backgroundColor: '#FFFFFF',
      dominantColors: ['#FFFFFF', '#4F0000', '#171717', '#F5F5F5'],
      detectedElements: [
        {
          id: createId('det'),
          type: 'image',
          label: 'Image source complète',
          x: 0,
          y: 0,
          width: targetWidth,
          height: targetHeight,
          estimatedColor: '#171717',
          confidence: 0.95,
          editable: true,
        },
      ],
      analysisNotes:
        "Impossible de lire les pixels de l'image source. L'image a été conservée comme calque de référence.",
      analyzedAt: new Date().toISOString(),
    };
  }

  // Échantillonnage basse résolution pour performance optimale
  const sampleW = 160;
  const sampleH = Math.max(80, Math.round((img.height / Math.max(1, img.width)) * sampleW));
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte Canvas 2D indisponible');
  }
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  // 1. Fond estimé à partir des bords
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  for (let x = 0; x < sampleW; x += 1) {
    const topIdx = x * 4;
    const botIdx = ((sampleH - 1) * sampleW + x) * 4;
    bgR += data[topIdx] + data[botIdx];
    bgG += data[topIdx + 1] + data[botIdx + 1];
    bgB += data[topIdx + 2] + data[botIdx + 2];
    bgCount += 2;
  }
  const bgTuple: [number, number, number] = [
    Math.round(bgR / bgCount),
    Math.round(bgG / bgCount),
    Math.round(bgB / bgCount),
  ];
  const backgroundColor = rgbToHex(bgTuple[0], bgTuple[1], bgTuple[2]);

  // 2. Extraction palette dominante (buckets 24px couleur)
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  for (let i = 0; i < data.length; i += 16) {
    const r = Math.round(data[i] / 32) * 32;
    const g = Math.round(data[i + 1] / 32) * 32;
    const b = Math.round(data[i + 2] / 32) * 32;
    const key = `${r}-${g}-${b}`;
    const entry = buckets.get(key);
    if (entry) entry.count += 1;
    else buckets.set(key, { r, g, b, count: 1 });
  }
  const sortedColors = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((c) => rgbToHex(c.r, c.g, c.b));

  const accentColor =
    sortedColors.find((hex) => hex !== backgroundColor) || '#4F0000';
  const contrastText =
    bgTuple[0] * 0.299 + bgTuple[1] * 0.587 + bgTuple[2] * 0.114 > 140
      ? '#171717'
      : '#FFFFFF';

  // 3. Détection des bandes actives de contenu (contraste vs fond)
  const rowDensity: number[] = [];
  for (let y = 0; y < sampleH; y += 1) {
    let active = 0;
    for (let x = 0; x < sampleW; x += 1) {
      const idx = (y * sampleW + x) * 4;
      const dist = colorDist([data[idx], data[idx + 1], data[idx + 2]], bgTuple);
      if (dist > 36) active += 1;
    }
    rowDensity.push(active / sampleW);
  }

  interface Band {
    startY: number;
    endY: number;
    avgDensity: number;
  }
  const bands: Band[] = [];
  let inBand = false;
  let start = 0;
  let sumD = 0;
  for (let y = 0; y < sampleH; y += 1) {
    const d = rowDensity[y];
    if (d > 0.06 && !inBand) {
      inBand = true;
      start = y;
      sumD = d;
    } else if (d > 0.06 && inBand) {
      sumD += d;
    } else if (d <= 0.06 && inBand) {
      if (y - start >= 3) {
        bands.push({ startY: start, endY: y, avgDensity: sumD / (y - start) });
      }
      inBand = false;
    }
  }
  if (inBand && sampleH - start >= 3) {
    bands.push({ startY: start, endY: sampleH - 1, avgDensity: sumD / (sampleH - start) });
  }

  const detected: DetectedElement[] = [];
  const scaleX = targetWidth / sampleW;
  const scaleY = targetHeight / sampleH;

  // Regroupe les bandes principales (max 6 régions propres)
  const topBands = bands.slice(0, 6);
  topBands.forEach((band, idx) => {
    // Trouve les bornes X dans la bande
    let minX = sampleW;
    let maxX = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let cCount = 0;

    for (let y = band.startY; y <= band.endY; y += 1) {
      for (let x = 0; x < sampleW; x += 1) {
        const i = (y * sampleW + x) * 4;
        if (colorDist([data[i], data[i + 1], data[i + 2]], bgTuple) > 36) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          rSum += data[i];
          gSum += data[i + 1];
          bSum += data[i + 2];
          cCount += 1;
        }
      }
    }

    if (maxX <= minX || cCount === 0) return;
    const bx = Math.round(minX * scaleX);
    const by = Math.round(band.startY * scaleY);
    const bw = Math.max(40, Math.round((maxX - minX) * scaleX));
    const bh = Math.max(20, Math.round((band.endY - band.startY) * scaleY));
    const estColor = rgbToHex(rSum / cCount, gSum / cCount, bSum / cCount);
    const heightRatio = bh / targetHeight;

    let type: DetectedElement['type'] = 'shape';
    let label = `Zone graphique ${idx + 1}`;
    let recognizedText: string | undefined;
    let confidence = 0.68;

    if (heightRatio < 0.025 && bw > targetWidth * 0.25) {
      type = 'line';
      label = 'Ligne séparatrice détectée';
      confidence = 0.82;
    } else if (heightRatio > 0.24 && band.avgDensity > 0.35) {
      type = 'image';
      label = 'Bloc visuel / photographie principale';
      confidence = 0.78;
    } else if (idx === 0 && heightRatio <= 0.16) {
      type = 'text_heading';
      label = 'Zone de titre estimée';
      recognizedText = 'Titre à vérifier et corriger';
      confidence = 0.64;
    } else if (heightRatio <= 0.18 && band.avgDensity < 0.45) {
      type = 'text_body';
      label = 'Bloc texte estimé';
      recognizedText = 'Contenu texte à remplacer';
      confidence = 0.58;
    }

    detected.push({
      id: createId('det'),
      type,
      label,
      x: bx,
      y: by,
      width: bw,
      height: bh,
      estimatedColor: type.startsWith('text') ? contrastText : estColor,
      confidence,
      editable: true,
      recognizedText,
    });
  });

  if (detected.length === 0) {
    detected.push({
      id: createId('det'),
      type: 'image',
      label: 'Composition unie / image complète',
      x: Math.round(targetWidth * 0.08),
      y: Math.round(targetHeight * 0.12),
      width: Math.round(targetWidth * 0.84),
      height: Math.round(targetHeight * 0.76),
      estimatedColor: accentColor,
      confidence: 0.65,
      editable: true,
    });
  }

  return {
    id: createId('rec'),
    sourceTitle: title,
    sourceImageUrl: imageUrl,
    width: targetWidth,
    height: targetHeight,
    backgroundColor,
    dominantColors: sortedColors.length ? sortedColors : [backgroundColor, accentColor, contrastText],
    detectedElements: detected,
    analysisNotes:
      'Analyse locale exécutée via segmentation chromatique et détection de zones de contraste. L’image originale reste préservée comme calque de référence. Les textes détectés doivent être relus et confirmés (un visuel aplati ne permet pas de retrouver à 100 % les calques d’origine).',
    analyzedAt: new Date().toISOString(),
  };
}

export function buildElementsFromReconstruction(
  report: ReconstructionReport,
  options?: { includeReferenceLayer?: boolean; brandKit?: BrandKit }
): DesignElement[] {
  const elements: DesignElement[] = [];
  const bk = options?.brandKit;

  if (options?.includeReferenceLayer && report.sourceImageUrl) {
    elements.push({
      id: createId('ref'),
      type: 'image',
      name: 'Référence originale (verrouillée)',
      x: 0,
      y: 0,
      width: report.width,
      height: report.height,
      rotation: 0,
      opacity: 0.25,
      visible: true,
      locked: true,
      isReferenceLayer: true,
      src: report.sourceImageUrl,
      objectFit: 'cover',
    });
  }

  report.detectedElements.forEach((det) => {
    const colorPrimary = bk?.colors[0]?.hex || det.estimatedColor;
    const colorText = bk?.colors.find((c) => c.role === 'Texte')?.hex || det.estimatedColor;

    if (det.type === 'line') {
      elements.push({
        id: createId('el'),
        type: 'line',
        name: det.label,
        x: det.x,
        y: det.y,
        width: det.width,
        height: Math.max(3, Math.min(8, det.height)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: bk ? colorPrimary : det.estimatedColor,
      });
    } else if (det.type === 'text_heading' || det.type === 'text_body') {
      elements.push({
        id: createId('el'),
        type: 'text',
        name: det.label,
        x: det.x,
        y: det.y,
        width: det.width,
        height: Math.max(60, det.height),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: det.recognizedText || det.label,
        fontSize: det.type === 'text_heading' ? Math.round(report.width * 0.068) : Math.round(report.width * 0.032),
        fontFamily: det.type === 'text_heading' ? (bk?.fonts[0]?.family || 'Cormorant Garamond') : (bk?.fonts[1]?.family || 'Plus Jakarta Sans'),
        fontWeight: det.type === 'text_heading' ? 600 : 400,
        textAlign: 'left',
        fill: bk ? colorText : det.estimatedColor,
        lineHeight: 1.2,
      });
    } else if (det.type === 'image') {
      elements.push({
        id: createId('el'),
        type: 'image',
        name: det.label,
        x: det.x,
        y: det.y,
        width: det.width,
        height: det.height,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src: report.sourceImageUrl,
        objectFit: 'cover',
        borderRadius: 4,
      });
    } else {
      elements.push({
        id: createId('el'),
        type: 'rect',
        name: det.label,
        x: det.x,
        y: det.y,
        width: det.width,
        height: det.height,
        rotation: 0,
        opacity: 0.9,
        visible: true,
        locked: false,
        fill: bk ? colorPrimary : det.estimatedColor,
      });
    }
  });

  return elements;
}
