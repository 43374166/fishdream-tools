export type WechatThemeVariant =
  | 'minimal'
  | 'editorial'
  | 'soft'
  | 'fresh'
  | 'ink'
  | 'sunset'
  | 'blush'
  | 'coffee'
  | 'night'
  | 'gold'
  | 'tech'
  | 'newspaper'
  | 'story';

export interface WechatThemeColors {
  page: string;
  text: string;
  title: string;
  muted: string;
  primary: string;
  accent: string;
  soft: string;
  quoteBg: string;
  quoteBorder: string;
  border: string;
  onAccent: string;
}

export interface WechatThemeDefinition {
  id: Api.WechatArticle.ThemeId;
  name: string;
  description: string;
  swatches: string[];
  dark: boolean;
  variant: WechatThemeVariant;
  colors: WechatThemeColors;
  radius?: number;
  fontFamily: string;
  titleFontFamily: string;
  titleSize: string;
  titleAlign: 'left' | 'center';
}

export interface WechatStoryConfig {
  primary: string;
  accent: string;
  page: string;
  text: string;
  radius: number;
}

export const DEFAULT_WECHAT_STORY_CONFIG: WechatStoryConfig = {
  primary: '#b8622a',
  accent: '#b8622a',
  page: '#fbf8f4',
  text: '#2a2320',
  radius: 12,
};

const LEGACY_GRADIENT_DEFAULT: Omit<WechatStoryConfig, 'radius'> = {
  primary: '#7c3aed',
  accent: '#ec4899',
  page: '#faf8ff',
  text: '#2b2140',
};

export const WECHAT_STORY_PRESETS: Array<{
  name: string;
  config: WechatStoryConfig;
}> = [
  {
    name: '摄影暖纸',
    config: { ...DEFAULT_WECHAT_STORY_CONFIG },
  },
  {
    name: '墨绿胶片',
    config: { primary: '#355c4a', accent: '#4f7a65', page: '#f6f8f5', text: '#1f2c27', radius: 12 },
  },
  {
    name: '海盐蓝调',
    config: { primary: '#315f7d', accent: '#5a84a0', page: '#f5f8fa', text: '#1c2c38', radius: 12 },
  },
  {
    name: '复古酒红',
    config: { primary: '#8f2d2d', accent: '#b24b45', page: '#faf6f2', text: '#2b2020', radius: 12 },
  },
  {
    name: '奶油摩卡',
    config: { primary: '#7a4b2a', accent: '#a66a3d', page: '#fbf6ef', text: '#33261d', radius: 12 },
  },
  {
    name: '暗夜暖灯',
    config: { primary: '#d28a52', accent: '#e7b27c', page: '#171411', text: '#f2e8dc', radius: 12 },
  },
];

const SANS_FONT =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const SERIF_FONT =
  '"Noto Serif SC", "Songti SC", "STSong", "SimSun", Georgia, serif';
const STORY_SANS_FONT =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const STORY_SERIF_FONT =
  'Georgia, "Songti SC", "Noto Serif SC", "STSong", "SimSun", serif';

function defineTheme(
  theme: Omit<WechatThemeDefinition, 'swatches'>
): WechatThemeDefinition {
  const c = theme.colors;
  return {
    ...theme,
    swatches: [c.page, c.title, c.primary, c.accent],
  };
}

function normalizeHexColor(value: unknown, fallback: string) {
  const raw = String(value || '').trim();
  const match = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return fallback;
  const hex = match[1];
  if (hex.length === 3) {
    return `#${hex
      .split('')
      .map((char) => char + char)
      .join('')
      .toLowerCase()}`;
  }
  return `#${hex.toLowerCase()}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex, '#000000').slice(1);
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number) {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** Mix `blend` into `base`; ratio=0 returns base, ratio=1 returns blend. */
function mixHexColor(base: string, blend: string, ratio: number) {
  const [r1, g1, b1] = hexToRgb(base);
  const [r2, g2, b2] = hexToRgb(blend);
  const weight = Math.max(0, Math.min(1, ratio));
  return rgbToHex(
    r1 + (r2 - r1) * weight,
    g1 + (g2 - g1) * weight,
    b1 + (b2 - b1) * weight
  );
}

function hexToRgba(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function parseWechatThemeConfig(raw?: string): WechatStoryConfig {
  let parsed: Record<string, unknown> = {};
  if (raw) {
    try {
      const value = JSON.parse(raw);
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        parsed = value as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  const hasRadius =
    typeof parsed.radius === 'number' && Number.isFinite(parsed.radius);
  if (
    !hasRadius &&
    normalizeHexColor(parsed.primary, '') === LEGACY_GRADIENT_DEFAULT.primary &&
    normalizeHexColor(parsed.accent, '') === LEGACY_GRADIENT_DEFAULT.accent &&
    normalizeHexColor(parsed.page, '') === LEGACY_GRADIENT_DEFAULT.page &&
    normalizeHexColor(parsed.text, '') === LEGACY_GRADIENT_DEFAULT.text
  ) {
    return { ...DEFAULT_WECHAT_STORY_CONFIG };
  }
  const radius =
    typeof parsed.radius === 'number' && Number.isFinite(parsed.radius)
      ? Math.max(0, Math.min(16, Math.round(parsed.radius)))
      : DEFAULT_WECHAT_STORY_CONFIG.radius;
  return {
    primary: normalizeHexColor(
      parsed.primary,
      DEFAULT_WECHAT_STORY_CONFIG.primary
    ),
    accent: normalizeHexColor(
      parsed.accent,
      DEFAULT_WECHAT_STORY_CONFIG.accent
    ),
    page: normalizeHexColor(parsed.page, DEFAULT_WECHAT_STORY_CONFIG.page),
    text: normalizeHexColor(parsed.text, DEFAULT_WECHAT_STORY_CONFIG.text),
    radius,
  };
}

export function serializeWechatThemeConfig(config: WechatStoryConfig) {
  return JSON.stringify(parseWechatThemeConfig(JSON.stringify(config)));
}

function buildStoryTheme(config: WechatStoryConfig): WechatThemeDefinition {
  const [r, g, b] = hexToRgb(config.page);
  const pageLuminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const [pr, pg, pb] = hexToRgb(config.primary);
  const primaryLuminance = (0.299 * pr + 0.587 * pg + 0.114 * pb) / 255;
  const dark = pageLuminance < 0.45;
  const borderTone = mixHexColor(config.text, config.primary, 0.35);
  return defineTheme({
    // 主题 ID 保留为 gradient 以兼容已保存的草稿；视觉风格为无渐变暖纸随笔。
    id: 'gradient',
    name: '暖纸随笔',
    description: '暖纸底色、宋体标题与随笔卡片，可自定义配色和小动效',
    dark,
    variant: 'story',
    colors: {
      page: config.page,
      text: config.text,
      title: config.text,
      muted: mixHexColor(
        mixHexColor(config.text, config.page, dark ? 0.46 : 0.3),
        config.primary,
        dark ? 0.1 : 0.08
      ),
      primary: config.primary,
      accent: config.accent,
      soft: mixHexColor(config.primary, config.page, dark ? 0.86 : 0.965),
      quoteBg: config.page,
      quoteBorder: config.primary,
      border: mixHexColor(config.page, borderTone, dark ? 0.46 : 0.14),
      onAccent: primaryLuminance > 0.62 ? '#171225' : '#ffffff',
    },
    radius: Math.max(0, Math.min(16, Math.round(config.radius))),
    fontFamily: STORY_SANS_FONT,
    titleFontFamily: STORY_SERIF_FONT,
    titleSize: '30px',
    titleAlign: 'center',
  });
}

export const WECHAT_THEMES: Record<
  Api.WechatArticle.ThemeId,
  WechatThemeDefinition
> = {
  minimal: defineTheme({
    id: 'minimal',
    name: '清爽极简',
    description: '通透留白与翡翠点缀，适合知识与效率内容',
    dark: false,
    variant: 'minimal',
    colors: {
      page: '#ffffff',
      text: '#27303f',
      title: '#111827',
      muted: '#64748b',
      primary: '#0f766e',
      accent: '#14b8a6',
      soft: '#eef7f5',
      quoteBg: '#f0f7f5',
      quoteBorder: '#0f766e',
      border: '#dfe8e5',
      onAccent: '#ffffff',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'left',
  }),
  editorial: defineTheme({
    id: 'editorial',
    name: '杂志编辑',
    description: '宋体标题、酒红强调与杂志式引用，适合深度观点',
    dark: false,
    variant: 'editorial',
    colors: {
      page: '#fbfaf7',
      text: '#2f2a26',
      title: '#231f1c',
      muted: '#756b62',
      primary: '#8f2d2d',
      accent: '#c39a5a',
      soft: '#f4ede5',
      quoteBg: '#f5ede5',
      quoteBorder: '#8f2d2d',
      border: '#e4d9cc',
      onAccent: '#fffaf3',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SERIF_FONT,
    titleSize: '28px',
    titleAlign: 'left',
  }),
  warm: defineTheme({
    id: 'warm',
    name: '暖纸生活',
    description: '暖纸底色与柔橙卡片，适合生活、教育与品牌故事',
    dark: false,
    variant: 'soft',
    colors: {
      page: '#fffaf3',
      text: '#44352c',
      title: '#31231c',
      muted: '#806d60',
      primary: '#b4532a',
      accent: '#e59a4b',
      soft: '#fff1df',
      quoteBg: '#fff1df',
      quoteBorder: '#e59a4b',
      border: '#efdcc6',
      onAccent: '#fffaf3',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'center',
  }),
  ocean: defineTheme({
    id: 'ocean',
    name: '海盐蓝调',
    description: '海盐蓝与清透卡片，适合产品、商业与增长内容',
    dark: false,
    variant: 'soft',
    colors: {
      page: '#f3f9fc',
      text: '#183247',
      title: '#0d2a3d',
      muted: '#5d7b90',
      primary: '#0e7490',
      accent: '#38bdf8',
      soft: '#e4f3f9',
      quoteBg: '#e8f6fb',
      quoteBorder: '#0e7490',
      border: '#cfe4ee',
      onAccent: '#ffffff',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'center',
  }),
  forest: defineTheme({
    id: 'forest',
    name: '森系自然',
    description: '森林绿与自然留白，适合环保、健康与生活方式',
    dark: false,
    variant: 'fresh',
    colors: {
      page: '#f6faf5',
      text: '#24382c',
      title: '#15291d',
      muted: '#607a69',
      primary: '#1f6b45',
      accent: '#8dbb5a',
      soft: '#e9f3e7',
      quoteBg: '#edf6e9',
      quoteBorder: '#1f6b45',
      border: '#d2e2cd',
      onAccent: '#ffffff',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'left',
  }),
  ink: defineTheme({
    id: 'ink',
    name: '水墨书卷',
    description: '宣纸底色、朱砂印记与宋体排版，适合人文与节气内容',
    dark: false,
    variant: 'ink',
    colors: {
      page: '#f7f2e8',
      text: '#2c2923',
      title: '#181511',
      muted: '#796f60',
      primary: '#8b1e1e',
      accent: '#b89146',
      soft: '#efe7d8',
      quoteBg: '#f1eadc',
      quoteBorder: '#8b1e1e',
      border: '#d9cfbd',
      onAccent: '#fff8ed',
    },
    fontFamily: SERIF_FONT,
    titleFontFamily: SERIF_FONT,
    titleSize: '28px',
    titleAlign: 'left',
  }),
  sunset: defineTheme({
    id: 'sunset',
    name: '日落橘光',
    description: '日落橘红与暖色卡片，适合活动、旅行与情绪内容',
    dark: false,
    variant: 'sunset',
    colors: {
      page: '#fff7f1',
      text: '#402b27',
      title: '#2e1d19',
      muted: '#8a675e',
      primary: '#d94f3d',
      accent: '#f59e0b',
      soft: '#ffe9dc',
      quoteBg: '#ffefe4',
      quoteBorder: '#d94f3d',
      border: '#f3d4c5',
      onAccent: '#ffffff',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'center',
  }),
  rose: defineTheme({
    id: 'rose',
    name: '樱花粉雾',
    description: '樱花粉与胶囊标题，适合美妆、穿搭与女性成长',
    dark: false,
    variant: 'blush',
    colors: {
      page: '#fff8fa',
      text: '#432c36',
      title: '#321d27',
      muted: '#886a76',
      primary: '#be3b63',
      accent: '#f09bb5',
      soft: '#fdebf1',
      quoteBg: '#fff0f5',
      quoteBorder: '#be3b63',
      border: '#f3d6df',
      onAccent: '#ffffff',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'center',
  }),
  latte: defineTheme({
    id: 'latte',
    name: '咖啡拿铁',
    description: '咖啡棕与米色边框，适合访谈、手记与品牌故事',
    dark: false,
    variant: 'coffee',
    colors: {
      page: '#fbf6ef',
      text: '#433327',
      title: '#2e2118',
      muted: '#806c5c',
      primary: '#7a4b2a',
      accent: '#c58b57',
      soft: '#f3e8da',
      quoteBg: '#f8eee3',
      quoteBorder: '#7a4b2a',
      border: '#e4d2c0',
      onAccent: '#fffaf4',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SERIF_FONT,
    titleSize: '27px',
    titleAlign: 'left',
  }),
  midnight: defineTheme({
    id: 'midnight',
    name: '深色夜读',
    description: '深蓝夜色与霓虹青，适合科技、AI 与夜间阅读',
    dark: true,
    variant: 'night',
    colors: {
      page: '#0f172a',
      text: '#dbe4f3',
      title: '#f8fafc',
      muted: '#9fb0ca',
      primary: '#22d3ee',
      accent: '#818cf8',
      soft: '#17243a',
      quoteBg: '#152238',
      quoteBorder: '#22d3ee',
      border: '#2a3c59',
      onAccent: '#08111f',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'center',
  }),
  gold: defineTheme({
    id: 'gold',
    name: '黑金高定',
    description: '黑金配色与细线装饰，适合发布、年度总结与高端品牌',
    dark: true,
    variant: 'gold',
    colors: {
      page: '#0f0e0c',
      text: '#e7dfd0',
      title: '#f8f0df',
      muted: '#b5a98f',
      primary: '#d6b25e',
      accent: '#f1d58a',
      soft: '#1b1915',
      quoteBg: '#1a1712',
      quoteBorder: '#d6b25e',
      border: '#393328',
      onAccent: '#17130b',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SERIF_FONT,
    titleSize: '28px',
    titleAlign: 'center',
  }),
  cyber: defineTheme({
    id: 'cyber',
    name: '科技霓虹',
    description: '深空蓝、霓虹描边与方角卡片，适合科技与未来主题',
    dark: true,
    variant: 'tech',
    colors: {
      page: '#07111f',
      text: '#d9e6f7',
      title: '#f3f8ff',
      muted: '#8ba4c4',
      primary: '#22d3ee',
      accent: '#a78bfa',
      soft: '#0e2035',
      quoteBg: '#0d2238',
      quoteBorder: '#22d3ee',
      border: '#203b59',
      onAccent: '#06131f',
    },
    fontFamily: SANS_FONT,
    titleFontFamily: SANS_FONT,
    titleSize: '26px',
    titleAlign: 'left',
  }),
  newspaper: defineTheme({
    id: 'newspaper',
    name: '复古报纸',
    description: '复古报纸双线、宋体与项目符号，适合评论与专栏文章',
    dark: false,
    variant: 'newspaper',
    colors: {
      page: '#f4f1e8',
      text: '#201e1a',
      title: '#111111',
      muted: '#5f584d',
      primary: '#171512',
      accent: '#b3261e',
      soft: '#ece8dc',
      quoteBg: '#f4f1e8',
      quoteBorder: '#171512',
      border: '#c9c1b1',
      onAccent: '#fffdf6',
    },
    fontFamily: SERIF_FONT,
    titleFontFamily: SERIF_FONT,
    titleSize: '29px',
    titleAlign: 'left',
  }),
  gradient: buildStoryTheme(DEFAULT_WECHAT_STORY_CONFIG),
};

export const WECHAT_THEME_OPTIONS =
  Object.values(WECHAT_THEMES) as WechatThemeDefinition[];

export function getWechatTheme(
  themeId: Api.WechatArticle.ThemeId,
  themeConfig?: string
) {
  if (themeId === 'gradient') {
    return buildStoryTheme(parseWechatThemeConfig(themeConfig));
  }
  return WECHAT_THEMES[themeId] || WECHAT_THEMES.minimal;
}

/**
 * Generates the same template rules for three scopes:
 * - preview: `.wa-article-preview .wx-official-article`
 * - editor: `.wa-rich-editor`
 * - copy: `.wx-official-article` (inlined temporarily by Juice)
 */
export function buildWechatThemeCss(
  themeId: Api.WechatArticle.ThemeId,
  scope = '.wx-official-article',
  themeConfig?: string
) {
  const theme = getWechatTheme(themeId, themeConfig);
  const c = theme.colors;
  const v = theme.variant;
  const rules: string[] = [];

  const rootPadding =
    v === 'story'
      ? '34px 24px 48px'
      : v === 'ink' || v === 'newspaper' || v === 'editorial'
      ? '28px 20px 32px'
      : v === 'gold'
        ? '28px 20px 30px'
        : '26px 18px 30px';
  const bodyLineHeight =
    v === 'story'
      ? '1.9'
      : v === 'editorial' || v === 'ink' || v === 'coffee' || v === 'newspaper'
      ? '1.92'
      : v === 'tech'
        ? '1.82'
        : '1.86';
  const bodyLetterSpacing =
    v === 'ink' || v === 'newspaper'
      ? '0.45px'
      : v === 'story'
        ? '0.2px'
        : '0.3px';
  const titleLetterSpacing =
    v === 'story'
      ? '1px'
      : v === 'newspaper'
      ? '0.6px'
      : v === 'ink'
        ? '1px'
        : v === 'gold'
          ? '0.8px'
          : v === 'tech'
            ? '0.4px'
            : '-0.2px';

  const titleMark = getTitleMarkStyle(theme);
  const titleBlock = getTitleBlockStyle(theme);
  const imageStyle = getImageStyle(theme);

  rules.push(
    `${scope} { font-family: ${theme.fontFamily}; color: ${c.text}; font-size: 16px; line-height: ${bodyLineHeight}; letter-spacing: ${bodyLetterSpacing}; background-color: ${c.page}; padding: ${rootPadding}; box-sizing: border-box; word-break: break-word; }`,
    `${scope} .wx-title-block { margin: 0 0 ${v === 'story' ? '36px' : '24px'}; padding: ${titleBlock.padding}; text-align: ${theme.titleAlign}; border-top: ${titleBlock.borderTop}; border-bottom: ${titleBlock.borderBottom}; }`,
    `${scope} .wx-title { margin: 0; padding: 0; color: ${c.title}; font-family: ${theme.titleFontFamily}; font-size: ${theme.titleSize}; font-weight: ${v === 'newspaper' ? 800 : 700}; line-height: 1.4; letter-spacing: ${titleLetterSpacing}; }`,
    `${scope} .wx-title-mark { width: ${titleMark.width}; height: ${titleMark.height}; margin: ${
      theme.titleAlign === 'left' ? '14px 0 0' : '14px auto 0'
    }; background-color: ${titleMark.background}; border-radius: ${titleMark.radius}; font-size: 0; line-height: 0; }`,
    `${scope} .wx-heading, ${scope} h2, ${scope} h3, ${scope} h4 { margin: 28px 0 13px; padding: 0 0 0 10px; color: ${c.primary}; font-family: ${theme.titleFontFamily}; font-weight: 700; line-height: 1.5; border-left: 3px solid ${c.primary}; }`,
    `${scope} .wx-heading-1, ${scope} h2 { font-size: 21px; }`,
    `${scope} .wx-heading-2, ${scope} h3 { font-size: 19px; }`,
    `${scope} .wx-heading-3, ${scope} h4 { font-size: 17px; }`,
    `${scope} .wx-paragraph, ${scope} p { margin: 0 0 16px; padding: 0; color: ${c.text}; font-size: 16px; line-height: ${bodyLineHeight}; text-align: justify; }`,
    `${scope} .wx-quote, ${scope} blockquote { margin: 20px 0; padding: 14px 16px; color: ${c.muted}; background-color: ${c.quoteBg}; border-left: 3px solid ${c.quoteBorder}; border-radius: 8px; font-size: 15px; line-height: 1.78; }`,
    `${scope} .wx-quote p, ${scope} blockquote p { margin: 0; padding: 0; color: inherit; font-size: inherit; line-height: inherit; text-align: left; }`,
    `${scope} .wx-list, ${scope} ul, ${scope} ol { margin: 12px 0 20px; padding-left: 24px; color: ${c.text}; font-size: 16px; line-height: ${bodyLineHeight}; }`,
    `${scope} ul { list-style-type: disc; }`,
    `${scope} ol { list-style-type: decimal; }`,
    `${scope} .wx-list li, ${scope} ul li, ${scope} ol li { margin: 0 0 8px; padding-left: 3px; }`,
    `${scope} li p { margin: 0; padding: 0; color: inherit; font-size: inherit; line-height: inherit; text-align: left; }`,
    `${scope} a, ${scope} .wx-link { color: ${c.primary}; text-decoration: underline; word-break: break-all; }`,
    `${scope} u { text-decoration: underline; }`,
    `${scope} s { color: inherit; text-decoration: line-through; }`,
    `${scope} code { display: inline; padding: 2px 6px; border-radius: 5px; color: ${c.primary}; background-color: ${c.soft}; font-family: "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace; font-size: 0.9em; line-height: 1.5; word-break: break-word; }`,
    `${scope} pre, ${scope} .wx-code-block { margin: 18px 0; padding: 14px 16px; overflow-x: auto; border: 1px solid ${c.border}; border-radius: 10px; color: ${c.title}; background-color: ${c.soft}; font-family: "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace; font-size: 13px; line-height: 1.7; white-space: pre-wrap; word-break: break-word; }`,
    `${scope} pre code, ${scope} .wx-code-block code { display: inline; padding: 0; border-radius: 0; color: inherit; background-color: transparent; font-family: inherit; font-size: inherit; line-height: inherit; white-space: inherit; }`,
    `${scope} .wx-table-wrap { margin: 20px 0; padding: 0; width: 100%; overflow-x: auto; }`,
    `${scope} .wx-table, ${scope} table { width: 100%; border-collapse: collapse; border-spacing: 0; table-layout: auto; color: ${c.text}; background-color: ${c.page}; font-size: 14px; line-height: 1.65; }`,
    `${scope} .wx-table th, ${scope} table th { padding: 10px 9px; border: 1px solid ${c.border}; color: ${c.title}; background-color: ${c.soft}; font-weight: 700; text-align: left; vertical-align: top; word-break: break-word; }`,
    `${scope} .wx-table td, ${scope} table td { padding: 9px; border: 1px solid ${c.border}; color: ${c.text}; background-color: ${c.page}; text-align: left; vertical-align: top; word-break: break-word; }`,
    `${scope} .wx-table p, ${scope} table p { margin: 0; padding: 0; color: inherit; font-size: inherit; line-height: inherit; text-align: inherit; }`,
    `${scope} .wx-divider { height: 0; margin: 26px 0; padding: 0; border-top: 1px solid ${c.border}; background-color: transparent; font-size: 0; line-height: 0; }`,
    `${scope} .wx-image-block { margin: 22px 0; padding: 0; text-align: center; }`,
    `${scope} .wx-image-block img { display: block; width: 100%; max-width: 100%; height: auto; margin: 0 auto; padding: ${imageStyle.padding}; border: ${imageStyle.border}; border-radius: ${imageStyle.radius}; box-shadow: ${imageStyle.shadow}; background-color: ${imageStyle.background}; box-sizing: border-box; }`,
    `${scope} .wx-align-left { text-align: left; }`,
    `${scope} .wx-align-left img { margin-left: 0; margin-right: auto; }`,
    `${scope} .wx-align-right { text-align: right; }`,
    `${scope} .wx-align-right img { margin-left: auto; margin-right: 0; }`,
    `${scope} .wx-caption { margin: 9px 0 0; padding: 0; color: ${c.muted}; font-size: 12px; line-height: 1.65; letter-spacing: 0.2px; text-align: center; }`,
    `${scope} .wx-align-left .wx-caption { text-align: left; }`,
    `${scope} .wx-align-right .wx-caption { text-align: right; }`,
    `${scope} strong, ${scope} b { color: ${c.primary}; font-weight: 700; }`,
    `${scope} em, ${scope} i { font-style: italic; }`
  );

  rules.push(...buildVariantRules(theme, scope));

  return rules.join('\n');
}

function getTitleBlockStyle(theme: WechatThemeDefinition) {
  const c = theme.colors;
  switch (theme.variant) {
    case 'editorial':
    case 'ink':
    case 'coffee':
    case 'gold':
      return {
        padding: '0 0 18px',
        borderTop: '0',
        borderBottom: `1px solid ${c.border}`,
      };
    case 'story':
      return {
        padding: '0 0 28px',
        borderTop: '0',
        borderBottom: `1px solid ${c.border}`,
      };
    case 'fresh':
    case 'night':
    case 'tech':
      return {
        padding: '0 0 16px',
        borderTop: '0',
        borderBottom: `1px solid ${c.border}`,
      };
    case 'newspaper':
      return {
        padding: '12px 0 14px',
        borderTop: `3px solid ${c.title}`,
        borderBottom: `1px solid ${c.title}`,
      };
    default:
      return {
        padding: '0',
        borderTop: '0',
        borderBottom: '0',
      };
  }
}

function getTitleMarkStyle(theme: WechatThemeDefinition) {
  const c = theme.colors;
  const storyRadius = Math.max(0, theme.radius ?? 12);
  const map: Record<
    WechatThemeVariant,
    { width: string; height: string; radius: string; background: string }
  > = {
    minimal: { width: '42px', height: '3px', radius: '999px', background: c.primary },
    editorial: { width: '56px', height: '3px', radius: '0', background: c.primary },
    soft: { width: '44px', height: '3px', radius: '999px', background: c.primary },
    fresh: { width: '48px', height: '3px', radius: '999px', background: c.accent },
    ink: { width: '34px', height: '4px', radius: '2px', background: c.primary },
    sunset: { width: '44px', height: '3px', radius: '999px', background: c.primary },
    blush: { width: '44px', height: '3px', radius: '999px', background: c.primary },
    coffee: { width: '46px', height: '3px', radius: '999px', background: c.primary },
    night: { width: '56px', height: '3px', radius: '999px', background: c.primary },
    gold: { width: '48px', height: '2px', radius: '0', background: c.accent },
    tech: { width: '64px', height: '3px', radius: '0', background: c.primary },
    newspaper: { width: '64px', height: '4px', radius: '0', background: c.accent },
    story: {
      width: '42px',
      height: '2px',
      radius: storyRadius === 0 ? '0' : `${Math.min(storyRadius, 4)}px`,
      background: c.primary,
    },
  };
  return map[theme.variant];
}

function getImageStyle(theme: WechatThemeDefinition) {
  const c = theme.colors;
  switch (theme.variant) {
    case 'editorial':
      return {
        radius: '4px',
        shadow: '0 10px 26px -18px rgba(70, 42, 25, 0.22)',
        padding: '0',
        border: `1px solid ${c.border}`,
        background: 'transparent',
      };
    case 'soft':
      return {
        radius: '14px',
        shadow: '0 12px 28px -18px rgba(15, 23, 42, 0.25)',
        padding: '0',
        border: '0',
        background: 'transparent',
      };
    case 'fresh':
      return {
        radius: '12px',
        shadow: '0 12px 26px -18px rgba(31, 107, 69, 0.3)',
        padding: '0',
        border: '0',
        background: 'transparent',
      };
    case 'ink':
      return {
        radius: '2px',
        shadow: 'none',
        padding: '0',
        border: `1px solid ${c.border}`,
        background: 'transparent',
      };
    case 'sunset':
      return {
        radius: '16px',
        shadow: '0 14px 30px -18px rgba(217, 79, 61, 0.32)',
        padding: '0',
        border: '0',
        background: 'transparent',
      };
    case 'blush':
      return {
        radius: '18px',
        shadow: '0 14px 30px -18px rgba(190, 59, 99, 0.3)',
        padding: '0',
        border: `1px solid ${c.border}`,
        background: 'transparent',
      };
    case 'coffee':
      return {
        radius: '12px',
        shadow: '0 12px 26px -18px rgba(122, 75, 42, 0.28)',
        padding: '6px',
        border: `1px solid ${c.border}`,
        background: '#ffffff',
      };
    case 'night':
      return {
        radius: '12px',
        shadow: '0 14px 30px -18px rgba(34, 211, 238, 0.28)',
        padding: '0',
        border: `1px solid ${c.border}`,
        background: 'transparent',
      };
    case 'gold':
      return {
        radius: '4px',
        shadow: '0 16px 32px -18px rgba(0, 0, 0, 0.58)',
        padding: '6px',
        border: `1px solid ${c.border}`,
        background: '#181510',
      };
    case 'tech':
      return {
        radius: '8px',
        shadow: '0 14px 30px -18px rgba(34, 211, 238, 0.3)',
        padding: '4px',
        border: `1px solid ${c.primary}`,
        background: c.soft,
      };
    case 'newspaper':
      return {
        radius: '0',
        shadow: 'none',
        padding: '0',
        border: `1px solid ${c.border}`,
        background: 'transparent',
      };
    case 'story':
      return {
        radius: `${Math.max(0, theme.radius ?? 12)}px`,
        shadow: `0 12px 28px -22px ${hexToRgba(c.primary, 0.28)}`,
        padding: '0',
        border: `1px solid ${c.border}`,
        background: theme.dark ? c.soft : '#ffffff',
      };
    default:
      return {
        radius: '12px',
        shadow: '0 12px 28px -18px rgba(15, 23, 42, 0.22)',
        padding: '0',
        border: '0',
        background: 'transparent',
      };
  }
}

function buildVariantRules(theme: WechatThemeDefinition, scope: string) {
  const c = theme.colors;
  const heading = `${scope} .wx-heading, ${scope} h2, ${scope} h3, ${scope} h4`;
  const quote = `${scope} .wx-quote, ${scope} blockquote`;
  const list = `${scope} .wx-list, ${scope} ul, ${scope} ol`;
  const listItem = `${scope} .wx-list li, ${scope} ul li, ${scope} ol li`;
  const divider = `${scope} .wx-divider`;
  const caption = `${scope} .wx-caption`;
  const rules: string[] = [];

  switch (theme.variant) {
    case 'soft':
      rules.push(
        `${heading} { padding: 7px 11px; border-left: 4px solid ${c.primary}; border-radius: 9px; background-color: ${c.soft}; color: ${c.primary}; }`,
        `${quote} { padding: 15px 16px; border: 1px solid ${c.border}; border-left: 0; border-radius: 12px; background-color: ${c.quoteBg}; box-shadow: 0 10px 24px -18px rgba(15, 23, 42, 0.28); }`,
        `${list} { padding-left: 8px; list-style-position: inside; }`,
        `${listItem} { margin-bottom: 7px; padding: 7px 10px; border: 1px solid ${c.border}; border-radius: 8px; background-color: ${c.soft}; }`,
        `${divider} { border-top: 1px dashed ${c.border}; }`
      );
      break;
    case 'fresh':
      rules.push(
        `${heading} { padding: 0 0 7px; border-left: 0; border-bottom: 2px solid ${c.accent}; border-radius: 0; color: ${c.primary}; }`,
        `${listItem} { padding-bottom: 6px; border-bottom: 1px dashed ${c.border}; }`,
        `${divider} { width: 44%; margin: 28px auto; border-top: 1px solid ${c.border}; }`
      );
      break;
    case 'ink':
      rules.push(
        `${heading} { padding: 0 0 6px; border-left: 0; border-bottom: 1px solid ${c.border}; color: ${c.title}; letter-spacing: 1px; }`,
        `${quote} { padding: 16px 14px; border: 0; border-top: 1px solid ${c.quoteBorder}; border-bottom: 1px solid ${c.quoteBorder}; border-radius: 0; background-color: ${c.quoteBg}; color: ${c.title}; font-weight: 600; letter-spacing: 0.5px; text-align: center; }`,
        `${scope} .wx-quote p, ${scope} blockquote p { text-align: center; }`,
        `${listItem} { padding-bottom: 5px; border-bottom: 1px solid ${c.border}; }`,
        `${divider} { width: 28%; margin: 28px auto; border-top: 1px solid ${c.border}; }`,
        `${caption} { font-style: italic; letter-spacing: 0.5px; }`
      );
      break;
    case 'sunset':
      rules.push(
        `${heading} { padding: 0 0 6px; border-left: 0; border-bottom: 2px solid ${c.accent}; color: ${c.primary}; }`,
        `${quote} { padding: 15px 16px; border: 1px solid ${c.border}; border-left: 4px solid ${c.primary}; border-radius: 12px; box-shadow: 0 12px 24px -18px rgba(217, 79, 61, 0.5); }`,
        `${list} { padding-left: 4px; list-style-position: inside; }`,
        `${listItem} { margin-bottom: 7px; padding: 7px 10px; border-radius: 8px; background-color: ${c.soft}; }`,
        `${divider} { border-top: 1px dashed ${c.border}; }`
      );
      break;
    case 'blush':
      rules.push(
        `${heading} { display: inline-block; padding: 6px 12px; border: 1px solid ${c.border}; border-left: 0; border-radius: 999px; background-color: ${c.soft}; color: ${c.primary}; }`,
        `${quote} { padding: 15px 16px; border: 1px solid ${c.border}; border-left: 0; border-radius: 14px; background-color: ${c.quoteBg}; box-shadow: 0 12px 26px -20px rgba(190, 59, 99, 0.45); }`,
        `${list} { padding-left: 4px; list-style-position: inside; }`,
        `${listItem} { margin-bottom: 7px; padding: 7px 10px; border-radius: 10px; background-color: ${c.soft}; }`,
        `${divider} { border-top: 1px dotted ${c.border}; }`
      );
      break;
    case 'coffee':
      rules.push(
        `${heading} { padding: 0 0 6px; border-left: 0; border-bottom: 2px solid ${c.primary}; color: ${c.primary}; letter-spacing: 0.4px; }`,
        `${quote} { border: 1px solid ${c.border}; border-left: 4px solid ${c.quoteBorder}; border-radius: 10px; }`,
        `${scope} ul { list-style-type: square; }`,
        `${listItem} { padding-bottom: 5px; border-bottom: 1px dotted ${c.border}; }`,
        `${divider} { border-top: 1px dotted ${c.border}; }`
      );
      break;
    case 'night':
      rules.push(
        `${heading} { padding: 8px 11px; border-left: 4px solid ${c.primary}; border-radius: 0 8px 8px 0; background-color: ${c.soft}; color: ${c.primary}; }`,
        `${quote} { padding: 15px 16px; border: 1px solid ${c.border}; border-left: 0; border-radius: 10px; background-color: ${c.quoteBg}; color: ${c.accent}; box-shadow: 0 12px 28px -18px rgba(34, 211, 238, 0.4); }`,
        `${list} { padding-left: 4px; list-style-position: inside; }`,
        `${listItem} { margin-bottom: 7px; padding: 7px 10px; border-left: 2px solid ${c.primary}; border-radius: 0 7px 7px 0; background-color: ${c.soft}; }`,
        `${divider} { border-top: 1px dashed ${c.primary}; }`
      );
      break;
    case 'gold':
      rules.push(
        `${heading} { padding: 0 0 7px; border-left: 0; border-bottom: 1px solid ${c.border}; color: ${c.accent}; letter-spacing: 1px; }`,
        `${quote} { padding: 16px 14px; border: 0; border-top: 1px solid ${c.quoteBorder}; border-bottom: 1px solid ${c.quoteBorder}; border-radius: 0; background-color: ${c.quoteBg}; color: ${c.primary}; font-weight: 600; letter-spacing: 0.5px; text-align: center; }`,
        `${scope} .wx-quote p, ${scope} blockquote p { text-align: center; }`,
        `${listItem} { padding-bottom: 6px; border-bottom: 1px solid ${c.border}; }`,
        `${divider} { width: 38%; margin: 28px auto; border-top: 1px solid ${c.accent}; }`,
        `${caption} { letter-spacing: 0.5px; }`
      );
      break;
    case 'tech':
      rules.push(
        `${heading} { padding: 8px 11px; border: 1px solid ${c.primary}; border-left: 1px solid ${c.primary}; border-radius: 6px; background-color: ${c.soft}; color: ${c.accent}; letter-spacing: 0.8px; }`,
        `${quote} { border: 1px solid ${c.border}; border-left: 3px solid ${c.primary}; border-radius: 8px; background-color: ${c.quoteBg}; color: ${c.text}; box-shadow: 0 12px 26px -18px rgba(34, 211, 238, 0.35); }`,
        `${scope} ul { list-style-type: square; }`,
        `${list} { padding-left: 4px; list-style-position: inside; }`,
        `${listItem} { margin-bottom: 7px; padding: 7px 10px; border-left: 2px solid ${c.primary}; border-radius: 0 6px 6px 0; background-color: ${c.soft}; }`,
        `${divider} { border-top: 1px dashed ${c.primary}; }`
      );
      break;
    case 'newspaper':
      rules.push(
        `${heading} { padding: 9px 0 8px; border-left: 0; border-top: 2px solid ${c.title}; border-bottom: 1px solid ${c.border}; color: ${c.title}; letter-spacing: 0.6px; }`,
        `${quote} { padding: 15px 10px; border: 0; border-top: 1px solid ${c.title}; border-bottom: 1px solid ${c.title}; border-radius: 0; background-color: transparent; color: ${c.title}; font-style: italic; font-weight: 600; text-align: center; }`,
        `${scope} .wx-quote p, ${scope} blockquote p { text-align: center; }`,
        `${scope} ul { list-style-type: square; }`,
        `${listItem} { padding-bottom: 6px; border-bottom: 1px dotted ${c.border}; }`,
        `${divider} { height: 5px; margin: 26px 0; border-top: 2px solid ${c.title}; border-bottom: 1px solid ${c.title}; background-color: transparent; }`,
        `${caption} { font-style: italic; }`
      );
      break;
    case 'editorial':
      rules.push(
        `${divider} { width: 34%; margin: 28px auto; border-top: 1px solid ${c.border}; }`,
        `${caption} { font-family: ${theme.titleFontFamily}; font-style: italic; }`
      );
      break;
    case 'story': {
      const cardBg = theme.dark ? c.soft : '#ffffff';
      const radius = Math.max(0, theme.radius ?? 12);
      rules.push(
        `${scope}.wx-story-page { max-width: 760px; margin: 0 auto; padding: 0; background-color: ${c.page}; }`,
        `${scope}.wx-story-page .wx-story-hero { padding: 72px 24px 32px; text-align: center; }`,
        `${scope}.wx-story-page .wx-story-eyebrow { margin: 0 0 20px; padding: 0; color: ${c.primary}; font-family: ${theme.fontFamily}; font-size: 11px; font-weight: 500; line-height: 1.4; letter-spacing: 6px; text-align: center; }`,
        `${scope}.wx-story-page .wx-story-title { margin: 0; padding: 0; color: ${c.title}; font-family: ${theme.titleFontFamily}; font-size: 30px; font-weight: 700; line-height: 1.45; letter-spacing: 1px; text-align: center; }`,
        `${scope}.wx-story-page .wx-story-hero-rule { padding: 0 24px 48px; }`,
        `${scope}.wx-story-page .wx-story-rule-line { height: 1px; margin: 0; padding: 0; background-color: ${c.border}; font-size: 0; line-height: 0; }`,
        `${scope}.wx-story-page .wx-story-section { padding: 0 24px 48px; }`,
        `${scope}.wx-story-page .wx-story-section-label { margin: 0 0 12px; padding: 0; color: ${c.primary}; font-family: ${theme.fontFamily}; font-size: 12px; font-weight: 500; line-height: 1.4; letter-spacing: 3px; text-align: left; }`,
        `${scope}.wx-story-page .wx-story-section--feature { padding: 8px 24px 24px; }`,
        `${scope}.wx-story-page .wx-story-rule-wrap { padding: 0 24px; }`,
        `${scope}.wx-story-page .wx-story-rule-wrap .wx-divider { margin: 0 0 48px; }`,
        `${heading} { margin: 38px 0 18px; padding: 0; border: 0; border-radius: 0; color: ${c.title}; font-family: ${theme.titleFontFamily}; font-size: 22px; font-weight: 700; line-height: 1.5; letter-spacing: 0; }`,
        `${scope} .wx-heading-1, ${scope} h2 { font-size: 23px; }`,
        `${scope} .wx-heading-2, ${scope} h3 { font-size: 21px; }`,
        `${scope} .wx-heading-3, ${scope} h4 { font-size: 19px; }`,
        `${scope}.wx-story-page .wx-heading, ${scope}.wx-story-page h2, ${scope}.wx-story-page h3, ${scope}.wx-story-page h4 { margin: 0 0 24px; }`,
        `${scope} .wx-paragraph, ${scope} p { margin: 0 0 20px; padding: 0; color: ${c.muted}; font-size: 15px; line-height: 1.9; text-align: left; }`,
        `${quote} { margin: 28px 0; padding: 4px 0 4px 18px; color: ${c.text}; background-color: transparent; border: 0; border-left: 3px solid ${c.primary}; border-radius: 0; box-shadow: none; font-family: ${theme.titleFontFamily}; font-size: 17px; font-style: italic; line-height: 1.8; }`,
        `${scope} .wx-quote p, ${scope} blockquote p { margin: 0; padding: 0; color: ${c.text}; font-family: inherit; font-size: inherit; font-style: inherit; line-height: inherit; text-align: left; }`,
        `${scope}.wx-story-page .wx-story-feature-quote { margin: 0; padding: 48px 0 32px; border: 0; background-color: transparent; text-align: center; font-family: ${theme.titleFontFamily}; font-size: 22px; font-style: normal; font-weight: 600; line-height: 1.7; letter-spacing: 1px; }`,
        `${scope}.wx-story-page .wx-story-feature-quote p { color: ${c.text}; font-family: inherit; font-size: inherit; font-style: inherit; font-weight: inherit; line-height: inherit; letter-spacing: inherit; text-align: center; }`,
        `${list} { margin: 18px 0 24px; padding-left: 0; color: ${c.text}; font-size: 15px; line-height: 1.75; list-style-position: inside; }`,
        `${listItem} { margin: 0 0 10px; padding: 15px 18px; border: 1px solid ${c.border}; border-radius: ${radius}px; background-color: ${cardBg}; color: ${c.text}; font-size: 15px; line-height: 1.75; }`,
        `${scope} code { border-radius: ${Math.min(radius, 6)}px; }`,
        `${scope} pre, ${scope} .wx-code-block { border-radius: ${Math.min(radius, 12)}px; }`,
        `${divider} { height: 1px; margin: 38px 0; padding: 0; border-top: 0; border-radius: 0; background-color: ${c.border}; font-size: 0; line-height: 0; }`,
        `${scope}.wx-story-page .wx-story-closing { margin: 0 0 12px; color: ${c.text}; font-family: ${theme.titleFontFamily}; font-size: 17px; font-weight: 600; line-height: 1.8; }`,
        `${scope}.wx-story-page .wx-story-section > .wx-story-last { margin-bottom: 0; }`,
        `${scope}.wx-story-page .wx-story-footer { padding: 8px 24px 56px; text-align: center; }`,
        `${scope}.wx-story-page .wx-story-footer-rule { width: 36px; height: 1px; margin: 0 auto 18px; background-color: ${c.border}; font-size: 0; line-height: 0; }`,
        `${scope}.wx-story-page .wx-story-footer p { margin: 0; padding: 0; color: ${c.muted}; font-family: ${theme.fontFamily}; font-size: 12px; line-height: 1.6; letter-spacing: 2px; text-align: center; }`,
        `${scope} strong, ${scope} b { color: ${c.text}; font-weight: 600; }`,
        `${caption} { color: ${c.muted}; font-size: 12px; letter-spacing: 0.6px; }`
      );
      break;
    }
    default:
      break;
  }
  return rules;
}

/**
 * Animations for the editor/preview only. WeChat's rich-text editor cannot
 * reliably keep @keyframes, so copied HTML gets equivalent inline SVG SMIL
 * motion injected in clipboard.ts.
 */
export function buildWechatThemeMotionCss(
  themeId: Api.WechatArticle.ThemeId,
  scope = '.wx-official-article',
  themeConfig?: string
) {
  const theme = getWechatTheme(themeId, themeConfig);
  if (theme.variant !== 'story') return '';
  const c = theme.colors;
  return `
@keyframes wx-star-turn {
  0% { transform: rotate(0deg) scale(0.92); opacity: 0.64; }
  50% { transform: rotate(180deg) scale(1.08); opacity: 1; }
  100% { transform: rotate(360deg) scale(0.92); opacity: 0.64; }
}
@keyframes wx-divider-spark {
  0%, 100% { transform: translate(-50%, -50%) rotate(0deg) scale(0.82); opacity: 0.55; }
  50% { transform: translate(-50%, -50%) rotate(180deg) scale(1.12); opacity: 1; }
}
@keyframes wx-title-breathe {
  0%, 100% { opacity: 0.6; transform: scaleX(0.84); }
  50% { opacity: 1; transform: scaleX(1); }
}
@keyframes wx-quote-breathe {
  0%, 100% { box-shadow: 0 0 0 0 ${hexToRgba(c.primary, 0)}; }
  50% { box-shadow: 0 0 0 4px ${hexToRgba(c.primary, 0.08)}; }
}
${scope} .wx-title-mark {
  animation: wx-title-breathe 3.6s ease-in-out infinite;
}
${scope} .wx-divider {
  position: relative;
  overflow: visible;
}
${scope} .wx-divider::after {
  content: '◆';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 16px;
  height: 16px;
  display: block;
  color: ${c.primary};
  background-color: ${c.page};
  font-family: ${theme.fontFamily};
  font-size: 10px;
  line-height: 16px;
  text-align: center;
  animation: wx-divider-spark 3.2s ease-in-out infinite;
}
${scope} .wx-heading::before {
  content: '';
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-right: 8px;
  vertical-align: -1px;
  background-color: ${c.primary};
  clip-path: polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%);
  animation: wx-star-turn 3.4s ease-in-out infinite;
}
${scope} .wx-quote {
  animation: wx-quote-breathe 4s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  ${scope} .wx-title-mark,
  ${scope} .wx-divider,
  ${scope} .wx-divider::after,
  ${scope} .wx-heading::before,
  ${scope} .wx-quote {
    animation: none !important;
  }
}`;
}
