import { Layer, readPsd } from 'ag-psd';
import { DesignElement, DesignElementType, ImportRecord, LayerBlendMode } from '../types/studio';
import { createId } from '../lib/formats';

export interface ParsedImportResult {
  record: ImportRecord;
  extractedElements: DesignElement[];
  backgroundColor: string;
  suggestedTitle: string;
}

const VALID_ELEMENT_TYPES = new Set<DesignElementType>([
  'text',
  'rect',
  'circle',
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'arrow',
  'line',
  'path',
  'image',
  'icon',
  'brush',
]);

const VALID_BLEND_MODES = new Set<LayerBlendMode>([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
]);

const SUPPORTED_EXT_INFO: Record<
  string,
  {
    format: ImportRecord['format'];
    support: ImportRecord['editableSupport'];
    note: string;
  }
> = {
  json: {
    format: 'JSON',
    support: 'full',
    note: 'Fichier JSON de design / modèle validé : tous les calques (textes, formes, images, dégradés, ombres, masques) sont reconstruits et immédiatement éditables.',
  },
  png: {
    format: 'PNG',
    support: 'flattened',
    note: 'Image matricielle aplatie. Ouvrez-la comme calque image ou lancez une reconstruction (Vision IA ou analyse locale).',
  },
  jpg: {
    format: 'JPEG',
    support: 'flattened',
    note: 'Image JPEG aplatie. Compatible avec l’éditeur et la reconstruction IA/locale.',
  },
  jpeg: {
    format: 'JPEG',
    support: 'flattened',
    note: 'Image JPEG aplatie. Compatible avec l’éditeur et la reconstruction IA/locale.',
  },
  webp: {
    format: 'WebP',
    support: 'flattened',
    note: 'Image WebP moderne optimisée pour le web.',
  },
  bmp: {
    format: 'BMP',
    support: 'flattened',
    note: 'Image BMP importable comme calque raster.',
  },
  gif: {
    format: 'GIF',
    support: 'flattened',
    note: 'Seule l’image clé principale est affichée dans l’éditeur statique.',
  },
  svg: {
    format: 'SVG',
    support: 'full',
    note: 'Format vectoriel ouvert : les rectangles, ellipses, lignes, polygones, tracés et textes sont convertis en calques éditables individuels.',
  },
  pdf: {
    format: 'PDF',
    support: 'partial',
    note: 'Document PDF conservé en référence locale. Pour modifier chaque élément séparément, exportez-le en SVG ou importez-le en image pour reconstruction.',
  },
  tiff: {
    format: 'TIFF',
    support: 'partial',
    note: 'TIFF détecté. Les calques TIFF multi-couches nécessitent la couche native bureau.',
  },
  tif: {
    format: 'TIFF',
    support: 'partial',
    note: 'TIFF détecté. Les calques TIFF multi-couches nécessitent la couche native bureau.',
  },
  psd: {
    format: 'PSD',
    support: 'full',
    note: 'Document Adobe Photoshop (.psd) analysé directement : calques texte, images et groupes extraits en calques éditables.',
  },
  psb: {
    format: 'PSB',
    support: 'adapter_required',
    note: 'Format Adobe grand document (PSB). Convertissez-le en PSD standard, PNG ou SVG pour l’ouvrir dans le navigateur.',
  },
  ai: {
    format: 'AI',
    support: 'adapter_required',
    note: 'Format propriétaire Adobe Illustrator (.ai). Dans Illustrator, utilisez « Enregistrer sous → SVG » pour importer tous les vecteurs et textes éditables ici.',
  },
  ora: {
    format: 'ORA',
    support: 'adapter_required',
    note: 'Archive OpenRaster détectée. L’extraction ZIP native est prévue dans la couche bureau Tauri.',
  },
};

function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function safeColor(val: unknown, fallback = '#171717'): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  if (!t || t === 'none') return 'transparent';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t)) return t;
  if (/^rgba?\([\d\s.,%]+\)$/i.test(t)) return t;
  if (/^[a-z]{3,20}$/i.test(t)) return t;
  return fallback;
}

function detectMagicHeader(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x38 && bytes[1] === 0x42 && bytes[2] === 0x50 && bytes[3] === 0x53) {
    return 'Signature Adobe Photoshop (8BPS) valide';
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

function mapPsdBlendMode(mode?: string): LayerBlendMode {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    default:
      return 'normal';
  }
}

function rgbObjToHex(color?: { r?: number; g?: number; b?: number }): string {
  if (!color) return '#171717';
  const r = Math.max(0, Math.min(255, Math.round(color.r ?? 0)));
  const g = Math.max(0, Math.min(255, Math.round(color.g ?? 0)));
  const b = Math.max(0, Math.min(255, Math.round(color.b ?? 0)));
  return (
    '#' +
    [r, g, b]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Parseur PSD réel dans le navigateur via ag-psd.
 */
async function parseRealPsd(file: File): Promise<{
  width: number;
  height: number;
  elements: DesignElement[];
  previewUrl: string;
  textCount: number;
  warning?: string;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const psd = readPsd(arrayBuffer, {
    skipLayerImageData: false,
    skipCompositeImageData: false,
    skipThumbnail: true,
  });

  const width = Math.max(200, Math.round(psd.width || 1080));
  const height = Math.max(200, Math.round(psd.height || 1080));
  const elements: DesignElement[] = [];
  let textCount = 0;

  const visitLayers = (layers: Layer[] | undefined, groupName?: string) => {
    if (!layers) return;
    for (const layer of layers) {
      if (elements.length >= 60) break;
      if (layer.children && layer.children.length > 0) {
        visitLayers(layer.children, layer.name || groupName);
        continue;
      }

      const left = Math.round(layer.left ?? 0);
      const top = Math.round(layer.top ?? 0);
      const right = Math.round(layer.right ?? left + (layer.canvas?.width || 200));
      const bottom = Math.round(layer.bottom ?? top + (layer.canvas?.height || 100));
      const lw = Math.max(12, right - left);
      const lh = Math.max(12, bottom - top);
      const opacity =
        typeof layer.opacity === 'number' ? Math.max(0, Math.min(1, layer.opacity)) : 1;
      const visible = layer.hidden ? false : true;
      const blendMode = mapPsdBlendMode(layer.blendMode);

      if (layer.text && layer.text.text) {
        textCount += 1;
        const style = layer.text.style;
        const rawFontSize = typeof style?.fontSize === 'number' ? style.fontSize : 42;
        const fillHex = rgbObjToHex(
          style?.fillColor as { r?: number; g?: number; b?: number } | undefined
        );
        elements.push({
          id: createId('psd-txt'),
          type: 'text',
          name: (layer.name || layer.text.text).slice(0, 32),
          x: left,
          y: top,
          width: Math.max(100, lw),
          height: Math.max(40, lh),
          rotation: 0,
          opacity,
          visible,
          locked: false,
          groupId: groupName ? groupName.slice(0, 20) : undefined,
          blendMode,
          text: layer.text.text.replace(/\r/g, '\n'),
          fontSize: Math.max(12, Math.min(240, Math.round(rawFontSize))),
          fontFamily: 'Plus Jakarta Sans',
          fontWeight: 500,
          textAlign:
            layer.text.paragraphStyle?.justification === 'center'
              ? 'center'
              : layer.text.paragraphStyle?.justification === 'right'
                ? 'right'
                : 'left',
          fill: fillHex,
          lineHeight: 1.2,
        });
      } else if (layer.canvas && layer.canvas.width > 0 && layer.canvas.height > 0) {
        try {
          const dataUrl = layer.canvas.toDataURL('image/png');
          elements.push({
            id: createId('psd-img'),
            type: 'image',
            name: (layer.name || `Calque ${elements.length + 1}`).slice(0, 32),
            x: left,
            y: top,
            width: lw,
            height: lh,
            rotation: 0,
            opacity,
            visible,
            locked: false,
            groupId: groupName ? groupName.slice(0, 20) : undefined,
            blendMode,
            src: dataUrl,
            objectFit: 'contain',
          });
        } catch {
          // ignore tainted/oversized layer canvas
        }
      }
    }
  };

  visitLayers(psd.children);

  let previewUrl = '';
  if (psd.canvas) {
    try {
      previewUrl = psd.canvas.toDataURL('image/png');
    } catch {
      previewUrl = '';
    }
  }
  if (!previewUrl && elements.length > 0) {
    const firstImg = elements.find((e) => e.type === 'image' && e.src);
    previewUrl = firstImg?.src || '';
  }

  let warning: string | undefined;
  if (elements.length === 0 && previewUrl) {
    elements.push({
      id: createId('psd-flat'),
      type: 'image',
      name: file.name.replace(/\.[^.]+$/, ''),
      x: 0,
      y: 0,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      src: previewUrl,
      objectFit: 'contain',
    });
    warning =
      'Ce PSD ne contenait pas de calques individuels lisibles : son rendu composite a été importé. Utilisez la Reconstruction pour recréer les zones modifiables.';
  }

  return { width, height, elements, previewUrl, textCount, warning };
}

/**
 * Parseur JSON sécurisé : reconstruit n'importe quel fichier JSON de design
 * (export Digital Mind, template, carrousel, ou schéma générique width/height/elements/layers).
 */
export function parseDesignJsonText(
  jsonText: string,
  fallbackTitle: string
): {
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  elements: DesignElement[];
  dpi: number;
  colorProfile: 'RGB' | 'CMYK';
  textCount: number;
} {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  const root =
    (raw.design && typeof raw.design === 'object' ? (raw.design as Record<string, unknown>) : null) ||
    (raw.data && typeof raw.data === 'object' ? (raw.data as Record<string, unknown>) : null) ||
    raw;

  const firstSlide = Array.isArray(root.slides) && root.slides[0] && typeof root.slides[0] === 'object'
    ? (root.slides[0] as Record<string, unknown>)
    : null;

  const source = firstSlide ?? root;

  const width = Math.max(
    200,
    Math.min(6000, Math.round(Number(source.width ?? root.width ?? 1080) || 1080))
  );
  const height = Math.max(
    200,
    Math.min(6000, Math.round(Number(source.height ?? root.height ?? 1350) || 1350))
  );
  const backgroundColor = safeColor(
    source.backgroundColor ?? root.backgroundColor ?? root.background ?? '#FFFFFF',
    '#FFFFFF'
  );
  const title =
    typeof root.title === 'string' && root.title.trim()
      ? root.title.trim().slice(0, 80)
      : typeof root.name === 'string' && root.name.trim()
        ? root.name.trim().slice(0, 80)
        : fallbackTitle;

  const dpi = Number(root.dpi) === 300 ? 300 : Number(root.dpi) === 150 ? 150 : 72;
  const colorProfile: 'RGB' | 'CMYK' = root.colorProfile === 'CMYK' ? 'CMYK' : 'RGB';

  const rawList = Array.isArray(source.elements)
    ? source.elements
    : Array.isArray(source.layers)
      ? source.layers
      : Array.isArray(source.objects)
        ? source.objects
        : [];

  let textCount = 0;
  const elements: DesignElement[] = rawList
    .slice(0, 120)
    .map((item, idx): DesignElement | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const rawType = String(obj.type || 'rect').toLowerCase();
      const mappedType: DesignElementType =
        rawType === 'i-text' || rawType === 'textbox' || rawType === 'heading'
          ? 'text'
          : rawType === 'ellipse'
            ? 'circle'
            : rawType === 'rectangle' || rawType === 'box' || rawType === 'shape'
              ? 'rect'
              : VALID_ELEMENT_TYPES.has(rawType as DesignElementType)
                ? (rawType as DesignElementType)
                : 'rect';

      if (mappedType === 'text') textCount += 1;

      const safeSrc = isSafeImageSrc(obj.src ?? obj.url) ? String(obj.src ?? obj.url) : undefined;
      if (mappedType === 'image' && !safeSrc) {
        return null;
      }

      const blendRaw = String(obj.blendMode || 'normal') as LayerBlendMode;
      const blendMode: LayerBlendMode = VALID_BLEND_MODES.has(blendRaw) ? blendRaw : 'normal';

      const w = Math.max(8, Math.min(6000, Math.round(Number(obj.width ?? obj.w ?? 240) || 240)));
      const h = Math.max(2, Math.min(6000, Math.round(Number(obj.height ?? obj.h ?? (mappedType === 'line' ? 4 : 140)) || 140)));

      return {
        id: createId('json-el'),
        type: mappedType,
        name:
          typeof obj.name === 'string' && obj.name.trim()
            ? obj.name.trim().slice(0, 40)
            : typeof obj.label === 'string' && obj.label.trim()
              ? obj.label.trim().slice(0, 40)
              : `${mappedType} ${idx + 1}`,
        x: Math.round(Number(obj.x ?? obj.left ?? 80) || 0),
        y: Math.round(Number(obj.y ?? obj.top ?? 80) || 0),
        width: w,
        height: h,
        rotation: Number(obj.rotation ?? obj.angle ?? 0) || 0,
        opacity:
          typeof obj.opacity === 'number' ? Math.max(0.05, Math.min(1, obj.opacity)) : 1,
        visible: obj.visible !== false,
        locked: Boolean(obj.locked),
        flipX: Boolean(obj.flipX),
        flipY: Boolean(obj.flipY),
        groupId: typeof obj.groupId === 'string' ? obj.groupId : undefined,
        blendMode,
        isReferenceLayer: Boolean(obj.isReferenceLayer),
        maskEnabled: Boolean(obj.maskEnabled),
        maskShape:
          obj.maskShape === 'circle' ||
          obj.maskShape === 'rounded' ||
          obj.maskShape === 'gradient' ||
          obj.maskShape === 'rect'
            ? obj.maskShape
            : undefined,
        maskInverted: Boolean(obj.maskInverted),
        adjustments:
          obj.adjustments && typeof obj.adjustments === 'object'
            ? (obj.adjustments as DesignElement['adjustments'])
            : undefined,
        brushPoints: Array.isArray(obj.brushPoints)
          ? (obj.brushPoints as DesignElement['brushPoints'])
          : undefined,
        brushSize: typeof obj.brushSize === 'number' ? obj.brushSize : undefined,
        brushTool:
          obj.brushTool === 'eraser' || obj.brushTool === 'pencil' || obj.brushTool === 'brush'
            ? obj.brushTool
            : undefined,
        text:
          typeof obj.text === 'string'
            ? obj.text
            : mappedType === 'text'
              ? String(obj.content ?? obj.name ?? 'Texte importé')
              : undefined,
        fontSize: Math.max(10, Math.min(300, Number(obj.fontSize ?? 42) || 42)),
        fontFamily: typeof obj.fontFamily === 'string' ? obj.fontFamily : 'Plus Jakarta Sans',
        fontWeight: Number(obj.fontWeight ?? 500) || 500,
        fontStyle: obj.fontStyle === 'italic' ? 'italic' : 'normal',
        textUnderline: Boolean(obj.textUnderline),
        textAlign:
          obj.textAlign === 'center' || obj.textAlign === 'right' || obj.textAlign === 'left'
            ? obj.textAlign
            : 'left',
        lineHeight: typeof obj.lineHeight === 'number' ? obj.lineHeight : 1.2,
        letterSpacing: typeof obj.letterSpacing === 'number' ? obj.letterSpacing : undefined,
        textShadow: Boolean(obj.textShadow),
        textBackground:
          typeof obj.textBackground === 'string' ? safeColor(obj.textBackground) : undefined,
        textOutlineColor:
          typeof obj.textOutlineColor === 'string' ? safeColor(obj.textOutlineColor) : undefined,
        textOutlineWidth: typeof obj.textOutlineWidth === 'number' ? obj.textOutlineWidth : undefined,
        textTransform: obj.textTransform === 'uppercase' ? 'uppercase' : 'none',
        fill: safeColor(obj.fill ?? obj.color ?? '#4F0000', '#4F0000'),
        gradientEnabled: Boolean(obj.gradientEnabled),
        gradientColor2:
          typeof obj.gradientColor2 === 'string' ? safeColor(obj.gradientColor2) : undefined,
        gradientAngle: typeof obj.gradientAngle === 'number' ? obj.gradientAngle : undefined,
        stroke: typeof obj.stroke === 'string' ? safeColor(obj.stroke) : undefined,
        strokeWidth: typeof obj.strokeWidth === 'number' ? obj.strokeWidth : undefined,
        strokeDash:
          obj.strokeDash === 'dashed' || obj.strokeDash === 'dotted' || obj.strokeDash === 'solid'
            ? obj.strokeDash
            : undefined,
        borderRadius: typeof obj.borderRadius === 'number' ? obj.borderRadius : undefined,
        shadowEnabled: Boolean(obj.shadowEnabled),
        shadowColor: typeof obj.shadowColor === 'string' ? safeColor(obj.shadowColor) : undefined,
        shadowBlur: typeof obj.shadowBlur === 'number' ? obj.shadowBlur : undefined,
        shadowX: typeof obj.shadowX === 'number' ? obj.shadowX : undefined,
        shadowY: typeof obj.shadowY === 'number' ? obj.shadowY : undefined,
        svgPathData: typeof obj.svgPathData === 'string' ? obj.svgPathData : undefined,
        svgViewBox: typeof obj.svgViewBox === 'string' ? obj.svgViewBox : undefined,
        src: safeSrc,
        objectFit: obj.objectFit === 'contain' ? 'contain' : 'cover',
        iconName:
          obj.iconName === 'diamond' ||
          obj.iconName === 'arrow-right' ||
          obj.iconName === 'quote' ||
          obj.iconName === 'star' ||
          obj.iconName === 'circle-dot' ||
          obj.iconName === 'frame'
            ? obj.iconName
            : undefined,
      };
    })
    .filter((x): x is DesignElement => Boolean(x));

  if (elements.length === 0) {
    throw new Error(
      'Ce fichier JSON ne contient aucun calque exploitable (attendu : design.elements, elements, layers ou objects).'
    );
  }

  return { title, width, height, backgroundColor, elements, dpi, colorProfile, textCount };
}

/**
 * Analyse sécurisée d'un SVG côté navigateur via DOMParser (sans exécuter de script).
 * Convertit rect, circle, ellipse, line, polygon, polyline, path, text et image en calques éditables.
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

  svgEl.querySelectorAll('script, foreignObject').forEach((n) => n.remove());

  const vb = svgEl.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const attrW = parseFloat(svgEl.getAttribute('width') || '0');
  const attrH = parseFloat(svgEl.getAttribute('height') || '0');
  const width = Math.round((vb && vb[2] > 0 ? vb[2] : attrW) || 1080);
  const height = Math.round((vb && vb[3] > 0 ? vb[3] : attrH) || 1080);

  const elements: DesignElement[] = [];
  let backgroundColor = '#FFFFFF';

  const children = Array.from(
    svgEl.querySelectorAll('rect, circle, ellipse, line, path, polygon, text, image')
  );
  children.slice(0, 80).forEach((node, idx) => {
    const tag = node.tagName.toLowerCase();
    const fill = safeColor(node.getAttribute('fill') || '#171717', '#171717');
    const strokeAttr = node.getAttribute('stroke');
    const stroke = strokeAttr && strokeAttr !== 'none' ? safeColor(strokeAttr) : undefined;
    const strokeWidth = parseFloat(node.getAttribute('stroke-width') || '0') || undefined;
    const opacity = parseFloat(node.getAttribute('opacity') || '1');
    const safeOp = Number.isFinite(opacity) ? Math.max(0.05, Math.min(1, opacity)) : 1;

    if (tag === 'rect') {
      const x = parseFloat(node.getAttribute('x') || '0');
      const y = parseFloat(node.getAttribute('y') || '0');
      const w = parseFloat(node.getAttribute('width') || '100');
      const h = parseFloat(node.getAttribute('height') || '100');
      if (
        idx === 0 &&
        x <= 1 &&
        y <= 1 &&
        w >= width * 0.94 &&
        h >= height * 0.94 &&
        fill !== 'transparent'
      ) {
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
        opacity: safeOp,
        visible: true,
        locked: false,
        fill,
        stroke,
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
        opacity: safeOp,
        visible: true,
        locked: false,
        fill,
        stroke,
        strokeWidth,
      });
    } else if (tag === 'line') {
      const x1 = parseFloat(node.getAttribute('x1') || '0');
      const y1 = parseFloat(node.getAttribute('y1') || '0');
      const x2 = parseFloat(node.getAttribute('x2') || '100');
      const y2 = parseFloat(node.getAttribute('y2') || '0');
      const length = Math.max(8, Math.hypot(x2 - x1, y2 - y1));
      const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      elements.push({
        id: createId('svg-line'),
        type: 'line',
        name: `Ligne SVG ${idx + 1}`,
        x: Math.round((x1 + x2) / 2 - length / 2),
        y: Math.round((y1 + y2) / 2 - (strokeWidth ?? 3) / 2),
        width: Math.round(length),
        height: Math.max(2, Math.round(strokeWidth ?? 3)),
        rotation: Math.round(angle),
        opacity: safeOp,
        visible: true,
        locked: false,
        fill: stroke || fill,
      });
    } else if (tag === 'path') {
      const d = node.getAttribute('d')?.trim();
      if (!d) return;
      elements.push({
        id: createId('svg-path'),
        type: 'path',
        name: `Tracé vectoriel ${idx + 1}`,
        x: 0,
        y: 0,
        width,
        height,
        rotation: 0,
        opacity: safeOp,
        visible: true,
        locked: false,
        fill,
        stroke,
        strokeWidth,
        svgPathData: d,
        svgViewBox: `0 0 ${width} ${height}`,
      });
    } else if (tag === 'polygon') {
      const ptsRaw = node.getAttribute('points')?.trim();
      if (!ptsRaw) return;
      const d = `M ${ptsRaw.replace(/\s+/g, ' ')} Z`;
      elements.push({
        id: createId('svg-poly'),
        type: 'path',
        name: `Polygone SVG ${idx + 1}`,
        x: 0,
        y: 0,
        width,
        height,
        rotation: 0,
        opacity: safeOp,
        visible: true,
        locked: false,
        fill,
        stroke,
        strokeWidth,
        svgPathData: d,
        svgViewBox: `0 0 ${width} ${height}`,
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
        name: content.slice(0, 26),
        x: Math.round(x),
        y: Math.round(Math.max(0, y)),
        width: Math.round(Math.min(width - 40, Math.max(240, content.length * fontSize * 0.56))),
        height: Math.round(fontSize * 1.5),
        rotation: 0,
        opacity: safeOp,
        visible: true,
        locked: false,
        text: content,
        fontSize: Math.round(fontSize),
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: Number(node.getAttribute('font-weight')) || 500,
        textAlign: 'left',
        fill: fill === 'transparent' ? '#171717' : fill,
        lineHeight: 1.2,
      });
    } else if (tag === 'image') {
      const href = node.getAttribute('href') || node.getAttribute('xlink:href');
      if (!isSafeImageSrc(href)) return;
      elements.push({
        id: createId('svg-img'),
        type: 'image',
        name: `Image SVG ${idx + 1}`,
        x: Math.round(parseFloat(node.getAttribute('x') || '0')),
        y: Math.round(parseFloat(node.getAttribute('y') || '0')),
        width: Math.max(20, Math.round(parseFloat(node.getAttribute('width') || '300'))),
        height: Math.max(20, Math.round(parseFloat(node.getAttribute('height') || '300'))),
        rotation: 0,
        opacity: safeOp,
        visible: true,
        locked: false,
        src: href,
        objectFit: 'contain',
      });
    }
  });

  return { width, height, elements, backgroundColor };
}

function readImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth || 1080, height: img.naturalHeight || 1080 });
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
    note: 'Format non reconnu dans cette version. Exportez en JSON, PSD, SVG, PNG, JPEG ou WebP.',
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
  let reportSummary = info.note;
  let suggestedTitle = file.name.replace(/\.[^.]+$/, '');
  let supportOverride = info.support;

  if (info.format === 'JSON') {
    const text = await file.text();
    const parsed = parseDesignJsonText(text, suggestedTitle);
    suggestedTitle = parsed.title;
    width = parsed.width;
    height = parsed.height;
    backgroundColor = parsed.backgroundColor;
    extractedElements = parsed.elements;
    detectedTextCount = parsed.textCount;
    hasEditableLayers = extractedElements.length > 0;
    reportSummary = `${extractedElements.length} calque(s) reconstruit(s) depuis le fichier JSON (${detectedTextCount} texte(s)). Prêt à modifier dans le Design Studio.`;
  } else if (info.format === 'PSD') {
    try {
      const psdParsed = await parseRealPsd(file);
      width = psdParsed.width;
      height = psdParsed.height;
      extractedElements = psdParsed.elements;
      previewUrl = psdParsed.previewUrl;
      detectedTextCount = psdParsed.textCount;
      hasEditableLayers = extractedElements.length > 0;
      reportSummary =
        psdParsed.warning ||
        `Fichier Adobe Photoshop décodé : ${extractedElements.length} calque(s) récupéré(s) dont ${detectedTextCount} calque(s) texte éditable(s).`;
    } catch (err) {
      supportOverride = 'adapter_required';
      const detail = err instanceof Error ? err.message : 'structure PSD non supportée';
      reportSummary = `Lecture partielle impossible pour ce PSD (${detail}). Exportez-le en PNG ou SVG depuis Photoshop/Photopea pour l’importer immédiatement.`;
    }
  } else if (info.format === 'SVG') {
    const svgText = await file.text();
    const parsed = parseSafeSvg(svgText);
    width = parsed.width;
    height = parsed.height;
    backgroundColor = parsed.backgroundColor;
    extractedElements = parsed.elements;
    detectedTextCount = extractedElements.filter((e) => e.type === 'text').length;
    hasEditableLayers = extractedElements.length > 0;
    previewUrl = sanitizeSvgToDataUrl(svgText);
    reportSummary = `${extractedElements.length} calque(s) vectoriel(s) et texte(s) extrait(s) en toute sécurité depuis le SVG.`;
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
    editableSupport: supportOverride,
    hasEditableLayers,
    estimatedLayers: hasEditableLayers ? extractedElements.length : 1,
    detectedTextRegions: detectedTextCount,
    signatureNote: signature || (info.format === 'JSON' ? 'JSON validé' : 'Extension détectée'),
    reportSummary,
    previewUrl,
    originalPreserved: true,
    createdAt: new Date().toISOString(),
  };

  return { record, extractedElements, backgroundColor, suggestedTitle };
}
