import 'dart:math';

import '../../plan/utils/plan_conditions.dart';
import '../utils/video_constants.dart';
import 'video_plan_models.dart';

String localVideoId([String prefix = 'vp_local']) {
  final random = Random();
  final suffix = List.generate(
    12,
    (_) => random.nextInt(36).toRadixString(36),
  ).join();
  return '${prefix}_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}$suffix';
}

List<int> _splitDuration(int total, int parts, List<double> weights) {
  if (parts <= 0) return const [];
  var remaining = total;
  var weightSum = weights
      .take(parts)
      .fold<double>(0, (sum, item) => sum + item);
  if (weightSum <= 0) weightSum = parts.toDouble();
  final result = <int>[];
  for (var i = 0; i < parts; i++) {
    if (i == parts - 1) {
      result.add(max(1, remaining));
      break;
    }
    final left = parts - i - 1;
    var part = (remaining * weights[i] / weightSum).floor();
    part = part.clamp(1, max(1, remaining - left));
    result.add(part);
    remaining -= part;
    weightSum -= weights[i];
  }
  return result;
}

List<String> _locations(VideoGenerateInput input) {
  final values = splitPreferenceList(input.scenePreference, limit: 3);
  if (values.isEmpty) {
    final topic = input.topic.toLowerCase();
    if (topic.contains('校') || topic.contains('jk') || topic.contains('毕业')) {
      values.addAll(['教学楼长廊', '操场边', '放学后的街口']);
    } else if (topic.contains('海') ||
        topic.contains('夏') ||
        topic.contains('岛')) {
      values.addAll(['海边堤岸', '临海公路', '晚风天台']);
    } else if (topic.contains('古') ||
        topic.contains('汉') ||
        topic.contains('国风')) {
      values.addAll(['青石小巷', '临水回廊', '暮色庭院']);
    } else {
      values.addAll(['出发前的房间', '熟悉的街口', '日落天台']);
    }
  }
  const fallback = ['出发前的房间', '熟悉的街口', '日落天台'];
  for (var i = 0; values.length < 3; i++) {
    values.add(fallback[i % fallback.length]);
  }
  return values.take(3).toList();
}

VideoProjectDoc createLocalVideoTemplate(VideoGenerateInput input) {
  final topic = input.topic.trim().isEmpty ? '故事短片' : input.topic.trim();
  final peopleCount = input.peopleCount.clamp(1, 6);
  final season = currentSeason();
  final weather = input.weather.trim().isEmpty ? '晴朗' : input.weather.trim();
  final timePeriod = input.timePeriod.trim().isEmpty
      ? '午后'
      : input.timePeriod.trim();
  final locations = _locations(input);
  final moods = splitPreferenceList(input.mood, limit: 6);
  if (moods.isEmpty) moods.addAll(const ['克制', '期待', '松弛', '余韵']);
  final wardrobeHints = splitPreferenceList(input.wardrobe, limit: 10);
  final propHints = splitPreferenceList(input.props, limit: 10);
  final defaultWardrobe = ['与角色身份匹配的主色服装', '有层次的叠穿', '简洁配饰'];
  final defaultProps = ['随身包', '与故事有关的纪念物', '手机或书本'];

  List<String> hintsForRole(List<String> source, List<String> fallback, int i) {
    final values = source.isEmpty ? fallback : source;
    if (peopleCount <= 1 || values.length < peopleCount) return [...values];
    final selected = [
      for (var index = i; index < values.length; index += peopleCount)
        values[index],
    ];
    return selected.isEmpty ? [...values] : selected;
  }

  final roles = List<VideoRole>.generate(peopleCount, (i) {
    final character = i < input.characters.length ? input.characters[i] : null;
    final name = character?.name.trim().isNotEmpty == true
        ? character!.name.trim()
        : i == 0
        ? '主角 ${(i + 1).toString().padLeft(2, '0')}'
        : '同行者 ${i.toString().padLeft(2, '0')}';
    return VideoRole(
      id: 'role_${i + 1}',
      name: name,
      gender: character?.gender.trim().isNotEmpty == true
          ? character!.gender
          : '未指定',
      identity: '围绕「$topic」展开的核心人物，外在克制，内心有明确愿望。',
      appearance: '轮廓清晰，面部有记忆点，服装颜色与场景区分。',
      wardrobe: hintsForRole(wardrobeHints, defaultWardrobe, i),
      props: hintsForRole(propHints, defaultProps, i),
      voiceTone: '语速自然，停顿有情绪，不刻意煽情。',
      arc: '从犹豫、试探到主动行动，在结尾完成一次清晰的情绪选择。',
      emotionBeats: const ['平静观察', '试探靠近', '情绪波动', '坚定行动', '松弛余韵'],
    );
  });

  final total = input.durationSec.clamp(5, 600);
  final sceneDurations = _splitDuration(total, 3, const [0.38, 0.36, 0.26]);
  final timeSlots = sceneTimeSlots(timePeriod);
  const sceneSpecs = [
    (
      '01 开场 · 建立',
      '人物与空间第一次建立关系，抛出观众想知道的问题。',
      '主角进入场景，停顿、观察，做出一个微小但明确的选择。',
      '空间声先入，节奏稍慢，保持悬念。',
    ),
    (
      '02 推进 · 变化',
      '人物开始行动，信息推进，关系和情绪出现变化。',
      '角色通过移动、对话或道具互动推进事件，场面出现新信息。',
      '节奏加快，台词与环境声交替，景别逐渐靠近。',
    ),
    (
      '03 收束 · 留下余韵',
      '在动作或台词中完成情绪落点，留下可回味的结尾画面。',
      '主角做出回应或离开，镜头用一个清晰动作结束故事。',
      '音乐或环境声收束，最后 1-2 秒留白。',
    ),
  ];
  final scenes = List<VideoScene>.generate(3, (i) {
    final spec = sceneSpecs[i];
    return VideoScene(
      id: 'scene_${i + 1}',
      name: spec.$1,
      location: locations[i],
      time: timeSlots[i % timeSlots.length],
      weather: weather,
      intExt: '外景',
      atmosphere: spec.$4,
      storyBeat: spec.$2,
      actionSummary: spec.$3,
      durationSec: sceneDurations[i],
      shotIds: const [],
    );
  });

  const patterns = [
    (
      '全景',
      '平视',
      '移镜',
      35,
      '期待',
      50,
      92,
      '上',
      72,
      '角色从画面一侧进入，停在中景位置，完成第一次观察。',
      '建立空间关系，保留人物行走方向的留白。',
    ),
    (
      '中景',
      '过肩',
      '推镜',
      50,
      '克制',
      26,
      78,
      '右上',
      56,
      '角色向另一人靠近半步，视线停留在对方身上。',
      '用前景角色肩线带出后景人物，强调关系距离。',
    ),
    (
      '近景',
      '平视',
      '固定',
      85,
      '温柔',
      50,
      78,
      '上',
      40,
      '角色抬头看向镜头附近，轻轻呼吸后开口。',
      '眼神光落在画面中心附近，背景保持干净。',
    ),
    (
      '大特写',
      '侧面',
      '固定',
      135,
      '坚定',
      48,
      74,
      '上',
      34,
      '指尖落到关键道具上，动作停顿半拍。',
      '焦点只落在手部与道具，避免多余元素抢戏。',
    ),
  ];
  const dialogueLines = ['你真的决定了吗？', '至少这一刻，我想先把它记住。', '那就别回头，我们继续往前。'];

  final shots = <VideoShot>[];
  var sequence = 1;
  for (var sceneIndex = 0; sceneIndex < scenes.length; sceneIndex++) {
    final scene = scenes[sceneIndex];
    final shotDurations = _splitDuration(scene.durationSec, 3, const [
      0.42,
      0.34,
      0.24,
    ]);
    for (var patternIndex = 0; patternIndex < 3; patternIndex++) {
      final pattern = patterns[(sceneIndex + patternIndex) % patterns.length];
      final primary = roles[sceneIndex % roles.length];
      final includeAll = patternIndex == 0;
      final roleIds = <String>[roles.first.id];
      if (includeAll) {
        for (final role in roles.skip(1)) {
          roleIds.add(role.id);
        }
      } else if (primary.id != roles.first.id) {
        roleIds.add(primary.id);
      }
      final subjects = <VideoBlockingSubject>[];
      for (var i = 0; i < roleIds.length; i++) {
        subjects.add(
          VideoBlockingSubject(
            roleId: roleIds[i],
            x: i == 0 ? 45 : 64,
            y: i == 0 ? 46 : 54,
            facing: i == 0 ? '下' : '左下',
            movement: '向画面中心靠近半步',
          ),
        );
      }
      final dialogue = <VideoDialogueLine>[];
      if (input.videoType != 'MV' &&
          (input.videoType == '口播讲解' || (sequence - 1) % 3 == 1)) {
        dialogue.add(
          VideoDialogueLine(
            id: 'dlg_${sequence.toString().padLeft(3, '0')}',
            roleId: primary.id,
            text: dialogueLines[(sequence - 1) % dialogueLines.length],
            emotion: '期待',
            delivery: input.dialogueStyle.trim().isEmpty
                ? '自然口语，放慢半拍'
                : input.dialogueStyle.trim(),
          ),
        );
      }
      shots.add(
        VideoShot(
          id: 'vsh_${sequence.toString().padLeft(3, '0')}',
          sceneId: scene.id,
          title: '${scene.name} · ${pattern.$1}',
          roleIds: roleIds,
          primaryRoleId: primary.id,
          durationSec: shotDurations[patternIndex],
          shotSize: pattern.$1,
          cameraAngle: pattern.$2,
          cameraMovement: pattern.$3,
          focalLength: pattern.$4,
          cameraPosition:
              '${scene.location}${2 + patternIndex}米机位，${pattern.$8}朝向人物',
          blocking: VideoBlocking(
            cameraX: pattern.$6,
            cameraY: pattern.$7,
            cameraFacing: pattern.$8,
            fov: pattern.$9.clamp(25, 110),
            subjects: subjects,
          ),
          action: pattern.$10,
          expression: pattern.$5,
          expressionCue: '${pattern.$5}，眼神从犹豫转为明确。',
          dialogue: dialogue,
          sound: '环境声：${scene.atmosphere}对白靠前，转折处加入轻微提示音。',
          lighting: '${scene.atmosphere}保持人物面部与背景分离。',
          note: pattern.$11,
          plannedTakes: 2,
          completedTakes: 0,
          checked: false,
        ),
      );
      sequence++;
    }
  }

  return VideoProjectDoc(
    id: localVideoId(),
    title: '$topic · 视频拍摄策划',
    videoType: input.videoType.trim().isEmpty ? '剧情短片' : input.videoType,
    theme: input.theme.trim().isEmpty ? '电影感纪实' : input.theme.trim(),
    season: season,
    weather: weather,
    timePeriod: timePeriod,
    storyPremise: '围绕「$topic」，人物在$season$timePeriod、$weather的连续场景中完成从犹豫到行动的转变。',
    mood: moods.take(10).toList(),
    colorPalette: const ['#D9CBB4', '#728184', '#D26945', '#1B2228', '#F4EFE6'],
    totalDurationSec: total,
    aspectRatio: videoAspectRatios.contains(input.aspectRatio)
        ? input.aspectRatio
        : '9:16',
    lightingPlan:
        '以${input.theme.trim().isEmpty ? '电影感纪实' : input.theme.trim()}为统一视觉语言，结合$season、$weather与$timePeriod的光线条件，从开场环境光逐步过渡到人物侧逆光与情绪特写，保持肤色自然。',
    soundPlan: '对白清晰靠前，环境声铺底，转折点用轻微音效强调，结尾留半秒环境声余韵。',
    editingPlan:
        '开场用环境与人物动作快速建立处境，前 3 秒抛出情绪钩子；第一场到第二场用动作或声音提前进入形成顺切转场；中段随冲突升级缩短镜头时长，对话段保留自然停顿；结尾在核心动作完成后留 1-2 秒环境声与空镜余韵，再切黑收束。',
    roles: roles,
    scenes: scenes,
    shots: shots,
    assets: const {},
    share: const VideoShareDoc(readToken: '', collabToken: ''),
  ).normalized();
}
