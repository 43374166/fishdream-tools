export type SeasonName = '春季' | '夏季' | '秋季' | '冬季';

export interface CharacterInput {
  name: string;
  gender: string;
}

export const WEATHER_PRESETS = [
  '晴朗',
  '多云',
  '阴天',
  '小雨',
  '大雨',
  '雪',
  '雾',
  '大风',
] as const;

export const TIME_PERIOD_PRESETS = [
  '清晨',
  '上午',
  '午后',
  '傍晚',
  '日落',
  '夜晚',
] as const;

export const GENDER_OPTIONS = ['女', '男', '其他', '未指定'] as const;
export const PHOTO_POSTURE_PRESETS = ['站', '蹲', '坐', '运动'] as const;

/** 生成表单里的“运动”会展开成动作库可识别的跑、跳偏好。 */
export function expandPhotoPostureActions(
  values: readonly string[] | undefined
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  (values || []).forEach((raw) => {
    const value = String(raw || '').trim();
    if (!value) return;
    const expanded = value === '运动' ? ['跑', '跳'] : [value];
    expanded.forEach((item) => {
      if (!seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    });
  });
  return result;
}

/** 按公历月份自动计算当前季节。 */
export function getCurrentSeason(date: Date = new Date()): SeasonName {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return '春季';
  if (month >= 6 && month <= 8) return '夏季';
  if (month >= 9 && month <= 11) return '秋季';
  return '冬季';
}

/** 根据用户选择的时间段给出三个连续场次时间。 */
export function sceneTimeSlots(period: string | undefined): string[] {
  const value = String(period || '').trim();
  switch (value) {
    case '清晨':
      return ['清晨 05:40–06:20', '清晨 06:30–07:10', '清晨 07:20–08:00'];
    case '上午':
      return ['上午 08:30–09:10', '上午 09:20–10:00', '上午 10:10–10:50'];
    case '傍晚':
      return ['傍晚 16:50–17:30', '傍晚 17:35–18:10', '傍晚 18:15–18:50'];
    case '日落':
      return ['日落前 17:10–17:40', '日落 17:45–18:10', '日落后 18:10–18:35'];
    case '夜晚':
      return ['夜晚 19:30–20:10', '夜晚 20:20–21:00', '夜晚 21:10–21:50'];
    case '午后':
    case '':
      return ['午后 13:30–14:10', '午后 14:20–15:00', '午后 15:10–15:50'];
    default:
      return [`${value} · 开场`, `${value} · 展开`, `${value} · 收束`];
  }
}

export function resizeCharacters(
  list: CharacterInput[] | undefined,
  count: number,
  defaultGender = '未指定'
): CharacterInput[] {
  const safeCount = Math.max(1, Math.min(6, Math.trunc(count || 1)));
  const current = Array.isArray(list) ? list : [];
  return Array.from({ length: safeCount }, (_, index) => ({
    name: String(current[index]?.name || '').trim(),
    gender: String(current[index]?.gender || '').trim() || defaultGender,
  }));
}
