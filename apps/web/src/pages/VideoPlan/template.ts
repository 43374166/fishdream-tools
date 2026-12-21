import {
  getCurrentSeason,
  resizeCharacters,
  sceneTimeSlots,
} from '@/common/planConditions';
import { normalizeVideoDoc } from './schema';
import type {
  Blocking,
  DialogueLine,
  Expression,
  GenerateInput,
  ProjectDoc,
  Role,
  Scene,
  Shot,
  ShotSize,
  CameraAngle,
  CameraMovement,
  FocalLength,
  AspectRatio,
  Direction,
} from './types';

function split(value: string | undefined, limit: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  String(value || '')
    .split(/[,，、/|;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      if (!seen.has(item) && result.length < limit) {
        seen.add(item);
        result.push(item);
      }
    });
  return result;
}

function allocate(total: number, weights: number[]): number[] {
  const count = Math.min(weights.length, Math.max(1, total));
  const remainingWeights = weights.slice(0, count).map((w) => Math.max(w, 1));
  const result: number[] = [];
  let remaining = total;
  let sum = remainingWeights.reduce((a, b) => a + b, 0);
  remainingWeights.forEach((weight, index) => {
    if (index === count - 1) {
      result.push(remaining);
      return;
    }
    const left = count - index - 1;
    const value = Math.max(1, Math.min(remaining - left, 60, Math.round((remaining * weight) / sum)));
    result.push(value);
    remaining -= value;
    sum -= weight;
  });
  return result;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

interface Pattern {
  size: ShotSize;
  angle: CameraAngle;
  movement: CameraMovement;
  focal: FocalLength;
  expression: Expression;
  cameraX: number;
  cameraY: number;
  facing: Direction;
  fov: number;
  action: string;
  note: string;
}

const PATTERNS: Pattern[] = [
  { size: '全景', angle: '平视', movement: '移镜', focal: 35, expression: '期待', cameraX: 50, cameraY: 92, facing: '上', fov: 72, action: '角色从画面一侧进入，停在画面中心附近，观察空间。', note: '先交代环境与人物关系，保留行走方向留白。' },
  { size: '中景', angle: '过肩', movement: '推镜', focal: 50, expression: '克制', cameraX: 26, cameraY: 78, facing: '右上', fov: 56, action: '角色向对方靠近半步，视线停在对方身上。', note: '用肩线做前景，强化人物之间的距离。' },
  { size: '近景', angle: '平视', movement: '固定', focal: 85, expression: '温柔', cameraX: 50, cameraY: 78, facing: '上', fov: 40, action: '角色抬头看向镜头附近，轻轻呼吸后开口。', note: '眼睛落在画面中心，背景保持干净。' },
  { size: '大特写', angle: '侧面', movement: '固定', focal: 135, expression: '坚定', cameraX: 48, cameraY: 74, facing: '上', fov: 34, action: '指尖落到关键道具上，动作停顿半拍。', note: '焦点落在手部与道具。' },
];

function makeBlocking(pattern: Pattern, roles: Role[], includeAll: boolean): { roleIds: string[]; blocking: Blocking } {
  const roleIds = includeAll ? roles.map((role) => role.id) : [roles[0].id];
  return {
    roleIds,
    blocking: {
      cameraX: pattern.cameraX,
      cameraY: pattern.cameraY,
      cameraFacing: pattern.facing,
      fov: pattern.fov,
      subjects: roleIds.map((roleId, index) => ({
        roleId,
        x: index === 0 ? 44 : 64,
        y: index % 2 === 0 ? 46 : 54,
        facing: index === 0 ? '下' : '左下',
        movement: '向画面中心靠近半步',
      })),
    },
  };
}

export function createVideoTemplate(input: GenerateInput): ProjectDoc {
  const topic = input.topic.trim() || '视频故事';
  const videoType = input.videoType || '剧情短片';
  const duration = Math.max(15, Math.min(300, Number(input.durationSec || 60)));
  const aspectRatio = (input.aspectRatio || '9:16') as AspectRatio;
  const people = Math.max(1, Math.min(6, Number(input.peopleCount || 1)));
  const season = input.season?.trim() || getCurrentSeason();
  const weather = input.weather?.trim() || '晴朗';
  const timePeriod = input.timePeriod?.trim() || '午后';
  const timeSlots = sceneTimeSlots(timePeriod);
  const characters = resizeCharacters(input.characters, people);
  const locations = split(input.scenePreference, 3);
  while (locations.length < 3) locations.push(['出发前的房间', '熟悉的街口', '日落天台'][locations.length]);
  const wardrobeHints = split(input.wardrobe, 10);
  const propHints = split(input.props, 10);
  const wardrobe = wardrobeHints.length ? wardrobeHints : ['与身份匹配的主色服装', '有层次的叠穿', '简洁配饰'];
  const props = propHints.length ? propHints : ['随身包', '与故事有关的纪念物', '手机或书本'];
  const roles: Role[] = Array.from({ length: people }, (_, index) => ({
    id: `role_${index + 1}`,
    name:
      characters[index]?.name ||
      (index === 0
        ? '主角 01'
        : `同行者 ${String(index).padStart(2, '0')}`),
    gender: characters[index]?.gender || '未指定',
    identity: `围绕「${topic}」展开的核心人物，外在克制，内心有明确愿望。`,
    appearance: '轮廓清晰，面部有记忆点，服装与场景分离。',
    wardrobe: people === 1 ? [...wardrobe] : wardrobe.filter((_, i) => i % people === index).concat(wardrobe.length < people ? wardrobe : []),
    props: people === 1 ? [...props] : props.filter((_, i) => i % people === index).concat(props.length < people ? props : []),
    voiceTone: '语速自然，停顿有情绪，不刻意煽情。',
    arc: '从犹豫、试探到主动行动，在结尾完成一次清晰的情绪选择。',
    emotionBeats: ['平静观察', '试探靠近', '情绪波动', '坚定行动', '松弛余韵'],
  }));
  const sceneDurations = allocate(duration, [0.38, 0.36, 0.26]);
  const sceneSpecs = [
    { name: '01 开场 · 建立', beat: '人物进入环境并抛出问题，建立观众好奇。', action: '进入场景、停顿、观察，做一个微小选择。', atmosphere: '环境声先入，节奏稍慢，保留悬念。' },
    { name: '02 推进 · 变化', beat: '人物开始行动，信息与关系发生变化。', action: '通过移动、对话或道具互动推进事件。', atmosphere: '节奏加快，台词与环境声交替。' },
    { name: '03 收束 · 余韵', beat: '完成情绪落点，用动作或台词留下回味。', action: '主角做出回应或离开，用清晰动作结束故事。', atmosphere: '音乐或环境声收束，结尾留白。' },
  ];
  const scenes: Scene[] = sceneSpecs.map((spec, index) => ({
    id: `scene_${index + 1}`,
    name: spec.name,
    location: locations[index],
    time: timeSlots[index] || '午后 16:00',
    weather,
    intExt: '外景',
    atmosphere: spec.atmosphere,
    storyBeat: spec.beat,
    actionSummary: spec.action,
    durationSec: sceneDurations[index],
    shotIds: [],
  }));
  let seq = 1;
  const shots: Shot[] = [];
  scenes.forEach((scene, sceneIndex) => {
    const durations = allocate(scene.durationSec, [0.42, 0.34, 0.24]);
    for (let patternIndex = 0; patternIndex < 3; patternIndex++) {
      const pattern = PATTERNS[(sceneIndex + patternIndex) % PATTERNS.length];
      const primary = roles[sceneIndex % roles.length];
      const { roleIds, blocking } = makeBlocking(pattern, [primary, ...roles.filter((r) => r.id !== primary.id)], patternIndex === 0);
      const dialogue: DialogueLine[] = videoType === 'MV' || (videoType !== '口播讲解' && (seq - 1) % 3 !== 1)
        ? []
        : [{
            id: `dlg_${seq}`,
            roleId: primary.id,
            text: ['你真的决定了吗？', '至少这一刻，我想先把它记住。', '那就别回头，我们继续往前。'][(seq - 1) % 3],
            emotion: '期待',
            delivery: input.dialogueStyle || '自然口语，放慢半拍',
          }];
      shots.push({
        id: `vsh_${String(seq).padStart(3, '0')}`,
        sceneId: scene.id,
        title: `${scene.name} · ${pattern.size}`,
        roleIds,
        primaryRoleId: primary.id,
        durationSec: durations[patternIndex],
        shotSize: pattern.size,
        cameraAngle: pattern.angle,
        cameraMovement: pattern.movement,
        focalLength: pattern.focal,
        cameraPosition: `${scene.location}机位，距离人物约 ${2 + patternIndex} 米，${pattern.facing}朝向`,
        blocking,
        action: pattern.action,
        expression: pattern.expression,
        expressionCue: `${pattern.expression}，眼神从犹豫转为明确。`,
        dialogue,
        sound: `环境声：${scene.atmosphere}；对白靠前，转折点轻微提示音。`,
        lighting: `${scene.atmosphere}保持人物与背景分离。`,
        note: pattern.note,
        plannedTakes: 2,
        completedTakes: 0,
        checked: false,
      });
      seq++;
    }
  });
  return normalizeVideoDoc({
    id: uid('vp_local'),
    title: `${topic} · 视频拍摄策划`,
    videoType,
    theme: input.theme || '电影感纪实',
    season,
    weather,
    timePeriod,
    storyPremise: `围绕「${topic}」，人物在${season}${timePeriod}、${weather}的连续场景中完成从犹豫到行动的转变。`,
    mood: split(input.mood, 6).length ? split(input.mood, 6) : ['克制', '期待', '松弛', '余韵'],
    colorPalette: ['#D9CBB4', '#728184', '#D26945', '#1B2228', '#F4EFE6'],
    totalDurationSec: duration,
    aspectRatio,
    lightingPlan: `以${input.theme || '电影感纪实'}为统一视觉语言，结合${season}、${weather}与${timePeriod}的光线条件，从环境光过渡到人物侧逆光与情绪特写。`,
    soundPlan: '对白清晰靠前，环境声铺底，转折点用轻微音效强调，结尾留半秒余韵。',
    editingPlan:
      '开场用环境与人物动作快速建立处境，前 3 秒抛出情绪钩子；第一场到第二场用动作或声音提前进入形成顺切转场；中段随冲突升级缩短镜头时长，对话段保留自然停顿；结尾在核心动作完成后留 1-2 秒环境声与空镜余韵，再切黑收束。',
    roles,
    scenes,
    shots,
    assets: {},
    share: { readToken: '', collabToken: '' },
  });
}
