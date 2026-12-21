import {
  expandPhotoPostureActions,
  getCurrentSeason,
  resizeCharacters,
  sceneTimeSlots,
} from '@/common/planConditions';
import {
  getAction,
  getBasicAction,
  inferMovement,
  isBasicMovement,
} from './actionLibrary';
import {
  MAX_FOCAL_LENGTH,
  MIN_FOCAL_LENGTH,
  normalizeProjectDoc,
  SHOT_SIZES,
} from './schema';
import type {
  Angle,
  FocalLength,
  GenerateInput,
  ProjectDoc,
  Role,
  Scene,
  Shot,
  ShotSize,
} from './types';

function splitList(value: string | undefined, limit: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  String(value || '')
    .split(/[,，、/|;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      if (seen.has(item)) return;
      seen.add(item);
      if (result.length < limit) result.push(item);
    });
  return result;
}

function storyBeatSegments(value: string | undefined, limit: number): string[] {
  const text = String(value || '').trim();
  if (!text) return [];
  const sentences = splitList(text.replace(/[。！？!?；;\n]+/g, '、'), limit);
  if (sentences.length >= 2) return sentences;
  const clauses = splitList(text.replace(/[，,]+/g, '、'), limit);
  return clauses.length >= 2 ? clauses : sentences;
}

function defaultLocations(topic: string): string[] {
  const lower = topic.toLowerCase();
  if (lower.includes('jk') || topic.includes('校园') || topic.includes('毕业')) {
    return ['教学楼长廊', '林荫操场', '放学后的旧街口'];
  }
  if (topic.includes('海') || topic.includes('夏') || topic.includes('岛')) {
    return ['海边堤岸', '临海公路', '晚风礁石'];
  }
  if (topic.includes('城市') || topic.includes('街') || topic.includes('咖啡')) {
    return ['老街路口', '咖啡馆窗边', '日落天台'];
  }
  if (topic.includes('古') || topic.includes('汉服') || topic.includes('国风')) {
    return ['青石小巷', '临水回廊', '暮色庭院'];
  }
  return ['出发前的房间', '熟悉的城市街角', '日落时的开阔地'];
}

function localId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

interface Pattern {
  shotSize: ShotSize;
  angle: Angle;
  focalLength: FocalLength;
  pose: string;
  count: number;
  note: string;
}

const PATTERNS: Pattern[][] = [
  [
    { shotSize: '全景', angle: '平视', focalLength: 35, pose: 'stand_side_light', count: 3, note: '人物放在三分线一侧，保留建筑或道路的引导线，先交代环境再交代角色。' },
    { shotSize: '中景', angle: '过肩', focalLength: 50, pose: 'look_back_shoulder', count: 2, note: '利用肩线做前景，让视线方向留白，等表情自然松弛时按下快门。' },
    { shotSize: '近景', angle: '平视', focalLength: 85, pose: 'hand_touch_hair', count: 2, note: '靠近到能看见眼神变化，手部动作要轻，背景保持干净低干扰。' },
  ],
  [
    { shotSize: '远景', angle: '平视', focalLength: 24, pose: 'walk_crosswalk', count: 4, note: '把人物放进完整空间，等脚步交错时连拍，保留运动方向前方空间。' },
    { shotSize: '全景', angle: '仰拍', focalLength: 35, pose: 'run_side_tracking', count: 3, note: '略低机位拉长身形，快门至少 1/250s，让衣摆与发丝提供动态方向。' },
    { shotSize: '中景', angle: '平视', focalLength: 50, pose: 'prop_book_face', count: 3, note: '让道具参与情绪而不是遮住整张脸，眼睛与道具形成对角线。' },
  ],
  [
    { shotSize: '全景', angle: '平视', focalLength: 35, pose: 'sit_steps', count: 3, note: '坐姿形成稳定三角形，画面留出上方呼吸空间，让节奏慢下来。' },
    { shotSize: '中景', angle: '平视', focalLength: 50, pose: 'stand_wind_hair', count: 2, note: '顺着晚风等待发丝和衣角自然抬起，手只轻触发梢。' },
    { shotSize: '特写', angle: '主观', focalLength: 135, pose: 'fingers_light', count: 2, note: '用指尖触碰光斑收尾，留一张没有正脸的情绪空镜。' },
  ],
];

export function createLocalTemplate(input: GenerateInput): ProjectDoc {
  const topic = input.topic.trim() || '故事感写真';
  const peopleCount = Math.max(1, Math.min(6, Number(input.peopleCount || 1)));
  const season = input.season?.trim() || getCurrentSeason();
  const weather = input.weather?.trim() || '晴朗';
  const timePeriod = input.timePeriod?.trim() || '午后';
  const timeSlots = sceneTimeSlots(timePeriod);
  const characters = resizeCharacters(input.characters, peopleCount, '女');
  const mood = splitList(input.mood, 6);
  while (mood.length < 3) {
    mood.push(['克制', '期待', '余韵'][mood.length]);
  }
  const preferred = splitList(input.scenePreference, 3);
  const locations = [...preferred];
  defaultLocations(topic).forEach((location) => {
    if (locations.length < 3) locations.push(location);
  });
  const labels = ['故事主角', '同行者', '偶然遇见的人', '旧友', '引路的人', '远处的身影'];
  const preferredWardrobe = splitList(input.wardrobe, 12);
  const preferredProps = splitList(input.props, 12);
  const preferredActions = expandPhotoPostureActions(input.actions).slice(0, 8);
  const preferredAngles = Array.from(
    new Set(
      (input.angles || [])
        .map((value) => String(value || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 8);
  const preferredFocals = Array.from(
    new Set(
      (input.focalLengths || [])
        .map((value) => Number(value))
        .filter(
          (value) =>
            Number.isInteger(value) &&
            value >= MIN_FOCAL_LENGTH &&
            value <= MAX_FOCAL_LENGTH
        )
    )
  ).slice(0, 8);
  const wardrobeHints = preferredWardrobe.length
    ? preferredWardrobe
    : ['低饱和主色服装', '有材质细节的叠穿', '与场景呼应的简单配饰'];
  const propHints = preferredProps.length
    ? preferredProps
    : ['随身帆布包', '一本书或纪念小物', '可选透明雨伞'];
  const hintsForRole = (values: string[], roleIndex: number): string[] => {
    if (peopleCount <= 1 || values.length < peopleCount) return [...values];
    const selected = values.filter((_, index) => index % peopleCount === roleIndex);
    return selected.length ? selected : [...values];
  };
  const roles: Role[] = Array.from({ length: peopleCount }, (_, index) => ({
    id: `role_${index + 1}`,
    name:
      characters[index]?.name ||
      (peopleCount > 1 && index > 0
        ? `同行者 ${String(index).padStart(2, '0')}`
        : `主角 ${String(index + 1).padStart(2, '0')}`),
    gender: characters[index]?.gender || '女',
    identity: `围绕「${topic}」展开的${labels[index]}，外在安静，内心有未说出口的期待。`,
    arc: '从独自观察、试探靠近，到在光线变化里放下防备，留下被记住的瞬间。',
    wardrobe: hintsForRole(wardrobeHints, index),
    props: hintsForRole(propHints, index),
    emotionBeats: ['安静观察，保持一点距离', '被环境触动，开始试探', '短暂放松，出现自然笑意', '在暮色里回望，留下余韵'],
  }));
  const sceneSpecs = [
    { name: '初见 · 进入故事', time: '午后 15:30–16:10', weather: '晴间薄云，空气通透', light: '侧前方自然光，用建筑阴影压出层次', beat: '人物进入环境，先用身影建立距离感，情绪克制并带着一点好奇。' },
    { name: '靠近 · 情绪发生', time: '傍晚 16:20–17:10', weather: '微风，路面留有柔和反光', light: '低角度侧逆光，轮廓光勾出发丝与衣角', beat: '通过移动与互动缩短镜头距离，情绪从观察转向投入，动作变得松弛。' },
    { name: '余韵 · 把光留下', time: '日落前 17:20–18:00', weather: '晚霞渐起，色温转暖', light: '暖色逆光与天空渐变，用反光面补亮面部', beat: '节奏放慢，用回望、停留与背影收束故事，让观众记住情绪。' },
  ];
  const narrativeBeats = storyBeatSegments(input.story, 3);
  const scenes: Scene[] = sceneSpecs.map((spec, index) => ({
    id: `scene_${index + 1}`,
    name: spec.name,
    location: locations[index] || defaultLocations(topic)[index],
    time: timeSlots[index] || spec.time,
    weather,
    light: spec.light,
    storyBeat: narrativeBeats[index] || spec.beat,
    shotIds: [],
  }));
  let sequence = 1;
  const shots: Shot[] = [];
  scenes.forEach((scene, sceneIndex) => {
    PATTERNS[sceneIndex].forEach((pattern, patternIndex) => {
      const role = roles[sceneIndex % roles.length];
      const action = getAction(pattern.pose);
      let shotSize = pattern.shotSize;
      let angle = pattern.angle;
      let focalLength = preferredFocals.length
        ? preferredFocals[(sequence - 1) % preferredFocals.length]
        : pattern.focalLength;
      let pose = action?.id || pattern.pose;
      let movement = inferMovement(pose);
      let actionText = `${action?.name || '自然动作'}：${action?.keyPoints || ''}`;

      const preferredAction = preferredActions[sequence - 1];
      if (preferredAction) {
        if (isBasicMovement(preferredAction)) {
          const basic = getBasicAction(preferredAction);
          if (basic) {
            pose = basic.id;
            movement = preferredAction;
            actionText = `${basic.name}：${basic.keyPoints}`;
          }
        } else {
          const libraryAction = getAction(preferredAction);
          if (libraryAction) {
            pose = libraryAction.id;
            movement = inferMovement(libraryAction.id);
            actionText = `${libraryAction.name}：${libraryAction.keyPoints}`;
          } else {
            pose = 'custom_action';
            movement = preferredAction;
            actionText = preferredAction;
          }
        }
      }

      const preferredAngle = preferredAngles[sequence - 1];
      if (preferredAngle) {
        angle = preferredAngle;
        if ((SHOT_SIZES as readonly string[]).includes(preferredAngle)) {
          shotSize = preferredAngle as ShotSize;
          if (!preferredFocals.length) {
            focalLength = focalLengthForShotSize(shotSize);
          }
        }
      }

      shots.push({
        id: `sh_${String(sequence).padStart(2, '0')}`,
        sceneId: scene.id,
        roleId: role.id,
        emotion: role.emotionBeats[patternIndex % role.emotionBeats.length],
        shotSize,
        angle,
        focalLength,
        pose,
        movement,
        action: actionText,
        count: pattern.count,
        note: pattern.note,
        doneCount: 0,
        checked: false,
      });
      sequence += 1;
    });
  });
  return normalizeProjectDoc({
    id: localId('pp_local'),
    title: `${topic} · 故事感拍摄策划`,
    theme: input.theme?.trim() || '电影感纪实',
    season,
    weather,
    timePeriod,
    storyPremise:
      String(input.story || '').trim() ||
      `在「${topic}」的${season}${timePeriod}，${weather}的环境里，人物从初见环境的疏离，走到光线变化时的自然靠近，最后把一个未说完的瞬间留在画面里。`,
    mood: mood.slice(0, 6),
    colorPalette: ['#E4D9C4', '#8E9B8C', '#C97854', '#22272B', '#F4F0E8'],
    duration: input.duration?.trim() || '2 小时',
    lightPlan: `以${input.theme?.trim() || '电影感纪实'}为视觉主线，结合${season}、${weather}与${timePeriod}的自然光条件：前半段保留环境层次，中段用侧逆光制造人物轮廓，结尾顺着现场光线收束情绪。`,
    roles,
    scenes,
    shots,
    assets: {},
    share: { readToken: '', collabToken: '' },
  });
}

function focalLengthForShotSize(size: ShotSize): FocalLength {
  switch (size) {
    case '远景':
      return 24;
    case '全景':
      return 35;
    case '中景':
      return 50;
    case '近景':
      return 85;
    case '特写':
      return 135;
    default:
      return 50;
  }
}
