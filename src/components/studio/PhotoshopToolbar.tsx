import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Crop,
  Droplet,
  Eraser,
  Hand,
  MoreHorizontal,
  Move,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  RotateCcw,
  Ruler,
  Search,
  Sparkles,
  Square,
  Stamp,
  Wand2,
  Circle,
  Triangle,
  Diamond,
  Pentagon,
  Hexagon,
  Star,
  ArrowRight,
  Minus,
} from 'lucide-react';
import {
  getGroupForTool,
  PHOTOSHOP_TOOL_GROUPS,
  StudioTool,
  ToolGroupDef,
} from './photoshopTools';

interface PhotoshopToolbarProps {
  activeTool: StudioTool;
  groupSelection: Record<string, StudioTool>;
  foregroundColor: string;
  backgroundColor: string;
  quickMaskMode: boolean;
  screenMode: 'standard' | 'menus' | 'fullscreen';
  hiddenGroups?: string[];
  onSelectTool: (tool: StudioTool, groupId: string) => void;
  onChangeForeground: (hex: string) => void;
  onChangeBackground: (hex: string) => void;
  onResetColors: () => void;
  onSwapColors: () => void;
  onToggleQuickMask: () => void;
  onCycleScreenMode: () => void;
  onOpenCustomize: () => void;
  onTriggerQuickAi: () => void;
}

export const ToolGlyph: React.FC<{ tool: StudioTool; size?: number }> = ({ tool, size = 16 }) => {
  const s = size;
  const strokeProps = {
    stroke: 'currentColor',
    strokeWidth: 1.5,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (tool) {
    case 'move':
    case 'artboard':
      return <Move size={s} strokeWidth={1.65} />;

    case 'rect_marquee':
    case 'row_marquee':
    case 'col_marquee':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="6" width="16" height="12" {...strokeProps} strokeDasharray="3.2 2.4" />
          {tool === 'row_marquee' && (
            <line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth={2.2} strokeDasharray="3 2" />
          )}
          {tool === 'col_marquee' && (
            <line x1="12" y1="2" x2="12" y2="22" stroke="currentColor" strokeWidth={2.2} strokeDasharray="3 2" />
          )}
        </svg>
      );

    case 'ellipse_marquee':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="12" rx="8" ry="6.5" {...strokeProps} strokeDasharray="3.2 2.4" />
        </svg>
      );

    case 'lasso':
    case 'poly_lasso':
    case 'mag_lasso':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          {tool === 'poly_lasso' ? (
            <polygon points="5,8 12,4 20,9 17,18 6,16" {...strokeProps} />
          ) : (
            <path d="M5 13c0-4 3.5-7 8-7 3.8 0 6.5 2.4 6.5 5.6 0 3.3-3.2 5.9-7.4 5.9-2.6 0-4.8-.9-6-2.3" {...strokeProps} />
          )}
          {tool === 'mag_lasso' && (
            <path d="M14.5 9.5a2.8 2.8 0 0 1 4 4l-1.5 1.5" stroke="currentColor" strokeWidth="1.9" fill="none" strokeLinecap="round" />
          )}
          <circle cx="7" cy="18.2" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'quick_select':
    case 'magic_wand':
    case 'object_select':
      if (tool === 'magic_wand') return <Wand2 size={s} strokeWidth={1.65} />;
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 19c-4 0-7-2.6-7-6.2C4 9 7 6 11 6c1.5 0 2.9.4 4 1.2" {...strokeProps} strokeDasharray="2.4 2.4" />
          <path d="M19.5 6.5 14 12l-1.8 3.6L15.8 14l5.5-5.5Z" fill="currentColor" />
        </svg>
      );

    case 'crop':
    case 'slice':
      return <Crop size={s} strokeWidth={1.65} />;

    case 'frame':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="5" width="16" height="14" {...strokeProps} />
          <line x1="4" y1="5" x2="20" y2="19" {...strokeProps} />
          <line x1="20" y1="5" x2="4" y2="19" {...strokeProps} />
          <circle cx="4" cy="5" r="1.5" fill="currentColor" />
          <circle cx="20" cy="5" r="1.5" fill="currentColor" />
          <circle cx="4" cy="19" r="1.5" fill="currentColor" />
          <circle cx="20" cy="19" r="1.5" fill="currentColor" />
        </svg>
      );

    case 'eyedropper':
      return <Pipette size={s} strokeWidth={1.65} />;

    case 'ruler':
      return <Ruler size={s} strokeWidth={1.65} />;

    case 'spot_healing':
    case 'patch':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 10.5c-.8-2.5.4-5.4 3.1-6.5" {...strokeProps} strokeDasharray="2.2 2.2" />
          <g transform="rotate(-45 13 13)">
            <rect x="6" y="10" width="14" height="6" rx="3" fill="currentColor" />
            <circle cx="11.2" cy="12" r="0.8" fill="currentColor" className="text-white dark:text-[#2E2E2E]" />
            <circle cx="14.8" cy="12" r="0.8" fill="currentColor" className="text-white dark:text-[#2E2E2E]" />
          </g>
        </svg>
      );

    case 'brush':
      return <Brush size={s} strokeWidth={1.65} />;

    case 'pencil':
      return <Pencil size={s} strokeWidth={1.65} />;

    case 'clone_stamp':
    case 'pattern_stamp':
      return <Stamp size={s} strokeWidth={1.65} />;

    case 'history_brush':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 9.5A8 8 0 0 1 13 4.5" {...strokeProps} />
          <polyline points="4 6 4.5 9.7 8 9" {...strokeProps} />
          <path d="M19.5 6.5 12 14l-1.5 4.5L15 17l7.5-7.5Z" fill="currentColor" transform="scale(0.82) translate(2 2)" />
        </svg>
      );

    case 'eraser':
    case 'magic_eraser':
      return <Eraser size={s} strokeWidth={1.65} />;

    case 'gradient':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="ps-grad-icon-theme" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.95" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <rect x="4" y="5" width="16" height="14" fill="url(#ps-grad-icon-theme)" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );

    case 'paint_bucket':
      return <PaintBucket size={s} strokeWidth={1.65} />;

    case 'blur_tool':
    case 'sharpen_tool':
    case 'smudge_tool':
      return <Droplet size={s} strokeWidth={1.65} fill={tool === 'blur_tool' ? 'currentColor' : 'none'} />;

    case 'mixer_brush':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M16.5 4.5 9.5 11.5l-1.2 3.2 3.2-1.2 7-7Z" fill="currentColor" />
          <circle cx="15.8" cy="15.8" r="4" {...strokeProps} />
          <line x1="13" y1="18.5" x2="18.5" y2="13" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );

    case 'dodge':
    case 'burn':
    case 'sponge':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="14.5" cy="9.5" r="4.8" fill={tool === 'sponge' ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1.5" />
          <line x1="11" y1="13" x2="5" y2="19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'pen':
    case 'freeform_pen':
      return <PenTool size={s} strokeWidth={1.65} />;

    case 'text_h':
    case 'text_v':
      return (
        <span className="font-editorial text-[19px] font-bold leading-none select-none">
          T{tool === 'text_v' ? <span className="text-[9px] ml-0.5 align-bottom">↓</span> : null}
        </span>
      );

    case 'path_select':
    case 'direct_select':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <polygon
            points="6,3 6,19 10.5,14.8 14.2,21 16.6,19.8 13,13.6 18.8,13.6"
            fill={tool === 'direct_select' ? 'none' : 'currentColor'}
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'rect_shape':
    case 'rounded_shape':
      return <Square size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} rx={tool === 'rounded_shape' ? 4 : 0} />;
    case 'ellipse_shape':
      return <Circle size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'triangle_shape':
      return <Triangle size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'diamond_shape':
      return <Diamond size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'pentagon_shape':
      return <Pentagon size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'hexagon_shape':
      return <Hexagon size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'star_shape':
      return <Star size={s - 1} strokeWidth={1.6} fill="currentColor" fillOpacity={0.22} />;
    case 'arrow_shape':
      return <ArrowRight size={s} strokeWidth={1.8} />;
    case 'line_shape':
      return <Minus size={s} strokeWidth={2.2} />;

    case 'hand':
    case 'rotate_view':
      return <Hand size={s} strokeWidth={1.65} />;

    case 'zoom_tool':
      return <Search size={s} strokeWidth={1.7} />;

    default:
      return <Square size={s - 1} />;
  }
};

export const PhotoshopToolbar: React.FC<PhotoshopToolbarProps> = ({
  activeTool,
  groupSelection,
  foregroundColor,
  backgroundColor,
  quickMaskMode,
  screenMode,
  hiddenGroups = [],
  onSelectTool,
  onChangeForeground,
  onChangeBackground,
  onResetColors,
  onSwapColors,
  onToggleQuickMask,
  onCycleScreenMode,
  onOpenCustomize,
  onTriggerQuickAi,
}) => {
  const [flyout, setFlyout] = useState<{ group: ToolGroupDef; top: number; left: number } | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const activeGroup = getGroupForTool(activeTool);

  useEffect(() => {
    const close = () => setFlyout(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlyout(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const showFlyoutForElement = (el: HTMLElement, group: ToolGroupDef) => {
    if (!group.hasFlyout || group.tools.length <= 1) return;
    const rect = el.getBoundingClientRect();
    const estHeight = group.tools.length * 46 + 24;
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - estHeight - 12));
    const left = Math.min(rect.right + 6, window.innerWidth - 268);
    setFlyout((cur) => (cur?.group.id === group.id ? null : { group, top, left }));
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLButtonElement>, group: ToolGroupDef) => {
    if (!group.hasFlyout || group.tools.length <= 1) return;
    e.preventDefault();
    e.stopPropagation();
    showFlyoutForElement(e.currentTarget, group);
  };

  const visibleGroups = PHOTOSHOP_TOOL_GROUPS.filter((g) => !hiddenGroups.includes(g.id));

  return (
    <>
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="relative bg-white dark:bg-[#2E2E2E] text-[#262626] dark:text-[#D8D8D8] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] dark:border-[#1E1E1E] flex lg:flex-col items-center lg:w-[46px] px-1 py-1 lg:py-1.5 gap-0.5 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto shrink-0 select-none z-30"
      >
        {/* Poignée discrète Photoshop */}
        <div className="hidden lg:flex items-center justify-center gap-0.5 pb-1 opacity-30">
          {Array.from({ length: 6 }).map((_, i) => (
            <span key={i} className="w-0.5 h-0.5 rounded-full bg-current" />
          ))}
        </div>

        {visibleGroups.map((group) => {
          const currentInGroup = groupSelection[group.id] || group.defaultTool;
          const toolDef = group.tools.find((t) => t.id === currentInGroup) || group.tools[0];
          const isActive = activeGroup.id === group.id;
          const hasVariants = group.hasFlyout && group.tools.length > 1;

          return (
            <div key={group.id} className="relative shrink-0 lg:w-full flex justify-center">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isActive && hasVariants) {
                    showFlyoutForElement(e.currentTarget, group);
                  } else {
                    setFlyout(null);
                    onSelectTool(currentInGroup, group.id);
                  }
                }}
                onPointerDown={(e) => {
                  if (!hasVariants) return;
                  const target = e.currentTarget;
                  longPressTimer.current = window.setTimeout(() => {
                    showFlyoutForElement(target, group);
                  }, 320);
                }}
                onPointerUp={() => {
                  if (longPressTimer.current) {
                    window.clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onPointerLeave={() => {
                  if (longPressTimer.current) {
                    window.clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onContextMenu={(e) => handleContextMenu(e, group)}
                title={`${toolDef.label}${toolDef.shortcut ? ` (${toolDef.shortcut})` : ''}${
                  hasVariants ? ' — Clic droit ou flèche pour toutes les options' : ''
                }`}
                className={`relative w-9 h-8 flex items-center justify-center rounded-[3px] cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[var(--color-dm-burgundy)] text-white shadow-sm'
                    : 'text-[#333333] dark:text-[#D0D0D0] hover:bg-[#F1F1F1] dark:hover:bg-[#444444]'
                }`}
              >
                <ToolGlyph tool={currentInGroup} size={16} />

                {/* Triangle de menu déroulant cliquable indépendamment */}
                {hasVariants && (
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`Autres outils : ${toolDef.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const btn = e.currentTarget.parentElement;
                      if (btn) showFlyoutForElement(btn, group);
                    }}
                    className={`absolute right-[2px] bottom-[2px] w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] ${
                      isActive ? 'border-b-white/90' : 'border-b-neutral-500 dark:border-b-neutral-400'
                    }`}
                  />
                )}
              </button>
            </div>
          );
        })}

        {/* ... Personnaliser la barre d'outils */}
        <button
          type="button"
          onClick={onOpenCustomize}
          title="Personnaliser la barre d’outils & raccourcis"
          className="w-9 h-6 shrink-0 flex items-center justify-center rounded-[3px] text-neutral-500 dark:text-[#C8C8C8] hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"
        >
          <MoreHorizontal size={16} />
        </button>

        <div className="hidden lg:block w-6 h-px bg-[#E5E5E5] dark:bg-[#1E1E1E] my-1 shrink-0" />

        {/* Nuanciers Premier plan / Arrière-plan (D = défaut, X = permuter) */}
        <div className="relative w-10 h-11 shrink-0 hidden lg:block">
          <button
            type="button"
            onClick={onResetColors}
            title="Noir / blanc par défaut (D)"
            className="absolute top-0 left-0 w-3.5 h-3.5 flex items-center justify-center cursor-pointer opacity-80 hover:opacity-100"
          >
            <span className="relative w-2.5 h-2.5 block">
              <span className="absolute right-0 bottom-0 w-2 h-2 bg-white border border-black" />
              <span className="absolute left-0 top-0 w-2 h-2 bg-black border border-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={onSwapColors}
            title="Permuter les couleurs (X)"
            className="absolute top-0 right-0 w-3.5 h-3.5 flex items-center justify-center cursor-pointer opacity-80 hover:opacity-100"
          >
            <RotateCcw size={10} />
          </button>

          <label
            title={`Arrière-plan : ${backgroundColor}`}
            className="absolute bottom-0.5 right-0.5 w-5 h-5 border border-black/30 ring-1 ring-white cursor-pointer block overflow-hidden shadow-sm"
            style={{ backgroundColor }}
          >
            <input
              type="color"
              value={backgroundColor}
              onChange={(e) => onChangeBackground(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>

          <label
            title={`Premier plan : ${foregroundColor}`}
            className="absolute top-3.5 left-0.5 w-5 h-5 border border-black/30 ring-1 ring-white cursor-pointer block overflow-hidden z-10 shadow-sm"
            style={{ backgroundColor: foregroundColor }}
          >
            <input
              type="color"
              value={foregroundColor}
              onChange={(e) => onChangeForeground(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
        </div>

        {/* Mode Masque rapide (Q) */}
        <button
          type="button"
          onClick={onToggleQuickMask}
          title="Mode Masque rapide (Q)"
          className={`w-9 h-7 shrink-0 flex items-center justify-center rounded-[3px] cursor-pointer ${
            quickMaskMode
              ? 'bg-[#B91C1C] text-white'
              : 'text-[#333] dark:text-[#D0D0D0] hover:bg-[#F1F1F1] dark:hover:bg-[#444]'
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="4.2" fill={quickMaskMode ? '#ff8a8a' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 2" />
          </svg>
        </button>

        {/* Mode d'écran (F) */}
        <button
          type="button"
          onClick={onCycleScreenMode}
          title={`Mode d’écran : ${
            screenMode === 'standard'
              ? 'Standard'
              : screenMode === 'menus'
                ? 'Plein écran avec menus'
                : 'Plein écran canevas'
          } (F)`}
          className={`w-9 h-7 shrink-0 flex items-center justify-center rounded-[3px] cursor-pointer ${
            screenMode !== 'standard'
              ? 'bg-[var(--color-dm-burgundy)] text-white'
              : 'text-[#333] dark:text-[#D0D0D0] hover:bg-[#F1F1F1] dark:hover:bg-[#444]'
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="6" width="12" height="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <rect x="8" y="10" width="12" height="9" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>

        {/* IA Studio rapide */}
        <button
          type="button"
          onClick={onTriggerQuickAi}
          title="Analyser & reconstruire avec l’IA Vision"
          className="relative w-9 h-7 shrink-0 flex items-center justify-center rounded-[3px] text-[var(--color-dm-burgundy)] dark:text-[#e5b3b3] hover:bg-[#F1F1F1] dark:hover:bg-[#444] cursor-pointer"
        >
          <Sparkles size={15} strokeWidth={1.7} />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#2F80ED] border border-white dark:border-[#2E2E2E]" />
        </button>
      </div>

      {/* Menu déroulant latéral en POSITION FIXED (jamais coupé par le scroll !) */}
      {flyout && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ top: flyout.top, left: flyout.left }}
          className="fixed w-64 bg-white dark:bg-[#2F2F2F] text-[#171717] dark:text-[#E5E5E5] border border-[#D4D4D4] dark:border-[#1B1B1B] shadow-2xl py-1 z-[100] rounded-[4px]"
        >
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 border-b border-[#EFEFEF] dark:border-[#404040] mb-1">
            Variantes de l’outil
          </div>
          {flyout.group.tools.map((sub) => {
            const subActive = activeTool === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  onSelectTool(sub.id, flyout.group.id);
                  setFlyout(null);
                }}
                className={`w-full px-3 py-2 flex items-start justify-between gap-2 text-left text-xs cursor-pointer transition-colors ${
                  subActive
                    ? 'bg-[var(--color-dm-burgundy)] text-white'
                    : 'hover:bg-[#F5F5F5] dark:hover:bg-[#444444]'
                }`}
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 shrink-0">
                    <ToolGlyph tool={sub.id} size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{sub.label}</span>
                    <span
                      className={`block text-[10px] leading-snug mt-0.5 ${
                        subActive ? 'text-white/80' : 'text-neutral-500 dark:text-[#A5A5A5]'
                      }`}
                    >
                      {sub.description}
                    </span>
                  </span>
                </span>
                {sub.shortcut && (
                  <span
                    className={`text-[10px] font-mono shrink-0 mt-0.5 ${
                      subActive ? 'text-white/80' : 'text-neutral-400'
                    }`}
                  >
                    {sub.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
};
