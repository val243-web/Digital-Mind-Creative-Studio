import { DesignFormat, DesignFormatId } from '../types/studio';

export const DESIGN_FORMATS: DesignFormat[] = [
  { id: 'ig_square', label: 'Instagram Carré', width: 1080, height: 1080, ratioLabel: '1:1' },
  { id: 'ig_portrait', label: 'Instagram Portrait', width: 1080, height: 1350, ratioLabel: '4:5' },
  { id: 'ig_story', label: 'Instagram Story', width: 1080, height: 1920, ratioLabel: '9:16' },
  { id: 'fb_post', label: 'Publication Facebook', width: 1200, height: 630, ratioLabel: '1.91:1' },
  { id: 'custom', label: 'Dimensions libres', width: 1080, height: 1080, ratioLabel: 'Libre' },
];

export function getFormatById(id: DesignFormatId): DesignFormat {
  return DESIGN_FORMATS.find((f) => f.id === id) ?? DESIGN_FORMATS[0];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function formatDateFr(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeFr(iso: string | null): string {
  if (!iso) return 'Jamais';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function createId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Calcul de contraste WCAG 2.1 entre deux couleurs HEX */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string): number => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 0.5;
    const rgb = [0, 2, 4].map((idx) => {
      const c = parseInt(clean.slice(idx, idx + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  if (url.startsWith('data:image/')) return true;
  if (url.startsWith('data:application/pdf')) return true;
  if (url.startsWith('blob:')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'export';
}
