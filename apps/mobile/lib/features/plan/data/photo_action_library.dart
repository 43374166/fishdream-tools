class PhotoActionDef {
  const PhotoActionDef({
    required this.id,
    required this.name,
    required this.category,
    required this.movement,
    required this.keyPoints,
  });

  final String id;
  final String name;
  final String category;
  final String movement;
  final String keyPoints;
}

PhotoActionDef _action(
  String id,
  String name,
  String category,
  String keyPoints,
) {
  return PhotoActionDef(
    id: id,
    name: name,
    category: category,
    movement: movementForCategory(category),
    keyPoints: keyPoints,
  );
}

String movementForCategory(String category) {
  return switch (category) {
    '坐姿' => '坐',
    '蹲姿' => '蹲',
    '趴姿' => '趴',
    '跑' => '跑',
    '跳' || '跳跃' => '跳',
    '躺' => '躺',
    '行走' => '走',
    '自定义' => '自定义',
    _ => '站',
  };
}

String inferMovement(String pose) {
  final action = getPhotoAction(pose);
  if (action != null) return action.movement;
  final lower = pose.toLowerCase();
  if (lower.contains('walk')) return '走';
  if (lower.contains('run')) return '跑';
  if (lower.contains('jump') ||
      lower.contains('leap') ||
      lower.contains('hop')) {
    return '跳';
  }
  if (lower.contains('prone')) return '趴';
  if (lower.contains('lie')) return '躺';
  if (lower.contains('sit')) return '坐';
  if (lower.contains('squat') || lower.contains('crouch')) return '蹲';
  return '站';
}

/// Mirrors apps/api/internal/plan/actions.go. Using stable backend IDs keeps
/// offline-created shots valid when they later sync to the server.
final List<PhotoActionDef> photoActionLibrary = [
  _action('basic_stand', '站', '站姿', '自然站立，重心稳定，肩膀放松，双手自然垂落或轻放在身侧。'),
  _action('stand_side_light', '侧身迎光站立', '站姿', '重心落在后脚，肩膀放松，下巴微收，让轮廓光勾出侧脸。'),
  _action('stand_against_wall', '靠墙松弛站立', '站姿', '背部轻靠墙面，一腿微屈，双手自然垂落，视线看向画外。'),
  _action(
    'stand_wind_hair',
    '抬手压住被风吹乱的头发',
    '站姿',
    '一只手轻触发梢，手肘不要正对镜头，保留被风带起的发丝线条。',
  ),
  _action('stand_hands_pockets', '双手插袋站立', '站姿', '双肩略错开，重心不平均，衣服下摆保持自然，不耸肩。'),
  _action('basic_sit', '坐', '坐姿', '自然坐下，背部保持舒展，双腿错开或自然并拢，双手放松摆放。'),
  _action('sit_window', '窗边侧坐', '坐姿', '侧对窗光坐稳，膝盖与身体错开，手放在膝上形成安静三角形。'),
  _action('sit_steps', '台阶前倾坐姿', '坐姿', '坐在台阶边缘，身体略前倾，前臂搭在膝上，画面留出向上延伸的线条。'),
  _action('sit_floor_knees', '抱膝坐地', '坐姿', '双膝并拢收近胸前，手臂环抱，视线放低，突出独处情绪。'),
  _action('sit_chair_turn', '椅上回身侧坐', '坐姿', '身体朝一侧，肩颈回转向镜头，椅背可作为前景层次。'),
  _action('basic_squat', '蹲', '蹲姿', '自然蹲下，双脚稳落，膝盖与肩保持舒展，避免身体缩成一团。'),
  _action('squat_look_up', '蹲下抬头', '蹲姿', '单膝略高，下巴抬起，镜头略俯拍，眼神形成明确视线方向。'),
  _action('squat_side_profile', '侧向蹲姿', '蹲姿', '双脚稳落，背线拉长，手臂放松搭在膝头，避免缩成一团。'),
  _action('crouch_hands_cheek', '蹲地托腮', '蹲姿', '手掌只轻触脸颊，不要挤压面部，另一只手自然垂下。'),
  _action('basic_prone', '趴', '趴姿', '身体自然趴伏，双肘或双手作为支撑，肩颈放松，视线保持明确方向。'),
  _action('prone_read', '趴着看书', '趴姿', '前臂支撑上半身，书本平放或轻抬，脚尖自然翘起，视线落在书页上。'),
  _action('prone_chin_hands', '趴地托腮', '趴姿', '双肘支撑地面，双手轻托脸颊，不要挤压面部，眼神看向镜头或画外。'),
  _action('basic_run', '跑', '跑', '身体略前倾，步幅自然打开，手臂配合摆动，保留运动方向前方空间。'),
  _action('run_toward_camera', '朝镜头跑来', '跑', '步幅打开，手臂自然摆动，提前预判落点并保留前方空间。'),
  _action(
    'run_side_tracking',
    '侧向奔跑跟拍',
    '跑',
    '与人物保持相对速度，快门至少 1/250s，让四肢形成舒展斜线。',
  ),
  _action('run_corridor', '走廊奔跑抓拍', '跑', '利用走廊透视线，人物放在消失点一侧，保留运动方向的前方空间。'),
  _action('basic_jump', '跳', '跳', '自然起跳，双脚离地，手臂和身体保持舒展，使用连拍抓住最高点前。'),
  _action('jump_small_hop', '轻跳离地', '跳', '小幅起跳即可，脚尖离地并保持表情放松，使用连拍抓住最高点前。'),
  _action('jump_arms_open', '张臂小跳', '跳', '双臂打开但不过肩，身体形成轻快的对角关系，衣摆自然展开。'),
  _action('basic_lie', '躺', '躺', '自然躺下，四肢不要完全对称，肩颈放松，让身体形成舒展的线条。'),
  _action('lie_grass_overhead', '草地仰躺俯拍', '躺', '人物平躺，四肢不要完全对称，发丝与草叶形成自然纹理。'),
  _action('lie_steps_side', '躺靠台阶侧拍', '躺', '肩背贴住支撑面，双腿沿画面斜线延伸，镜头与人物腰部同高。'),
  _action('lie_floor_light', '地面光斑躺姿', '躺', '让脸部落在柔和光斑中，避开硬阴影切过眼睛。'),
  _action('look_back_shoulder', '越肩回头', '回头', '肩膀先转、头再回，眼神落在镜头略上方，避免正脸僵硬。'),
  _action('turn_head_walk', '行走中回头', '回头', '身体仍保留前进方向，只让头部回转，头发形成轻微动态。'),
  _action('glance_back_door', '门边回望', '回头', '门框或墙沿作为纵向引导线，人物回望方向留出呼吸空间。'),
  _action('back_walk_away', '背向镜头走去', '背影', '让步伐自然发生，人物占画面三分之一，保留环境叙事。'),
  _action('back_seabreeze', '迎风背影', '背影', '肩膀放松，发丝和衣角顺风展开，水平线保持端正。'),
  _action('back_umbrella', '撑伞远去', '背影', '伞面形成稳定几何形状，人物放在画面下方，保留天气气氛。'),
  _action('back_silhouette', '逆光剪影背影', '背影', '对高光测光保住轮廓，人物与背景分离，姿态保持清晰。'),
  _action('hand_touch_hair', '手指穿过发梢', '手部', '手指自然分开，只轻触发丝，指甲和手背朝向简洁。'),
  _action('hands_hold_cup', '双手捧杯', '手部', '手腕放松，杯子略低于下巴，用杯沿形成小面积反光。'),
  _action('fingers_light', '指尖触碰光斑', '手部', '指尖轻触墙面或空气，背景留出干净虚化与光线形状。'),
  _action('hand_hold_collar', '轻拉衣领', '手部', '只用两指轻拉领口，让服装细节成为画面主体。'),
  _action('prop_book_face', '用书本半遮面', '道具互动', '书本只遮住下半张脸，露出一只眼睛，书脊线条与视线形成方向。'),
  _action('prop_bike_pushing', '推车并行', '道具互动', '手轻扶车把，人物与单车错开半个身位，避免车轮遮挡腿部。'),
  _action('prop_umbrella_spin', '转动雨伞', '道具互动', '伞面略倾斜，快门凝固水珠或伞骨，人物眼神保持松弛。'),
  _action(
    'prop_phone_shadow',
    '举手机记录光影',
    '道具互动',
    '手机屏幕朝向自己，镜头从侧后方记录，让屏幕反光成为亮点。',
  ),
  _action(
    'prop_flower_near_face',
    '花束靠近脸侧',
    '道具互动',
    '花束置于脸侧稍后方，不要挡住眼睛，颜色与服装保持呼应。',
  ),
  _action('basic_walk', '走', '行走', '自然行走，步幅放松，手臂轻摆，视线保持前进方向或自然看向画外。'),
  _action('walk_crosswalk', '斑马线横穿', '行走', '等脚步交错时按下快门，用斑马线形成节奏与纵深感。'),
  _action('walk_stairs', '台阶上行', '行走', '从侧前方略低机位拍摄，前脚掌先落阶，手自然摆动。'),
  _action('walk_holding_bag', '拎包慢走', '行走', '包不要贴在身体正中，手臂自然形成三角，步幅保持轻松。'),
  _action('slow_walk_track', '迎面慢走', '行走', '摄影师同步后退保持距离，人物视线可以短暂离开镜头。'),
  _action('leap_sunset', '逆光跃起', '跳跃', '在日落逆光中舒展跃起，降低机位，让人物完全离开地面线。'),
  _action('split_jump_playful', '腾空分腿跳', '跳跃', '起跳前留出助跑节奏，捕捉四肢打开的瞬间，注意落地安全。'),
  _action('jump_turn_hem', '跃起转身带动衣摆', '跳跃', '转身与起跳同时发生，让衣摆和发丝形成弧线，连拍提高成功率。'),
  _action('custom_action', '自定义动作', '自定义', '按照你填写的动作描述执行，保持姿态自然并与当前情绪一致。'),
];

final Map<String, PhotoActionDef> _actionById = {
  for (final action in photoActionLibrary) action.id: action,
};

final Map<String, PhotoActionDef> _actionByName = {
  for (final action in photoActionLibrary) action.name: action,
};

PhotoActionDef? getPhotoAction(String value) {
  final key = value.trim();
  return _actionById[key] ?? _actionByName[key];
}

String photoActionName(String idOrName) =>
    getPhotoAction(idOrName)?.name ?? (idOrName.isEmpty ? '未选择动作' : idOrName);

PhotoActionDef basicActionForMovement(String movement) {
  final id = switch (movement) {
    '蹲' => 'basic_squat',
    '坐' => 'basic_sit',
    '躺' => 'basic_lie',
    '趴' => 'basic_prone',
    '走' => 'basic_walk',
    '跑' => 'basic_run',
    '跳' => 'basic_jump',
    _ => 'basic_stand',
  };
  return _actionById[id]!;
}

PhotoActionDef resolveActionPreference(String raw) {
  final value = raw.trim();
  if (const ['站', '蹲', '坐', '躺', '趴', '走', '跑', '跳'].contains(value)) {
    return basicActionForMovement(value);
  }
  return getPhotoAction(value) ??
      PhotoActionDef(
        id: 'custom_action',
        name: '自定义动作',
        category: '自定义',
        movement: value,
        keyPoints: value,
      );
}
