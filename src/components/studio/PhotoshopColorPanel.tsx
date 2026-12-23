import React, { useEffect, useRef, useState } from 'react';
import { BrandColor } from '../../types/studio';

interface PhotoshopColorPanelProps {
  foregroundColor: string;
  backgroundColor: string;
  brandColors: BrandColor[];
  onChangeForeground: (hex: string) => void;
  onChangeBackground: (hex: string) => void;
  onApplyColorToSelected: (hex: string) => void;
  onApplyGradientToSelected: (c1: string, c2: string, angle: number) => void;
}

type ColorTab = 'color' | 'swatches' | 'gradients' | 'patterns';

const QUICK_SWATCHES = [
  '#000000', '#333333', '#666666', '#999999', '#CCCCCC', '#FFFFFF',
  '#4F0000', '#8B0000', '#C62828', '#E53935', '#F44336', '#FFCDD2',
  '#0F172A', '#1E3A8A', '#2563EB', '#3B82F6', '#38BDF8', '#DBEAFE',
  '#064E3B', '#047857', '#10B981', '#84CC16', '#FACC15', '#FEF9C3',
  '#78350F', '#B45309', '#F59E0B', '#FB923C', '#9333EA', '#EC4899',
];

const QUICK_GRADIENTS = [
  { label: 'Bordeaux', c1: '#4F0000', c2: '#9E1B1B', angle: 135 },
  { label: 'Encre', c1: '#171717', c2: '#52525B', angle: 135 },
  { label: 'Sable', c1: '#F5EFE6', c2: '#C9AD88', angle: 120 },
  { label: 'Océan', c1: '#0F172A', c2: '#2563EB', angle: 145 },
  { label: 'Ambre', c1: '#B45309', c2: '#F59E0B', angle: 135 },
  { label: 'Émeraude', c1: '#064E3B', c2: '#10B981', angle: 135 },
  { label: 'Aurore', c1: '#EC4899', c2: '#F59E0B', angle: 135 },
  { label: 'Nuit', c1: '#1E1B4B', c2: '#4338CA', angle: 160 },
];

const QUICK_PATTERNS = [
  { label: 'Grille fine', css: 'radial-gradient(rgba(23,23,23,0.18) 1px, transparent 1px)', bg: '#F8F8F8', fill: '#EFEFEF' },
  { label: 'Rayures', css: 'repeating-linear-gradient(45deg, rgba(79,0,0,0.08), rgba(79,0,0,0.08) 4px, transparent 4px, transparent 8px)', bg: '#FFFFFF', fill: '#F6EFEF' },
  { label: 'Carreaux', css: 'repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 12px 12px', bg: '#FFFFFF', fill: '#E5E5E5' },
  { label: 'Noir mat', css: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)', bg: '#1A1A1A', fill: '#1A1A1A' },
];

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { h: 0, s: 1, v: 0.31 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export const PhotoshopColorPanel: React.FC<PhotoshopColorPanelProps> = ({
  foregroundColor,
  backgroundColor,
  brandColors,
  onChangeForeground,
  onChangeBackground,
  onApplyColorToSelected,
  onApplyGradientToSelected,
}) => {
  const [tab, setTab] = useState<ColorTab>('color');
  const [activeSlot, setActiveSlot] = useState<'fg' | 'bg'>('fg');
  const activeHex = activeSlot === 'fg' ? foregroundColor : backgroundColor;
  const [hsv, setHsv] = useState(() => hexToHsv(activeHex));
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setHsv(hexToHsv(activeHex));
  }, [activeHex]);

  const applyHex = (hex: string) => {
    if (activeSlot === 'fg') onChangeForeground(hex);
    else onChangeBackground(hex);
    onApplyColorToSelected(hex);
  };

  const pickFromField = (clientX: number, clientY: number) => {
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = { h: hsv.h, s, v };
    setHsv(next);
    applyHex(hsvToHex(next.h, next.s, next.v));
  };

  return (
    <div className="border-b border-[#E5E5E5] dark:border-[#1E1E1E] shrink-0">
      {/* Onglets Photoshop : Couleur | Nuancier | Dégradés | Motifs */}
      <div className="grid grid-cols-4 bg-[#F5F5F5] dark:bg-[#2A2A2A] border-b border-[#E5E5E5] dark:border-[#1E1E1E] text-[10px] font-medium">
        {[
          { id: 'color', label: 'Couleur' },
          { id: 'swatches', label: 'Nuancier' },
          { id: 'gradients', label: 'Dégradés' },
          { id: 'patterns', label: 'Motifs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ColorTab)}
            className={`py-1.5 text-center border-b-2 cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-white dark:bg-[#323232] border-[var(--color-dm-burgundy)] text-[var(--color-dm-burgundy)] dark:text-white font-semibold'
                : 'border-transparent text-neutral-500 dark:text-[#A0A0A0] hover:text-[#171717] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-2.5 bg-white dark:bg-[#323232]">
        {tab === 'color' && (
          <div className="space-y-2">
            <div className="flex gap-2 items-stretch">
              {/* Nuanciers Premier / Arrière-plan */}
              <div className="flex flex-col justify-between shrink-0 w-9">
                <div className="relative w-9 h-9">
                  <button
                    type="button"
                    onClick={() => setActiveSlot('bg')}
                    title="Modifier l’arrière-plan"
                    className={`absolute right-0 bottom-0 w-6 h-6 border cursor-pointer ${
                      activeSlot === 'bg' ? 'ring-2 ring-[var(--color-dm-burgundy)] z-10' : 'border-black/25'
                    }`}
                    style={{ backgroundColor }}
                  />
                  <button
                    type="button"
                    onClick={() => setActiveSlot('fg')}
                    title="Modifier le premier plan"
                    className={`absolute left-0 top-0 w-6 h-6 border cursor-pointer ${
                      activeSlot === 'fg' ? 'ring-2 ring-[var(--color-dm-burgundy)] z-20' : 'border-black/25 z-10'
                    }`}
                    style={{ backgroundColor: foregroundColor }}
                  />
                </div>
                <span className="text-[9px] font-mono text-neutral-400 text-center">
                  {activeSlot === 'fg' ? 'PP' : 'AP'}
                </span>
              </div>

              {/* Carré spectre Saturation / Luminosité interactif */}
              <div
                ref={fieldRef}
                onPointerDown={(e) => {
                  draggingRef.current = true;
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  pickFromField(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (draggingRef.current) pickFromField(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  draggingRef.current = false;
                }}
                className="relative flex-1 h-[94px] border border-black/20 cursor-crosshair select-none"
                style={{
                  backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
                  backgroundImage:
                    'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
                }}
              >
                <span
                  className="pointer-events-none absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 border-white shadow"
                  style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
                />
              </div>

              {/* Barre arc-en-ciel Teinte */}
              <div className="w-4 flex items-center justify-center shrink-0">
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={Math.round(hsv.h)}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    const next = { ...hsv, h: nextH };
                    setHsv(next);
                    applyHex(hsvToHex(next.h, next.s, next.v));
                  }}
                  aria-label="Teinte"
                  className="w-[94px] h-3 -rotate-90 cursor-pointer appearance-none rounded-none border border-black/15"
                  style={{
                    background:
                      'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="color"
                value={activeHex}
                onChange={(e) => applyHex(e.target.value.toUpperCase())}
                className="w-7 h-6 border border-[#D4D4D4] dark:border-[#555] cursor-pointer p-0 bg-transparent"
              />
              <input
                type="text"
                value={activeHex}
                onChange={(e) => {
                  const val = e.target.value;
                  if (activeSlot === 'fg') onChangeForeground(val);
                  else onChangeBackground(val);
                }}
                onBlur={() => /^#[0-9A-Fa-f]{6}$/.test(activeHex) && onApplyColorToSelected(activeHex)}
                className="flex-1 px-2 py-0.5 text-[11px] font-mono border border-[#D4D4D4] dark:border-[#555] bg-[#FAFAFA] dark:bg-[#262626] text-[#171717] dark:text-white"
              />
              <span className="text-[10px] font-mono text-neutral-400">RVB</span>
            </div>
          </div>
        )}

        {tab === 'swatches' && (
          <div className="space-y-2">
            {brandColors.length > 0 && (
              <div>
                <div className="text-[10px] text-neutral-400 mb-1">Brand Kit</div>
                <div className="flex flex-wrap gap-1">
                  {brandColors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={`${c.name} (${c.hex})`}
                      onClick={() => applyHex(c.hex)}
                      className="w-6 h-6 border border-black/15 cursor-pointer hover:scale-105 transition-transform"
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-6 gap-1">
              {QUICK_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => applyHex(hex)}
                  className="h-5 border border-black/15 cursor-pointer hover:ring-1 hover:ring-[var(--color-dm-burgundy)]"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'gradients' && (
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_GRADIENTS.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => {
                  onChangeForeground(g.c1);
                  onChangeBackground(g.c2);
                  onApplyGradientToSelected(g.c1, g.c2, g.angle);
                }}
                className="h-8 border border-black/15 cursor-pointer relative overflow-hidden group"
                style={{ background: `linear-gradient(${g.angle}deg, ${g.c1}, ${g.c2})` }}
                title={`Appliquer le dégradé ${g.label}`}
              >
                <span className="absolute inset-x-0 bottom-0 text-[9px] text-white bg-black/45 px-1 text-left opacity-0 group-hover:opacity-100 transition-opacity">
                  {g.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'patterns' && (
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_PATTERNS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onApplyColorToSelected(p.fill)}
                className="h-11 border border-[#D4D4D4] dark:border-[#555] cursor-pointer flex items-end p-1 text-[9px] font-medium"
                style={{
                  backgroundColor: p.bg,
                  backgroundImage: p.css,
                  backgroundSize: '12px 12px',
                  color: p.bg === '#1A1A1A' ? '#FFFFFF' : '#171717',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
