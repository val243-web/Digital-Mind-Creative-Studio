import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Brush,
  Circle,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Grid,
  Group,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Shapes,
  Sliders,
  Square,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  BrushPoint,
  Design,
  DesignElement,
  DesignFormatId,
  ImageAdjustments,
  LayerBlendMode,
} from '../../types/studio';
import { createId, DESIGN_FORMATS, formatDateTimeFr, getFormatById } from '../../lib/formats';
import {
  buildCssFilter,
  DEFAULT_ADJUSTMENTS,
  estimateExportSizeKb,
  exportScene,
} from '../../lib/exportEngine';
import { EditorialModal } from '../ui/Primitives';

export type StudioTool = 'move' | 'brush' | 'eraser' | 'eyedropper';

interface HistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  elements: DesignElement[];
}

interface FilterPreset {
  id: string;
  label: string;
  adjustments: ImageAdjustments;
}

const FILTER_PRESETS: FilterPreset[] = [
  { id: 'orig', label: 'Original', adjustments: { ...DEFAULT_ADJUSTMENTS } },
  {
    id: 'bw',
    label: 'N&B éditorial',
    adjustments: { ...DEFAULT_ADJUSTMENTS, grayscale: 100, contrast: 118, brightness: 102 },
  },
  {
    id: 'warm',
    label: 'Chaud atelier',
    adjustments: { ...DEFAULT_ADJUSTMENTS, temperature: 28, saturation: 108, contrast: 106 },
  },
  {
    id: 'sepia',
    label: 'Sépia archive',
    adjustments: { ...DEFAULT_ADJUSTMENTS, sepia: 68, contrast: 108, vignette: 24 },
  },
  {
    id: 'punch',
    label: 'Contraste fort',
    adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 138, saturation: 116 },
  },
  {
    id: 'soft',
    label: 'Flou doux',
    adjustments: { ...DEFAULT_ADJUSTMENTS, blur: 4, brightness: 105 },
  },
  {
    id: 'vignette',
    label: 'Vignette studio',
    adjustments: { ...DEFAULT_ADJUSTMENTS, vignette: 58, contrast: 110 },
  },
];

const BLEND_MODE_OPTIONS: Array<{ value: LayerBlendMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Produit' },
  { value: 'screen', label: 'Superposition' },
  { value: 'overlay', label: 'Incrustation' },
  { value: 'darken', label: 'Obscurcir' },
  { value: 'lighten', label: 'Éclaircir' },
];

interface CanvasStageProps {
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
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [guideV, setGuideV] = useState(false);
  const [guideH, setGuideH] = useState(false);
  const [draftPoints, setDraftPoints] = useState<BrushPoint[] | null>(null);

  const displayScale = Math.min(0.46, 560 / Math.max(width, height)) * zoom;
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

  const handlePointerDown = (e: React.PointerEvent, el: DesignElement) => {
    if (isDrawingTool) return;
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
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent, el: DesignElement) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== el.id) return;
    const dx = (e.clientX - drag.startX) / displayScale;
    const dy = (e.clientY - drag.startY) / displayScale;
    let nextX = Math.round(drag.origX + dx);
    let nextY = Math.round(drag.origY + dy);

    // Magnétisme léger au centre
    const centerX = width / 2;
    const centerY = height / 2;
    const elCenterX = nextX + el.width / 2;
    const elCenterY = nextY + el.height / 2;

    if (Math.abs(elCenterX - centerX) < 16) {
      nextX = Math.round(centerX - el.width / 2);
      setGuideV(true);
    } else {
      setGuideV(false);
    }

    if (Math.abs(elCenterY - centerY) < 16) {
      nextY = Math.round(centerY - el.height / 2);
      setGuideH(true);
    } else {
      setGuideH(false);
    }

    drag.moved = true;
    onUpdateElement(el.id, { x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    if (dragRef.current?.moved) {
      onCommitHistory('Déplacement de calque');
    }
    dragRef.current = null;
    setGuideV(false);
    setGuideH(false);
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
        <polygon
          points="50,6 62,38 94,50 62,62 50,94 38,62 6,50 38,38"
          fill={color}
        />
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
      return {
        clipPath: 'inset(12% 12% 12% 12%)',
        opacity: (el.opacity ?? 1) * 0.9,
      };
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

  return (
    <div
      className="relative flex items-center justify-center p-6 sm:p-10 min-h-[420px] overflow-auto select-none"
      onPointerDown={() => {
        if (activeTool === 'move') onSelect(null);
      }}
    >
      <div className="relative shrink-0" style={{ paddingLeft: showRulers ? 22 : 0, paddingTop: showRulers ? 20 : 0 }}>
        {/* Règle horizontale */}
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

        {/* Règle verticale */}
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

        {/* Coin règles */}
        {showRulers && (
          <div className="absolute top-0 left-0 w-[22px] h-5 bg-[#F5F5F5] dark:bg-neutral-800 border-r border-b border-[#D4D4D4] dark:border-neutral-700 flex items-center justify-center text-[8px] font-mono text-neutral-400">
            px
          </div>
        )}

        {/* Canevas principal */}
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          className="relative shadow-xl border border-black/10 shrink-0"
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
          {/* Grille optionnelle */}
          {showGrid && (
            <div
              className="pointer-events-none absolute inset-0 z-10 opacity-30"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(79,0,0,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(79,0,0,0.18) 1px, transparent 1px)',
                backgroundSize: `${(width / 12) * displayScale}px ${(height / 12) * displayScale}px`,
              }}
            />
          )}

          {/* Zone de fond perdu / repères d'impression */}
          {showCropMarks && (
            <div
              className="pointer-events-none absolute z-20 border border-dashed border-[#4F0000]/60"
              style={{ inset: bleedPx * displayScale }}
            />
          )}

          {/* Guides d'alignement magnétiques */}
          {guideV && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#4F0000] z-30" />
          )}
          {guideH && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#4F0000] z-30" />
          )}

          {/* Conteneur logique aux dimensions réelles */}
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
              const isSelected = el.id === selectedId;
              const filterCss = buildCssFilter(el.adjustments);
              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => handlePointerDown(e, el)}
                  onPointerMove={(e) => handlePointerMove(e, el)}
                  onPointerUp={handlePointerUp}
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
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                    cursor: isDrawingTool
                      ? 'crosshair'
                      : activeTool === 'eyedropper'
                        ? 'copy'
                        : el.locked
                          ? 'not-allowed'
                          : 'move',
                    touchAction: 'none',
                    outline:
                      isSelected && !isDrawingTool
                        ? `${Math.max(2, 2 / displayScale)}px solid #4F0000`
                        : 'none',
                    outlineOffset: isSelected && !isDrawingTool ? 4 : 0,
                  }}
                >
                  <div className="w-full h-full relative" style={getMaskStyle(el)}>
                    {el.type === 'rect' && (
                      <div
                        className="w-full h-full"
                        style={{
                          backgroundColor: el.fill || 'transparent',
                          border: el.stroke
                            ? `${el.strokeWidth ?? 1}px solid ${el.stroke}`
                            : undefined,
                          borderRadius: el.borderRadius ?? 0,
                        }}
                      />
                    )}
                    {el.type === 'circle' && (
                      <div
                        className="w-full h-full rounded-full"
                        style={{
                          backgroundColor: el.fill || 'transparent',
                          border: el.stroke
                            ? `${el.strokeWidth ?? 1}px solid ${el.stroke}`
                            : undefined,
                        }}
                      />
                    )}
                    {el.type === 'line' && (
                      <div
                        className="w-full"
                        style={{
                          height: Math.max(2, el.height),
                          backgroundColor: el.fill || '#171717',
                        }}
                      />
                    )}
                    {el.type === 'brush' && el.brushPoints && el.brushPoints.length > 1 && (
                      <svg
                        viewBox={`0 0 ${el.width} ${el.height}`}
                        className="w-full h-full overflow-visible pointer-events-none"
                      >
                        <polyline
                          points={el.brushPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke={
                            el.brushTool === 'eraser'
                              ? backgroundColor
                              : el.fill || '#4F0000'
                          }
                          strokeWidth={el.brushSize ?? 14}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                    {el.type === 'image' && el.src && (
                      <div className="w-full h-full relative overflow-hidden" style={{ borderRadius: el.borderRadius ?? 0 }}>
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
                    {el.type === 'text' && (
                      <div
                        className="w-full h-full whitespace-pre-wrap break-words"
                        style={{
                          fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                          fontSize: el.fontSize ?? 42,
                          fontWeight: el.fontWeight ?? 400,
                          fontStyle: el.fontStyle ?? 'normal',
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
                    )}
                  </div>
                </div>
              );
            })}

            {/* Aperçu temps réel du tracé pinceau / gomme */}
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
        </div>
      </div>
    </div>
  );
};

export const DesignStudioView: React.FC = () => {
  const {
    db,
    activeDesignId,
    openDesign,
    addDesign,
    updateDesign,
    deleteDesign,
    duplicateDesign,
    recordExport,
    showToast,
    setRoute,
    updatePersonalization,
    lastAutosaveAt,
  } = useStudioStore();

  const currentDesign = db.designs.find((d) => d.id === activeDesignId) ?? db.designs[0] ?? null;
  const personalization = db.personalization;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(db.settings.gridSnapDefault);
  const [showRulers, setShowRulers] = useState(personalization?.showRulers ?? true);
  const [leftVisible, setLeftVisible] = useState(personalization?.leftPanelVisible ?? true);
  const [rightVisible, setRightVisible] = useState(personalization?.rightPanelVisible ?? true);
  const [activeTool, setActiveTool] = useState<StudioTool>('move');
  const [brushColor, setBrushColor] = useState('#4F0000');
  const [brushSize, setBrushSize] = useState(14);
  const [rightTab, setRightTab] = useState<'props' | 'layers' | 'adjust' | 'brand' | 'history'>('props');
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF'>(
    db.settings.defaultExportFormat
  );
  const [exportQuality, setExportQuality] = useState(db.settings.defaultExportQuality);
  const [exportScale, setExportScale] = useState(1);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportCropMarks, setExportCropMarks] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [historyPast, setHistoryPast] = useState<HistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistoryEntry[]>([]);
  const lastSnapshotRef = useRef<string>('');

  useEffect(() => {
    setShowRulers(personalization?.showRulers ?? true);
    setLeftVisible(personalization?.leftPanelVisible ?? true);
    setRightVisible(personalization?.rightPanelVisible ?? true);
  }, [
    personalization?.showRulers,
    personalization?.leftPanelVisible,
    personalization?.rightPanelVisible,
  ]);

  useEffect(() => {
    if (currentDesign) {
      lastSnapshotRef.current = JSON.stringify(currentDesign.elements);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedId(null);
      setExportCropMarks(Boolean(currentDesign.showCropMarks));
    }
  }, [currentDesign?.id]);

  const pushHistory = (label = 'Modification') => {
    if (!currentDesign) return;
    const snap = lastSnapshotRef.current;
    if (!snap) return;
    const entry: HistoryEntry = {
      id: createId('hist'),
      label,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      elements: JSON.parse(snap),
    };
    setHistoryPast((prev) => [...prev.slice(-29), entry]);
    setHistoryFuture([]);
    lastSnapshotRef.current = JSON.stringify(currentDesign.elements);
  };

  const handleUndo = () => {
    if (!currentDesign || historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [
      {
        id: createId('hist'),
        label: previous.label,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        elements: currentDesign.elements,
      },
      ...prev,
    ]);
    lastSnapshotRef.current = JSON.stringify(previous.elements);
    updateDesign(currentDesign.id, { elements: previous.elements });
  };

  const handleRedo = () => {
    if (!currentDesign || historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [
      ...prev,
      {
        id: createId('hist'),
        label: next.label,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        elements: currentDesign.elements,
      },
    ]);
    lastSnapshotRef.current = JSON.stringify(next.elements);
    updateDesign(currentDesign.id, { elements: next.elements });
  };

  const restoreHistoryIndex = (index: number) => {
    if (!currentDesign) return;
    const target = historyPast[index];
    if (!target) return;
    setHistoryPast(historyPast.slice(0, index));
    lastSnapshotRef.current = JSON.stringify(target.elements);
    updateDesign(currentDesign.id, { elements: target.elements });
    showToast(`État restauré : ${target.label}.`, 'info');
  };

  const selectedElement = currentDesign?.elements.find((e) => e.id === selectedId) ?? null;

  const updateElement = (id: string, patch: Partial<DesignElement>) => {
    if (!currentDesign) return;
    const next = currentDesign.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
    updateDesign(currentDesign.id, { elements: next });
  };

  const updateAdjustments = (id: string, patch: Partial<ImageAdjustments>) => {
    const target = currentDesign?.elements.find((e) => e.id === id);
    if (!target) return;
    updateElement(id, {
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        ...(target.adjustments ?? {}),
        ...patch,
      },
    });
  };

  const applyFilterPreset = (preset: FilterPreset) => {
    if (!currentDesign) return;
    const target = selectedElement ?? currentDesign.elements.find((e) => e.type === 'image');
    if (!target) {
      showToast('Sélectionnez un calque pour appliquer ce filtre.', 'info');
      return;
    }
    pushHistory(`Filtre : ${preset.label}`);
    updateElement(target.id, { adjustments: { ...preset.adjustments } });
    showToast(`Filtre « ${preset.label} » appliqué.`, 'success');
  };

  const addElement = (el: DesignElement, historyLabel?: string) => {
    if (!currentDesign) return;
    pushHistory(historyLabel || `Ajout : ${el.name}`);
    updateDesign(currentDesign.id, { elements: [...currentDesign.elements, el] });
    setSelectedId(el.id);
    if (el.type !== 'brush') {
      setActiveTool('move');
      setRightTab('props');
    }
  };

  const removeSelected = () => {
    if (!currentDesign || !selectedId) return;
    pushHistory('Suppression de calque');
    updateDesign(currentDesign.id, {
      elements: currentDesign.elements.filter((e) => e.id !== selectedId),
    });
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!currentDesign || !selectedElement) return;
    const copy: DesignElement = {
      ...JSON.parse(JSON.stringify(selectedElement)),
      id: createId('el'),
      name: `${selectedElement.name} (copie)`,
      x: selectedElement.x + 32,
      y: selectedElement.y + 32,
    };
    addElement(copy, `Duplication : ${selectedElement.name}`);
  };

  const moveLayer = (id: string, dir: 'up' | 'down') => {
    if (!currentDesign) return;
    const idx = currentDesign.elements.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const next = [...currentDesign.elements];
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= next.length) return;
    pushHistory('Réorganisation des calques');
    [next[idx], next[target]] = [next[target], next[idx]];
    updateDesign(currentDesign.id, { elements: next });
  };

  const toggleGroupSelected = () => {
    if (!currentDesign || !selectedElement) return;
    pushHistory(selectedElement.groupId ? 'Dégroupement' : 'Groupement');
    if (selectedElement.groupId) {
      updateElement(selectedElement.id, { groupId: undefined });
      showToast('Élément retiré du groupe.', 'info');
    } else {
      updateElement(selectedElement.id, { groupId: 'grp-principal' });
      showToast('Élément ajouté au groupe principal.', 'info');
    }
  };

  const toggleRulers = () => {
    const next = !showRulers;
    setShowRulers(next);
    updatePersonalization({ showRulers: next });
  };

  // Raccourcis clavier bureau
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedElement) {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
        setShowGrid((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        toggleRulers();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement && !selectedElement.locked) {
        e.preventDefault();
        removeSelected();
        return;
      }
      if (selectedElement && !selectedElement.locked) {
        const step = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowLeft') updateElement(selectedElement.id, { x: selectedElement.x - step });
        if (e.key === 'ArrowRight') updateElement(selectedElement.id, { x: selectedElement.x + step });
        if (e.key === 'ArrowUp') updateElement(selectedElement.id, { y: selectedElement.y - step });
        if (e.key === 'ArrowDown') updateElement(selectedElement.id, { y: selectedElement.y + step });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentDesign) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      addElement(
        {
          id: createId('el'),
          type: 'image',
          name: file.name.slice(0, 28),
          x: Math.round(currentDesign.width * 0.12),
          y: Math.round(currentDesign.height * 0.2),
          width: Math.round(currentDesign.width * 0.76),
          height: Math.round(currentDesign.height * 0.48),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src,
          objectFit: 'cover',
        },
        `Image : ${file.name.slice(0, 18)}`
      );
    };
    reader.readAsDataURL(file);
  };

  const handleFormatChange = (fmtId: DesignFormatId) => {
    if (!currentDesign) return;
    const fmt = getFormatById(fmtId);
    updateDesign(currentDesign.id, {
      formatId: fmtId,
      width: fmtId === 'custom' ? currentDesign.width : fmt.width,
      height: fmtId === 'custom' ? currentDesign.height : fmt.height,
    });
  };

  const handleCreateNew = () => {
    const d: Design = {
      id: createId('des'),
      title: `Composition ${db.designs.length + 1}`,
      formatId: 'ig_portrait',
      width: 1080,
      height: 1350,
      backgroundColor: '#FFFFFF',
      tags: ['Nouveau'],
      dpi: 72,
      colorProfile: 'RGB',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements: [
        {
          id: createId('el'),
          type: 'text',
          name: 'Titre',
          x: 84,
          y: 160,
          width: 900,
          height: 200,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Titre principal',
          fontSize: 88,
          fontFamily: 'Cormorant Garamond',
          fontWeight: 600,
          textAlign: 'left',
          fill: '#171717',
          lineHeight: 1.1,
        },
      ],
    };
    addDesign(d);
    showToast('Nouveau document créé.', 'success');
  };

  const handlePickColor = (hex: string) => {
    setBrushColor(hex);
    if (selectedElement && selectedElement.type !== 'image') {
      updateElement(selectedElement.id, { fill: hex });
    }
    setActiveTool('move');
    showToast(`Couleur prélevée : ${hex}`, 'info');
  };

  const handleExport = async () => {
    if (!currentDesign) return;
    setExporting(true);
    try {
      await exportScene({
        title: currentDesign.title,
        format: exportFormat,
        width: currentDesign.width,
        height: currentDesign.height,
        backgroundColor: currentDesign.backgroundColor,
        elements: currentDesign.elements,
        quality: exportQuality / 100,
        scale: exportScale,
        transparentBg: exportTransparent,
        showCropMarks: exportCropMarks,
        bleedPx: currentDesign.bleedPx ?? 35,
      });
      recordExport({
        itemTitle: currentDesign.title,
        kind: 'Design',
        format: exportFormat,
        dimensions: `${Math.round(currentDesign.width * exportScale)} × ${Math.round(currentDesign.height * exportScale)}`,
        quality: exportQuality,
      });
      setExportOpen(false);
      showToast(`Export ${exportFormat} téléchargé avec succès.`, 'success');
    } finally {
      setExporting(false);
    }
  };

  const applyExportPreset = (presetId: string) => {
    const preset = db.exportPresets?.find((p) => p.id === presetId);
    if (!preset) return;
    setExportFormat(preset.format);
    setExportQuality(preset.quality);
    setExportScale(preset.scale);
    setExportTransparent(preset.transparentBg);
    setExportCropMarks(preset.includeCropMarks);
    showToast(`Préréglage « ${preset.name} » chargé.`, 'info');
  };

  if (!currentDesign) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-neutral-500 mb-4">Aucun design dans votre espace.</p>
        <button
          type="button"
          onClick={handleCreateNew}
          className="px-5 py-2.5 text-sm font-medium bg-[#4F0000] text-white cursor-pointer"
        >
          Créer mon premier design
        </button>
      </div>
    );
  }

  const estimatedKb = estimateExportSizeKb(
    currentDesign.width,
    currentDesign.height,
    exportFormat,
    exportQuality,
    exportScale
  );

  const menuDefs: Array<{
    id: string;
    label: string;
    items: Array<{ label: string; action: () => void; disabled?: boolean }>;
  }> = [
    {
      id: 'file',
      label: 'Fichier',
      items: [
        { label: 'Nouveau document', action: handleCreateNew },
        { label: 'Dupliquer le document', action: () => duplicateDesign(currentDesign.id) },
        { label: 'Ouvrir le Centre d’import', action: () => setRoute('import') },
        { label: 'Production créative (formats)', action: () => setRoute('production') },
        { label: 'Exporter…', action: () => setExportOpen(true) },
      ],
    },
    {
      id: 'edit',
      label: 'Édition',
      items: [
        { label: 'Annuler (Ctrl+Z)', action: handleUndo, disabled: historyPast.length === 0 },
        { label: 'Rétablir (Ctrl+Y)', action: handleRedo, disabled: historyFuture.length === 0 },
        { label: 'Dupliquer le calque (Ctrl+D)', action: duplicateSelected, disabled: !selectedElement },
        { label: 'Supprimer le calque', action: removeSelected, disabled: !selectedElement || selectedElement.locked },
      ],
    },
    {
      id: 'layer',
      label: 'Calque',
      items: [
        {
          label: selectedElement?.locked ? 'Déverrouiller le calque' : 'Verrouiller le calque',
          action: () => selectedElement && updateElement(selectedElement.id, { locked: !selectedElement.locked }),
          disabled: !selectedElement,
        },
        {
          label: selectedElement?.maskEnabled ? 'Désactiver le masque' : 'Activer un masque arrondi',
          action: () =>
            selectedElement &&
            updateElement(selectedElement.id, {
              maskEnabled: !selectedElement.maskEnabled,
              maskShape: selectedElement.maskShape || 'rounded',
            }),
          disabled: !selectedElement,
        },
        {
          label: selectedElement?.groupId ? 'Dégrouper' : 'Grouper',
          action: toggleGroupSelected,
          disabled: !selectedElement,
        },
        {
          label: 'Monter d’un niveau',
          action: () => selectedElement && moveLayer(selectedElement.id, 'up'),
          disabled: !selectedElement,
        },
        {
          label: 'Descendre d’un niveau',
          action: () => selectedElement && moveLayer(selectedElement.id, 'down'),
          disabled: !selectedElement,
        },
      ],
    },
    {
      id: 'filter',
      label: 'Filtre',
      items: FILTER_PRESETS.map((p) => ({
        label: p.label,
        action: () => applyFilterPreset(p),
      })),
    },
    {
      id: 'view',
      label: 'Affichage',
      items: [
        { label: showGrid ? 'Masquer la grille (G)' : 'Afficher la grille (G)', action: () => setShowGrid((v) => !v) },
        { label: showRulers ? 'Masquer les règles (R)' : 'Afficher les règles (R)', action: toggleRulers },
        { label: leftVisible ? 'Masquer la barre outils' : 'Afficher la barre outils', action: () => setLeftVisible((v) => !v) },
        { label: rightVisible ? 'Masquer le panneau droit' : 'Afficher le panneau droit', action: () => setRightVisible((v) => !v) },
        { label: 'Zoom 100 %', action: () => setZoom(1) },
      ],
    },
    {
      id: 'export',
      label: 'Export',
      items: [
        { label: 'Export avancé (PNG / WebP / PDF)…', action: () => setExportOpen(true) },
        {
          label: 'Télécharger SVG vectoriel',
          action: () => {
            setExportFormat('SVG');
            setExportOpen(true);
          },
        },
        {
          label: 'Préparer impression (traits de coupe)',
          action: () => {
            setExportFormat('PDF');
            setExportCropMarks(true);
            setExportOpen(true);
          },
        },
      ],
    },
  ];

  const currentAdj = selectedElement?.adjustments ?? DEFAULT_ADJUSTMENTS;

  return (
    <div
      className="flex flex-col h-[calc(100vh-3.5rem)]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Barre de menus éditoriale compacte */}
      <div className="hidden md:flex items-center justify-between px-5 h-8 bg-[#FAFAFA] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-neutral-800 text-[11px] z-20">
        <div className="flex items-center gap-1">
          {menuDefs.map((menu) => (
            <div key={menu.id} className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setOpenMenu((cur) => (cur === menu.id ? null : menu.id))}
                className={`px-2.5 py-1 hover:bg-[#EAEAEA] dark:hover:bg-neutral-800 cursor-pointer ${
                  openMenu === menu.id ? 'bg-[#EAEAEA] dark:bg-neutral-800 font-medium' : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {menu.label}
              </button>
              {openMenu === menu.id && (
                <div className="absolute left-0 top-full mt-0.5 w-60 bg-white dark:bg-[#1b1b1b] border border-[#D4D4D4] dark:border-neutral-700 shadow-lg py-1 z-50">
                  {menu.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        item.action();
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-[#F6EFEF] dark:hover:bg-neutral-800 hover:text-[#4F0000] dark:hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
          {currentDesign.width}×{currentDesign.height} px · {currentDesign.dpi ?? 72} DPI · {currentDesign.colorProfile ?? 'RGB'}
        </div>
      </div>

      {/* Barre d'outils supérieure */}
      <div className="bg-white dark:bg-[#171717] border-b border-[#E5E5E5] dark:border-neutral-800 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <select
            value={currentDesign.id}
            onChange={(e) => openDesign(e.target.value)}
            className="text-xs sm:text-sm font-medium bg-[#F5F5F5] dark:bg-neutral-800 border border-[#E5E5E5] dark:border-neutral-700 px-2.5 py-1.5 max-w-[180px] sm:max-w-[240px] truncate"
            aria-label="Choisir un design"
          >
            {db.designs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNew}
            title="Nouveau design"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <select
            value={currentDesign.formatId}
            onChange={(e) => handleFormatChange(e.target.value as DesignFormatId)}
            className="hidden md:block text-xs bg-white dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-700 px-2.5 py-1.5"
            aria-label="Format"
          >
            {DESIGN_FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({f.ratioLabel})
              </option>
            ))}
          </select>

          <span className="hidden xl:inline text-[11px] font-mono text-neutral-400 tabular-nums whitespace-nowrap">
            Sauvegardé {formatDateTimeFr(lastAutosaveAt || currentDesign.updatedAt)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            title="Annuler (Ctrl+Z)"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            title="Rétablir (Ctrl+Y)"
            className="p-1.5 border border-[#E5E5E5] dark:border-neutral-700 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Afficher la grille (G)"
            className={`p-1.5 border cursor-pointer ${
              showGrid
                ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                : 'border-[#E5E5E5] dark:border-neutral-700'
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleRulers}
            title="Afficher les règles (R)"
            className={`p-1.5 border cursor-pointer ${
              showRulers
                ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                : 'border-[#E5E5E5] dark:border-neutral-700'
            }`}
          >
            <Ruler className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setLeftVisible((v) => !v)}
            title="Afficher/masquer la barre d’outils"
            className="hidden lg:block p-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightVisible((v) => !v)}
            title="Afficher/masquer le panneau droit"
            className="hidden lg:block p-1.5 border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
          >
            <PanelRight className="w-4 h-4" />
          </button>
          <div className="hidden sm:flex items-center gap-1 border border-[#E5E5E5] dark:border-neutral-700 px-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="p-1 cursor-pointer"
              aria-label="Zoom arrière"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
              className="p-1 cursor-pointer"
              aria-label="Zoom avant"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter
          </button>
        </div>
      </div>

      {/* Corps 3 colonnes (adaptatif mobile) */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Barre d'outils gauche */}
        {leftVisible && (
          <div className="bg-white dark:bg-[#171717] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] dark:border-neutral-800 p-2 lg:w-[82px] flex lg:flex-col items-center gap-1 overflow-x-auto lg:overflow-y-auto shrink-0">
            <button
              type="button"
              onClick={() => setActiveTool('move')}
              className={`w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] cursor-pointer shrink-0 ${
                activeTool === 'move'
                  ? 'bg-[#F6EFEF] text-[#4F0000] font-medium'
                  : 'hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
              }`}
            >
              <MousePointer2 className="w-4 h-4" strokeWidth={1.6} />
              <span>Déplacer</span>
            </button>

            <button
              type="button"
              onClick={() =>
                addElement({
                  id: createId('el'),
                  type: 'text',
                  name: 'Texte éditorial',
                  x: 100,
                  y: 220,
                  width: 720,
                  height: 150,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  text: 'Nouveau texte',
                  fontSize: 64,
                  fontFamily: 'Cormorant Garamond',
                  fontWeight: 600,
                  textAlign: 'left',
                  fill: '#171717',
                  lineHeight: 1.15,
                })
              }
              className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <Type className="w-4 h-4" strokeWidth={1.6} />
              <span>Texte</span>
            </button>

            <button
              type="button"
              onClick={() =>
                addElement({
                  id: createId('el'),
                  type: 'rect',
                  name: 'Rectangle',
                  x: 140,
                  y: 260,
                  width: 360,
                  height: 220,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  fill: db.brandKit.colors[0]?.hex || '#4F0000',
                })
              }
              className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4" strokeWidth={1.6} />
              <span>Bloc</span>
            </button>

            <button
              type="button"
              onClick={() =>
                addElement({
                  id: createId('el'),
                  type: 'circle',
                  name: 'Cercle',
                  x: 240,
                  y: 300,
                  width: 260,
                  height: 260,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  fill: '#171717',
                })
              }
              className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <Circle className="w-4 h-4" strokeWidth={1.6} />
              <span>Cercle</span>
            </button>

            <button
              type="button"
              onClick={() =>
                addElement({
                  id: createId('el'),
                  type: 'line',
                  name: 'Filet',
                  x: 120,
                  y: 420,
                  width: 480,
                  height: 4,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  fill: '#4F0000',
                })
              }
              className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <Minus className="w-4 h-4" strokeWidth={1.6} />
              <span>Ligne</span>
            </button>

            <button
              type="button"
              onClick={() =>
                addElement({
                  id: createId('el'),
                  type: 'icon',
                  name: 'Ornement SVG',
                  x: 340,
                  y: 340,
                  width: 120,
                  height: 120,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  iconName: 'diamond',
                  fill: '#4F0000',
                })
              }
              className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <Shapes className="w-4 h-4" strokeWidth={1.6} />
              <span>Icône</span>
            </button>

            <label className="w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer shrink-0">
              <ImageIcon className="w-4 h-4" strokeWidth={1.6} />
              <span>Image</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>

            <div className="hidden lg:block w-10 h-px bg-[#E5E5E5] dark:bg-neutral-800 my-1" />

            <button
              type="button"
              onClick={() => setActiveTool('brush')}
              className={`w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] cursor-pointer shrink-0 ${
                activeTool === 'brush'
                  ? 'bg-[#F6EFEF] text-[#4F0000] font-medium'
                  : 'hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
              }`}
            >
              <Brush className="w-4 h-4" strokeWidth={1.6} />
              <span>Pinceau</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('eraser')}
              className={`w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] cursor-pointer shrink-0 ${
                activeTool === 'eraser'
                  ? 'bg-[#F6EFEF] text-[#4F0000] font-medium'
                  : 'hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
              }`}
            >
              <Eraser className="w-4 h-4" strokeWidth={1.6} />
              <span>Gomme</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('eyedropper')}
              className={`w-full flex flex-col items-center gap-1 px-2 py-2 text-[10px] cursor-pointer shrink-0 ${
                activeTool === 'eyedropper'
                  ? 'bg-[#F6EFEF] text-[#4F0000] font-medium'
                  : 'hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
              }`}
            >
              <Pipette className="w-4 h-4" strokeWidth={1.6} />
              <span>Pipette</span>
            </button>
          </div>
        )}

        {/* Zone centrale canevas */}
        <div className="flex-1 bg-[#EAEAEA] dark:bg-[#0D0D0D] overflow-auto flex flex-col">
          {(activeTool === 'brush' || activeTool === 'eraser') && (
            <div className="bg-white/95 dark:bg-[#171717] border-b border-[#E5E5E5] dark:border-neutral-800 px-4 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-4">
                <span className="font-medium text-[#4F0000] dark:text-[#f0baba]">
                  {activeTool === 'brush' ? 'Mode Pinceau actif' : 'Mode Gomme actif'}
                </span>
                {activeTool === 'brush' && (
                  <label className="flex items-center gap-2">
                    <span className="text-neutral-500">Couleur</span>
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      className="w-7 h-6 border border-[#D4D4D4] p-0.5 cursor-pointer"
                    />
                  </label>
                )}
                <label className="flex items-center gap-2">
                  <span className="text-neutral-500">Épaisseur ({brushSize} px)</span>
                  <input
                    type="range"
                    min={4}
                    max={64}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-28 accent-[#4F0000]"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => setActiveTool('move')}
                className="px-2.5 py-1 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
              >
                Terminer le tracé
              </button>
            </div>
          )}

          {activeTool === 'eyedropper' && (
            <div className="bg-[#4F0000] text-white px-4 py-2 flex items-center justify-between text-xs">
              <span>Cliquez sur un élément ou sur le fond du canevas pour prélever sa couleur.</span>
              <button
                type="button"
                onClick={() => setActiveTool('move')}
                className="underline cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}

          <div className="flex-1 flex items-center justify-center">
            <DesignCanvasStage
              width={currentDesign.width}
              height={currentDesign.height}
              backgroundColor={currentDesign.backgroundColor}
              elements={currentDesign.elements}
              selectedId={selectedId}
              zoom={zoom}
              showGrid={showGrid}
              showRulers={showRulers}
              showCropMarks={Boolean(currentDesign.showCropMarks)}
              bleedPx={currentDesign.bleedPx ?? 35}
              activeTool={activeTool}
              brushColor={brushColor}
              brushSize={brushSize}
              onSelect={setSelectedId}
              onUpdateElement={updateElement}
              onCommitHistory={pushHistory}
              onAddBrushElement={(el) => addElement(el, el.name)}
              onPickColor={handlePickColor}
            />
          </div>
        </div>

        {/* Panneau droit : Propriétés / Calques / Réglages / Marque / Historique */}
        {rightVisible && (
          <aside className="bg-white dark:bg-[#171717] border-t lg:border-t-0 lg:border-l border-[#E5E5E5] dark:border-neutral-800 w-full lg:w-[340px] flex flex-col max-h-[42vh] lg:max-h-none overflow-hidden shrink-0">
            <div className="grid grid-cols-5 border-b border-[#E5E5E5] dark:border-neutral-800 text-[11px] font-medium">
              {[
                { id: 'props', label: 'Props' },
                { id: 'layers', label: `Calques` },
                { id: 'adjust', label: 'Réglages' },
                { id: 'brand', label: 'Marque' },
                { id: 'history', label: 'Histo.' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setRightTab(tab.id as 'props' | 'layers' | 'adjust' | 'brand' | 'history')
                  }
                  className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                    rightTab === tab.id
                      ? 'border-[#4F0000] text-[#4F0000] dark:text-[#f0baba]'
                      : 'border-transparent text-neutral-500 hover:text-[#171717] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {rightTab === 'props' && (
                <>
                  {!selectedElement ? (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-neutral-500 mb-1">Titre du design</label>
                        <input
                          type="text"
                          value={currentDesign.title}
                          onChange={(e) => updateDesign(currentDesign.id, { title: e.target.value })}
                          className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-neutral-500 mb-1">Largeur (px)</label>
                          <input
                            type="number"
                            min={200}
                            max={6000}
                            value={currentDesign.width}
                            onChange={(e) =>
                              updateDesign(currentDesign.id, {
                                formatId: 'custom',
                                width: Math.max(200, Number(e.target.value) || 1080),
                              })
                            }
                            className="w-full px-2.5 py-2 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="block text-neutral-500 mb-1">Hauteur (px)</label>
                          <input
                            type="number"
                            min={200}
                            max={6000}
                            value={currentDesign.height}
                            onChange={(e) =>
                              updateDesign(currentDesign.id, {
                                formatId: 'custom',
                                height: Math.max(200, Number(e.target.value) || 1080),
                              })
                            }
                            className="w-full px-2.5 py-2 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-neutral-500 mb-1">Fond du canevas</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={currentDesign.backgroundColor}
                            onChange={(e) =>
                              updateDesign(currentDesign.id, { backgroundColor: e.target.value })
                            }
                            className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={currentDesign.backgroundColor}
                            onChange={(e) =>
                              updateDesign(currentDesign.id, { backgroundColor: e.target.value })
                            }
                            className="flex-1 px-2.5 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                      </div>

                      {/* Paramètres impression / production */}
                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-2.5">
                        <div className="font-medium text-neutral-700 dark:text-neutral-200">
                          Prépresse & résolution
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-neutral-500 mb-1">DPI</label>
                            <select
                              value={currentDesign.dpi ?? 72}
                              onChange={(e) =>
                                updateDesign(currentDesign.id, { dpi: Number(e.target.value) })
                              }
                              className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono"
                            >
                              <option value={72}>72 DPI (Écran)</option>
                              <option value={150}>150 DPI (Web HD)</option>
                              <option value={300}>300 DPI (Impression)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-neutral-500 mb-1">Profil</label>
                            <select
                              value={currentDesign.colorProfile ?? 'RGB'}
                              onChange={(e) =>
                                updateDesign(currentDesign.id, {
                                  colorProfile: e.target.value as 'RGB' | 'CMYK',
                                })
                              }
                              className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              <option value="RGB">RVB (Écran)</option>
                              <option value="CMYK">CMJN (Prépresse)</option>
                            </select>
                          </div>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(currentDesign.showCropMarks)}
                            onChange={(e) =>
                              updateDesign(currentDesign.id, { showCropMarks: e.target.checked })
                            }
                            className="accent-[#4F0000]"
                          />
                          <span>Afficher le fond perdu et repères de coupe</span>
                        </label>
                      </div>

                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 flex gap-2">
                        <button
                          type="button"
                          onClick={() => duplicateDesign(currentDesign.id)}
                          className="flex-1 py-2 border border-[#D4D4D4] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                        >
                          Dupliquer
                        </button>
                        {db.designs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteDesign(currentDesign.id);
                              showToast('Design supprimé.', 'info');
                            }}
                            className="px-3 py-2 border border-[#E5E5E5] text-[#4F0000] hover:bg-[#F6EFEF] cursor-pointer"
                          >
                            Supprimer
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E5E5E5] dark:border-neutral-800">
                        <span className="font-semibold truncate">{selectedElement.name}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={toggleGroupSelected}
                            title={selectedElement.groupId ? 'Dégrouper' : 'Grouper'}
                            className="p-1.5 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            {selectedElement.groupId ? (
                              <Ungroup className="w-3.5 h-3.5" />
                            ) : (
                              <Group className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={duplicateSelected}
                            title="Dupliquer"
                            className="p-1.5 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={removeSelected}
                            title="Supprimer"
                            className="p-1.5 text-[#4F0000] hover:bg-[#F6EFEF] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="text-neutral-500 mb-1.5">Alignement</div>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={() => updateElement(selectedElement.id, { x: 72 })}
                            className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                          >
                            Gauche
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateElement(selectedElement.id, {
                                x: Math.round((currentDesign.width - selectedElement.width) / 2),
                              })
                            }
                            className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                          >
                            Centrer H
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateElement(selectedElement.id, {
                                y: Math.round((currentDesign.height - selectedElement.height) / 2),
                              })
                            }
                            className="py-1.5 border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] cursor-pointer"
                          >
                            Centrer V
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-neutral-500 block mb-1">X</label>
                          <input
                            type="number"
                            value={Math.round(selectedElement.x)}
                            onChange={(e) =>
                              updateElement(selectedElement.id, { x: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="text-neutral-500 block mb-1">Y</label>
                          <input
                            type="number"
                            value={Math.round(selectedElement.y)}
                            onChange={(e) =>
                              updateElement(selectedElement.id, { y: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="text-neutral-500 block mb-1">Largeur</label>
                          <input
                            type="number"
                            value={Math.round(selectedElement.width)}
                            onChange={(e) =>
                              updateElement(selectedElement.id, {
                                width: Math.max(8, Number(e.target.value)),
                              })
                            }
                            className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="text-neutral-500 block mb-1">Hauteur</label>
                          <input
                            type="number"
                            value={Math.round(selectedElement.height)}
                            onChange={(e) =>
                              updateElement(selectedElement.id, {
                                height: Math.max(2, Number(e.target.value)),
                              })
                            }
                            className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-neutral-500 flex items-center gap-1 mb-1">
                            <RotateCw className="w-3 h-3" /> Rotation (°)
                          </label>
                          <input
                            type="number"
                            value={selectedElement.rotation}
                            onChange={(e) =>
                              updateElement(selectedElement.id, { rotation: Number(e.target.value) })
                            }
                            className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="text-neutral-500 block mb-1">
                            Opacité ({Math.round((selectedElement.opacity ?? 1) * 100)}%)
                          </label>
                          <input
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            value={selectedElement.opacity ?? 1}
                            onChange={(e) =>
                              updateElement(selectedElement.id, { opacity: Number(e.target.value) })
                            }
                            className="w-full accent-[#4F0000] mt-2"
                          />
                        </div>
                      </div>

                      {/* Propriétés Texte avancées */}
                      {selectedElement.type === 'text' && (
                        <div className="space-y-3 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
                          <div>
                            <label className="text-neutral-500 block mb-1">Texte</label>
                            <textarea
                              rows={3}
                              value={selectedElement.text || ''}
                              onChange={(e) =>
                                updateElement(selectedElement.id, { text: e.target.value })
                              }
                              className="w-full px-2.5 py-2 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-neutral-500 block mb-1">Police</label>
                              <select
                                value={selectedElement.fontFamily || 'Cormorant Garamond'}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, { fontFamily: e.target.value })
                                }
                                className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              >
                                <option value="Cormorant Garamond">Cormorant Garamond</option>
                                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                                <option value="IBM Plex Mono">IBM Plex Mono</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-neutral-500 block mb-1">Taille (px)</label>
                              <input
                                type="number"
                                min={12}
                                max={240}
                                value={selectedElement.fontSize ?? 42}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    fontSize: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-neutral-500 block mb-1">Interlignage</label>
                              <input
                                type="number"
                                step={0.05}
                                min={0.8}
                                max={2.5}
                                value={selectedElement.lineHeight ?? 1.2}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    lineHeight: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              />
                            </div>
                            <div>
                              <label className="text-neutral-500 block mb-1">Interlettrage (px)</label>
                              <input
                                type="number"
                                step={0.5}
                                min={-4}
                                max={24}
                                value={selectedElement.letterSpacing ?? 0}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    letterSpacing: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            {[
                              { val: 'left' as const, icon: AlignLeft },
                              { val: 'center' as const, icon: AlignCenter },
                              { val: 'right' as const, icon: AlignRight },
                            ].map((al) => {
                              const Icon = al.icon;
                              return (
                                <button
                                  key={al.val}
                                  type="button"
                                  onClick={() =>
                                    updateElement(selectedElement.id, { textAlign: al.val })
                                  }
                                  className={`flex-1 py-1.5 flex items-center justify-center border cursor-pointer ${
                                    selectedElement.textAlign === al.val
                                      ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                                      : 'border-[#E5E5E5] dark:border-neutral-700'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() =>
                                updateElement(selectedElement.id, {
                                  textTransform:
                                    selectedElement.textTransform === 'uppercase'
                                      ? 'none'
                                      : 'uppercase',
                                })
                              }
                              className={`px-2.5 py-1.5 border text-[11px] font-semibold cursor-pointer ${
                                selectedElement.textTransform === 'uppercase'
                                  ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                                  : 'border-[#E5E5E5] dark:border-neutral-700'
                              }`}
                              title="Majuscules"
                            >
                              AA
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateElement(selectedElement.id, {
                                  fontStyle:
                                    selectedElement.fontStyle === 'italic' ? 'normal' : 'italic',
                                })
                              }
                              className={`px-2.5 py-1.5 border text-[11px] italic cursor-pointer ${
                                selectedElement.fontStyle === 'italic'
                                  ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                                  : 'border-[#E5E5E5] dark:border-neutral-700'
                              }`}
                              title="Italique"
                            >
                              I
                            </button>
                          </div>

                          <div className="space-y-2 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedElement.textShadow)}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, { textShadow: e.target.checked })
                                }
                                className="accent-[#4F0000]"
                              />
                              <span>Ombre portée douce</span>
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-neutral-500 block mb-1">Contour (px)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={12}
                                  value={selectedElement.textOutlineWidth ?? 0}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      textOutlineWidth: Number(e.target.value),
                                      textOutlineColor:
                                        selectedElement.textOutlineColor || '#4F0000',
                                    })
                                  }
                                  className="w-full px-2 py-1 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                />
                              </div>
                              <div>
                                <label className="text-neutral-500 block mb-1">Couleur contour</label>
                                <input
                                  type="color"
                                  value={selectedElement.textOutlineColor || '#4F0000'}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      textOutlineColor: e.target.value,
                                    })
                                  }
                                  className="w-full h-7 border border-[#D4D4D4] p-0.5 cursor-pointer"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-neutral-500">Fond de bloc texte</label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={selectedElement.textBackground || '#FFFFFF'}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      textBackground: e.target.value,
                                    })
                                  }
                                  className="w-7 h-6 border border-[#D4D4D4] p-0.5 cursor-pointer"
                                />
                                {selectedElement.textBackground && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateElement(selectedElement.id, {
                                        textBackground: undefined,
                                      })
                                    }
                                    className="text-[10px] underline text-neutral-500 cursor-pointer"
                                  >
                                    Retirer
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {selectedElement.type === 'icon' && (
                        <div>
                          <label className="text-neutral-500 block mb-1">Symbole SVG</label>
                          <select
                            value={selectedElement.iconName || 'diamond'}
                            onChange={(e) =>
                              updateElement(selectedElement.id, {
                                iconName: e.target.value as DesignElement['iconName'],
                              })
                            }
                            className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            <option value="diamond">Losange</option>
                            <option value="star">Étoile éditoriale</option>
                            <option value="quote">Guillemet</option>
                            <option value="arrow-right">Flèche droite</option>
                            <option value="circle-dot">Cercle pointé</option>
                            <option value="frame">Cadre double</option>
                          </select>
                        </div>
                      )}

                      {selectedElement.type === 'image' && (
                        <div className="space-y-2 pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                          <label className="text-neutral-500 block">Recadrage</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateElement(selectedElement.id, { objectFit: 'cover' })}
                              className={`py-1.5 border cursor-pointer ${
                                selectedElement.objectFit !== 'contain'
                                  ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                                  : 'border-[#E5E5E5] dark:border-neutral-700'
                              }`}
                            >
                              Remplir (Cover)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateElement(selectedElement.id, { objectFit: 'contain' })
                              }
                              className={`py-1.5 border cursor-pointer ${
                                selectedElement.objectFit === 'contain'
                                  ? 'border-[#4F0000] bg-[#F6EFEF] text-[#4F0000]'
                                  : 'border-[#E5E5E5] dark:border-neutral-700'
                              }`}
                            >
                              Entier (Contain)
                            </button>
                          </div>
                        </div>
                      )}

                      {selectedElement.type !== 'image' && (
                        <div className="pt-2 border-t border-[#E5E5E5] dark:border-neutral-800">
                          <label className="text-neutral-500 block mb-1">Couleur</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={
                                selectedElement.fill && selectedElement.fill !== 'transparent'
                                  ? selectedElement.fill
                                  : '#4F0000'
                              }
                              onChange={(e) =>
                                updateElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="w-9 h-8 border border-[#D4D4D4] p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={selectedElement.fill || ''}
                              onChange={(e) =>
                                updateElement(selectedElement.id, { fill: e.target.value })
                              }
                              className="flex-1 px-2 py-1.5 font-mono border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {db.brandKit.colors.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                title={c.name}
                                onClick={() => updateElement(selectedElement.id, { fill: c.hex })}
                                className="w-6 h-6 border border-black/15 cursor-pointer"
                                style={{ backgroundColor: c.hex }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {rightTab === 'layers' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    {[...currentDesign.elements].reverse().map((el) => {
                      const active = el.id === selectedId;
                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedId(el.id)}
                          className={`p-2 border flex items-center justify-between gap-2 cursor-pointer ${
                            active
                              ? 'border-[#4F0000] bg-[#F6EFEF] dark:bg-[#2a1515]'
                              : 'border-[#E5E5E5] dark:border-neutral-800 hover:bg-[#F5F5F5] dark:hover:bg-neutral-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Layers className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {el.name}
                                {el.groupId ? ' · G' : ''}
                                {el.isReferenceLayer ? ' · Réf.' : ''}
                              </div>
                              <div className="text-[10px] text-neutral-400">
                                {el.blendMode && el.blendMode !== 'normal' ? el.blendMode : el.type}
                                {el.maskEnabled ? ' · Masque' : ''}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(el.id, 'up');
                              }}
                              className="p-1 hover:text-[#4F0000] cursor-pointer"
                              title="Monter"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(el.id, 'down');
                              }}
                              className="p-1 hover:text-[#4F0000] cursor-pointer"
                              title="Descendre"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateElement(el.id, { visible: !el.visible });
                              }}
                              className="p-1 hover:text-[#4F0000] cursor-pointer"
                              title="Visibilité"
                            >
                              {el.visible ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateElement(el.id, { locked: !el.locked });
                              }}
                              className="p-1 hover:text-[#4F0000] cursor-pointer"
                              title="Verrouiller"
                            >
                              {el.locked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Mode de fusion & masque pour le calque sélectionné */}
                  {selectedElement && (
                    <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800 space-y-3">
                      <div>
                        <label className="block text-neutral-500 mb-1">Mode de fusion</label>
                        <select
                          value={selectedElement.blendMode || 'normal'}
                          onChange={(e) => {
                            pushHistory('Mode de fusion');
                            updateElement(selectedElement.id, {
                              blendMode: e.target.value as LayerBlendMode,
                            });
                          }}
                          className="w-full px-2 py-1.5 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          {BLEND_MODE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedElement.maskEnabled)}
                            onChange={(e) => {
                              pushHistory('Masque de calque');
                              updateElement(selectedElement.id, {
                                maskEnabled: e.target.checked,
                                maskShape: selectedElement.maskShape || 'rounded',
                              });
                            }}
                            className="accent-[#4F0000]"
                          />
                          <span>Masque de calque non destructif</span>
                        </label>
                        {selectedElement.maskEnabled && (
                          <div className="grid grid-cols-2 gap-2 pl-5">
                            <select
                              value={selectedElement.maskShape || 'rounded'}
                              onChange={(e) =>
                                updateElement(selectedElement.id, {
                                  maskShape: e.target.value as DesignElement['maskShape'],
                                })
                              }
                              className="px-2 py-1 border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              <option value="rect">Rectangle</option>
                              <option value="rounded">Coins arrondis</option>
                              <option value="circle">Cercle / Ellipse</option>
                              <option value="gradient">Dégradé doux</option>
                            </select>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedElement.maskInverted)}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    maskInverted: e.target.checked,
                                  })
                                }
                                className="accent-[#4F0000]"
                              />
                              <span>Inverser</span>
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {rightTab === 'adjust' && (
                <div className="space-y-4">
                  {!selectedElement ? (
                    <div className="p-3 border border-[#E5E5E5] dark:border-neutral-800 text-neutral-500 leading-relaxed flex items-start gap-2">
                      <Sliders className="w-4 h-4 shrink-0 mt-0.5 text-[#4F0000]" />
                      <span>
                        Sélectionnez une image ou un calque sur le canevas pour appliquer des
                        réglages non destructifs et des filtres éditoriaux.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="font-medium truncate">
                          Réglages : {selectedElement.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            pushHistory('Réinitialisation réglages');
                            updateElement(selectedElement.id, {
                              adjustments: { ...DEFAULT_ADJUSTMENTS },
                            });
                          }}
                          className="text-[11px] underline text-[#4F0000] dark:text-[#f0baba] cursor-pointer"
                        >
                          Réinitialiser
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          { key: 'brightness' as const, label: 'Luminosité', min: 40, max: 180, unit: '%' },
                          { key: 'contrast' as const, label: 'Contraste', min: 40, max: 180, unit: '%' },
                          { key: 'saturation' as const, label: 'Saturation', min: 0, max: 200, unit: '%' },
                          { key: 'hue' as const, label: 'Teinte', min: -180, max: 180, unit: '°' },
                          { key: 'temperature' as const, label: 'Température', min: -50, max: 50, unit: '' },
                          { key: 'grayscale' as const, label: 'Niveaux de gris', min: 0, max: 100, unit: '%' },
                          { key: 'sepia' as const, label: 'Sépia', min: 0, max: 100, unit: '%' },
                          { key: 'blur' as const, label: 'Flou', min: 0, max: 20, unit: ' px' },
                          { key: 'vignette' as const, label: 'Vignette', min: 0, max: 100, unit: '%' },
                        ].map((ctrl) => (
                          <div key={ctrl.key}>
                            <div className="flex justify-between text-[11px] mb-0.5">
                              <span className="text-neutral-500">{ctrl.label}</span>
                              <span className="font-mono tabular-nums">
                                {currentAdj[ctrl.key]}
                                {ctrl.unit}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={ctrl.min}
                              max={ctrl.max}
                              value={currentAdj[ctrl.key]}
                              onChange={(e) =>
                                updateAdjustments(selectedElement.id, {
                                  [ctrl.key]: Number(e.target.value),
                                })
                              }
                              className="w-full accent-[#4F0000]"
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
                    <div className="text-neutral-500 mb-2">Filtres préréglés</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FILTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyFilterPreset(preset)}
                          className="px-2 py-2 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] hover:text-[#4F0000] dark:hover:text-white cursor-pointer text-left truncate"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'brand' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-neutral-500 mb-2">Préréglages de marque</div>
                    <div className="space-y-2">
                      {db.brandKit.presets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            pushHistory(`Thème : ${preset.name}`);
                            const nextEls = currentDesign.elements.map((el) =>
                              el.type === 'text'
                                ? { ...el, fill: preset.primaryTextColor }
                                : el.type === 'rect' || el.type === 'line' || el.type === 'icon'
                                  ? { ...el, fill: preset.accentColor }
                                  : el
                            );
                            updateDesign(currentDesign.id, {
                              backgroundColor: preset.backgroundColor,
                              elements: nextEls,
                            });
                            showToast(`Thème « ${preset.name} » appliqué.`, 'success');
                          }}
                          className="w-full p-2.5 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium">{preset.name}</span>
                          <span className="flex items-center gap-1">
                            <span
                              className="w-4 h-4 border border-black/15"
                              style={{ backgroundColor: preset.backgroundColor }}
                            />
                            <span
                              className="w-4 h-4 border border-black/15"
                              style={{ backgroundColor: preset.accentColor }}
                            />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-neutral-500 mb-2">Assets de la médiathèque</div>
                    <div className="grid grid-cols-2 gap-2">
                      {db.assets
                        .filter((a) => a.kind === 'image')
                        .slice(0, 4)
                        .map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() =>
                              addElement(
                                {
                                  id: createId('el'),
                                  type: 'image',
                                  name: asset.name.slice(0, 20),
                                  x: 96,
                                  y: 260,
                                  width: 640,
                                  height: 460,
                                  rotation: 0,
                                  opacity: 1,
                                  visible: true,
                                  locked: false,
                                  src: asset.url,
                                  objectFit: 'cover',
                                },
                                `Asset : ${asset.name.slice(0, 16)}`
                              )
                            }
                            className="aspect-square border border-[#E5E5E5] dark:border-neutral-800 overflow-hidden cursor-pointer hover:border-[#4F0000]"
                            title={`Insérer ${asset.name}`}
                          >
                            <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'history' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-neutral-500 mb-2">
                    <span className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      États nommés ({historyPast.length})
                    </span>
                  </div>
                  {historyPast.length === 0 ? (
                    <p className="text-neutral-500 leading-relaxed">
                      Aucune étape enregistrée pour cette session. Chaque ajout, filtre ou
                      déplacement crée un point de retour rapide.
                    </p>
                  ) : (
                    [...historyPast]
                      .map((entry, idx) => ({ entry, idx }))
                      .reverse()
                      .map(({ entry, idx }) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => restoreHistoryIndex(idx)}
                          className="w-full text-left px-2.5 py-2 border border-[#E5E5E5] dark:border-neutral-800 hover:border-[#4F0000] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate font-medium">{entry.label}</span>
                          <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                            {entry.timestamp}
                          </span>
                        </button>
                      ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Modale Export avancé */}
      <EditorialModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export avancé"
        subtitle={`${currentDesign.title} · ${Math.round(
          currentDesign.width * exportScale
        )} × ${Math.round(currentDesign.height * exportScale)} px · ${currentDesign.dpi ?? 72} DPI`}
      >
        <div className="space-y-5">
          {db.exportPresets && db.exportPresets.length > 0 && (
            <div>
              <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-2">
                Préréglages rapides
              </div>
              <div className="flex flex-wrap gap-1.5">
                {db.exportPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyExportPreset(preset.id)}
                    className="px-2.5 py-1.5 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 hover:border-[#4F0000] hover:text-[#4F0000] dark:hover:text-white cursor-pointer"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-2">
              Format de fichier
            </label>
            <div className="grid grid-cols-5 gap-2">
              {(['PNG', 'JPEG', 'WebP', 'SVG', 'PDF'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`py-2.5 text-xs font-semibold border cursor-pointer ${
                    exportFormat === fmt
                      ? 'bg-[#4F0000] text-white border-[#4F0000]'
                      : 'border-[#E5E5E5] dark:border-neutral-700'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
                Échelle / rééchantillonnage
              </label>
              <select
                value={exportScale}
                onChange={(e) => setExportScale(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                <option value={1}>
                  1× ({currentDesign.width}×{currentDesign.height})
                </option>
                <option value={2}>
                  2× ({currentDesign.width * 2}×{currentDesign.height * 2})
                </option>
                <option value={3}>
                  3× ({currentDesign.width * 3}×{currentDesign.height * 3})
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1.5">
                Qualité ({exportQuality}%)
              </label>
              <input
                type="range"
                min={50}
                max={100}
                value={exportQuality}
                onChange={(e) => setExportQuality(Number(e.target.value))}
                className="w-full accent-[#4F0000] mt-2"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {(exportFormat === 'PNG' || exportFormat === 'WebP') && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportTransparent}
                  onChange={(e) => setExportTransparent(e.target.checked)}
                  className="accent-[#4F0000]"
                />
                <span>Conserver le fond transparent</span>
              </label>
            )}
            {exportFormat !== 'SVG' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportCropMarks}
                  onChange={(e) => setExportCropMarks(e.target.checked)}
                  className="accent-[#4F0000]"
                />
                <span>Inclure les traits de coupe d’impression</span>
              </label>
            )}
          </div>

          <div className="bg-[#F5F5F5] dark:bg-neutral-900 border border-[#E5E5E5] dark:border-neutral-800 px-3.5 py-2.5 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-1">
            <div className="flex justify-between font-mono tabular-nums">
              <span>Taille estimée</span>
              <span>
                {estimatedKb >= 1024
                  ? `${(estimatedKb / 1024).toFixed(1)} Mo`
                  : `${estimatedKb} Ko`}
              </span>
            </div>
            {(exportFormat === 'JPEG' || exportFormat === 'WebP') && exportQuality < 80 && (
              <div className="text-[#4F0000] dark:text-[#f0baba]">
                Compression avec perte modérée : sous 80 %, des artefacts peuvent apparaître sur les textes fins.
              </div>
            )}
            {currentDesign.colorProfile === 'CMYK' && (
              <div className="text-neutral-500">
                Rendu navigateur en RVB ; vérifiez la conversion ICC CMJN chez votre imprimeur avant tirage offset.
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setExportOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5 rotate-180" />
              {exporting ? 'Génération…' : `Télécharger en ${exportFormat}`}
            </button>
          </div>
        </div>
      </EditorialModal>
    </div>
  );
};
