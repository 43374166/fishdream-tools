export interface PPTThemePalette {
  bg: string;
  surface: string;
  soft: string;
  text: string;
  muted: string;
  primary: string;
  secondary: string;
  accent: string;
  border: string;
  onPrimary: string;
}

export interface PPTThemeDefinition {
  label: string;
  description: string;
  dark: boolean;
  palette: PPTThemePalette;
}

export const PPT_THEMES: Record<Api.PPT.ThemeId, PPTThemeDefinition> = {
  business_blue: {
    label: '商务蓝',
    description: '稳重、清晰，适合工作汇报与商业提案',
    dark: false,
    palette: {
      bg: '#F7F9FC',
      surface: '#FFFFFF',
      soft: '#EAF1FF',
      text: '#10213B',
      muted: '#56657A',
      primary: '#1D4ED8',
      secondary: '#0F766E',
      accent: '#38BDF8',
      border: '#D9E2F2',
      onPrimary: '#FFFFFF',
    },
  },
  minimal: {
    label: '商务简约',
    description: '克制留白，适合正式汇报与管理层沟通',
    dark: false,
    palette: {
      bg: '#FAFAF8',
      surface: '#FFFFFF',
      soft: '#F0F0EC',
      text: '#171717',
      muted: '#666666',
      primary: '#262626',
      secondary: '#525252',
      accent: '#A3A3A3',
      border: '#DEDEDA',
      onPrimary: '#FFFFFF',
    },
  },
  tech: {
    label: '科技深色',
    description: '深色画布与霓虹点缀，适合 AI、产品和研发主题',
    dark: true,
    palette: {
      bg: '#07111F',
      surface: '#0E1D33',
      soft: '#102844',
      text: '#F2F7FF',
      muted: '#9BB0CC',
      primary: '#22D3EE',
      secondary: '#818CF8',
      accent: '#34D399',
      border: '#203957',
      onPrimary: '#06131F',
    },
  },
  warm: {
    label: '暖色叙事',
    description: '温暖有亲和力，适合品牌、教育与分享型内容',
    dark: false,
    palette: {
      bg: '#FFF9F2',
      surface: '#FFFFFF',
      soft: '#FFF0E1',
      text: '#3A2417',
      muted: '#7B6253',
      primary: '#D65A31',
      secondary: '#B45309',
      accent: '#F59E0B',
      border: '#F1D8C5',
      onPrimary: '#FFFFFF',
    },
  },
  dark: {
    label: '黑金高端',
    description: '克制深色与金色点缀，适合发布、品牌和年度演讲',
    dark: true,
    palette: {
      bg: '#11110F',
      surface: '#1B1A17',
      soft: '#24221D',
      text: '#F7F2E7',
      muted: '#B8AE9A',
      primary: '#D6B25E',
      secondary: '#B88A2D',
      accent: '#F1D58A',
      border: '#39352C',
      onPrimary: '#17140D',
    },
  },
  fresh: {
    label: '清新绿',
    description: '轻盈自然，适合方案、环保、医疗与增长主题',
    dark: false,
    palette: {
      bg: '#F5FBF8',
      surface: '#FFFFFF',
      soft: '#E3F6EE',
      text: '#12352E',
      muted: '#55746D',
      primary: '#0F8A6C',
      secondary: '#0E7490',
      accent: '#34D399',
      border: '#CDE9DF',
      onPrimary: '#FFFFFF',
    },
  },
  ocean: {
    label: '海洋清风',
    description: '通透蓝青色系，适合产品、方案与咨询汇报',
    dark: false,
    palette: {
      bg: '#F1FAFF',
      surface: '#FFFFFF',
      soft: '#DDF3FF',
      text: '#0C2D48',
      muted: '#52728A',
      primary: '#0369A1',
      secondary: '#0891B2',
      accent: '#22D3EE',
      border: '#C7E5F4',
      onPrimary: '#FFFFFF',
    },
  },
  sunset: {
    label: '日落珊瑚',
    description: '温暖有活力的橙红色系，适合营销与创意提案',
    dark: false,
    palette: {
      bg: '#FFF7F3',
      surface: '#FFFFFF',
      soft: '#FFE7DC',
      text: '#3E1F18',
      muted: '#80594D',
      primary: '#E85D3F',
      secondary: '#C2416D',
      accent: '#FBBF24',
      border: '#F5D1C4',
      onPrimary: '#FFFFFF',
    },
  },
  violet: {
    label: '极光紫',
    description: '现代紫青渐变，适合创新、设计与互联网主题',
    dark: false,
    palette: {
      bg: '#F7F5FF',
      surface: '#FFFFFF',
      soft: '#ECE8FF',
      text: '#261C4A',
      muted: '#6E638F',
      primary: '#6D4AE8',
      secondary: '#A855F7',
      accent: '#22D3EE',
      border: '#DDD5F7',
      onPrimary: '#FFFFFF',
    },
  },
  editorial: {
    label: '杂志 editorial',
    description: '米白纸感与砖红排版，适合品牌、文化与深度内容',
    dark: false,
    palette: {
      bg: '#F4EFE6',
      surface: '#FFFDF8',
      soft: '#E9DFC9',
      text: '#26221D',
      muted: '#756B5E',
      primary: '#A4432E',
      secondary: '#264653',
      accent: '#E9A23B',
      border: '#D7CBB8',
      onPrimary: '#FFFFFF',
    },
  },
};

export const PPT_THEME_OPTIONS = (
  Object.entries(PPT_THEMES) as Array<[Api.PPT.ThemeId, PPTThemeDefinition]>
).map(([value, theme]) => ({
  value,
  label: theme.label,
  description: theme.description,
}));

export function getPPTTheme(id: string | undefined): PPTThemeDefinition {
  return PPT_THEMES[id as Api.PPT.ThemeId] ?? PPT_THEMES.business_blue;
}
