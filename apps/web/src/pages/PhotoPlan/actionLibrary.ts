import type { Shot } from './types';

export type ActionCategory =
  | '站姿'
  | '坐姿'
  | '蹲姿'
  | '趴姿'
  | '跑'
  | '跳'
  | '躺'
  | '回头'
  | '背影'
  | '手部'
  | '道具互动'
  | '行走'
  | '跳跃'
  | '自定义';

export interface ActionDef {
  id: string;
  name: string;
  category: ActionCategory;
  shotSizes: Array<'远景' | '全景' | '中景' | '近景' | '特写'>;
  keyPoints: string;
  silhouette: string;
}

export const ACTION_CATEGORIES: ActionCategory[] = [
  '站姿',
  '坐姿',
  '蹲姿',
  '趴姿',
  '跑',
  '跳',
  '躺',
  '回头',
  '背影',
  '手部',
  '道具互动',
  '行走',
  '跳跃',
  '自定义',
];

export const ACTION_LIBRARY: ActionDef[] = [
  { id: 'basic_stand', name: '站', category: '站姿', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '自然站立，重心稳定，肩膀放松，双手自然垂落或轻放在身侧。', silhouette: 'basic-stand' },
  { id: 'stand_side_light', name: '侧身迎光站立', category: '站姿', shotSizes: ['全景', '中景'], keyPoints: '重心落在后脚，肩膀放松，下巴微收，让轮廓光勾出侧脸。', silhouette: 'side-stand' },
  { id: 'stand_against_wall', name: '靠墙松弛站立', category: '站姿', shotSizes: ['全景', '中景'], keyPoints: '背部轻靠墙面，一腿微屈，双手自然垂落，视线看向画外。', silhouette: 'wall-stand' },
  { id: 'stand_wind_hair', name: '抬手压住被风吹乱的头发', category: '站姿', shotSizes: ['近景', '中景'], keyPoints: '一只手轻触发梢，手肘不要正对镜头，保留被风带起的发丝线条。', silhouette: 'wind-hair' },
  { id: 'stand_hands_pockets', name: '双手插袋站立', category: '站姿', shotSizes: ['全景', '中景'], keyPoints: '双肩略错开，重心不平均，衣服下摆保持自然，不耸肩。', silhouette: 'pockets' },

  { id: 'basic_sit', name: '坐', category: '坐姿', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '自然坐下，背部保持舒展，双腿错开或自然并拢，双手放松摆放。', silhouette: 'basic-sit' },
  { id: 'sit_window', name: '窗边侧坐', category: '坐姿', shotSizes: ['全景', '中景'], keyPoints: '侧对窗光坐稳，膝盖与身体错开，手放在膝上形成安静三角形。', silhouette: 'window-sit' },
  { id: 'sit_steps', name: '台阶前倾坐姿', category: '坐姿', shotSizes: ['全景', '中景'], keyPoints: '坐在台阶边缘，身体略前倾，前臂搭在膝上，画面留出向上延伸的线条。', silhouette: 'steps-sit' },
  { id: 'sit_floor_knees', name: '抱膝坐地', category: '坐姿', shotSizes: ['全景', '中景'], keyPoints: '双膝并拢收近胸前，手臂环抱，视线放低，突出独处情绪。', silhouette: 'knees-sit' },
  { id: 'sit_chair_turn', name: '椅上回身侧坐', category: '坐姿', shotSizes: ['中景', '近景'], keyPoints: '身体朝一侧，肩颈回转向镜头，椅背可作为前景层次。', silhouette: 'chair-turn' },

  { id: 'basic_squat', name: '蹲', category: '蹲姿', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '自然蹲下，双脚稳落，膝盖与肩保持舒展，避免身体缩成一团。', silhouette: 'basic-squat' },
  { id: 'squat_look_up', name: '蹲下抬头', category: '蹲姿', shotSizes: ['近景', '特写'], keyPoints: '单膝略高，下巴抬起，镜头略俯拍，眼神形成明确视线方向。', silhouette: 'squat-up' },
  { id: 'squat_side_profile', name: '侧向蹲姿', category: '蹲姿', shotSizes: ['全景', '中景'], keyPoints: '双脚稳落，背线拉长，手臂放松搭在膝头，避免缩成一团。', silhouette: 'squat-side' },
  { id: 'crouch_hands_cheek', name: '蹲地托腮', category: '蹲姿', shotSizes: ['近景', '特写'], keyPoints: '手掌只轻触脸颊，不要挤压面部，另一只手自然垂下。', silhouette: 'crouch-cheek' },

  { id: 'basic_prone', name: '趴', category: '趴姿', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '身体自然趴伏，双肘或双手作为支撑，肩颈放松，视线保持明确方向。', silhouette: 'basic-prone' },
  { id: 'prone_read', name: '趴着看书', category: '趴姿', shotSizes: ['中景', '近景'], keyPoints: '前臂支撑上半身，书本平放或轻抬，脚尖自然翘起，视线落在书页上。', silhouette: 'prone-read' },
  { id: 'prone_chin_hands', name: '趴地托腮', category: '趴姿', shotSizes: ['近景', '特写'], keyPoints: '双肘支撑地面，双手轻托脸颊，不要挤压面部，眼神看向镜头或画外。', silhouette: 'prone-chin' },

  { id: 'basic_run', name: '跑', category: '跑', shotSizes: ['远景', '全景', '中景'], keyPoints: '身体略前倾，步幅自然打开，手臂配合摆动，保留运动方向前方空间。', silhouette: 'basic-run' },
  { id: 'run_toward_camera', name: '朝镜头跑来', category: '跑', shotSizes: ['全景', '中景'], keyPoints: '步幅打开，手臂自然摆动，提前预判落点并保留前方空间。', silhouette: 'run-front' },
  { id: 'run_side_tracking', name: '侧向奔跑跟拍', category: '跑', shotSizes: ['全景', '中景'], keyPoints: '与人物保持相对速度，快门至少 1/250s，让四肢形成舒展斜线。', silhouette: 'run-side' },
  { id: 'run_corridor', name: '走廊奔跑抓拍', category: '跑', shotSizes: ['远景', '全景'], keyPoints: '利用走廊透视线，人物放在消失点一侧，保留运动方向的前方空间。', silhouette: 'run-corridor' },

  { id: 'basic_jump', name: '跳', category: '跳', shotSizes: ['远景', '全景', '中景'], keyPoints: '自然起跳，双脚离地，手臂和身体保持舒展，使用连拍抓住最高点前。', silhouette: 'basic-jump' },
  { id: 'jump_small_hop', name: '轻跳离地', category: '跳', shotSizes: ['中景', '全景'], keyPoints: '小幅起跳即可，脚尖离地并保持表情放松，使用连拍抓住最高点前。', silhouette: 'small-hop' },
  { id: 'jump_arms_open', name: '张臂小跳', category: '跳', shotSizes: ['全景', '中景'], keyPoints: '双臂打开但不过肩，身体形成轻快的对角关系，衣摆自然展开。', silhouette: 'arms-hop' },

  { id: 'basic_lie', name: '躺', category: '躺', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '自然躺下，四肢不要完全对称，肩颈放松，让身体形成舒展的线条。', silhouette: 'basic-lie' },
  { id: 'lie_grass_overhead', name: '草地仰躺俯拍', category: '躺', shotSizes: ['全景', '中景'], keyPoints: '人物平躺，四肢不要完全对称，发丝与草叶形成自然纹理。', silhouette: 'lie-overhead' },
  { id: 'lie_steps_side', name: '躺靠台阶侧拍', category: '躺', shotSizes: ['全景', '中景'], keyPoints: '肩背贴住支撑面，双腿沿画面斜线延伸，镜头与人物腰部同高。', silhouette: 'lie-steps' },
  { id: 'lie_floor_light', name: '地面光斑躺姿', category: '躺', shotSizes: ['近景', '中景'], keyPoints: '让脸部落在柔和光斑中，避开硬阴影切过眼睛。', silhouette: 'lie-light' },

  { id: 'look_back_shoulder', name: '越肩回头', category: '回头', shotSizes: ['近景', '中景'], keyPoints: '肩膀先转、头再回，眼神落在镜头略上方，避免正脸僵硬。', silhouette: 'shoulder-back' },
  { id: 'turn_head_walk', name: '行走中回头', category: '回头', shotSizes: ['中景', '近景'], keyPoints: '身体仍保留前进方向，只让头部回转，头发形成轻微动态。', silhouette: 'walk-turn' },
  { id: 'glance_back_door', name: '门边回望', category: '回头', shotSizes: ['中景', '全景'], keyPoints: '门框或墙沿作为纵向引导线，人物回望方向留出呼吸空间。', silhouette: 'door-glance' },

  { id: 'back_walk_away', name: '背向镜头走去', category: '背影', shotSizes: ['远景', '全景'], keyPoints: '让步伐自然发生，人物占画面三分之一，保留环境叙事。', silhouette: 'back-walk' },
  { id: 'back_seabreeze', name: '迎风背影', category: '背影', shotSizes: ['全景', '中景'], keyPoints: '肩膀放松，发丝和衣角顺风展开，水平线保持端正。', silhouette: 'back-wind' },
  { id: 'back_umbrella', name: '撑伞远去', category: '背影', shotSizes: ['全景', '远景'], keyPoints: '伞面形成稳定几何形状，人物放在画面下方，保留天气气氛。', silhouette: 'back-umbrella' },
  { id: 'back_silhouette', name: '逆光剪影背影', category: '背影', shotSizes: ['全景', '中景'], keyPoints: '对高光测光保住轮廓，人物与背景分离，姿态保持清晰。', silhouette: 'back-silhouette' },

  { id: 'hand_touch_hair', name: '手指穿过发梢', category: '手部', shotSizes: ['近景', '特写'], keyPoints: '手指自然分开，只轻触发丝，指甲和手背朝向简洁。', silhouette: 'hand-hair' },
  { id: 'hands_hold_cup', name: '双手捧杯', category: '手部', shotSizes: ['近景', '特写'], keyPoints: '手腕放松，杯子略低于下巴，用杯沿形成小面积反光。', silhouette: 'hands-cup' },
  { id: 'fingers_light', name: '指尖触碰光斑', category: '手部', shotSizes: ['特写', '近景'], keyPoints: '指尖轻触墙面或空气，背景留出干净虚化与光线形状。', silhouette: 'fingers-light' },
  { id: 'hand_hold_collar', name: '轻拉衣领', category: '手部', shotSizes: ['特写', '近景'], keyPoints: '只用两指轻拉领口，让服装细节成为画面主体。', silhouette: 'hand-collar' },

  { id: 'prop_book_face', name: '用书本半遮面', category: '道具互动', shotSizes: ['近景', '特写'], keyPoints: '书本只遮住下半张脸，露出一只眼睛，书脊线条与视线形成方向。', silhouette: 'prop-book' },
  { id: 'prop_bike_pushing', name: '推车并行', category: '道具互动', shotSizes: ['全景', '中景'], keyPoints: '手轻扶车把，人物与单车错开半个身位，避免车轮遮挡腿部。', silhouette: 'prop-bike' },
  { id: 'prop_umbrella_spin', name: '转动雨伞', category: '道具互动', shotSizes: ['中景', '全景'], keyPoints: '伞面略倾斜，快门凝固水珠或伞骨，人物眼神保持松弛。', silhouette: 'prop-umbrella' },
  { id: 'prop_phone_shadow', name: '举手机记录光影', category: '道具互动', shotSizes: ['近景', '中景'], keyPoints: '手机屏幕朝向自己，镜头从侧后方记录，让屏幕反光成为亮点。', silhouette: 'prop-phone' },
  { id: 'prop_flower_near_face', name: '花束靠近脸侧', category: '道具互动', shotSizes: ['近景', '特写'], keyPoints: '花束置于脸侧稍后方，不要挡住眼睛，颜色与服装保持呼应。', silhouette: 'prop-flower' },

  { id: 'basic_walk', name: '走', category: '行走', shotSizes: ['远景', '全景', '中景', '近景'], keyPoints: '自然行走，步幅放松，手臂轻摆，视线保持前进方向或自然看向画外。', silhouette: 'basic-walk' },
  { id: 'walk_crosswalk', name: '斑马线横穿', category: '行走', shotSizes: ['全景', '远景'], keyPoints: '等脚步交错时按下快门，用斑马线形成节奏与纵深感。', silhouette: 'walk-cross' },
  { id: 'walk_stairs', name: '台阶上行', category: '行走', shotSizes: ['全景', '中景'], keyPoints: '从侧前方略低机位拍摄，前脚掌先落阶，手自然摆动。', silhouette: 'walk-stairs' },
  { id: 'walk_holding_bag', name: '拎包慢走', category: '行走', shotSizes: ['中景', '全景'], keyPoints: '包不要贴在身体正中，手臂自然形成三角，步幅保持轻松。', silhouette: 'walk-bag' },
  { id: 'slow_walk_track', name: '迎面慢走', category: '行走', shotSizes: ['中景', '近景'], keyPoints: '摄影师同步后退保持距离，人物视线可以短暂离开镜头。', silhouette: 'walk-front' },

  { id: 'leap_sunset', name: '逆光跃起', category: '跳跃', shotSizes: ['全景', '远景'], keyPoints: '在日落逆光中舒展跃起，降低机位，让人物完全离开地面线。', silhouette: 'leap-sunset' },
  { id: 'split_jump_playful', name: '腾空分腿跳', category: '跳跃', shotSizes: ['全景', '中景'], keyPoints: '起跳前留出助跑节奏，捕捉四肢打开的瞬间，注意落地安全。', silhouette: 'split-leap' },
  { id: 'jump_turn_hem', name: '跃起转身带动衣摆', category: '跳跃', shotSizes: ['中景', '全景'], keyPoints: '转身与起跳同时发生，让衣摆和发丝形成弧线，连拍提高成功率。', silhouette: 'turn-leap' },

  { id: 'custom_action', name: '自定义动作', category: '自定义', shotSizes: ['远景', '全景', '中景', '近景', '特写'], keyPoints: '按照你填写的动作描述执行，保持姿态自然并与当前情绪一致。', silhouette: 'custom' },
];

export const ACTION_BY_ID: Record<string, ActionDef> = Object.fromEntries(
  ACTION_LIBRARY.map((action) => [action.id, action])
);

const ACTION_BY_NAME: Record<string, ActionDef> = Object.fromEntries(
  ACTION_LIBRARY.map((action) => [action.name, action])
);

export function getAction(idOrName: string | undefined | null): ActionDef | undefined {
  const value = String(idOrName ?? '').trim();
  return ACTION_BY_ID[value] ?? ACTION_BY_NAME[value];
}

export function getActionName(idOrName: string | undefined | null): string {
  return getAction(idOrName)?.name ?? (idOrName || '未选择动作');
}

export function getCategoryActions(category: ActionCategory): ActionDef[] {
  return ACTION_LIBRARY.filter((action) => action.category === category);
}

export const BASIC_MOVEMENTS = ['站', '蹲', '坐', '躺', '趴', '走', '跑', '跳'] as const;
export type BasicMovement = (typeof BASIC_MOVEMENTS)[number];

const BASIC_ACTION_BY_MOVEMENT: Record<BasicMovement, string> = {
  站: 'basic_stand',
  蹲: 'basic_squat',
  坐: 'basic_sit',
  躺: 'basic_lie',
  趴: 'basic_prone',
  走: 'basic_walk',
  跑: 'basic_run',
  跳: 'basic_jump',
};

export function isBasicMovement(value: string | undefined | null): value is BasicMovement {
  return BASIC_MOVEMENTS.includes(String(value || '').trim() as BasicMovement);
}

export function getBasicAction(movement: BasicMovement): ActionDef | undefined {
  return getAction(BASIC_ACTION_BY_MOVEMENT[movement]);
}

export function inferMovement(pose: string | undefined | null): string {
  const raw = String(pose || '').trim();
  if (!raw) return '站';
  if (raw === 'custom_action') return '自定义';
  const action = getAction(raw);
  if (!action) {
    if (/walk|back_walk/i.test(raw)) return '走';
    if (/run/i.test(raw)) return '跑';
    if (/jump|leap|hop/i.test(raw)) return '跳';
    if (/prone/i.test(raw)) return '趴';
    if (/lie/i.test(raw)) return '躺';
    if (/sit/i.test(raw)) return '坐';
    if (/squat|crouch/i.test(raw)) return '蹲';
    return '站';
  }
  const id = action.id.toLowerCase();
  if (id === 'custom_action') return '自定义';
  if (id.includes('walk')) return '走';
  switch (action.category) {
    case '站姿':
    case '回头':
    case '手部':
    case '道具互动':
      return '站';
    case '蹲姿':
      return '蹲';
    case '坐姿':
      return '坐';
    case '趴姿':
      return '趴';
    case '躺':
      return '躺';
    case '行走':
      return '走';
    case '跑':
      return '跑';
    case '跳':
    case '跳跃':
      return '跳';
    case '背影':
      return '站';
    default:
      return '站';
  }
}

export function getShotActionLabel(
  shot: Pick<Shot, 'pose'> & { movement?: string }
): string {
  const movement = String(shot.movement || '').trim() || inferMovement(shot.pose);
  const poseName = getActionName(shot.pose);
  if (!poseName || poseName === '自定义动作') return movement || '自定义动作';
  if (!movement || movement === poseName || movement === '自定义') return poseName;
  if (poseName === movement) return movement;
  return `${movement} · ${poseName}`;
}
