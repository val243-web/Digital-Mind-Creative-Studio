import React, { useRef, useState } from 'react';
import { BrushPoint, DesignElement } from '../../types/studio';
import { createId } from '../../lib/formats';
import { buildCssFilter } from '../../lib/exportEngine';
import { getShapePolygonPoints, polygonPointsToSvgString } from '../../lib/shapes';

export type StudioTool = 'move' | 'brush' | 'eraser' | 'eyedropper';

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
  // Props optionnelles V3 (rétrocompatibles avec CarouselStudioView)
  showRulers?: boolean;
  showCropMarks?: boolean;
  bleedPx?: number;
  activeTool?: StudioTool;
  brushColor?: string;
  brushSize?: number;
  onAddBrushElement?: (el: DesignElement) => void;
  onPickColor?: (hex: string) => void;
}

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
  brushSize = 14,
  onAddBrushElement,
  onPickColor,
}) => {
  const dragRef = useRef<{
    mode: 'move' | 'resize' | 'rotate';
    id: string;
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
    moved: boolean;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [guideV, setGuideV] = useState(false);
  const [guideH, setGuideH] = useState(false);
  const [draftPoints, setDraftPoints] = useState<BrushPoint[] | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [hudText, setHudText] = useState<string | null>(null);

  const displayScale = Math.min(0.48, 560 / Math.max(width, height)) * zoom;
  const displayW = width * displayScale;
  const displayH = height * displayScale;
  const isDrawingTool = activeTool === 'brush' || activeTool === 'eraser';

  const getLogicalPoint = (clientX: number, clientY: number): BrushPoint | null => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.round((clientX - rect.left) / displayScale),
      y: Math.round((clientY - rect.top) / displayScale),
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (isDrawingTool) {
      e.stopPropagation();
      const pt = getLogicalPoint(e.clientX, e.clientY);
      if (!pt) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDraftPoints([pt]);
      return;
    }
    if (activeTool === 'eyedropper') {
      e.stopPropagation();
      onPickColor?.(backgroundColor);
      return;
    }
    setEditingTextId(null);
    onSelect(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (!draftPoints || !isDrawingTool) return;
    const pt = getLogicalPoint(e.clientX, e.clientY);
    if (!pt) return;
    const last = draftPoints[draftPoints.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 4) {
      setDraftPoints((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handleStagePointerUp = () => {
    if (!draftPoints || draftPoints.length < 2) {
      setDraftPoints(null);
      return;
    }
    if (onAddBrushElement) {
      const pad = Math.max(12, brushSize);
      const minX = Math.min(...draftPoints.map((p) => p.x)) - pad;
      const minY = Math.min(...draftPoints.map((p) => p.y)) - pad;
      const maxX = Math.max(...draftPoints.map((p) => p.x)) + pad;
      const maxY = Math.max(...draftPoints.map((p) => p.y)) + pad;
      const relPoints = draftPoints.map((p) => ({ x: p.x - minX, y: p.y - minY }));
      onAddBrushElement({
        id: createId('el'),
        type: 'brush',
        name: activeTool === 'eraser' ? 'Gomme' : 'Tracé pinceau',
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.max(20, Math.round(maxX - minX)),
        height: Math.max(20, Math.round(maxY - minY)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: activeTool === 'eraser' ? backgroundColor : brushColor,
        brushPoints: relPoints,
        brushSize,
        brushTool: activeTool === 'eraser' ? 'eraser' : 'brush',
      });
    }
    setDraftPoints(null);
  };

  const startMove = (e: React.PointerEvent, el: DesignElement) => {
    if (isDrawingTool || editingTextId === el.id) return;
    e.stopPropagation();
    if (activeTool === 'eyedropper') {
      const picked = el.fill && el.fill !== 'transparent' ? el.fill : backgroundColor;
      onPickColor?.(picked);
      return;
    }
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

  const handleGlobalPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / displayScale;
    const dy = (e.clientY - drag.startY) / displayScale;

    if (drag.mode === 'move') {
      let nextX = Math.round(drag.origX + dx);
      let nextY = Math.round(drag.origY + dy);
      const centerX = width / 2;
      const centerY = height / 2;
      const elCenterX = nextX + drag.origW / 2;
      const elCenterY = nextY + drag.origH / 2;

      if (Math.abs(elCenterX - centerX) < 16) {
        nextX = Math.round(centerX - drag.origW / 2);
        setGuideV(true);
      } else {
        setGuideV(false);
      }

      if (Math.abs(elCenterY - centerY) < 16) {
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

      if (e.shiftKey && (drag.dir.length === 2)) {
        nextH = Math.max(8, nextW / ratio);
      }

      drag.moved = true;
      const rW = Math.round(nextW);
      const rH = Math.round(nextH);
      setHudText(`${rW} × ${rH} px`);
      onUpdateElement(drag.id, {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: rW,
        height: rH,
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
    setHudText(null);
  };

  const getFillCss = (el: DesignElement): string => {
    if (el.gradientEnabled && el.gradientColor2) {
      return `linear-gradient(${el.gradientAngle ?? 135}deg, ${
        el.fill && el.fill !== 'transparent' ? el.fill : '#4F0000'
      }, ${el.gradientColor2})`;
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
          <text
            x="50"
            y="84"
            fontSize="110"
            textAnchor="middle"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fill={color}
          >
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
    if (el.maskInverted) {
      return { clipPath: 'inset(12% 12% 12% 12%)' };
    }
    if (el.maskShape === 'circle') {
      return { clipPath: 'ellipse(50% 50% at 50% 50%)' };
    }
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
      className="relative flex items-center justify-center p-6 sm:p-10 min-h-[420px] overflow-auto select-none w-full h-full"
      onPointerMove={handleGlobalPointerMove}
      onPointerUp={handleGlobalPointerUp}
      onPointerDown={() => {
        if (activeTool === 'move') {
          setEditingTextId(null);
          onSelect(null);
        }
      }}
    >
      {/* Info-bulle coordonnées / angle */}
      {hudText && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#171717] text-white text-[11px] font-mono px-3 py-1.5 shadow-lg pointer-events-none">
          {hudText}
        </div>
      )}

      <div
        className="relative shrink-0"
        style={{ paddingLeft: showRulers ? 22 : 0, paddingTop: showRulers ? 20 : 0 }}
      >
        {showRulers && (
          <div
            className="absolute top-0 right-0 h-5 bg-white/95 dark:bg-[#1e1e1e] border-b border-l border-[#D4D4D4] dark:border-neutral-700 overflow-hidden pointer-events-none"
            style={{ left: 22, width: displayW }}
          >
            {hTicks.map((x) => (
              <div
                key={x}
                className="absolute bottom-0 border-l border-neutral-400/70 pl-0.5 text-[9px] font-mono text-neutral-500 leading-none"
                style={{ left: x * displayScale, height: 10 }}
              >
                {x}
              </div>
            ))}
          </div>
        )}

        {showRulers && (
          <div
            className="absolute left-0 bottom-0 w-[22px] bg-white/95 dark:bg-[#1e1e1e] border-r border-t border-[#D4D4D4] dark:border-neutral-700 overflow-hidden pointer-events-none"
            style={{ top: 20, height: displayH }}
          >
            {vTicks.map((y) => (
              <div
                key={y}
                className="absolute left-0 right-0 border-t border-neutral-400/70 text-[8px] font-mono text-neutral-500 leading-none pt-0.5 text-center"
                style={{ top: y * displayScale }}
              >
                {y}
              </div>
            ))}
          </div>
        )}

        {showRulers && (
          <div className="absolute top-0 left-0 w-[22px] h-5 bg-[#F5F5F5] dark:bg-neutral-800 border-r border-b border-[#D4D4D4] dark:border-neutral-700 flex items-center justify-center text-[8px] font-mono text-neutral-400">
            px
          </div>
        )}

        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          className="relative shadow-2xl border border-black/15 shrink-0"
          style={{
            width: displayW,
            height: displayH,
            backgroundColor,
            cursor: isDrawingTool
              ? 'crosshair'
              : activeTool === 'eyedropper'
                ? 'copy'
                : 'default',
            touchAction: isDrawingTool ? 'none' : undefined,
          }}
        >
          {showGrid && (
            <div
              className="pointer-events-none absolute inset-0 z-10 opacity-30"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(79,0,0,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(79,0,0,0.2) 1px, transparent 1px)',
                backgroundSize: `${(width / 12) * displayScale}px ${(height / 12) * displayScale}px`,
              }}
            />
          )}

          {showCropMarks && (
            <div
              className="pointer-events-none absolute z-20 border border-dashed border-[#4F0000]/65"
              style={{ inset: bleedPx * displayScale }}
            />
          )}

          {guideV && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#4F0000] z-30" />
          )}
          {guideH && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#4F0000] z-30" />
          )}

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
                  onPointerDown={(e) => startMove(e, el)}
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
                    mixBlendMode:
                      el.blendMode && el.blendMode !== 'normal' ? el.blendMode : undefined,
                    filter: filterCss !== 'none' ? filterCss : undefined,
                    transform: transformParts.length ? transformParts.join(' ') : undefined,
                    cursor: isDrawingTool
                      ? 'crosshair'
                      : activeTool === 'eyedropper'
                        ? 'copy'
                        : el.locked
                          ? 'not-allowed'
                          : isEditingText
                            ? 'text'
                            : 'move',
                    touchAction: 'none',
                  }}
                >
                  <div className="w-full h-full relative" style={getMaskStyle(el)}>
                    {el.type === 'rect' && (
                      <div
                        className="w-full h-full"
                        style={{
                          background: getFillCss(el),
                          border:
                            el.stroke && (el.strokeWidth ?? 1) > 0
                              ? `${el.strokeWidth ?? 2}px ${el.strokeDash || 'solid'} ${el.stroke}`
                              : undefined,
                          borderRadius: el.borderRadius ?? 0,
                          boxShadow: getShadowCss(el),
                        }}
                      />
                    )}

                    {el.type === 'circle' && (
                      <div
                        className="w-full h-full rounded-full"
                        style={{
                          background: getFillCss(el),
                          border:
                            el.stroke && (el.strokeWidth ?? 1) > 0
                              ? `${el.strokeWidth ?? 2}px ${el.strokeDash || 'solid'} ${el.stroke}`
                              : undefined,
                          boxShadow: getShadowCss(el),
                        }}
                      />
                    )}

                    {polyPts && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="w-full h-full overflow-visible pointer-events-none"
                        style={{
                          filter: el.shadowEnabled
                            ? `drop-shadow(${el.shadowX ?? 0}px ${el.shadowY ?? 8}px ${
                                el.shadowBlur ?? 12
                              }px ${el.shadowColor || 'rgba(0,0,0,0.28)'})`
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
                          fill={
                            el.gradientEnabled && el.gradientColor2
                              ? `url(#${gradId})`
                              : el.fill || '#4F0000'
                          }
                          stroke={el.stroke || 'none'}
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
                          fill={el.fill || '#4F0000'}
                          stroke={el.stroke || 'none'}
                          strokeWidth={el.strokeWidth ?? 0}
                        />
                      </svg>
                    )}

                    {el.type === 'line' && (
                      <div
                        className="w-full h-full flex items-center"
                        style={{
                          boxShadow: getShadowCss(el),
                        }}
                      >
                        <div
                          className="w-full"
                          style={{
                            borderTop: `${Math.max(2, el.height)}px ${el.strokeDash || 'solid'} ${
                              el.fill || '#171717'
                            }`,
                          }}
                        />
                      </div>
                    )}

                    {el.type === 'brush' && el.brushPoints && el.brushPoints.length > 1 && (
                      <svg
                        viewBox={`0 0 ${el.width} ${el.height}`}
                        className="w-full h-full overflow-visible pointer-events-none"
                      >
                        <polyline
                          points={el.brushPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke={el.brushTool === 'eraser' ? backgroundColor : el.fill || '#4F0000'}
                          strokeWidth={el.brushSize ?? 14}
                          strokeLinecap="round"
                          strokeLinejoin="round"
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
                          className="w-full h-full bg-white/80 resize-none outline-none border border-[#4F0000] p-0"
                          style={{
                            fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                            fontSize: el.fontSize ?? 42,
                            fontWeight: el.fontWeight ?? 400,
                            fontStyle: el.fontStyle ?? 'normal',
                            color: el.fill || '#171717',
                            textAlign: el.textAlign || 'left',
                            lineHeight: el.lineHeight ?? 1.2,
                            letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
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
                          }}
                        >
                          {el.text}
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}

            {draftPoints && draftPoints.length > 1 && (
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="pointer-events-none absolute inset-0 w-full h-full z-40"
              >
                <polyline
                  points={draftPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={activeTool === 'eraser' ? backgroundColor : brushColor}
                  strokeWidth={brushSize}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>

          {/* Cadre de transformation interactif Photoshop (8 poignées + poignée rotation) */}
          {selectedEl && !isDrawingTool && editingTextId !== selectedEl.id && (
            <div
              className="pointer-events-none absolute z-40"
              style={{
                left: selectedEl.x * displayScale,
                top: selectedEl.y * displayScale,
                width: selectedEl.width * displayScale,
                height: selectedEl.height * displayScale,
                transform: selectedEl.rotation ? `rotate(${selectedEl.rotation}deg)` : undefined,
                border: selectedEl.locked ? '1.5px dashed #737373' : '1.5px solid #4F0000',
              }}
            >
              {!selectedEl.locked && (
                <>
                  {/* Poignée de rotation */}
                  <div
                    className="pointer-events-auto absolute left-1/2 -translate-x-1/2 -top-8 flex flex-col items-center cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => startRotate(e, selectedEl)}
                    title="Pivoter (maintenir Maj pour 15°)"
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-[#4F0000] shadow" />
                    <div className="w-px h-4 bg-[#4F0000]" />
                  </div>

                  {/* 8 poignées de redimensionnement */}
                  {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as HandleDir[]).map((dir) => (
                    <div
                      key={dir}
                      onPointerDown={(e) => startResize(e, selectedEl, dir)}
                      className="pointer-events-auto absolute w-3 h-3 bg-white border-2 border-[#4F0000] shadow-sm"
                      style={{
                        ...HANDLE_POS[dir],
                        cursor: HANDLE_CURSORS[dir],
                      }}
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
