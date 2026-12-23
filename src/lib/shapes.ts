import { DesignElementType } from '../types/studio';

export const STUDIO_FONTS = [
  'Cormorant Garamond',
  'Playfair Display',
  'Plus Jakarta Sans',
  'Inter',
  'Montserrat',
  'Oswald',
  'Lora',
  'IBM Plex Mono',
] as const;

export function getShapePolygonPoints(type: DesignElementType): Array<[number, number]> | null {
  switch (type) {
    case 'triangle':
      return [
        [50, 4],
        [96, 94],
        [4, 94],
      ];
    case 'diamond':
      return [
        [50, 4],
        [96, 50],
        [50, 96],
        [4, 50],
      ];
    case 'pentagon':
      return [
        [50, 4],
        [96, 38],
        [78, 94],
        [22, 94],
        [4, 38],
      ];
    case 'hexagon':
      return [
        [25, 6],
        [75, 6],
        [96, 50],
        [75, 94],
        [25, 94],
        [4, 50],
      ];
    case 'star': {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < 10; i += 1) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 46 : 20;
        pts.push([
          Number((50 + Math.cos(angle) * r).toFixed(1)),
          Number((50 + Math.sin(angle) * r).toFixed(1)),
        ]);
      }
      return pts;
    }
    case 'arrow':
      return [
        [4, 34],
        [62, 34],
        [62, 14],
        [96, 50],
        [62, 86],
        [62, 66],
        [4, 66],
      ];
    default:
      return null;
  }
}

export function polygonPointsToSvgString(pts: Array<[number, number]>): string {
  return pts.map(([x, y]) => `${x},${y}`).join(' ');
}

export function isShapeType(type: DesignElementType): boolean {
  return [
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
  ].includes(type);
}
