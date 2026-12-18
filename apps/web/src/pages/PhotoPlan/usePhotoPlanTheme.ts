import { useCallback, useEffect, useState } from 'react';

export interface PlanTextPalette {
  id: string;
  name: string;
  description: string;
  darkAccent: string;
  lightAccent: string;
  darkInk: string;
  lightInk: string;
}

const STORAGE_KEY = 'fishdream.photoPlan.textPalette';
const DARK_INK = '#0b0e14';
const LIGHT_INK = '#ffffff';

function parseHex(value: string): [number, number, number] | null {
  const hex = value.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

function channelLuminance(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex) || [51, 112, 255];
  return (
    0.2126 * channelLuminance(rgb[0]) +
    0.7152 * channelLuminance(rgb[1]) +
    0.0722 * channelLuminance(rgb[2])
  );
}

function contrastInk(background: string): string {
  const backgroundLuminance = relativeLuminance(background);
  const darkContrast =
    (backgroundLuminance + 0.05) / (relativeLuminance(DARK_INK) + 0.05);
  const lightContrast = 1.05 / (backgroundLuminance + 0.05);
  return lightContrast > darkContrast ? LIGHT_INK : DARK_INK;
}

function makePalette(
  id: string,
  name: string,
  description: string,
  darkAccent: string,
  lightAccent: string
): PlanTextPalette {
  return {
    id,
    name,
    description,
    darkAccent,
    lightAccent,
    darkInk: contrastInk(darkAccent),
    lightInk: contrastInk(lightAccent),
  };
}

export const PLAN_TEXT_PALETTES: PlanTextPalette[] = [
  makePalette(
    'original',
    '原版荧光',
    '原版摄影暗房感，醒目但克制',
    '#e4ff62',
    '#4f6b00'
  ),
  makePalette('ocean', '海盐蓝', '清透、冷静，适合校园与城市', '#6fb3ff', '#1f5fbf'),
  makePalette('violet', '暮光紫', '偏电影感与夜景氛围', '#b794ff', '#6b38c7'),
  makePalette('sunset', '日落橙', '温暖、有情绪的傍晚色调', '#ff8b61', '#b94b21'),
  makePalette('forest', '森林绿', '自然、安静、适合户外与森系', '#62dda7', '#147a51'),
  makePalette('rose', '玫瑰粉', '柔和、浪漫，适合人像与约会', '#ff83aa', '#b43361'),
  makePalette('cyan', '胶片青', '复古、通透，有夏日空气感', '#5bd9e6', '#087481'),
];

export const DEFAULT_TEXT_PALETTE_ID = PLAN_TEXT_PALETTES[0].id;

export function getPlanTextPalette(
  id: string | undefined | null
): PlanTextPalette {
  return (
    PLAN_TEXT_PALETTES.find((palette) => palette.id === id) ||
    PLAN_TEXT_PALETTES[0]
  );
}

function readStoredPalette(): string {
  try {
    return getPlanTextPalette(localStorage.getItem(STORAGE_KEY) || '').id;
  } catch {
    return DEFAULT_TEXT_PALETTE_ID;
  }
}

function applyPalette(palette: PlanTextPalette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--pp-palette-dark-accent', palette.darkAccent);
  root.setProperty('--pp-palette-light-accent', palette.lightAccent);
  root.setProperty('--pp-palette-dark-ink', palette.darkInk);
  root.setProperty('--pp-palette-light-ink', palette.lightInk);
}

/**
 * 模块文字配色独立于平台主色：平台主题只切换明暗，用户可单独选择七套
 * 摄影文字配色；每套配色均分别计算亮/暗模式下可读的前景文字色。
 */
export function usePhotoPlanTheme(): {
  paletteId: string;
  setPaletteId: (id: string) => void;
} {
  const [paletteId, setPaletteState] = useState<string>(() => {
    const initial = readStoredPalette();
    applyPalette(getPlanTextPalette(initial));
    return initial;
  });

  useEffect(() => {
    applyPalette(getPlanTextPalette(paletteId));
  }, [paletteId]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = getPlanTextPalette(event.newValue || '').id;
      setPaletteState(next);
      applyPalette(getPlanTextPalette(next));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setPaletteId = useCallback((id: string) => {
    const palette = getPlanTextPalette(id);
    setPaletteState(palette.id);
    applyPalette(palette);
    try {
      localStorage.setItem(STORAGE_KEY, palette.id);
    } catch {
      // 本地存储不可用时仍在当前页面生效。
    }
  }, []);

  return { paletteId, setPaletteId };
}
