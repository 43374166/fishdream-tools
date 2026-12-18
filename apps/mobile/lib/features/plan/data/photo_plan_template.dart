import 'dart:math';

import 'photo_action_library.dart';
import 'photo_plan_models.dart';
import '../utils/plan_conditions.dart';

String localPhotoId([String prefix = 'pp_local']) {
  final random = Random();
  final suffix = List.generate(
    12,
    (_) => random.nextInt(36).toRadixString(36),
  ).join();
  return '${prefix}_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}$suffix';
}

List<String> _defaultLocations(String topic) {
  final lower = topic.toLowerCase();
  if (lower.contains('jk') || topic.contains('校园') || topic.contains('毕业')) {
    return const ['教学楼长廊', '林荫操场', '放学后的旧街口'];
  }
  if (topic.contains('海') || topic.contains('夏') || topic.contains('岛')) {
    return const ['海边堤岸', '临海公路', '晚风礁石'];
  }
  if (topic.contains('城市') || topic.contains('街') || topic.contains('咖啡')) {
    return const ['老街路口', '咖啡馆窗边', '日落天台'];
  }
  if (topic.contains('古') || topic.contains('汉服') || topic.contains('国风')) {
    return const ['青石小巷', '临水回廊', '暮色庭院'];
  }
  return const ['出发前的房间', '熟悉的城市街角', '日落时的开阔地'];
}

int _focalForShotSize(String shotSize) {
  return switch (shotSize) {
    '远景' => 24,
    '全景' => 35,
    '中景' => 50,
    '近景' => 85,
    '特写' => 135,
    _ => 50,
  };
}

PhotoProjectDoc createLocalPhotoTemplate(PhotoGenerateInput input) {
  final topic = input.topic.trim().isEmpty ? '故事感写真' : input.topic.trim();
  final peopleCount = input.peopleCount.clamp(1, 6);
  final season = currentSeason();
  final weather = input.weather.trim().isEmpty ? '晴朗' : input.weather.trim();
  final timePeriod = input.timePeriod.trim().isEmpty
      ? '午后'
      : input.timePeriod.trim();
  final timeSlots = sceneTimeSlots(timePeriod);
  final mood = splitPreferenceList(input.mood, limit: 6);
  const fallbackMood = ['克制', '期待', '余韵'];
  while (mood.length < 3) {
    mood.add(fallbackMood[mood.length]);
  }
  final preferredLocations = splitPreferenceList(
    input.scenePreference,
    limit: 3,
  );
  final locations = [...preferredLocations];
  for (final item in _defaultLocations(topic)) {
    if (locations.length >= 3) break;
    if (!locations.contains(item)) locations.add(item);
  }
  const labels = ['故事主角', '同行者', '偶然遇见的人', '旧友', '引路的人', '远处的身影'];
  final preferredWardrobe = splitPreferenceList(input.wardrobe);
  final preferredProps = splitPreferenceList(input.props);
  final preferredActions = input.actions
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toSet()
      .take(8)
      .toList();
  final preferredAngles = input.angles
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toSet()
      .take(8)
      .toList();
  final wardrobeHints = preferredWardrobe.isNotEmpty
      ? preferredWardrobe
      : const ['低饱和主色服装', '有材质细节的叠穿', '与场景呼应的简单配饰'];
  final propHints = preferredProps.isNotEmpty
      ? preferredProps
      : const ['随身帆布包', '一本书或纪念小物', '可选透明雨伞'];

  List<String> hintsForRole(List<String> values, int roleIndex) {
    if (peopleCount <= 1 || values.length < peopleCount) return [...values];
    final selected = <String>[];
    for (var i = 0; i < values.length; i++) {
      if (i % peopleCount == roleIndex) selected.add(values[i]);
    }
    return selected.isEmpty ? [...values] : selected;
  }

  final roles = List<PhotoRole>.generate(peopleCount, (index) {
    final character = index < input.characters.length
        ? input.characters[index]
        : const PhotoCharacterInput(name: '', gender: '未指定');
    return PhotoRole(
      id: 'role_${index + 1}',
      name: character.name.trim().isNotEmpty
          ? character.name.trim()
          : peopleCount > 1 && index > 0
          ? '同行者 ${(index + 1).toString().padLeft(2, '0')}'
          : '主角 ${(index + 1).toString().padLeft(2, '0')}',
      gender: character.gender.trim().isEmpty ? '未指定' : character.gender,
      identity:
          '围绕「$topic」展开的${labels[index % labels.length]}，外在安静，内心有未说出口的期待。',
      arc: '从独自观察、试探靠近，到在光线变化里放下防备，留下被记住的瞬间。',
      wardrobe: hintsForRole(wardrobeHints, index),
      props: hintsForRole(propHints, index),
      emotionBeats: const [
        '安静观察，保持一点距离',
        '被环境触动，开始试探',
        '短暂放松，出现自然笑意',
        '在暮色里回望，留下余韵',
      ],
    );
  });

  const sceneSpecs = [
    ('初见 · 进入故事', '侧前方自然光，用建筑阴影压出层次', '人物进入环境，先用身影建立距离感，情绪克制并带着一点好奇。'),
    ('靠近 · 情绪发生', '低角度侧逆光，轮廓光勾出发丝与衣角', '通过移动与互动缩短镜头距离，情绪从观察转向投入，动作变得松弛。'),
    ('余韵 · 把光留下', '暖色逆光与天空渐变，用反光面补亮面部', '节奏放慢，用回望、停留与背影收束故事，让观众记住情绪。'),
  ];
  final scenes = List<PhotoScene>.generate(3, (index) {
    final spec = sceneSpecs[index];
    return PhotoScene(
      id: 'scene_${index + 1}',
      name: spec.$1,
      location: locations[index % locations.length],
      time: timeSlots[index % timeSlots.length],
      weather: weather,
      light: spec.$2,
      storyBeat: spec.$3,
      shotIds: const [],
    );
  });

  const patterns = [
    [
      (
        '全景',
        '平视',
        35,
        'stand_side_light',
        3,
        '人物放在三分线一侧，保留建筑或道路的引导线，先交代环境再交代角色。',
      ),
      (
        '中景',
        '过肩',
        50,
        'look_back_shoulder',
        2,
        '利用肩线做前景，让视线方向留白，等表情自然松弛时按下快门。',
      ),
      ('近景', '平视', 85, 'hand_touch_hair', 2, '靠近到能看见眼神变化，手部动作要轻，背景保持干净低干扰。'),
    ],
    [
      ('远景', '平视', 24, 'walk_crosswalk', 4, '把人物放进完整空间，等脚步交错时连拍，保留运动方向前方空间。'),
      (
        '全景',
        '仰拍',
        35,
        'run_side_tracking',
        3,
        '略低机位拉长身形，快门至少 1/250s，让衣摆与发丝提供动态方向。',
      ),
      ('中景', '平视', 50, 'prop_book_face', 3, '让道具参与情绪而不是遮住整张脸，眼睛与道具形成对角线。'),
    ],
    [
      ('全景', '平视', 35, 'sit_steps', 3, '坐姿形成稳定三角形，画面留出上方呼吸空间，让节奏慢下来。'),
      ('中景', '平视', 50, 'stand_wind_hair', 2, '顺着晚风等待发丝和衣角自然抬起，手只轻触发梢。'),
      ('特写', '主观', 135, 'fingers_light', 2, '用指尖触碰光斑收尾，留一张没有正脸的情绪空镜。'),
    ],
  ];

  var sequence = 1;
  final shots = <PhotoShot>[];
  for (var sceneIndex = 0; sceneIndex < scenes.length; sceneIndex++) {
    final scene = scenes[sceneIndex];
    final patternList = patterns[sceneIndex];
    for (
      var patternIndex = 0;
      patternIndex < patternList.length;
      patternIndex++
    ) {
      final pattern = patternList[patternIndex];
      final role = roles[sceneIndex % roles.length];
      final libraryAction = getPhotoAction(pattern.$4)!;
      var pose = libraryAction.id;
      var movement = libraryAction.movement;
      var actionText = '${libraryAction.name}：${libraryAction.keyPoints}';
      if (sequence - 1 < preferredActions.length) {
        final preference = preferredActions[sequence - 1];
        final resolved = resolveActionPreference(preference);
        pose = resolved.id;
        movement = resolved.movement;
        actionText = '${resolved.name}：${resolved.keyPoints}';
      }
      var shotSize = pattern.$1;
      var angle = pattern.$2;
      var focalLength = pattern.$3;
      if (sequence - 1 < preferredAngles.length) {
        final preference = preferredAngles[sequence - 1];
        angle = preference;
        if (shotSizes.contains(preference)) {
          shotSize = preference;
          focalLength = _focalForShotSize(shotSize);
        }
      }
      shots.add(
        PhotoShot(
          id: 'sh_${sequence.toString().padLeft(2, '0')}',
          sceneId: scene.id,
          roleId: role.id,
          emotion: role.emotionBeats[patternIndex % role.emotionBeats.length],
          shotSize: shotSize,
          angle: angle,
          focalLength: focalLength,
          pose: pose,
          movement: movement,
          action: actionText,
          count: pattern.$5,
          note: pattern.$6,
          doneCount: 0,
          checked: false,
        ),
      );
      sequence++;
    }
  }

  final id = localPhotoId();
  return PhotoProjectDoc(
    id: id,
    title: '$topic · 故事感拍摄策划',
    theme: input.theme.trim().isEmpty ? '电影感纪实' : input.theme.trim(),
    season: season,
    weather: weather,
    timePeriod: timePeriod,
    storyPremise:
        '在「$topic」的$season$timePeriod，$weather的环境里，人物从初见环境的疏离，走到光线变化时的自然靠近，最后把一个未说完的瞬间留在画面里。',
    mood: mood.take(6).toList(),
    colorPalette: const ['#E4D9C4', '#8E9B8C', '#C97854', '#22272B', '#F4F0E8'],
    duration: input.duration.trim().isEmpty ? '2 小时' : input.duration.trim(),
    lightPlan:
        '以${input.theme.trim().isEmpty ? '电影感纪实' : input.theme.trim()}为视觉主线，结合$season、$weather与$timePeriod的自然光条件：前半段保留环境层次，中段用侧逆光制造人物轮廓，结尾顺着现场光线收束情绪。',
    roles: roles,
    scenes: scenes,
    shots: shots,
    assets: const {},
    share: const PhotoShareDoc(readToken: '', collabToken: ''),
  ).normalized();
}
