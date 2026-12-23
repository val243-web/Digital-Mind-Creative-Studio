import React, { useEffect, useRef, useState } from 'react';
import { BrushPoint, DesignElement, DesignElementType, ImageAdjustments } from '../../types/studio';
import { createId } from '../../lib/formats';
import { buildCssFilter, DEFAULT_ADJUSTMENTS } from '../../lib/exportEngine';
import { getShapePolygonPoints, polygonPointsToSvgString } from '../../lib/shapes';
import { isSelectionTool, isShapeDrawTool, isStrokeTool, StudioTool } from './photoshopTools';

export type { StudioTool } from './photoshopTools';

export interface SelectionMarquee {
  kind: 'rect' | 'ellipse' | 'poly';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: BrushPoint[];
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SliceLine {
  id: string;
  axis: 'x' | 'y';
  pos: number;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const HANDLE_CURSORS: Record<HandleDir, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

const HANDLE_POS: Record<HandleDir, React.CSSProperties> = {
  nw: { top: -6, left: -6 },
  n: { top: -6, left: '50%', marginLeft: -6 },
  ne: { top: -6, right: -6 },
  e: { top: '50%', right: -6, marginTop: -6 },
  se: { bottom: -6, right: -6 },
  s: { bottom: -6, left: '50%', marginLeft: -6 },
  sw: { bottom: -6, left: -6 },
  w: { top: '50%', left: -6, marginTop: -6 },
};

export interface CanvasStageProps {
  width: number;
  height: number;
  backgroundColor: string;
  elements: DesignElement[];
  selectedId: string | null;
  zoom: number;
  showGrid: boolean;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<DesignElement>) => void;
  onCommitHistory: (label?: string) => void;
  // Props optionnelles V3 / Photoshop (rétrocompatibles avec CarouselStudioView)
  showRulers?: boolean;
  showCropMarks?: boolean;
  bleedPx?: number;
  activeTool?: StudioTool;
  brushColor?: string;
  secondaryColor?: string;
  brushSize?: number;
  brushOpacity?: number;
  gradientType?: 'linear' | 'radial';
  quickMaskMode?: boolean;
  viewRotation?: number;
  selection?: SelectionMarquee | null;
  cropRect?: CropRect | null;
  slices?: SliceLine[];
  cloneSource?: BrushPoint | null;
  onSetSelection?: (sel: SelectionMarquee | null) => void;
  onSetCropRect?: (rect: CropRect | null) => void;
  onAddSlice?: (slice: SliceLine) => void;
  onSetCloneSource?: (pt: BrushPoint) => void;
  onAddElement?: (el: DesignElement, label?: string) => void;
  onAddBrushElement?: (el: DesignElement) => void;
  onDeleteElement?: (id: string) => void;
  onPickColor?: (hex: string) => void;
  onChangeBackground?: (hex: string) => void;
  onZoomChange?: (nextZoom: number) => void;
  onViewRotationChange?: (nextDeg: number) => void;
  onHistoryRestoreElement?: (id: string) => void;
  onStatusMessage?: (msg: string) => void;
  onToolCompleteSwitch?: (tool: StudioTool) => void;
}

const SHAPE_TOOL_TO_TYPE: Record<string, { type: DesignElementType; name: string; borderRadius?: number }> = {
  rect_shape: { type: 'rect', name: 'Rectangle' },
  rounded_shape: { type: 'rect', name: 'Rectangle arrondi', borderRadius: 28 },
  ellipse_shape: { type: 'circle', name: 'Ellipse' },
  triangle_shape: { type: 'triangle', name: 'Triangle' },
  diamond_shape: { type: 'diamond', name: 'Losange' },
  pentagon_shape: { type: 'pentagon', name: 'Pentagone' },
  hexagon_shape: { type: 'hexagon', name: 'Hexagone' },
  star_shape: { type: 'star', name: 'Étoile' },
  arrow_shape: { type: 'arrow', name: 'Flèche' },
  line_shape: { type: 'line', name: 'Trait' },
};

export const DesignCanvasStage: React.FC<CanvasStageProps> = ({
  width,
  height,
  backgroundColor,
  elements,
  selectedId,
  zoom,
  showGrid,
  onSelect,
  onUpdateElement,
  onCommitHistory,
  showRulers = false,
  showCropMarks = false,
  bleedPx = 35,
  activeTool = 'move',
  brushColor = '#4F0000',
  secondaryColor = '#FFFFFF',
  brushSize = 14,
  brushOpacity = 1,
  gradientType = 'linear',
  quickMaskMode = false,
  viewRotation = 0,
  selection = null,
  cropRect = null,
  slices = [],
  cloneSource = null,
  onSetSelection,
  onSetCropRect,
  onAddSlice,
  onSetCloneSource,
  onAddElement,
  onAddBrushElement,
  onDeleteElement,
  onPickColor,
  onChangeBackground,
  onZoomChange,
  onViewRotationChange,
  onHistoryRestoreElement,
  onStatusMessage,
  onToolCompleteSwitch,
}) => {
  const dragRef = useRef<{
    mode: 'move' | 'resize' | 'rotate' | 'crop_move' | 'crop_resize' | 'pan' | 'rotate_view';
    id?: string;
    dir?: HandleDir;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origRot: number;
    centerX: number;
    centerY: number;
    scrollLeft?: number;
    scrollTop?: number;
    moved: boolean;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [guideV, setGuideV] = useState(false);
  const [guideH, setGuideH] = useState(false);
  const [draftPoints, setDraftPoints] = useState<BrushPoint[] | null>(null);
  const [draftBox, setDraftBox] = useState<{ start: BrushPoint; cur: BrushPoint } | null>(null);
  const [penPoints, setPenPoints] = useState<BrushPoint[]>([]);
  const [polyLassoPoints, setPolyLassoPoints] = useState<BrushPoint[]>([]);
  const [rulerMeasure, setRulerMeasure] = useState<{ a: BrushPoint; b: BrushPoint } | null>(null);
  const [gradientLine, setGradientLine] = useState<{ a: BrushPoint; b: BrushPoint } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [hudText, setHudText] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<BrushPoint | null>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') setSpacePressed(true);
      if (e.key === 'Enter') {
        if (penPoints.length >= 2) {
          commitPenPath(false);
        } else if (polyLassoPoints.length >= 3) {
          commitPolyLasso();
        }
      }
      if (e.key === 'Escape') {
        setPenPoints([]);
        setPolyLassoPoints([]);
        setRulerMeasure(null);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  // Reset unfinished pen/lasso when switching tools
  useEffect(() => {
    if (activeTool !== 'pen') setPenPoints([]);
    if (activeTool !== 'poly_lasso') setPolyLassoPoints([]);
    if (activeTool !== 'ruler') setRulerMeasure(null);
  }, [activeTool]);

  const effectiveTool: StudioTool = spacePressed ? 'hand' : activeTool;
  const displayScale = Math.min(0.48, 560 / Math.max(width, height)) * zoom;
  const displayW = width * displayScale;
  const displayH = height * displayScale;

  const isTransformTool =
    effectiveTool === 'move' ||
    effectiveTool === 'artboard' ||
    effectiveTool === 'path_select' ||
    effectiveTool === 'direct_select';

  const getLogicalPoint = (clientX: number, clientY: number): BrushPoint | null => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.round((clientX - rect.left) / displayScale),
      y: Math.round((clientY - rect.top) / displayScale),
    };
  };

  const commitPenPath = (closed: boolean) => {
    if (penPoints.length < 2 || (!onAddElement && !onAddBrushElement)) {
      setPenPoints([]);
      return;
    }
    const minX = Math.min(...penPoints.map((p) => p.x));
    const minY = Math.min(...penPoints.map((p) => p.y));
    const maxX = Math.max(...penPoints.map((p) => p.x));
    const maxY = Math.max(...penPoints.map((p) => p.y));
    const w = Math.max(24, maxX - minX);
    const h = Math.max(24, maxY - minY);
    const d = penPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x - minX} ${p.y - minY}`)
      .join(' ') + (closed ? ' Z' : '');

    const el: DesignElement = {
      id: createId('el'),
      type: 'path',
      name: closed ? 'Forme plume' : 'Tracé plume',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.round(w),
      height: Math.round(h),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: closed ? brushColor : 'transparent',
      stroke: secondaryColor !== '#FFFFFF' ? secondaryColor : brushColor,
      strokeWidth: 4,
      svgPathData: d,
      svgViewBox: `0 0 ${Math.round(w)} ${Math.round(h)}`,
    };
    if (onAddElement) onAddElement(el, el.name);
    else onAddBrushElement?.(el);
    setPenPoints([]);
    onStatusMessage?.(closed ? 'Tracé vectoriel fermé créé.' : 'Tracé vectoriel créé.');
  };

  const commitPolyLasso = () => {
    if (polyLassoPoints.length < 3 || !onSetSelection) {
      setPolyLassoPoints([]);
      return;
    }
    const minX = Math.min(...polyLassoPoints.map((p) => p.x));
    const minY = Math.min(...polyLassoPoints.map((p) => p.y));
    const maxX = Math.max(...polyLassoPoints.map((p) => p.x));
    const maxY = Math.max(...polyLassoPoints.map((p) => p.y));
    onSetSelection({
      kind: 'poly',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(8, Math.round(maxX - minX)),
      height: Math.max(8, Math.round(maxY - minY)),
      points: polyLassoPoints,
    });
    setPolyLassoPoints([]);
    onStatusMessage?.('Sélection polygonale active.');
  };

  const applyLayerAdjustmentDelta = (el: DesignElement, tool: StudioTool) => {
    const cur: ImageAdjustments = { ...DEFAULT_ADJUSTMENTS, ...(el.adjustments ?? {}) };
    if (tool === 'blur_tool') {
      cur.blur = Math.min(24, cur.blur + 2);
      onStatusMessage?.(`Flou : ${cur.blur} px`);
    } else if (tool === 'sharpen_tool') {
      cur.contrast = Math.min(200, cur.contrast + 12);
      onStatusMessage?.(`Netteté/Contraste : ${cur.contrast}%`);
    } else if (tool === 'dodge') {
      cur.brightness = Math.min(200, cur.brightness + 12);
      onStatusMessage?.(`Densité - (éclairci) : ${cur.brightness}%`);
    } else if (tool === 'burn') {
      cur.brightness = Math.max(20, cur.brightness - 12);
      onStatusMessage?.(`Densité + (assombri) : ${cur.brightness}%`);
    } else if (tool === 'sponge') {
      cur.saturation = Math.min(200, cur.saturation + 18);
      onStatusMessage?.(`Saturation : ${cur.saturation}%`);
    }
    onUpdateElement(el.id, { adjustments: cur });
    onCommitHistory(`Retouche ${tool}`);
  };

  const handleViewportPointerDown = (e: React.PointerEvent) => {
    if (effectiveTool === 'hand' && viewportRef.current) {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: 0,
        origY: 0,
        origW: 0,
        origH: 0,
        origRot: 0,
        centerX: 0,
        centerY: 0,
        scrollLeft: viewportRef.current.scrollLeft,
        scrollTop: viewportRef.current.scrollTop,
        moved: false,
      };
      return;
    }
    if (effectiveTool === 'rotate_view') {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'rotate_view',
        startX: e.clientX,
        startY: e.clientY,
        origX: 0,
        origY: 0,
        origW: 0,
        origH: 0,
        origRot: viewRotation,
        centerX: 0,
        centerY: 0,
        moved: false,
      };
      return;
    }
    if (isTransformTool) {
      setEditingTextId(null);
      onSelect(null);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (effectiveTool === 'hand' || effectiveTool === 'rotate_view') return;
    const pt = getLogicalPoint(e.clientX, e.clientY);
    if (!pt) return;

    // Zoom tool
    if (effectiveTool === 'zoom_tool') {
      e.stopPropagation();
      const next = e.altKey
        ? Math.max(0.3, Number((zoom - 0.2).toFixed(2)))
        : Math.min(3.0, Number((zoom + 0.2).toFixed(2)));
      onZoomChange?.(next);
      setHudText(`Zoom ${Math.round(next * 100)}%`);
      window.setTimeout(() => setHudText(null), 900);
      return;
    }

    // Clone stamp Alt+Click sets source
    if (effectiveTool === 'clone_stamp' && e.altKey) {
      e.stopPropagation();
      onSetCloneSource?.(pt);
      onStatusMessage?.(`Source du tampon définie (${pt.x}, ${pt.y}).`);
      return;
    }

    // Slice tool
    if (effectiveTool === 'slice') {
      e.stopPropagation();
      const axis = e.shiftKey ? 'x' : 'y';
      onAddSlice?.({ id: createId('sl'), axis, pos: axis === 'x' ? pt.x : pt.y });
      onStatusMessage?.(`Tranche ${axis === 'x' ? 'verticale' : 'horizontale'} ajoutée à ${axis === 'x' ? pt.x : pt.y} px.`);
      return;
    }

    // Ruler tool
    if (effectiveTool === 'ruler') {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setRulerMeasure({ a: pt, b: pt });
      return;
    }

    // Gradient drag tool
    if (effectiveTool === 'gradient') {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setGradientLine({ a: pt, b: pt });
      return;
    }

    // Paint bucket on background
    if (effectiveTool === 'paint_bucket') {
      e.stopPropagation();
      onChangeBackground?.(brushColor);
      onStatusMessage?.(`Arrière-plan rempli avec ${brushColor}.`);
      return;
    }

    // Eyedropper on background
    if (effectiveTool === 'eyedropper') {
      e.stopPropagation();
      onPickColor?.(backgroundColor);
      return;
    }

    // Pen click-by-click vector builder
    if (effectiveTool === 'pen') {
      e.stopPropagation();
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) < 28) {
          commitPenPath(true);
          return;
        }
      }
      setPenPoints((prev) => [...prev, pt]);
      return;
    }

    // Polygonal lasso click-by-click
    if (effectiveTool === 'poly_lasso') {
      e.stopPropagation();
      if (polyLassoPoints.length >= 3) {
        const first = polyLassoPoints[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) < 28) {
          commitPolyLasso();
          return;
        }
      }
      setPolyLassoPoints((prev) => [...prev, pt]);
      return;
    }

    // Text creation on click
    if (effectiveTool === 'text_h' || effectiveTool === 'text_v') {
      e.stopPropagation();
      const isVertical = effectiveTool === 'text_v';
      const newText: DesignElement = {
        id: createId('el'),
        type: 'text',
        name: isVertical ? 'Texte vertical' : 'Texte',
        x: Math.max(0, Math.min(width - 120, pt.x)),
        y: Math.max(0, Math.min(height - 80, pt.y)),
        width: isVertical ? 96 : Math.min(540, width - pt.x - 24),
        height: isVertical ? 420 : 110,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: isVertical ? 'TEXTE' : 'Nouveau texte',
        verticalText: isVertical,
        fontSize: 56,
        fontFamily: 'Cormorant Garamond',
        fontWeight: 600,
        textAlign: isVertical ? 'center' : 'left',
        fill: brushColor,
        lineHeight: 1.15,
      };
      if (onAddElement) onAddElement(newText, 'Nouveau texte');
      setEditingTextId(newText.id);
      onToolCompleteSwitch?.('move');
      return;
    }

    // Freeform pen or brush/stroke tools
    if (isStrokeTool(effectiveTool) || effectiveTool === 'freeform_pen' || effectiveTool === 'lasso' || effectiveTool === 'mag_lasso') {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDraftPoints([pt]);
      return;
    }

    // Marquee, Object Select, Shape drawing, Frame
    if (
      effectiveTool === 'rect_marquee' ||
      effectiveTool === 'ellipse_marquee' ||
      effectiveTool === 'row_marquee' ||
      effectiveTool === 'col_marquee' ||
      effectiveTool === 'object_select' ||
      effectiveTool === 'quick_select' ||
      effectiveTool === 'frame' ||
      isShapeDrawTool(effectiveTool)
    ) {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      if (effectiveTool === 'row_marquee') {
        onSetSelection?.({ kind: 'rect', x: 0, y: Math.max(0, pt.y - 24), width, height: 48 });
        onStatusMessage?.('Sélection en rangée horizontale active.');
        return;
      }
      if (effectiveTool === 'col_marquee') {
        onSetSelection?.({ kind: 'rect', x: Math.max(0, pt.x - 24), y: 0, width: 48, height });
        onStatusMessage?.('Sélection en colonne verticale active.');
        return;
      }
      setDraftBox({ start: pt, cur: pt });
      return;
    }

    // Magic wand on background
    if (effectiveTool === 'magic_wand') {
      e.stopPropagation();
      onSetSelection?.({ kind: 'rect', x: 0, y: 0, width, height });
      onStatusMessage?.('Arrière-plan sélectionné par baguette magique.');
      return;
    }

    // Crop initialization if missing
    if (effectiveTool === 'crop' && !cropRect) {
      onSetCropRect?.({
        x: Math.round(width * 0.08),
        y: Math.round(height * 0.08),
        width: Math.round(width * 0.84),
        height: Math.round(height * 0.84),
      });
      return;
    }

    setEditingTextId(null);
    onSelect(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const pt = getLogicalPoint(e.clientX, e.clientY);
    if (pt) setHoverPoint(pt);

    if (rulerMeasure && pt) {
      setRulerMeasure({ a: rulerMeasure.a, b: pt });
      const dist = Math.round(Math.hypot(pt.x - rulerMeasure.a.x, pt.y - rulerMeasure.a.y));
      const ang = Math.round((Math.atan2(pt.y - rulerMeasure.a.y, pt.x - rulerMeasure.a.x) * 180) / Math.PI);
      setHudText(`L ${dist} px · ${ang}°`);
      return;
    }

    if (gradientLine && pt) {
      setGradientLine({ a: gradientLine.a, b: pt });
      const ang = Math.round((Math.atan2(pt.y - gradientLine.a.y, pt.x - gradientLine.a.x) * 180) / Math.PI);
      setHudText(`Dégradé ${ang}°`);
      return;
    }

    if (draftBox && pt) {
      setDraftBox({ start: draftBox.start, cur: pt });
      const w = Math.abs(pt.x - draftBox.start.x);
      const h = Math.abs(pt.y - draftBox.start.y);
      setHudText(`${Math.round(w)} × ${Math.round(h)} px`);
      return;
    }

    if (draftPoints && pt) {
      const last = draftPoints[draftPoints.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 4) {
        const nextPt =
          effectiveTool === 'mag_lasso'
            ? {
                x: Math.abs(pt.x - width / 2) < 18 ? Math.round(width / 2) : pt.x,
                y: Math.abs(pt.y - height / 2) < 18 ? Math.round(height / 2) : pt.y,
              }
            : pt;
        setDraftPoints((prev) => (prev ? [...prev, nextPt] : [nextPt]));
      }
    }
  };

  const handleStagePointerUp = () => {
    // Finish ruler measurement
    if (rulerMeasure) {
      const dist = Math.round(Math.hypot(rulerMeasure.b.x - rulerMeasure.a.x, rulerMeasure.b.y - rulerMeasure.a.y));
      const ang = Math.round((Math.atan2(rulerMeasure.b.y - rulerMeasure.a.y, rulerMeasure.b.x - rulerMeasure.a.x) * 180) / Math.PI);
      onStatusMessage?.(`Mesure : ${dist} px (ΔX ${rulerMeasure.b.x - rulerMeasure.a.x}, ΔY ${rulerMeasure.b.y - rulerMeasure.a.y}, ${ang}°).`);
      return;
    }

    // Finish gradient drag
    if (gradientLine) {
      const { a, b } = gradientLine;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = dist > 8 ? Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90) : 135;
      const target = elements.find((el) => el.id === selectedId);
      if (target && target.type !== 'image' && target.type !== 'text') {
        onUpdateElement(target.id, {
          fill: brushColor,
          gradientEnabled: true,
          gradientType,
          gradientColor2: secondaryColor,
          gradientAngle: angle,
        });
        onCommitHistory('Dégradé appliqué');
        onStatusMessage?.(`Dégradé ${gradientType === 'radial' ? 'radial' : 'linéaire'} appliqué à « ${target.name} ».`);
      } else if (onAddElement) {
        onAddElement(
          {
            id: createId('el'),
            type: 'rect',
            name: 'Calque dégradé',
            x: 0,
            y: 0,
            width,
            height,
            rotation: 0,
            opacity: brushOpacity,
            visible: true,
            locked: false,
            fill: brushColor,
            gradientEnabled: true,
            gradientType,
            gradientColor2: secondaryColor,
            gradientAngle: angle,
          },
          'Calque dégradé'
        );
        onStatusMessage?.('Calque de dégradé créé.');
      }
      setGradientLine(null);
      setHudText(null);
      return;
    }

    // Finish drag box (Marquee / Shape / Frame)
    if (draftBox) {
      const rawW = Math.abs(draftBox.cur.x - draftBox.start.x);
      const rawH = Math.abs(draftBox.cur.y - draftBox.start.y);
      const bx = Math.round(Math.min(draftBox.start.x, draftBox.cur.x));
      const by = Math.round(Math.min(draftBox.start.y, draftBox.cur.y));
      const bw = Math.round(rawW);
      const bh = Math.round(rawH);

      if (effectiveTool === 'rect_marquee' || effectiveTool === 'ellipse_marquee' || effectiveTool === 'object_select' || effectiveTool === 'quick_select') {
        if (bw > 8 && bh > 8) {
          onSetSelection?.({
            kind: effectiveTool === 'ellipse_marquee' ? 'ellipse' : 'rect',
            x: bx,
            y: by,
            width: bw,
            height: bh,
          });
          onStatusMessage?.(`Sélection active : ${bw} × ${bh} px.`);
        } else {
          onSetSelection?.(null);
        }
      } else if (effectiveTool === 'frame' && onAddElement) {
        const fw = bw > 24 ? bw : 420;
        const fh = bh > 24 ? bh : 320;
        const fx = bw > 24 ? bx : Math.round(draftBox.start.x - fw / 2);
        const fy = bh > 24 ? by : Math.round(draftBox.start.y - fh / 2);
        onAddElement(
          {
            id: createId('el'),
            type: 'rect',
            name: 'Cadre image',
            isFrame: true,
            frameShape: 'rect',
            x: fx,
            y: fy,
            width: fw,
            height: fh,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fill: '#F1F1F1',
            stroke: '#737373',
            strokeWidth: 2,
          },
          'Cadre image'
        );
        onStatusMessage?.('Cadre créé : importez ou glissez une image pour le remplir.');
        onToolCompleteSwitch?.('move');
      } else if (isShapeDrawTool(effectiveTool) && onAddElement) {
        const def = SHAPE_TOOL_TO_TYPE[effectiveTool];
        const isLine = def.type === 'line';
        const sw = bw > 18 ? bw : isLine ? 420 : 280;
        const sh = bh > 12 ? bh : isLine ? 6 : 220;
        const sx = bw > 18 ? bx : Math.round(draftBox.start.x - sw / 2);
        const sy = bh > 12 ? by : Math.round(draftBox.start.y - sh / 2);
        onAddElement(
          {
            id: createId('el'),
            type: def.type,
            name: def.name,
            x: sx,
            y: sy,
            width: sw,
            height: isLine ? Math.max(4, Math.min(28, sh)) : sh,
            rotation: 0,
            opacity: brushOpacity,
            visible: true,
            locked: false,
            fill: brushColor,
            borderRadius: def.borderRadius,
          },
          def.name
        );
      }

      setDraftBox(null);
      setHudText(null);
      return;
    }

    // Finish stroke / freeform / lasso
    if (!draftPoints || draftPoints.length < 2) {
      setDraftPoints(null);
      return;
    }

    if (effectiveTool === 'lasso' || effectiveTool === 'mag_lasso') {
      const minX = Math.min(...draftPoints.map((p) => p.x));
      const minY = Math.min(...draftPoints.map((p) => p.y));
      const maxX = Math.max(...draftPoints.map((p) => p.x));
      const maxY = Math.max(...draftPoints.map((p) => p.y));
      onSetSelection?.({
        kind: 'poly',
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.max(8, Math.round(maxX - minX)),
        height: Math.max(8, Math.round(maxY - minY)),
        points: draftPoints,
      });
      setDraftPoints(null);
      onStatusMessage?.('Sélection lasso active.');
      return;
    }

    if (effectiveTool === 'freeform_pen' && onAddElement) {
      const minX = Math.min(...draftPoints.map((p) => p.x));
      const minY = Math.min(...draftPoints.map((p) => p.y));
      const maxX = Math.max(...draftPoints.map((p) => p.x));
      const maxY = Math.max(...draftPoints.map((p) => p.y));
      const w = Math.max(20, maxX - minX);
      const h = Math.max(20, maxY - minY);
      const d = draftPoints
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x - minX} ${p.y - minY}`)
        .join(' ');
      onAddElement(
        {
          id: createId('el'),
          type: 'path',
          name: 'Tracé libre',
          x: Math.round(minX),
          y: Math.round(minY),
          width: Math.round(w),
          height: Math.round(h),
          rotation: 0,
          opacity: brushOpacity,
          visible: true,
          locked: false,
          fill: 'transparent',
          stroke: brushColor,
          strokeWidth: Math.max(2, Math.round(brushSize / 2)),
          svgPathData: d,
          svgViewBox: `0 0 ${Math.round(w)} ${Math.round(h)}`,
        },
        'Tracé libre'
      );
      setDraftPoints(null);
      return;
    }

    if (effectiveTool === 'history_brush') {
      const target = elements.find((el) => el.id === selectedId);
      if (target && onHistoryRestoreElement) {
        onHistoryRestoreElement(target.id);
      } else {
        onStatusMessage?.('Sélectionnez un calque pour restaurer son état.');
      }
      setDraftPoints(null);
      return;
    }

    if (onAddBrushElement || onAddElement) {
      const pad = Math.max(12, brushSize);
      const minX = Math.min(...draftPoints.map((p) => p.x)) - pad;
      const minY = Math.min(...draftPoints.map((p) => p.y)) - pad;
      const maxX = Math.max(...draftPoints.map((p) => p.x)) + pad;
      const maxY = Math.max(...draftPoints.map((p) => p.y)) + pad;
      const relPoints = draftPoints.map((p) => ({ x: p.x - minX, y: p.y - minY }));

      const strokeName =
        effectiveTool === 'eraser'
          ? 'Gomme'
          : effectiveTool === 'pencil'
            ? 'Crayon'
            : effectiveTool === 'spot_healing' || effectiveTool === 'patch'
              ? 'Correcteur localisé'
              : effectiveTool === 'clone_stamp'
                ? 'Tampon duplication'
                : effectiveTool === 'pattern_stamp'
                  ? 'Tampon motif'
                  : effectiveTool === 'mixer_brush'
                    ? 'Pinceau mélangeur'
                    : effectiveTool === 'smudge_tool'
                      ? 'Doigt / Estompe'
                      : 'Tracé pinceau';

      const strokeColor =
        effectiveTool === 'eraser'
          ? backgroundColor
          : effectiveTool === 'spot_healing' || effectiveTool === 'patch'
            ? secondaryColor
            : effectiveTool === 'clone_stamp'
              ? cloneSource
                ? brushColor
                : secondaryColor
              : brushColor;

      const strokeOpacity =
        effectiveTool === 'mixer_brush' || effectiveTool === 'smudge_tool'
          ? Math.min(0.45, brushOpacity)
          : effectiveTool === 'spot_healing' || effectiveTool === 'patch'
            ? Math.min(0.62, brushOpacity)
            : brushOpacity;

      const el: DesignElement = {
        id: createId('el'),
        type: 'brush',
        name: strokeName,
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.max(20, Math.round(maxX - minX)),
        height: Math.max(20, Math.round(maxY - minY)),
        rotation: 0,
        opacity: strokeOpacity,
        visible: true,
        locked: false,
        fill: strokeColor,
        brushPoints: relPoints,
        brushSize: effectiveTool === 'pencil' ? Math.max(2, Math.round(brushSize * 0.45)) : brushSize,
        brushOpacity: strokeOpacity,
        strokeDash: effectiveTool === 'pattern_stamp' ? 'dotted' : 'solid',
        brushTool:
          effectiveTool === 'eraser'
            ? 'eraser'
            : effectiveTool === 'pencil'
              ? 'pencil'
              : effectiveTool === 'spot_healing' || effectiveTool === 'patch'
                ? 'healing'
                : effectiveTool === 'clone_stamp' || effectiveTool === 'pattern_stamp'
                  ? 'clone'
                  : effectiveTool === 'smudge_tool'
                    ? 'smudge'
                    : 'brush',
      };
      if (onAddBrushElement) onAddBrushElement(el);
      else onAddElement?.(el, strokeName);
    }
    setDraftPoints(null);
  };

  const handleElementPointerDown = (e: React.PointerEvent, el: DesignElement) => {
    if (effectiveTool === 'hand' || effectiveTool === 'rotate_view') return;
    if (editingTextId === el.id) return;

    // Eyedropper picks element fill
    if (effectiveTool === 'eyedropper') {
      e.stopPropagation();
      const picked = el.fill && el.fill !== 'transparent' ? el.fill : backgroundColor;
      onPickColor?.(picked);
      return;
    }

    // Magic eraser removes or clears element fill
    if (effectiveTool === 'magic_eraser') {
      e.stopPropagation();
      if (el.type === 'brush' && onDeleteElement) {
        onDeleteElement(el.id);
        onStatusMessage?.('Tracé supprimé par la gomme magique.');
      } else {
        onUpdateElement(el.id, { fill: 'transparent', gradientEnabled: false });
        onCommitHistory('Gomme magique');
        onStatusMessage?.(`Fond retiré sur « ${el.name} ».`);
      }
      return;
    }

    // Paint bucket fills element
    if (effectiveTool === 'paint_bucket') {
      e.stopPropagation();
      onUpdateElement(el.id, { fill: brushColor, gradientEnabled: false });
      onCommitHistory('Pot de peinture');
      onStatusMessage?.(`« ${el.name} » rempli avec ${brushColor}.`);
      return;
    }

    // Quick selection / Magic wand wraps element bounds
    if (effectiveTool === 'quick_select' || effectiveTool === 'magic_wand' || effectiveTool === 'object_select') {
      e.stopPropagation();
      onSelect(el.id);
      onSetSelection?.({
        kind: el.type === 'circle' ? 'ellipse' : 'rect',
        x: Math.round(el.x),
        y: Math.round(el.y),
        width: Math.round(el.width),
        height: Math.round(el.height),
      });
      onStatusMessage?.(`Calque « ${el.name} » sélectionné (${Math.round(el.width)}×${Math.round(el.height)} px).`);
      return;
    }

    // Progressive retouch tools (Blur / Sharpen / Dodge / Burn / Sponge)
    if (
      effectiveTool === 'blur_tool' ||
      effectiveTool === 'sharpen_tool' ||
      effectiveTool === 'dodge' ||
      effectiveTool === 'burn' ||
      effectiveTool === 'sponge'
    ) {
      e.stopPropagation();
      onSelect(el.id);
      applyLayerAdjustmentDelta(el, effectiveTool);
      return;
    }

    // Stroke, selection, shape, pen, gradient, text, ruler, frame pass through to stage handler
    if (
      isStrokeTool(effectiveTool) ||
      isSelectionTool(effectiveTool) ||
      isShapeDrawTool(effectiveTool) ||
      effectiveTool === 'pen' ||
      effectiveTool === 'freeform_pen' ||
      effectiveTool === 'gradient' ||
      effectiveTool === 'text_h' ||
      effectiveTool === 'text_v' ||
      effectiveTool === 'ruler' ||
      effectiveTool === 'frame' ||
      effectiveTool === 'slice' ||
      effectiveTool === 'crop' ||
      effectiveTool === 'zoom_tool'
    ) {
      return;
    }

    // Move / Path Select / Direct Select
    e.stopPropagation();
    onSelect(el.id);
    if (el.locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'move',
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      origRot: el.rotation || 0,
      centerX: el.x + el.width / 2,
      centerY: el.y + el.height / 2,
      moved: false,
    };
  };

  const startResize = (e: React.PointerEvent, el: DesignElement, dir: HandleDir) => {
    e.stopPropagation();
    if (el.locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'resize',
      id: el.id,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      origRot: el.rotation || 0,
      centerX: el.x + el.width / 2,
      centerY: el.y + el.height / 2,
      moved: false,
    };
  };

  const startRotate = (e: React.PointerEvent, el: DesignElement) => {
    e.stopPropagation();
    if (el.locked) return;
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'rotate',
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      origRot: el.rotation || 0,
      centerX: stageRect.left + (el.x + el.width / 2) * displayScale,
      centerY: stageRect.top + (el.y + el.height / 2) * displayScale,
      moved: false,
    };
  };

  const startCropDrag = (e: React.PointerEvent, mode: 'crop_move' | 'crop_resize', dir?: HandleDir) => {
    if (!cropRect) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: cropRect.x,
      origY: cropRect.y,
      origW: cropRect.width,
      origH: cropRect.height,
      origRot: 0,
      centerX: 0,
      centerY: 0,
      moved: false,
    };
  };

  const handleGlobalPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'pan' && viewportRef.current) {
      viewportRef.current.scrollLeft = (drag.scrollLeft ?? 0) - (e.clientX - drag.startX);
      viewportRef.current.scrollTop = (drag.scrollTop ?? 0) - (e.clientY - drag.startY);
      return;
    }

    if (drag.mode === 'rotate_view') {
      const deg = Math.round(drag.origRot + (e.clientX - drag.startX) * 0.4);
      onViewRotationChange?.(deg);
      setHudText(`Rotation vue ${deg}°`);
      return;
    }

    const dx = (e.clientX - drag.startX) / displayScale;
    const dy = (e.clientY - drag.startY) / displayScale;

    if (drag.mode === 'crop_move' && cropRect) {
      const nx = Math.max(0, Math.min(width - cropRect.width, Math.round(drag.origX + dx)));
      const ny = Math.max(0, Math.min(height - cropRect.height, Math.round(drag.origY + dy)));
      onSetCropRect?.({ ...cropRect, x: nx, y: ny });
      setHudText(`Recadrage ${nx}, ${ny}`);
      return;
    }

    if (drag.mode === 'crop_resize' && drag.dir) {
      let nx = drag.origX;
      let ny = drag.origY;
      let nw = drag.origW;
      let nh = drag.origH;
      if (drag.dir.includes('e')) nw = Math.max(80, Math.min(width - nx, drag.origW + dx));
      if (drag.dir.includes('w')) {
        nw = Math.max(80, drag.origW - dx);
        nx = Math.max(0, drag.origX + (drag.origW - nw));
      }
      if (drag.dir.includes('s')) nh = Math.max(80, Math.min(height - ny, drag.origH + dy));
      if (drag.dir.includes('n')) {
        nh = Math.max(80, drag.origH - dy);
        ny = Math.max(0, drag.origY + (drag.origH - nh));
      }
      onSetCropRect?.({ x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) });
      setHudText(`${Math.round(nw)} × ${Math.round(nh)} px`);
      return;
    }

    if (!drag.id) return;

    if (drag.mode === 'move') {
      let nextX = Math.round(drag.origX + dx);
      let nextY = Math.round(drag.origY + dy);
      const centerX = width / 2;
      const centerY = height / 2;
      if (Math.abs(nextX + drag.origW / 2 - centerX) < 16) {
        nextX = Math.round(centerX - drag.origW / 2);
        setGuideV(true);
      } else {
        setGuideV(false);
      }
      if (Math.abs(nextY + drag.origH / 2 - centerY) < 16) {
        nextY = Math.round(centerY - drag.origH / 2);
        setGuideH(true);
      } else {
        setGuideH(false);
      }
      drag.moved = true;
      setHudText(`X ${nextX} · Y ${nextY}`);
      onUpdateElement(drag.id, { x: nextX, y: nextY });
      return;
    }

    if (drag.mode === 'resize' && drag.dir) {
      let nextX = drag.origX;
      let nextY = drag.origY;
      let nextW = drag.origW;
      let nextH = drag.origH;
      const ratio = drag.origW / Math.max(1, drag.origH);
      if (drag.dir.includes('e')) nextW = Math.max(16, drag.origW + dx);
      if (drag.dir.includes('w')) {
        nextW = Math.max(16, drag.origW - dx);
        nextX = drag.origX + (drag.origW - nextW);
      }
      if (drag.dir.includes('s')) nextH = Math.max(8, drag.origH + dy);
      if (drag.dir.includes('n')) {
        nextH = Math.max(8, drag.origH - dy);
        nextY = drag.origY + (drag.origH - nextH);
      }
      if (e.shiftKey && drag.dir.length === 2) {
        nextH = Math.max(8, nextW / ratio);
      }
      drag.moved = true;
      setHudText(`${Math.round(nextW)} × ${Math.round(nextH)} px`);
      onUpdateElement(drag.id, {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
      return;
    }

    if (drag.mode === 'rotate') {
      const rad = Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX);
      let deg = Math.round((rad * 180) / Math.PI + 90);
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      drag.moved = true;
      setHudText(`${deg}°`);
      onUpdateElement(drag.id, { rotation: deg });
    }
  };

  const handleGlobalPointerUp = () => {
    if (dragRef.current?.moved) {
      const label =
        dragRef.current.mode === 'resize'
          ? 'Redimensionnement'
          : dragRef.current.mode === 'rotate'
            ? 'Rotation'
            : 'Déplacement';
      onCommitHistory(label);
    }
    dragRef.current = null;
    setGuideV(false);
    setGuideH(false);
    if (!rulerMeasure) setHudText(null);
  };

  const getFillCss = (el: DesignElement): string => {
    if (el.gradientEnabled && el.gradientColor2) {
      const c1 = el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000';
      if (el.gradientType === 'radial') {
        return `radial-gradient(circle, ${c1}, ${el.gradientColor2})`;
      }
      return `linear-gradient(${el.gradientAngle ?? 135}deg, ${c1}, ${el.gradientColor2})`;
    }
    return el.fill || 'transparent';
  };

  const getShadowCss = (el: DesignElement): string | undefined => {
    if (!el.shadowEnabled) return undefined;
    return `${el.shadowX ?? 0}px ${el.shadowY ?? 8}px ${el.shadowBlur ?? 18}px ${
      el.shadowColor || 'rgba(0,0,0,0.28)'
    }`;
  };

  const getSvgDash = (dash?: DesignElement['strokeDash']): string | undefined => {
    if (dash === 'dashed') return '10 6';
    if (dash === 'dotted') return '2 6';
    return undefined;
  };

  const getCanvasCursor = (): string => {
    if (effectiveTool === 'hand') return dragRef.current?.mode === 'pan' ? 'grabbing' : 'grab';
    if (effectiveTool === 'rotate_view') return 'grab';
    if (effectiveTool === 'zoom_tool') return 'zoom-in';
    if (effectiveTool === 'text_h' || effectiveTool === 'text_v') return 'text';
    if (effectiveTool === 'eyedropper' || effectiveTool === 'paint_bucket') return 'copy';
    if (
      isStrokeTool(effectiveTool) ||
      isSelectionTool(effectiveTool) ||
      isShapeDrawTool(effectiveTool) ||
      effectiveTool === 'pen' ||
      effectiveTool === 'freeform_pen' ||
      effectiveTool === 'gradient' ||
      effectiveTool === 'ruler' ||
      effectiveTool === 'frame' ||
      effectiveTool === 'slice'
    ) {
      return 'crosshair';
    }
    return 'default';
  };

  const renderIconSvg = (iconName?: DesignElement['iconName'], color = '#4F0000') => {
    if (iconName === 'diamond') {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <polygon points="50,6 94,50 50,94 6,50" fill="none" stroke={color} strokeWidth="4" />
        </svg>
      );
    }
    if (iconName === 'arrow-right') {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <line x1="8" y1="50" x2="88" y2="50" stroke={color} strokeWidth="5" />
          <polyline points="62,26 88,50 62,74" fill="none" stroke={color} strokeWidth="5" />
        </svg>
      );
    }
    if (iconName === 'circle-dot') {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="42" fill="none" stroke={color} strokeWidth="4" />
          <circle cx="50" cy="50" r="14" fill={color} />
        </svg>
      );
    }
    if (iconName === 'frame') {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="8" y="8" width="84" height="84" fill="none" stroke={color} strokeWidth="4" />
          <rect x="24" y="24" width="52" height="52" fill="none" stroke={color} strokeWidth="4" />
        </svg>
      );
    }
    if (iconName === 'quote') {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <text x="50" y="84" fontSize="110" textAnchor="middle" fontFamily="Cormorant Garamond, Georgia, serif" fill={color}>
            “
          </text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <polygon points="50,6 62,38 94,50 62,62 50,94 38,62 6,50 38,38" fill={color} />
      </svg>
    );
  };

  const getMaskStyle = (el: DesignElement): React.CSSProperties => {
    if (!el.maskEnabled || !el.maskShape) return {};
    if (el.maskShape === 'gradient') {
      return {
        WebkitMaskImage: el.maskInverted
          ? 'linear-gradient(to bottom, transparent 0%, black 75%)'
          : 'linear-gradient(to bottom, black 25%, transparent 100%)',
        maskImage: el.maskInverted
          ? 'linear-gradient(to bottom, transparent 0%, black 75%)'
          : 'linear-gradient(to bottom, black 25%, transparent 100%)',
      };
    }
    if (el.maskInverted) return { clipPath: 'inset(12% 12% 12% 12%)' };
    if (el.maskShape === 'circle') return { clipPath: 'ellipse(50% 50% at 50% 50%)' };
    if (el.maskShape === 'rounded') {
      const r = Math.round(Math.min(el.width, el.height) * 0.16);
      return { clipPath: `inset(0% 0% 0% 0% round ${r}px)` };
    }
    return { clipPath: 'inset(8% 8% 8% 8%)' };
  };

  const rulerStep = width > 1800 ? 400 : 200;
  const hTicks: number[] = [];
  for (let x = 0; x <= width; x += rulerStep) hTicks.push(x);
  const vTicks: number[] = [];
  for (let y = 0; y <= height; y += rulerStep) vTicks.push(y);

  const selectedEl = elements.find((e) => e.id === selectedId && e.visible) ?? null;

  return (
    <div
      ref={viewportRef}
      className="relative flex items-center justify-center p-6 sm:p-10 min-h-[420px] overflow-auto select-none w-full h-full"
      style={{ cursor: effectiveTool === 'hand' ? getCanvasCursor() : undefined }}
      onPointerMove={handleGlobalPointerMove}
      onPointerUp={handleGlobalPointerUp}
      onPointerDown={handleViewportPointerDown}
    >
      {/* Info-bulle coordonnées / angle / mesure */}
      {hudText && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#171717] text-white text-[11px] font-mono px-3 py-1.5 shadow-lg pointer-events-none">
          {hudText}
        </div>
      )}

      <div
        className="relative shrink-0 transition-transform duration-150"
        style={{
          paddingLeft: showRulers ? 22 : 0,
          paddingTop: showRulers ? 20 : 0,
          transform: viewRotation ? `rotate(${viewRotation}deg)` : undefined,
        }}
      >
        {showRulers && (
          <div
            className="absolute top-0 right-0 h-5 bg-white dark:bg-[#2d2d2d] text-neutral-500 dark:text-[#a0a0a0] border-b border-l border-[#D4D4D4] dark:border-[#1e1e1e] overflow-hidden pointer-events-none"
            style={{ left: 22, width: displayW }}
          >
            {hTicks.map((x) => (
              <div
                key={x}
                className="absolute bottom-0 border-l border-neutral-400/70 dark:border-[#666] pl-0.5 text-[9px] font-mono leading-none"
                style={{ left: x * displayScale, height: 10 }}
              >
                {x}
              </div>
            ))}
          </div>
        )}

        {showRulers && (
          <div
            className="absolute left-0 bottom-0 w-[22px] bg-white dark:bg-[#2d2d2d] text-neutral-500 dark:text-[#a0a0a0] border-r border-t border-[#D4D4D4] dark:border-[#1e1e1e] overflow-hidden pointer-events-none"
            style={{ top: 20, height: displayH }}
          >
            {vTicks.map((y) => (
              <div
                key={y}
                className="absolute left-0 right-0 border-t border-neutral-400/70 dark:border-[#666] text-[8px] font-mono leading-none pt-0.5 text-center"
                style={{ top: y * displayScale }}
              >
                {y}
              </div>
            ))}
          </div>
        )}

        {showRulers && (
          <div className="absolute top-0 left-0 w-[22px] h-5 bg-[#F5F5F5] dark:bg-[#242424] border-r border-b border-[#D4D4D4] dark:border-[#1e1e1e] flex items-center justify-center text-[8px] font-mono text-neutral-400 dark:text-[#888]">
            px
          </div>
        )}

        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          className="relative shadow-2xl border border-black/30 shrink-0"
          style={{
            width: displayW,
            height: displayH,
            backgroundColor,
            cursor: getCanvasCursor(),
            touchAction: isStrokeTool(effectiveTool) ? 'none' : undefined,
          }}
        >
          {showGrid && (
            <div
              className="pointer-events-none absolute inset-0 z-10 opacity-30"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(79,0,0,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(79,0,0,0.25) 1px, transparent 1px)',
                backgroundSize: `${(width / 12) * displayScale}px ${(height / 12) * displayScale}px`,
              }}
            />
          )}

          {showCropMarks && (
            <div
              className="pointer-events-none absolute z-20 border border-dashed border-[#4F0000]/70"
              style={{ inset: bleedPx * displayScale }}
            />
          )}

          {/* Repères de tranches (Slice tool) */}
          {slices.map((sl) => (
            <div
              key={sl.id}
              className="pointer-events-none absolute z-25 bg-[#2F80ED]/80"
              style={
                sl.axis === 'x'
                  ? { left: sl.pos * displayScale, top: 0, bottom: 0, width: 1.5 }
                  : { top: sl.pos * displayScale, left: 0, right: 0, height: 1.5 }
              }
            />
          ))}

          {guideV && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#FF4D94] z-30" />}
          {guideH && <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#FF4D94] z-30" />}

          {/* Conteneur logique 1:1 */}
          <div
            className="origin-top-left"
            style={{
              width,
              height,
              transform: `scale(${displayScale})`,
            }}
          >
            {elements.map((el) => {
              if (!el.visible) return null;
              const filterCss = buildCssFilter(el.adjustments);
              const polyPts = getShapePolygonPoints(el.type);
              const gradId = `grad-${el.id}`;
              const transformParts: string[] = [];
              if (el.rotation) transformParts.push(`rotate(${el.rotation}deg)`);
              if (el.flipX || el.flipY) {
                transformParts.push(`scale(${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1})`);
              }
              const isEditingText = editingTextId === el.id && el.type === 'text';

              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => handleElementPointerDown(e, el)}
                  onDoubleClick={(e) => {
                    if (el.type === 'text' && !el.locked) {
                      e.stopPropagation();
                      setEditingTextId(el.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                    opacity: el.opacity ?? 1,
                    mixBlendMode: el.blendMode && el.blendMode !== 'normal' ? el.blendMode : undefined,
                    filter: filterCss !== 'none' ? filterCss : undefined,
                    transform: transformParts.length ? transformParts.join(' ') : undefined,
                    cursor: isTransformTool
                      ? el.locked
                        ? 'not-allowed'
                        : isEditingText
                          ? 'text'
                          : 'move'
                      : undefined,
                    touchAction: 'none',
                  }}
                >
                  <div className="w-full h-full relative" style={getMaskStyle(el)}>
                    {el.type === 'rect' && (
                      el.isFrame ? (
                        <div
                          className="w-full h-full relative overflow-hidden"
                          style={{
                            background: el.src ? 'transparent' : getFillCss(el),
                            border:
                              el.stroke && (el.strokeWidth ?? 1) > 0
                                ? `${el.strokeWidth ?? 2}px ${el.strokeDash || 'solid'} ${el.stroke}`
                                : undefined,
                            borderRadius: el.frameShape === 'circle' ? '50%' : el.borderRadius ?? 0,
                            boxShadow: getShadowCss(el),
                          }}
                        >
                          {!el.src && (
                            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full text-neutral-500">
                              <line x1="0" y1="0" x2="100" y2="100" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                              <line x1="100" y1="0" x2="0" y2="100" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                            </svg>
                          )}
                          {el.src && (
                            <img src={el.src} alt={el.name} className="w-full h-full object-cover pointer-events-none" draggable={false} />
                          )}
                        </div>
                      ) : (
                        <svg
                          viewBox={`0 0 ${Math.max(1, el.width)} ${Math.max(1, el.height)}`}
                          shapeRendering="geometricPrecision"
                          className="w-full h-full overflow-visible pointer-events-none"
                          style={{
                            filter: el.shadowEnabled
                              ? `drop-shadow(${el.shadowX ?? 0}px ${el.shadowY ?? 8}px ${el.shadowBlur ?? 12}px ${
                                  el.shadowColor || 'rgba(0,0,0,0.28)'
                                })`
                              : undefined,
                          }}
                        >
                          {el.gradientEnabled && el.gradientColor2 && (
                            <defs>
                              {el.gradientType === 'radial' ? (
                                <radialGradient id={gradId} cx="50%" cy="50%" r="60%">
                                  <stop offset="0%" stopColor={el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000'} />
                                  <stop offset="100%" stopColor={el.gradientColor2} />
                                </radialGradient>
                              ) : (
                                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                                  <stop offset="0%" stopColor={el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000'} />
                                  <stop offset="100%" stopColor={el.gradientColor2} />
                                </linearGradient>
                              )}
                            </defs>
                          )}
                          <rect
                            x={(el.strokeWidth ?? 0) > 0 && el.stroke ? (el.strokeWidth ?? 0) / 2 : 0}
                            y={(el.strokeWidth ?? 0) > 0 && el.stroke ? (el.strokeWidth ?? 0) / 2 : 0}
                            width={Math.max(1, el.width - ((el.strokeWidth ?? 0) > 0 && el.stroke ? el.strokeWidth ?? 0 : 0))}
                            height={Math.max(1, el.height - ((el.strokeWidth ?? 0) > 0 && el.stroke ? el.strokeWidth ?? 0 : 0))}
                            rx={Math.min(el.borderRadius ?? 0, Math.min(el.width, el.height) / 2)}
                            ry={Math.min(el.borderRadius ?? 0, Math.min(el.width, el.height) / 2)}
                            fill={
                              el.gradientEnabled && el.gradientColor2
                                ? `url(#${gradId})`
                                : el.fill || 'transparent'
                            }
                            stroke={el.stroke && (el.strokeWidth ?? 0) > 0 ? el.stroke : 'none'}
                            strokeWidth={el.strokeWidth ?? 0}
                            strokeDasharray={getSvgDash(el.strokeDash)}
                          />
                        </svg>
                      )
                    )}

                    {el.type === 'circle' && (
                      <svg
                        viewBox={`0 0 ${Math.max(1, el.width)} ${Math.max(1, el.height)}`}
                        shapeRendering="geometricPrecision"
                        className="w-full h-full overflow-visible pointer-events-none"
                        style={{
                          filter: el.shadowEnabled
                            ? `drop-shadow(${el.shadowX ?? 0}px ${el.shadowY ?? 8}px ${el.shadowBlur ?? 12}px ${
                                el.shadowColor || 'rgba(0,0,0,0.28)'
                              })`
                            : undefined,
                        }}
                      >
                        {el.gradientEnabled && el.gradientColor2 && (
                          <defs>
                            {el.gradientType === 'radial' ? (
                              <radialGradient id={gradId} cx="50%" cy="50%" r="55%">
                                <stop offset="0%" stopColor={el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000'} />
                                <stop offset="100%" stopColor={el.gradientColor2} />
                              </radialGradient>
                            ) : (
                              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor={el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000'} />
                                <stop offset="100%" stopColor={el.gradientColor2} />
                              </linearGradient>
                            )}
                          </defs>
                        )}
                        <ellipse
                          cx={el.width / 2}
                          cy={el.height / 2}
                          rx={Math.max(1, (el.width - ((el.strokeWidth ?? 0) > 0 && el.stroke ? el.strokeWidth ?? 0 : 0)) / 2)}
                          ry={Math.max(1, (el.height - ((el.strokeWidth ?? 0) > 0 && el.stroke ? el.strokeWidth ?? 0 : 0)) / 2)}
                          fill={
                            el.gradientEnabled && el.gradientColor2
                              ? `url(#${gradId})`
                              : el.fill || 'transparent'
                          }
                          stroke={el.stroke && (el.strokeWidth ?? 0) > 0 ? el.stroke : 'none'}
                          strokeWidth={el.strokeWidth ?? 0}
                          strokeDasharray={getSvgDash(el.strokeDash)}
                        />
                      </svg>
                    )}

                    {polyPts && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        shapeRendering="geometricPrecision"
                        className="w-full h-full overflow-visible pointer-events-none"
                        style={{
                          filter: el.shadowEnabled
                            ? `drop-shadow(${el.shadowX ?? 0}px ${el.shadowY ?? 8}px ${el.shadowBlur ?? 12}px ${
                                el.shadowColor || 'rgba(0,0,0,0.28)'
                              })`
                            : undefined,
                        }}
                      >
                        {el.gradientEnabled && el.gradientColor2 && (
                          <defs>
                            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor={el.fill || '#4F0000'} />
                              <stop offset="100%" stopColor={el.gradientColor2} />
                            </linearGradient>
                          </defs>
                        )}
                        <polygon
                          points={polygonPointsToSvgString(polyPts)}
                          fill={el.gradientEnabled && el.gradientColor2 ? `url(#${gradId})` : el.fill || '#4F0000'}
                          stroke={el.stroke && (el.strokeWidth ?? 0) > 0 ? el.stroke : 'none'}
                          strokeWidth={el.strokeWidth ?? 0}
                          strokeDasharray={getSvgDash(el.strokeDash)}
                          vectorEffect="non-scaling-stroke"
                        />
                      </svg>
                    )}

                    {el.type === 'path' && el.svgPathData && (
                      <svg
                        viewBox={el.svgViewBox || '0 0 100 100'}
                        preserveAspectRatio="xMidYMid meet"
                        className="w-full h-full overflow-visible pointer-events-none"
                      >
                        <path
                          d={el.svgPathData}
                          fill={el.fill || 'transparent'}
                          stroke={el.stroke || 'none'}
                          strokeWidth={el.strokeWidth ?? 0}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}

                    {el.type === 'line' && (
                      <div className="w-full h-full flex items-center" style={{ boxShadow: getShadowCss(el) }}>
                        <div
                          className="w-full"
                          style={{
                            borderTop: `${Math.max(2, el.height)}px ${el.strokeDash || 'solid'} ${el.fill || '#171717'}`,
                          }}
                        />
                      </div>
                    )}

                    {el.type === 'brush' && el.brushPoints && el.brushPoints.length > 1 && (
                      <svg viewBox={`0 0 ${el.width} ${el.height}`} className="w-full h-full overflow-visible pointer-events-none">
                        <polyline
                          points={el.brushPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke={el.brushTool === 'eraser' ? backgroundColor : el.fill || '#4F0000'}
                          strokeWidth={el.brushSize ?? 14}
                          strokeLinecap={el.brushTool === 'pencil' ? 'square' : 'round'}
                          strokeLinejoin={el.brushTool === 'pencil' ? 'miter' : 'round'}
                          strokeDasharray={el.strokeDash === 'dotted' ? `1 ${(el.brushSize ?? 12) * 1.4}` : undefined}
                        />
                      </svg>
                    )}

                    {el.type === 'image' && el.src && (
                      <div
                        className="w-full h-full relative overflow-hidden"
                        style={{
                          borderRadius: el.borderRadius ?? 0,
                          boxShadow: getShadowCss(el),
                        }}
                      >
                        <img
                          src={el.src}
                          alt={el.name}
                          draggable={false}
                          className="w-full h-full pointer-events-none"
                          style={{ objectFit: el.objectFit || 'cover' }}
                        />
                        {el.adjustments?.temperature ? (
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              backgroundColor:
                                el.adjustments.temperature > 0
                                  ? `rgba(255,140,40,${el.adjustments.temperature / 260})`
                                  : `rgba(60,130,255,${Math.abs(el.adjustments.temperature) / 260})`,
                            }}
                          />
                        ) : null}
                        {el.adjustments?.vignette && el.adjustments.vignette > 0 ? (
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background: `radial-gradient(circle, rgba(0,0,0,0) 40%, rgba(0,0,0,${Math.min(
                                0.85,
                                el.adjustments.vignette / 110
                              )}) 100%)`,
                            }}
                          />
                        ) : null}
                      </div>
                    )}

                    {el.type === 'icon' && renderIconSvg(el.iconName, el.fill || '#4F0000')}

                    {el.type === 'text' &&
                      (isEditingText ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                          onBlur={() => {
                            setEditingTextId(null);
                            onCommitHistory('Modification du texte');
                          }}
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-full h-full bg-white/85 resize-none outline-none border border-[#2F80ED] p-0"
                          style={{
                            fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                            fontSize: el.fontSize ?? 42,
                            fontWeight: el.fontWeight ?? 400,
                            fontStyle: el.fontStyle ?? 'normal',
                            color: el.fill || '#171717',
                            textAlign: el.textAlign || 'left',
                            lineHeight: el.lineHeight ?? 1.2,
                            letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                            writingMode: el.verticalText ? 'vertical-rl' : undefined,
                            textOrientation: el.verticalText ? 'upright' : undefined,
                          }}
                        />
                      ) : (
                        <div
                          className="w-full h-full whitespace-pre-wrap break-words"
                          style={{
                            fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                            fontSize: el.fontSize ?? 42,
                            fontWeight: el.fontWeight ?? 400,
                            fontStyle: el.fontStyle ?? 'normal',
                            textDecoration: el.textUnderline ? 'underline' : 'none',
                            color: el.fill || '#171717',
                            backgroundColor: el.textBackground || undefined,
                            textAlign: el.textAlign || 'left',
                            lineHeight: el.lineHeight ?? 1.2,
                            letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                            textTransform: el.textTransform === 'uppercase' ? 'uppercase' : 'none',
                            textShadow: el.textShadow ? '0 6px 14px rgba(0,0,0,0.32)' : undefined,
                            WebkitTextStroke:
                              el.textOutlineWidth && el.textOutlineWidth > 0 && el.textOutlineColor
                                ? `${el.textOutlineWidth}px ${el.textOutlineColor}`
                                : undefined,
                            writingMode: el.verticalText ? 'vertical-rl' : undefined,
                            textOrientation: el.verticalText ? 'upright' : undefined,
                          }}
                        >
                          {el.text}
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}

            {/* Brouillon de tracé libre / pinceau / lasso */}
            {draftPoints && draftPoints.length > 1 && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-40">
                <polyline
                  points={draftPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={effectiveTool === 'lasso' || effectiveTool === 'mag_lasso' ? 'rgba(47,128,237,0.12)' : 'none'}
                  stroke={
                    effectiveTool === 'lasso' || effectiveTool === 'mag_lasso'
                      ? '#171717'
                      : effectiveTool === 'eraser'
                        ? backgroundColor
                        : effectiveTool === 'spot_healing' || effectiveTool === 'patch'
                          ? secondaryColor
                          : brushColor
                  }
                  strokeWidth={
                    effectiveTool === 'lasso' || effectiveTool === 'mag_lasso'
                      ? 3
                      : effectiveTool === 'pencil'
                        ? Math.max(2, brushSize * 0.45)
                        : brushSize
                  }
                  strokeDasharray={effectiveTool === 'lasso' || effectiveTool === 'mag_lasso' ? '10 6' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={effectiveTool === 'lasso' || effectiveTool === 'mag_lasso' ? 0.9 : brushOpacity}
                />
              </svg>
            )}

            {/* Prévisualisation plume vectorielle */}
            {penPoints.length > 0 && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-45">
                <polyline
                  points={[...penPoints, ...(hoverPoint ? [hoverPoint] : [])].map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(47,128,237,0.08)"
                  stroke="#2F80ED"
                  strokeWidth={3}
                />
                {penPoints.map((p, i) => (
                  <rect
                    key={i}
                    x={p.x - 7}
                    y={p.y - 7}
                    width={14}
                    height={14}
                    fill={i === 0 ? '#4F0000' : '#FFFFFF'}
                    stroke="#2F80ED"
                    strokeWidth={2.5}
                  />
                ))}
              </svg>
            )}

            {/* Prévisualisation lasso polygonal */}
            {polyLassoPoints.length > 0 && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-45">
                <polyline
                  points={[...polyLassoPoints, ...(hoverPoint ? [hoverPoint] : [])].map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(47,128,237,0.08)"
                  stroke="#111111"
                  strokeWidth={3}
                  strokeDasharray="10 6"
                  className="dmcs-marching-ants"
                />
                {polyLassoPoints.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={6} fill="#FFFFFF" stroke="#111111" strokeWidth={2.5} />
                ))}
              </svg>
            )}

            {/* Prévisualisation ligne de dégradé */}
            {gradientLine && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-45">
                <line
                  x1={gradientLine.a.x}
                  y1={gradientLine.a.y}
                  x2={gradientLine.b.x}
                  y2={gradientLine.b.y}
                  stroke="#171717"
                  strokeWidth={4}
                />
                <circle cx={gradientLine.a.x} cy={gradientLine.a.y} r={10} fill={brushColor} stroke="#FFFFFF" strokeWidth={3} />
                <circle cx={gradientLine.b.x} cy={gradientLine.b.y} r={10} fill={secondaryColor} stroke="#171717" strokeWidth={3} />
              </svg>
            )}

            {/* Prévisualisation règle de mesure */}
            {rulerMeasure && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-45">
                <line
                  x1={rulerMeasure.a.x}
                  y1={rulerMeasure.a.y}
                  x2={rulerMeasure.b.x}
                  y2={rulerMeasure.b.y}
                  stroke="#2F80ED"
                  strokeWidth={3}
                />
                <circle cx={rulerMeasure.a.x} cy={rulerMeasure.a.y} r={8} fill="#FFFFFF" stroke="#2F80ED" strokeWidth={3} />
                <circle cx={rulerMeasure.b.x} cy={rulerMeasure.b.y} r={8} fill="#2F80ED" stroke="#FFFFFF" strokeWidth={3} />
              </svg>
            )}

            {/* Cible source du tampon de duplication */}
            {cloneSource && effectiveTool === 'clone_stamp' && (
              <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 w-full h-full z-45">
                <circle cx={cloneSource.x} cy={cloneSource.y} r={18} fill="none" stroke="#111" strokeWidth={2.5} />
                <line x1={cloneSource.x - 24} y1={cloneSource.y} x2={cloneSource.x + 24} y2={cloneSource.y} stroke="#111" strokeWidth={2.5} />
                <line x1={cloneSource.x} y1={cloneSource.y - 24} x2={cloneSource.x} y2={cloneSource.y + 24} stroke="#111" strokeWidth={2.5} />
              </svg>
            )}

            {/* Brouillon rectangle / forme / sélection */}
            {draftBox && (
              <div
                className="pointer-events-none absolute z-45 border-2 border-dashed border-[#2F80ED] bg-[#2F80ED]/10"
                style={{
                  left: Math.min(draftBox.start.x, draftBox.cur.x),
                  top: Math.min(draftBox.start.y, draftBox.cur.y),
                  width: Math.abs(draftBox.cur.x - draftBox.start.x),
                  height: Math.abs(draftBox.cur.y - draftBox.start.y),
                  borderRadius:
                    effectiveTool === 'ellipse_marquee' || effectiveTool === 'ellipse_shape' ? '50%' : 0,
                }}
              />
            )}
          </div>

          {/* Mode Masque rapide Photoshop (overlay rubylith rouge translucide) */}
          {quickMaskMode && (
            <div className="pointer-events-none absolute inset-0 z-30 bg-[#CC0000]/28 mix-blend-multiply" />
          )}

          {/* Sélection active (pointillés mouvants Photoshop) */}
          {selection && (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="pointer-events-none absolute inset-0 w-full h-full z-35"
            >
              {selection.kind === 'ellipse' ? (
                <ellipse
                  cx={selection.x + selection.width / 2}
                  cy={selection.y + selection.height / 2}
                  rx={selection.width / 2}
                  ry={selection.height / 2}
                  fill="rgba(47,128,237,0.06)"
                  stroke="#000"
                  strokeWidth={3}
                  strokeDasharray="10 6"
                  className="dmcs-marching-ants"
                />
              ) : selection.kind === 'poly' && selection.points && selection.points.length > 2 ? (
                <polygon
                  points={selection.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(47,128,237,0.08)"
                  stroke="#000"
                  strokeWidth={3}
                  strokeDasharray="10 6"
                  className="dmcs-marching-ants"
                />
              ) : (
                <rect
                  x={selection.x}
                  y={selection.y}
                  width={selection.width}
                  height={selection.height}
                  fill="rgba(47,128,237,0.06)"
                  stroke="#000"
                  strokeWidth={3}
                  strokeDasharray="10 6"
                  className="dmcs-marching-ants"
                />
              )}
            </svg>
          )}

          {/* Cadre de recadrage interactif Photoshop */}
          {effectiveTool === 'crop' && cropRect && (
            <div className="absolute inset-0 z-40 pointer-events-none">
              <div
                className="pointer-events-auto absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.52)] cursor-move"
                style={{
                  left: cropRect.x * displayScale,
                  top: cropRect.y * displayScale,
                  width: cropRect.width * displayScale,
                  height: cropRect.height * displayScale,
                }}
                onPointerDown={(e) => startCropDrag(e, 'crop_move')}
              >
                {/* Grille règle des tiers */}
                <div className="w-full h-full grid grid-cols-3 grid-rows-3 pointer-events-none">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-white/35" />
                  ))}
                </div>
                {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as HandleDir[]).map((dir) => (
                  <div
                    key={dir}
                    onPointerDown={(e) => startCropDrag(e, 'crop_resize', dir)}
                    className="absolute w-3 h-3 bg-white border border-black"
                    style={{ ...HANDLE_POS[dir], cursor: HANDLE_CURSORS[dir] }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Cadre de transformation interactif Photoshop (8 poignées + rotation + ancres pour direct_select) */}
          {selectedEl && isTransformTool && editingTextId !== selectedEl.id && (
            <div
              className="pointer-events-none absolute z-40"
              style={{
                left: selectedEl.x * displayScale,
                top: selectedEl.y * displayScale,
                width: selectedEl.width * displayScale,
                height: selectedEl.height * displayScale,
                transform: selectedEl.rotation ? `rotate(${selectedEl.rotation}deg)` : undefined,
                border: selectedEl.locked
                  ? '1.5px dashed #737373'
                  : effectiveTool === 'direct_select'
                    ? '1.5px solid #2F80ED'
                    : '1.5px solid #4F0000',
              }}
            >
              {!selectedEl.locked && (
                <>
                  <div
                    className="pointer-events-auto absolute left-1/2 -translate-x-1/2 -top-8 flex flex-col items-center cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => startRotate(e, selectedEl)}
                    title="Pivoter (maintenir Maj pour 15°)"
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-[#4F0000] shadow" />
                    <div className="w-px h-4 bg-[#4F0000]" />
                  </div>
                  {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as HandleDir[]).map((dir) => (
                    <div
                      key={dir}
                      onPointerDown={(e) => startResize(e, selectedEl, dir)}
                      className={`pointer-events-auto absolute w-3 h-3 bg-white border-2 shadow-sm ${
                        effectiveTool === 'direct_select' ? 'border-[#2F80ED] rounded-full' : 'border-[#4F0000]'
                      }`}
                      style={{ ...HANDLE_POS[dir], cursor: HANDLE_CURSORS[dir] }}
                    />
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
