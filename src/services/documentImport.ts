import { DesignElement, ImportRecord } from '../types/studio';
import { createId } from '../lib/formats';

export interface ParsedImportResult {
  record: ImportRecord;
  extractedElements: DesignElement[];
  backgroundColor: string;
}

const SUPPORTED_EXT_INFO: Record<
  string,
  {
    format: ImportRecord['format'];
    support: ImportRecord['editableSupport'];
    note: string;
  }
> = {
  png: {
    format: 'PNG',
    support: 'flattened',
    note: 'Image matricielle aplatie. Peut être ouverte comme calque image ou analysée pour reconstruction.',
  },
  jpg: {
    format: 'JPEG',
    support: 'flattened',
    note: 'Image JPEG aplatie. Compatible avec l’éditeur et le moteur de reconstruction.',
  },
  jpeg: {
    format: 'JPEG',
    support: 'flattened',
    note: 'Image JPEG aplatie. Compatible avec l’éditeur et le moteur de reconstruction.',
  },
  webp: {
    format: 'WebP',
    support: 'flattened',
    note: 'Image WebP moderne optimisée pour le web.',
  },
  bmp: {
    format: 'BMP',
    support: 'flattened',
    note: 'Image BMP non compressée importable comme calque raster.',
  },
  gif: {
    format: 'GIF',
    support: 'flattened',
    note: 'Seule l’image clé principale est affichée dans l’éditeur statique.',
  },
  svg: {
    format: 'SVG',
    support: 'full',
    note: 'Format vectoriel ouvert : les formes, lignes et textes simples sont convertis en calques éditables sécurisés.',
  },
  pdf: {
    format: 'PDF',
    support: 'partial',
    note: 'Document PDF conservé en référence locale. Conversion vectorielle complète prévue via adaptateur natif Tauri.',
  },
  tiff: {
    format: 'TIFF',
    support: 'partial',
    note: 'TIFF détecté. Les calques multi-pages TIFF nécessitent la couche de traitement native bureau.',
  },
  tif: {
    format: 'TIFF',
    support: 'partial',
    note: 'TIFF détecté. Les calques multi-pages TIFF nécessitent la couche de traitement native bureau.',
  },
  psd: {
    format: 'PSD',
    support: 'adapter_required',
    note: 'En-tête Adobe Photoshop détecté. Le parseur complet de calques PSD nécessite un adaptateur bureau ou un export intermédiaire PNG/SVG.',
  },
  psb: {
    format: 'PSB',
    support: 'adapter_required',
    note: 'Format Adobe grand document (PSB). Convertissez en PNG, SVG ou TIFF plat pour ouvrir dans la version navigateur.',
  },
  ai: {
    format: 'AI',
    support: 'adapter_required',
    note: 'Format propriétaire Adobe Illustrator. Exportez en SVG ou PDF compatible pour importer les vecteurs éditables.',
  },
  ora: {
    format: 'ORA',
    support: 'adapter_required',
    note: 'Archive OpenRaster détectée. L’extraction des calques ZIP est prévue côté couche native Tauri.',
  },
};

function detectMagicHeader(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x38 && bytes[1] === 0x42 && bytes[2] === 0x50 && bytes[3] === 0x53) {
    return 'Signature binaire Adobe Photoshop (8BPS)';
  }
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'Signature PDF valide (%PDF)';
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'Signature PNG valide';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'Signature JPEG valide';
  }
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05)
  ) {
    return 'Conteneur ZIP (OpenRaster / archive)';
  }
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00)
  ) {
    return 'Signature TIFF valide';
  }
  return null;
}

/**
 * Analyse sécurisée d'un SVG côté navigateur via DOMParser (sans exécuter de script).
 */
function parseSafeSvg(svgText: string): {
  width: number;
  height: number;
  elements: DesignElement[];
  backgroundColor: string;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    return { width: 1080, height: 1080, elements: [], backgroundColor: '#FFFFFF' };
  }

  // Supprime tout nœud actif potentiellement dangereux
  svgEl.querySelectorAll('script, foreignObject').forEach((n) => n.remove());

  const vb = svgEl.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const attrW = parseFloat(svgEl.getAttribute('width') || '0');
  const attrH = parseFloat(svgEl.getAttribute('height') || '0');
  const width = Math.round((vb && vb[2] > 0 ? vb[2] : attrW) || 1080);
  const height = Math.round((vb && vb[3] > 0 ? vb[3] : attrH) || 1080);

  const elements: DesignElement[] = [];
  let backgroundColor = '#FFFFFF';

  const children = Array.from(svgEl.querySelectorAll('rect, circle, ellipse, text'));
  children.slice(0, 60).forEach((node, idx) => {
    const tag = node.tagName.toLowerCase();
    const fill = node.getAttribute('fill') || '#171717';
    const stroke = node.getAttribute('stroke') || undefined;
    const strokeWidth = parseFloat(node.getAttribute('stroke-width') || '0') || undefined;
    const opacity = parseFloat(node.getAttribute('opacity') || '1');

    if (tag === 'rect') {
      const x = parseFloat(node.getAttribute('x') || '0');
      const y = parseFloat(node.getAttribute('y') || '0');
      const w = parseFloat(node.getAttribute('width') || '100');
      const h = parseFloat(node.getAttribute('height') || '100');
      if (idx === 0 && x === 0 && y === 0 && w >= width * 0.95 && h >= height * 0.95 && fill !== 'none') {
        backgroundColor = fill;
        return;
      }
      elements.push({
        id: createId('svg-rect'),
        type: 'rect',
        name: `Rectangle SVG ${idx + 1}`,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(4, Math.round(w)),
        height: Math.max(4, Math.round(h)),
        rotation: 0,
        opacity: Number.isFinite(opacity) ? opacity : 1,
        visible: true,
        locked: false,
        fill: fill === 'none' ? 'transparent' : fill,
        stroke: stroke && stroke !== 'none' ? stroke : undefined,
        strokeWidth,
        borderRadius: parseFloat(node.getAttribute('rx') || '0') || 0,
      });
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = parseFloat(node.getAttribute('cx') || '100');
      const cy = parseFloat(node.getAttribute('cy') || '100');
      const rx = parseFloat(node.getAttribute('r') || node.getAttribute('rx') || '50');
      const ry = parseFloat(node.getAttribute('r') || node.getAttribute('ry') || String(rx));
      elements.push({
        id: createId('svg-cir'),
        type: 'circle',
        name: `Ellipse SVG ${idx + 1}`,
        x: Math.round(cx - rx),
        y: Math.round(cy - ry),
        width: Math.max(8, Math.round(rx * 2)),
        height: Math.max(8, Math.round(ry * 2)),
        rotation: 0,
        opacity: Number.isFinite(opacity) ? opacity : 1,
        visible: true,
        locked: false,
        fill: fill === 'none' ? 'transparent' : fill,
        stroke: stroke && stroke !== 'none' ? stroke : undefined,
        strokeWidth,
      });
    } else if (tag === 'text') {
      const content = (node.textContent || '').trim();
      if (!content) return;
      const x = parseFloat(node.getAttribute('x') || '80');
      const fontSize = parseFloat(node.getAttribute('font-size') || '42');
      const y = parseFloat(node.getAttribute('y') || '80') - fontSize;
      elements.push({
        id: createId('svg-txt'),
        type: 'text',
        name: content.slice(0, 22),
        x: Math.round(x),
        y: Math.round(Math.max(0, y)),
        width: Math.round(Math.min(width - 40, Math.max(240, content.length * fontSize * 0.56))),
        height: Math.round(fontSize * 1.5),
        rotation: 0,
        opacity: Number.isFinite(opacity) ? opacity : 1,
        visible: true,
        locked: false,
        text: content,
        fontSize: Math.round(fontSize),
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: Number(node.getAttribute('font-weight')) || 500,
        textAlign: 'left',
        fill: fill === 'none' ? '#171717' : fill,
        lineHeight: 1.2,
      });
    }
  });

  return { width, height, elements, backgroundColor };
}

function readImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1080, height: img.naturalHeight || 1080 });
    img.onerror = () => resolve({ width: 1080, height: 1080 });
    img.src = dataUrl;
  });
}

function sanitizeSvgToDataUrl(svgText: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return '';
  svgEl.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  svgEl.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
      if (
        (attr.name === 'href' || attr.name === 'xlink:href') &&
        attr.value.trim().toLowerCase().startsWith('javascript:')
      ) {
        el.removeAttribute(attr.name);
      }
    });
  });
  const serialized = new XMLSerializer().serializeToString(svgEl);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
}

export async function inspectImportedFile(file: File): Promise<ParsedImportResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const info = SUPPORTED_EXT_INFO[ext] ?? {
    format: 'INCONNU' as ImportRecord['format'],
    support: 'adapter_required' as const,
    note: 'Format non reconnu dans cette version. Exportez en PNG, JPEG, WebP, SVG ou PDF.',
  };

  const buffer = await file.slice(0, 16).arrayBuffer();
  const signature = detectMagicHeader(new Uint8Array(buffer));

  let width = 1080;
  let height = 1080;
  let previewUrl = '';
  let extractedElements: DesignElement[] = [];
  let backgroundColor = '#FFFFFF';
  let hasEditableLayers = false;
  let detectedTextCount = 0;

  if (info.format === 'SVG') {
    const svgText = await file.text();
    const parsed = parseSafeSvg(svgText);
    width = parsed.width;
    height = parsed.height;
    backgroundColor = parsed.backgroundColor;
    extractedElements = parsed.elements;
    detectedTextCount = extractedElements.filter((e) => e.type === 'text').length;
    hasEditableLayers = extractedElements.length > 0;
    previewUrl = sanitizeSvgToDataUrl(svgText);
  } else if (['PNG', 'JPEG', 'WebP', 'BMP', 'GIF'].includes(info.format)) {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    if (dataUrl) {
      const dims = await readImageDimensions(dataUrl);
      width = dims.width;
      height = dims.height;
      previewUrl = dataUrl;
    }
  } else if (info.format === 'PDF') {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    previewUrl = file.size <= 3_500_000 ? dataUrl : '';
  }

  const record: ImportRecord = {
    id: createId('imp'),
    fileName: file.name,
    format: info.format,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    width,
    height,
    editableSupport: info.support,
    hasEditableLayers,
    estimatedLayers: hasEditableLayers ? extractedElements.length : 1,
    detectedTextRegions: detectedTextCount,
    signatureNote: signature || 'Extension détectée',
    reportSummary: info.note,
    previewUrl,
    originalPreserved: true,
    createdAt: new Date().toISOString(),
  };

  return { record, extractedElements, backgroundColor };
}
