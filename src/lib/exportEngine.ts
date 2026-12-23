import { jsPDF } from 'jspdf';
import { CarouselSlide, Design, DesignElement, ImageAdjustments } from '../types/studio';
import { slugify } from './formats';
import { getShapePolygonPoints, polygonPointsToSvgString } from './shapes';

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  grayscale: 0,
  sepia: 0,
  blur: 0,
  vignette: 0,
  temperature: 0,
};

export function buildCssFilter(adj?: ImageAdjustments): string {
  if (!adj) return 'none';
  const parts: string[] = [];
  if (adj.brightness !== 100) parts.push(`brightness(${adj.brightness}%)`);
  if (adj.contrast !== 100) parts.push(`contrast(${adj.contrast}%)`);
  if (adj.saturation !== 100) parts.push(`saturate(${adj.saturation}%)`);
  if (adj.hue !== 0) parts.push(`hue-rotate(${adj.hue}deg)`);
  if (adj.grayscale > 0) parts.push(`grayscale(${adj.grayscale}%)`);
  if (adj.sepia > 0) parts.push(`sepia(${adj.sepia}%)`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bleedPx: number
) {
  const m = Math.max(18, bleedPx);
  const len = 28;
  ctx.save();
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 1.5;
  const corners = [
    [m, m],
    [width - m, m],
    [m, height - m],
    [width - m, height - m],
  ];
  corners.forEach(([x, y], i) => {
    const sx = i % 2 === 0 ? -1 : 1;
    const sy = i < 2 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x + sx * 6, y);
    ctx.lineTo(x + sx * (6 + len), y);
    ctx.moveTo(x, y + sy * 6);
    ctx.lineTo(x, y + sy * (6 + len));
    ctx.stroke();
  });
  ctx.restore();
}

export async function renderSceneToCanvas(
  width: number,
  height: number,
  backgroundColor: string,
  elements: DesignElement[],
  options?: {
    scale?: number;
    pageIndicator?: string;
    transparentBg?: boolean;
    showCropMarks?: boolean;
    bleedPx?: number;
  }
): Promise<HTMLCanvasElement> {
  const scale = options?.scale ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(scale, scale);
  if (!options?.transparentBg) {
    ctx.fillStyle = backgroundColor || '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }

  for (const el of elements) {
    if (!el.visible) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, el.opacity ?? 1));
    ctx.globalCompositeOperation =
      el.blendMode && el.blendMode !== 'normal' ? el.blendMode : 'source-over';
    ctx.filter = buildCssFilter(el.adjustments);

    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    ctx.translate(cx, cy);
    if (el.rotation) {
      ctx.rotate((el.rotation * Math.PI) / 180);
    }
    if (el.flipX || el.flipY) {
      ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
    }
    ctx.translate(-el.width / 2, -el.height / 2);

    // Ombre portée configurable
    if (el.shadowEnabled) {
      ctx.shadowColor = el.shadowColor || 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = el.shadowBlur ?? 18;
      ctx.shadowOffsetX = el.shadowX ?? 0;
      ctx.shadowOffsetY = el.shadowY ?? 8;
    }

    // Masque de calque non destructif
    if (el.maskEnabled && el.maskShape && !el.maskInverted) {
      ctx.beginPath();
      if (el.maskShape === 'circle') {
        ctx.ellipse(el.width / 2, el.height / 2, el.width / 2, el.height / 2, 0, 0, Math.PI * 2);
      } else if (el.maskShape === 'rounded') {
        drawRoundedRect(ctx, 0, 0, el.width, el.height, Math.min(el.width, el.height) * 0.16);
      } else {
        ctx.rect(el.width * 0.08, el.height * 0.08, el.width * 0.84, el.height * 0.84);
      }
      ctx.clip();
    }

    const resolveFillStyle = (): string | CanvasGradient | null => {
      if (el.gradientEnabled && el.gradientColor2) {
        const c1 = el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000';
        if (el.gradientType === 'radial') {
          const r = Math.max(el.width, el.height) * 0.6;
          const grad = ctx.createRadialGradient(
            el.width / 2,
            el.height / 2,
            0,
            el.width / 2,
            el.height / 2,
            r
          );
          grad.addColorStop(0, c1);
          grad.addColorStop(1, el.gradientColor2);
          return grad;
        }
        const angleRad = ((el.gradientAngle ?? 135) * Math.PI) / 180;
        const dx = Math.cos(angleRad) * el.width * 0.5;
        const dy = Math.sin(angleRad) * el.height * 0.5;
        const grad = ctx.createLinearGradient(
          el.width / 2 - dx,
          el.height / 2 - dy,
          el.width / 2 + dx,
          el.height / 2 + dy
        );
        grad.addColorStop(0, c1);
        grad.addColorStop(1, el.gradientColor2);
        return grad;
      }
      if (!el.fill || el.fill === 'transparent') return null;
      return el.fill;
    };

    const applyStroke = () => {
      if (!el.stroke || (el.strokeWidth ?? 0) <= 0) return;
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = el.stroke;
      ctx.lineWidth = el.strokeWidth ?? 1;
      if (el.strokeDash === 'dashed') ctx.setLineDash([12, 8]);
      else if (el.strokeDash === 'dotted') ctx.setLineDash([3, 6]);
      ctx.stroke();
      ctx.restore();
    };

    const polyPts = getShapePolygonPoints(el.type);
    if (el.type === 'rect') {
      drawRoundedRect(ctx, 0, 0, el.width, el.height, el.frameShape === 'circle' ? Math.min(el.width, el.height) / 2 : el.borderRadius ?? 0);
      if (el.isFrame && el.src) {
        const img = await loadImage(el.src);
        if (img) {
          ctx.save();
          ctx.clip();
          const ratio = Math.max(el.width / img.width, el.height / img.height);
          const sw = el.width / ratio;
          const sh = el.height / ratio;
          ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, el.width, el.height);
          ctx.restore();
        }
      } else {
        const fillStyle = resolveFillStyle();
        if (fillStyle) {
          ctx.fillStyle = fillStyle;
          ctx.fill();
        }
      }
      applyStroke();
    } else if (el.type === 'circle') {
      ctx.beginPath();
      ctx.ellipse(el.width / 2, el.height / 2, el.width / 2, el.height / 2, 0, 0, Math.PI * 2);
      const fillStyle = resolveFillStyle();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      applyStroke();
    } else if (polyPts) {
      ctx.beginPath();
      polyPts.forEach(([px, py], i) => {
        const x = (px / 100) * el.width;
        const y = (py / 100) * el.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      const fillStyle = resolveFillStyle();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      applyStroke();
    } else if (el.type === 'path' && el.svgPathData) {
      const p2d = new Path2D(el.svgPathData);
      ctx.save();
      const vb = (el.svgViewBox || '0 0 100 100').split(/[\s,]+/).map(Number);
      const vw = vb[2] > 0 ? vb[2] : 100;
      const vh = vb[3] > 0 ? vb[3] : 100;
      ctx.scale(el.width / vw, el.height / vh);
      const fillStyle = resolveFillStyle();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill(p2d);
      }
      if (el.stroke && (el.strokeWidth ?? 0) > 0) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = (el.strokeWidth ?? 2) * (vw / el.width);
        ctx.stroke(p2d);
      }
      ctx.restore();
    } else if (el.type === 'line') {
      ctx.save();
      ctx.strokeStyle = el.fill || '#171717';
      ctx.lineWidth = Math.max(2, el.height);
      if (el.strokeDash === 'dashed') ctx.setLineDash([16, 10]);
      else if (el.strokeDash === 'dotted') ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(0, el.height / 2);
      ctx.lineTo(el.width, el.height / 2);
      ctx.stroke();
      ctx.restore();
    } else if (el.type === 'brush' && el.brushPoints && el.brushPoints.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = el.brushTool === 'eraser' ? (backgroundColor || '#FFFFFF') : (el.fill || '#4F0000');
      ctx.lineWidth = el.brushSize ?? 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      el.brushPoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    } else if (el.type === 'image' && el.src) {
      const img = await loadImage(el.src);
      if (img) {
        drawRoundedRect(ctx, 0, 0, el.width, el.height, el.borderRadius ?? 0);
        ctx.clip();
        if (el.objectFit === 'contain') {
          const ratio = Math.min(el.width / img.width, el.height / img.height);
          const drawW = img.width * ratio;
          const drawH = img.height * ratio;
          ctx.drawImage(img, (el.width - drawW) / 2, (el.height - drawH) / 2, drawW, drawH);
        } else {
          const ratio = Math.max(el.width / img.width, el.height / img.height);
          const drawW = img.width * ratio;
          const drawH = img.height * ratio;
          ctx.drawImage(img, (el.width - drawW) / 2, (el.height - drawH) / 2, drawW, drawH);
        }
        // Teinte de température subtile
        if (el.adjustments?.temperature) {
          ctx.filter = 'none';
          const temp = el.adjustments.temperature;
          ctx.fillStyle = temp > 0 ? `rgba(255,140,40,${temp / 260})` : `rgba(60,130,255,${Math.abs(temp) / 260})`;
          ctx.fillRect(0, 0, el.width, el.height);
        }
        // Vignette non destructive
        if (el.adjustments?.vignette && el.adjustments.vignette > 0) {
          ctx.filter = 'none';
          const grad = ctx.createRadialGradient(
            el.width / 2,
            el.height / 2,
            Math.min(el.width, el.height) * 0.25,
            el.width / 2,
            el.height / 2,
            Math.max(el.width, el.height) * 0.72
          );
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, el.adjustments.vignette / 110)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, el.width, el.height);
        }
      } else {
        ctx.fillStyle = '#E5E5E5';
        ctx.fillRect(0, 0, el.width, el.height);
      }
    } else if (el.type === 'icon') {
      ctx.strokeStyle = el.fill || '#4F0000';
      ctx.fillStyle = el.fill || '#4F0000';
      ctx.lineWidth = Math.max(2, el.width * 0.05);
      const s = Math.min(el.width, el.height);
      const ox = (el.width - s) / 2;
      const oy = (el.height - s) / 2;
      if (el.iconName === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(ox + s / 2, oy + 4);
        ctx.lineTo(ox + s - 4, oy + s / 2);
        ctx.lineTo(ox + s / 2, oy + s - 4);
        ctx.lineTo(ox + 4, oy + s / 2);
        ctx.closePath();
        ctx.stroke();
      } else if (el.iconName === 'arrow-right') {
        ctx.beginPath();
        ctx.moveTo(ox + 4, oy + s / 2);
        ctx.lineTo(ox + s - 8, oy + s / 2);
        ctx.moveTo(ox + s * 0.6, oy + s * 0.25);
        ctx.lineTo(ox + s - 6, oy + s / 2);
        ctx.lineTo(ox + s * 0.6, oy + s * 0.75);
        ctx.stroke();
      } else if (el.iconName === 'circle-dot') {
        ctx.beginPath();
        ctx.arc(ox + s / 2, oy + s / 2, s * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ox + s / 2, oy + s / 2, s * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (el.iconName === 'quote') {
        ctx.font = `700 ${s * 0.9}px "Cormorant Garamond", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('“', ox + s / 2, oy + s * 0.6);
      } else if (el.iconName === 'frame') {
        ctx.strokeRect(ox + 4, oy + 4, s - 8, s - 8);
        ctx.strokeRect(ox + s * 0.2, oy + s * 0.2, s * 0.6, s * 0.6);
      } else {
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const angle = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? s * 0.45 : s * 0.18;
          const px = ox + s / 2 + Math.cos(angle) * r;
          const py = oy + s / 2 + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    } else if (el.type === 'text' && el.text) {
      const displayText = el.textTransform === 'uppercase' ? el.text.toUpperCase() : el.text;
      if (el.textBackground) {
        ctx.fillStyle = el.textBackground;
        ctx.fillRect(0, 0, el.width, el.height);
      }
      const fontSize = el.fontSize ?? 42;
      const fontFamily = el.fontFamily || 'Plus Jakarta Sans';
      const fontWeight = el.fontWeight ?? 400;
      const fontStyle = el.fontStyle ?? 'normal';
      const lineHeight = (el.lineHeight ?? 1.2) * fontSize;
      ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
      ctx.fillStyle = el.fill || '#171717';
      ctx.textBaseline = 'top';
      ctx.textAlign = el.textAlign || 'left';
      if (el.textShadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.32)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
      }

      const lines = wrapTextLines(ctx, displayText, el.width);
      const startX =
        el.textAlign === 'center' ? el.width / 2 : el.textAlign === 'right' ? el.width : 0;

      lines.forEach((line, idx) => {
        const ly = idx * lineHeight;
        if (el.textOutlineWidth && el.textOutlineWidth > 0 && el.textOutlineColor) {
          ctx.strokeStyle = el.textOutlineColor;
          ctx.lineWidth = el.textOutlineWidth;
          ctx.strokeText(line, startX, ly);
        }
        ctx.fillText(line, startX, ly);
        if (el.textUnderline) {
          const w = ctx.measureText(line).width;
          const ux =
            el.textAlign === 'center' ? startX - w / 2 : el.textAlign === 'right' ? startX - w : startX;
          ctx.fillRect(ux, ly + fontSize * 1.05, w, Math.max(2, fontSize * 0.055));
        }
      });
    }

    ctx.restore();
  }

  if (options?.showCropMarks) {
    drawCropMarks(ctx, width, height, options.bleedPx ?? 35);
  }

  if (options?.pageIndicator) {
    ctx.save();
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillStyle =
      backgroundColor === '#171717' || backgroundColor === '#4F0000'
        ? 'rgba(255,255,255,0.75)'
        : 'rgba(23,23,23,0.6)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(options.pageIndicator, width - 56, height - 48);
    ctx.restore();
  }

  return canvas;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSvgMarkup(
  width: number,
  height: number,
  backgroundColor: string,
  elements: DesignElement[]
): string {
  const nodes = elements
    .filter((el) => el.visible)
    .map((el) => {
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      const transform = el.rotation ? ` transform="rotate(${el.rotation} ${cx} ${cy})"` : '';
      const opacity = ` opacity="${el.opacity ?? 1}"`;

      if (el.type === 'rect') {
        return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="${el.borderRadius ?? 0}" fill="${el.fill || 'none'}" stroke="${el.stroke || 'none'}" stroke-width="${el.strokeWidth ?? 0}"${opacity}${transform} />`;
      }
      if (el.type === 'circle') {
        return `<ellipse cx="${cx}" cy="${cy}" rx="${el.width / 2}" ry="${el.height / 2}" fill="${el.fill || 'none'}" stroke="${el.stroke || 'none'}" stroke-width="${el.strokeWidth ?? 0}"${opacity}${transform} />`;
      }
      const polyPts = getShapePolygonPoints(el.type);
      if (polyPts) {
        const scaled = polyPts.map(([px, py]): [number, number] => [
          Number((el.x + (px / 100) * el.width).toFixed(1)),
          Number((el.y + (py / 100) * el.height).toFixed(1)),
        ]);
        return `<polygon points="${polygonPointsToSvgString(scaled)}" fill="${el.fill || 'none'}" stroke="${el.stroke || 'none'}" stroke-width="${el.strokeWidth ?? 0}"${opacity}${transform} />`;
      }
      if (el.type === 'path' && el.svgPathData) {
        return `<svg x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" viewBox="${escapeXml(el.svgViewBox || '0 0 100 100')}"${opacity}><path d="${escapeXml(el.svgPathData)}" fill="${el.fill || 'none'}" stroke="${el.stroke || 'none'}" stroke-width="${el.strokeWidth ?? 0}" /></svg>`;
      }
      if (el.type === 'line') {
        return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${Math.max(2, el.height)}" fill="${el.fill || '#171717'}"${opacity}${transform} />`;
      }
      if (el.type === 'brush' && el.brushPoints && el.brushPoints.length > 1) {
        const d = el.brushPoints
          .map((pt, i) => `${i === 0 ? 'M' : 'L'}${el.x + pt.x} ${el.y + pt.y}`)
          .join(' ');
        return `<path d="${d}" fill="none" stroke="${el.fill || '#4F0000'}" stroke-width="${el.brushSize ?? 12}" stroke-linecap="round" stroke-linejoin="round"${opacity} />`;
      }
      if (el.type === 'text') {
        const fontSize = el.fontSize ?? 42;
        const lineHeight = fontSize * (el.lineHeight ?? 1.2);
        const anchor =
          el.textAlign === 'center' ? 'middle' : el.textAlign === 'right' ? 'end' : 'start';
        const tx =
          el.textAlign === 'center' ? cx : el.textAlign === 'right' ? el.x + el.width : el.x;
        const lines = (el.text || '').split('\n');
        const tspans = lines
          .map(
            (line, i) =>
              `<tspan x="${tx}" dy="${i === 0 ? fontSize : lineHeight}">${escapeXml(line)}</tspan>`
          )
          .join('');
        return `<text font-family="${escapeXml(el.fontFamily || 'Plus Jakarta Sans')}, sans-serif" font-size="${fontSize}" font-weight="${el.fontWeight ?? 400}" font-style="${el.fontStyle || 'normal'}" fill="${el.fill || '#171717'}" text-anchor="${anchor}" y="${el.y}"${opacity}${transform}>${tspans}</text>`;
      }
      if (el.type === 'image' && el.src) {
        return `<image href="${escapeXml(el.src)}" x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" preserveAspectRatio="${el.objectFit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}"${opacity}${transform} />`;
      }
      return '';
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  <rect width="${width}" height="${height}" fill="${backgroundColor || '#FFFFFF'}" />\n  ${nodes}\n</svg>`;
}

export function estimateExportSizeKb(
  width: number,
  height: number,
  format: 'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF',
  quality: number,
  scale = 1
): number {
  const pixels = width * scale * height * scale;
  if (format === 'SVG') return 18;
  if (format === 'PNG') return Math.round((pixels * 0.65) / 1024);
  if (format === 'WebP') return Math.round((pixels * 0.16 * (quality / 100)) / 1024);
  if (format === 'PDF') return Math.round((pixels * 0.28 * (quality / 100)) / 1024);
  return Math.round((pixels * 0.24 * (quality / 100)) / 1024);
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, filename);
}

export function exportDesignAsJson(design: Design) {
  const payload = {
    application: 'Digital Mind Creative Studio',
    format: 'dmcs-design-v3',
    exportedAt: new Date().toISOString(),
    design: {
      title: design.title,
      formatId: design.formatId,
      width: design.width,
      height: design.height,
      backgroundColor: design.backgroundColor,
      dpi: design.dpi ?? 72,
      colorProfile: design.colorProfile ?? 'RGB',
      bleedPx: design.bleedPx ?? 0,
      showCropMarks: Boolean(design.showCropMarks),
      tags: design.tags,
      elements: design.elements,
    },
  };
  downloadJson(payload, `${slugify(design.title)}.design.json`);
}

export async function exportScene(params: {
  title: string;
  format: 'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF';
  width: number;
  height: number;
  backgroundColor: string;
  elements: DesignElement[];
  quality?: number;
  scale?: number;
  transparentBg?: boolean;
  showCropMarks?: boolean;
  bleedPx?: number;
}) {
  const {
    title,
    format,
    width,
    height,
    backgroundColor,
    elements,
    quality = 0.92,
    scale = 1,
    transparentBg = false,
    showCropMarks = false,
    bleedPx = 35,
  } = params;
  const baseName = slugify(title);

  if (format === 'SVG') {
    const svg = buildSvgMarkup(width, height, backgroundColor, elements);
    triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`);
    return;
  }

  const canvas = await renderSceneToCanvas(width, height, backgroundColor, elements, {
    scale,
    transparentBg: format === 'PNG' || format === 'WebP' ? transparentBg : false,
    showCropMarks,
    bleedPx,
  });

  if (format === 'PDF') {
    const orientation = width >= height ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
      orientation,
      unit: 'px',
      format: [width, height],
    });
    const imgData = canvas.toDataURL('image/jpeg', Math.min(1, Math.max(0.5, quality)));
    pdf.addImage(imgData, 'JPEG', 0, 0, width, height);
    pdf.save(`${baseName}.pdf`);
    return;
  }

  const mime =
    format === 'JPEG' ? 'image/jpeg' : format === 'WebP' ? 'image/webp' : 'image/png';
  const ext = format === 'JPEG' ? 'jpg' : format === 'WebP' ? 'webp' : 'png';
  await new Promise<void>((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) triggerDownload(blob, `${baseName}.${ext}`);
        resolve();
      },
      mime,
      quality
    );
  });
}

export async function exportCarouselPdf(
  title: string,
  width: number,
  height: number,
  slides: CarouselSlide[],
  showPageNumber: boolean,
  quality = 0.92
) {
  const pdf = new jsPDF({
    orientation: width >= height ? 'landscape' : 'portrait',
    unit: 'px',
    format: [width, height],
  });

  for (let i = 0; i < slides.length; i += 1) {
    const slide = slides[i];
    if (i > 0) pdf.addPage([width, height], width >= height ? 'landscape' : 'portrait');
    const indicator = showPageNumber
      ? `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`
      : undefined;
    const canvas = await renderSceneToCanvas(width, height, slide.backgroundColor, slide.elements, {
      scale: 1,
      pageIndicator: indicator,
    });
    const imgData = canvas.toDataURL('image/jpeg', quality);
    pdf.addImage(imgData, 'JPEG', 0, 0, width, height);
  }

  pdf.save(`${slugify(title)}-carrousel.pdf`);
}

export async function exportCarouselPngSequence(
  title: string,
  width: number,
  height: number,
  slides: CarouselSlide[],
  showPageNumber: boolean
) {
  const baseName = slugify(title);
  for (let i = 0; i < slides.length; i += 1) {
    const slide = slides[i];
    const indicator = showPageNumber
      ? `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`
      : undefined;
    const canvas = await renderSceneToCanvas(width, height, slide.backgroundColor, slide.elements, {
      scale: 1,
      pageIndicator: indicator,
    });
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, `${baseName}-slide-${String(i + 1).padStart(2, '0')}.png`);
        }
        setTimeout(resolve, 180);
      }, 'image/png');
    });
  }
}
