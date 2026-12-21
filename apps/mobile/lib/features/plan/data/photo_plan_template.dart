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

List<String> _storyBeatSegments(String value, {int limit = 3}) {
  final text = value.trim();
  if (text.isEmpty) return const [];
  final sentences = splitPreferenceList(
    text.replaceAll(RegExp(r'[。！？!?；;\n]+'), '、'),
    limit: limit,
  );
  if (sentences.length >= 2) return sentences;
  final clauses = splitPreferenceList(
    text.replaceAll(RegExp(r'[，,]+'), '、'),
    limit: limit,
  );
  return clauses.length >= 2 ? clauses : sentences;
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
  final preferredActions = expandPhotoPostureActions(
    input.actions,
  ).take(8).toList();
  final preferredAngles = input.angles
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toSet()
      .take(8)
      .toList();
  final preferredFocals = input.focalLengths
      .where((value) => value >= minFocalLength && value <= maxFocalLength)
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
        : const PhotoCharacterInput(name: '', gender: '女');
    return PhotoRole(
      id: 'role_${index + 1}',
      name: character.name.trim().isNotEmpty
          ? character.name.trim()
          : peopleCount > 1 && index > 0
          ? '同行者 ${(index + 1).toString().padLeft(2, '0')}'
          : '主角 ${(index + 1).toString().padLeft(2, '0')}',
      gender: character.gender.trim().isEmpty ? '女' : character.gender,
      identity:
          '围绕「$topic」展开的${labels[index % labels.length]}，外在安静，内心有未说出口的期待。',
      arc: '从克制观察、试探靠近，到在光线变化里放松下来，留下未说完的余韵。',
      wardrobe: hintsForRole(wardrobeHints, index),
      props: hintsForRole(propHints, index),
      emotionBeats: const ['安静观察', '试探靠近', '自然放松', '回望余韵'],
    );
  });

  const sceneSpecs = [
    ('初见 · 进入故事', '侧前方自然光，保留建筑或树影层次', '故事开始：人物独自走进环境，先用距离感和一点好奇建立期待。'),
    ('靠近 · 情绪发生', '低角度侧逆光，勾出发丝与衣角轮廓', '人物开始回应环境：脚步变快并第一次靠近镜头，情绪从观察转向投入。'),
    ('余韵 · 把光留下', '暖色逆光为主，用反光面轻轻补亮面部', '节奏慢下来：人物在光线里停留、回望，把未说完的话留在最后一帧。'),
  ];
  final storyBeats = _storyBeatSegments(input.story, limit: 3);
  final scenes = List<PhotoScene>.generate(3, (index) {
    final spec = sceneSpecs[index];
    return PhotoScene(
      id: 'scene_${index + 1}',
      name: spec.$1,
      location: locations[index % locations.length],
      time: timeSlots[index % timeSlots.length],
      weather: weather,
      light: spec.$2,
      storyBeat: index < storyBeats.length ? storyBeats[index] : spec.$3,
      shotIds: const [],
    );
  });

  const patterns = <List<(String, String, int, String, int, String, String)>>[
    [
      (
        '全景',
        '平视',
        35,
        'stand_side_light',
        3,
        '侧身站立，重心落在后脚，肩膀放松，下巴微收，视线看向画外。',
        '35mm 平视，人物放三分线，保留道路或建筑引导线；先拍全身，再退半步收进环境。',
      ),
      (
        '中景',
        '过肩',
        50,
        'look_back_shoulder',
        2,
        '身体慢慢向前走，肩膀保持侧向，只回头看向镜头略上方。',
        '50mm 从肩后拍，给视线方向留白；等发丝停住、眼神到位的瞬间按快门。',
      ),
      (
        '近景',
        '平视',
        85,
        'hand_touch_hair',
        2,
        '手指自然分开轻触发梢，手肘离开身体，眼神放松不要直视镜头。',
        '85mm 平视，背景选干净区域；对焦眼睛，连拍捕捉手指落下的一瞬。',
      ),
    ],
    [
      (
        '远景',
        '平视',
        24,
        'walk_crosswalk',
        4,
        '放松向前走，步幅打开，手臂自然摆动，视线看向前方。',
        '24mm 低一点交代环境，等脚步交错时连拍，人物前方多留空间。',
      ),
      (
        '全景',
        '仰拍',
        35,
        'run_side_tracking',
        3,
        '向侧前方小跑，身体略前倾，手臂自然摆动，让衣摆和头发甩起来。',
        '35mm 略低机位跟拍，与人物保持同速；快门至少 1/250s，人物不要贴边。',
      ),
      (
        '中景',
        '平视',
        50,
        'prop_book_face',
        3,
        '书本只遮住下半张脸，露出一只眼睛，另一只手自然扶住书脊。',
        '50mm 平视，让眼睛与书脊形成对角线；对焦露出的眼睛，等眼神柔和再拍。',
      ),
    ],
    [
      (
        '全景',
        '平视',
        35,
        'sit_steps',
        3,
        '坐在台阶边缘，身体略前倾，前臂轻搭膝上，视线放低。',
        '35mm 平视，借台阶做引导线，头顶留呼吸空间；先拍安静的全身画面。',
      ),
      (
        '中景',
        '平视',
        50,
        'stand_wind_hair',
        2,
        '侧身迎风，一只手轻按发梢，手肘向外打开，视线看向远处。',
        '50mm 侧逆光拍轮廓，等发丝和衣角被风带起；表情放松时连续拍两张。',
      ),
      (
        '特写',
        '主观',
        135,
        'fingers_light',
        2,
        '抬起一只手，指尖轻轻触碰光线或墙面，手指放松并自然错开。',
        '135mm 特写，对焦指尖或眼睛；画面留大面积干净虚化，作为故事收尾。',
      ),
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
      final role = roles[(sequence - 1) % roles.length];
      final libraryAction = getPhotoAction(pattern.$4)!;
      var pose = libraryAction.id;
      var movement = libraryAction.movement;
      var actionText = pattern.$6;
      var noteText = pattern.$7;
      if (sequence - 1 < preferredActions.length) {
        final preference = preferredActions[sequence - 1];
        final resolved = resolveActionPreference(preference);
        pose = resolved.id;
        movement = resolved.movement;
        actionText = resolved.keyPoints;
      }
      var shotSize = pattern.$1;
      var angle = pattern.$2;
      var focalLength = preferredFocals.isEmpty
          ? pattern.$3
          : preferredFocals[(sequence - 1) % preferredFocals.length];
      if (sequence - 1 < preferredAngles.length) {
        final preference = preferredAngles[sequence - 1];
        angle = preference;
        if (shotSizes.contains(preference)) {
          shotSize = preference;
          if (preferredFocals.isEmpty) {
            focalLength = _focalForShotSize(shotSize);
          }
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
          note: noteText,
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
    storyPremise: input.story.trim().isNotEmpty
        ? input.story.trim()
        : '在「$topic」的$season$timePeriod、$weather环境里，人物从独自进入时的克制，到逐渐回应镜头，最后把未说完的情绪留在光影里。',
    mood: mood.take(6).toList(),
    colorPalette: const ['#E4D9C4', '#8E9B8C', '#C97854', '#22272B', '#F4F0E8'],
    duration: input.duration.trim().isEmpty ? '2 小时' : input.duration.trim(),
    lightPlan:
        '以${input.theme.trim().isEmpty ? '电影感纪实' : input.theme.trim()}为视觉主线：前段保留环境层次，中段用侧逆光勾出人物轮廓，结尾顺着现场光线收束情绪。',
    roles: roles,
    scenes: scenes,
    shots: shots,
    assets: const {},
    share: const PhotoShareDoc(readToken: '', collabToken: ''),
  ).normalized();
}
