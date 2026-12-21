import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';
import '../../video/data/video_plan_models.dart';
import 'photo_shot_copy.dart';

String _singleLine(Object? value) {
  return (value?.toString() ?? '').replaceAll(RegExp(r'\s+'), ' ').trim();
}

String _safeAlt(String value) {
  return _singleLine(value).replaceAll(r'\', r'\\').replaceAll(']', r'\]');
}

String _safeUrl(String value) {
  return value
      .trim()
      .replaceAll(' ', '%20')
      .replaceAll('(', '%28')
      .replaceAll(')', '%29');
}

String _listText(List<String> values) {
  return values.map(_singleLine).where((item) => item.isNotEmpty).join('、');
}

void _appendBullet(StringBuffer buffer, String label, Object? value) {
  final text = value is List
      ? _listText(value.cast<String>())
      : _singleLine(value);
  if (text.isNotEmpty) {
    buffer.writeln('- **$label**：$text');
  }
}

String _formatSeconds(int value) {
  final seconds = value < 0 ? 0 : value;
  if (seconds < 60) return '$seconds 秒';
  final minutes = seconds ~/ 60;
  final rest = seconds % 60;
  return rest == 0 ? '$minutes 分钟' : '$minutes 分 $rest 秒';
}

String _photoImageMarkdown(PhotoAsset? asset, String alt) {
  final raw = asset?.url.trim().isNotEmpty == true
      ? asset!.url.trim()
      : (asset?.thumbUrl?.trim() ?? '');
  if (raw.isEmpty) return '';
  return '![${_safeAlt(alt)}](${_safeUrl(raw)})';
}

String _photoPoseCue(PhotoShot shot) => photoPoseCue(shot);

String _photoCameraCue(PhotoShot shot) => photoCameraCue(shot);

String buildPhotoPlanMarkdown(PhotoProjectDoc project) {
  final buffer = StringBuffer()
    ..writeln(
      '# ${_singleLine(project.title).isEmpty ? '拍照策划' : _singleLine(project.title)}',
    )
    ..writeln();
  final premise = _singleLine(project.storyPremise);
  if (premise.isNotEmpty) {
    buffer
      ..writeln('> $premise')
      ..writeln();
  }

  buffer
    ..writeln('## 项目设定')
    ..writeln();
  _appendBullet(buffer, '策划类型', '故事感拍照策划');
  _appendBullet(buffer, '视觉风格', project.theme);
  _appendBullet(
    buffer,
    '季节 / 天气 / 时段',
    [
      project.season,
      project.weather,
      project.timePeriod,
    ].where((item) => item.trim().isNotEmpty).join(' · '),
  );
  _appendBullet(buffer, '预计时长', project.duration);
  _appendBullet(buffer, '情绪关键词', _listText(project.mood));
  _appendBullet(
    buffer,
    '配色方案',
    project.colorPalette.map((color) => '`${_singleLine(color)}`').join(' '),
  );
  _appendBullet(buffer, '光线规划', project.lightPlan);
  buffer.writeln();

  if (project.roles.isNotEmpty) {
    buffer
      ..writeln('## 角色卡')
      ..writeln();
    for (var index = 0; index < project.roles.length; index++) {
      final role = project.roles[index];
      final name = _singleLine(role.name);
      final gender = _singleLine(role.gender);
      buffer
        ..writeln(
          '### 角色 ${index + 1} · ${name.isEmpty ? '未命名角色' : name}（${gender.isEmpty ? '未指定' : gender}）',
        )
        ..writeln();
      _appendBullet(buffer, '身份', role.identity);
      _appendBullet(buffer, '人物弧光', role.arc);
      _appendBullet(buffer, '服装', _listText(role.wardrobe));
      _appendBullet(buffer, '随身道具', _listText(role.props));
      _appendBullet(buffer, '情绪节拍', _listText(role.emotionBeats));
      buffer.writeln();
    }
  }

  buffer
    ..writeln('## 拍摄剧本')
    ..writeln();
  final orderedShots = orderedStoryShots(project);
  final roleMap = {for (final role in project.roles) role.id: role};
  var actionIndex = 0;

  for (var sceneIndex = 0; sceneIndex < project.scenes.length; sceneIndex++) {
    final scene = project.scenes[sceneIndex];
    final sceneName = _singleLine(scene.name).isEmpty
        ? '未命名场景'
        : _singleLine(scene.name);
    buffer
      ..writeln('### 第 ${sceneIndex + 1} 场 · $sceneName')
      ..writeln();
    _appendBullet(buffer, '地点', scene.location);
    _appendBullet(buffer, '时间', scene.time);
    _appendBullet(buffer, '天气', scene.weather);
    _appendBullet(buffer, '现场光线', scene.light);
    _appendBullet(buffer, '故事推进', scene.storyBeat);
    buffer.writeln();

    final sceneShots = orderedShots
        .where((shot) => shot.sceneId == scene.id)
        .toList();
    if (sceneShots.isEmpty) {
      buffer
        ..writeln('_本场暂无镜头。_')
        ..writeln();
      continue;
    }
    for (final shot in sceneShots) {
      actionIndex++;
      final actionLabel = photoActionName(shot.pose);
      final actionType = photoActionTypeLabel(shot);
      final role = roleMap[shot.roleId];
      final asset = shot.referenceAssetId == null
          ? null
          : project.assets[shot.referenceAssetId];
      final image = _photoImageMarkdown(
        asset,
        '动作 ${actionIndex.toString().padLeft(2, '0')} · $actionLabel',
      );
      final completed = isPhotoShotCompleted(shot);

      buffer
        ..writeln(
          '#### 动作 ${actionIndex.toString().padLeft(2, '0')} · $actionLabel（$actionType）',
        )
        ..writeln();
      if (image.isNotEmpty) {
        buffer
          ..writeln(image)
          ..writeln();
      }
      _appendBullet(
        buffer,
        '出镜角色',
        role == null
            ? ''
            : '${role.name}（${role.gender.trim().isEmpty ? '未指定' : role.gender}）',
      );
      _appendBullet(buffer, '情绪', shot.emotion);
      _appendBullet(
        buffer,
        '镜头规格',
        '${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm · 建议 ${shot.count} 张',
      );
      _appendBullet(buffer, '模特摆姿', _photoPoseCue(shot));
      _appendBullet(buffer, '摄影师怎么拍', _photoCameraCue(shot));
      _appendBullet(
        buffer,
        '现场状态',
        completed ? '已完成' : '待完成（${shot.doneCount}/${shot.count}）',
      );
      buffer.writeln();
    }
  }

  buffer
    ..writeln('---')
    ..writeln()
    ..writeln('> 由鱼梦工具 · 故事感拍照策划一键导入');
  return '${buffer.toString().trimRight()}\n';
}

List<VideoShot> _orderedVideoShots(VideoProjectDoc project, String sceneId) {
  final scene = project.scenes.where((item) => item.id == sceneId).firstOrNull;
  final byId = {for (final shot in project.shots) shot.id: shot};
  final ordered = <VideoShot>[];
  final seen = <String>{};
  for (final id in scene?.shotIds ?? const <String>[]) {
    final shot = byId[id];
    if (shot != null && shot.sceneId == sceneId && seen.add(shot.id)) {
      ordered.add(shot);
    }
  }
  for (final shot in project.shots) {
    if (shot.sceneId == sceneId && seen.add(shot.id)) {
      ordered.add(shot);
    }
  }
  return ordered;
}

String buildVideoPlanMarkdown(VideoProjectDoc project) {
  final buffer = StringBuffer()
    ..writeln(
      '# ${_singleLine(project.title).isEmpty ? '视频策划' : _singleLine(project.title)}',
    )
    ..writeln();
  final premise = _singleLine(project.storyPremise);
  if (premise.isNotEmpty) {
    buffer
      ..writeln('> $premise')
      ..writeln();
  }

  buffer
    ..writeln('## 项目设定')
    ..writeln();
  _appendBullet(buffer, '策划类型', '视频策划 · ${project.videoType}');
  _appendBullet(buffer, '画幅', project.aspectRatio);
  _appendBullet(buffer, '视觉风格', project.theme);
  _appendBullet(
    buffer,
    '季节 / 天气 / 时段',
    [
      project.season,
      project.weather,
      project.timePeriod,
    ].where((item) => item.trim().isNotEmpty).join(' · '),
  );
  _appendBullet(buffer, '总时长', _formatSeconds(project.totalDurationSec));
  _appendBullet(buffer, '情绪关键词', _listText(project.mood));
  _appendBullet(
    buffer,
    '配色方案',
    project.colorPalette.map((color) => '`${_singleLine(color)}`').join(' '),
  );
  _appendBullet(buffer, '光线计划', project.lightingPlan);
  _appendBullet(buffer, '声音计划', project.soundPlan);
  _appendBullet(buffer, '剪辑思路', project.editingPlan);
  buffer.writeln();

  if (project.roles.isNotEmpty) {
    buffer
      ..writeln('## 角色设定')
      ..writeln();
    for (var index = 0; index < project.roles.length; index++) {
      final role = project.roles[index];
      final name = _singleLine(role.name);
      final gender = _singleLine(role.gender);
      buffer
        ..writeln(
          '### 角色 ${index + 1} · ${name.isEmpty ? '未命名角色' : name}（${gender.isEmpty ? '未指定' : gender}）',
        )
        ..writeln();
      _appendBullet(buffer, '身份', role.identity);
      _appendBullet(buffer, '外形', role.appearance);
      _appendBullet(buffer, '服装', _listText(role.wardrobe));
      _appendBullet(buffer, '道具', _listText(role.props));
      _appendBullet(buffer, '声音气质', role.voiceTone);
      _appendBullet(buffer, '人物弧光', role.arc);
      _appendBullet(buffer, '情绪节拍', _listText(role.emotionBeats));
      buffer.writeln();
    }
  }

  buffer
    ..writeln('## 分镜与现场执行')
    ..writeln();
  final roleMap = {for (final role in project.roles) role.id: role};
  var shotIndex = 0;

  for (
    var scenePosition = 0;
    scenePosition < project.scenes.length;
    scenePosition++
  ) {
    final scene = project.scenes[scenePosition];
    final sceneName = _singleLine(scene.name).isEmpty
        ? '未命名场景'
        : _singleLine(scene.name);
    buffer
      ..writeln('### 第 ${scenePosition + 1} 场 · $sceneName')
      ..writeln();
    _appendBullet(
      buffer,
      '地点',
      [
        scene.intExt,
        scene.location,
      ].where((item) => item.trim().isNotEmpty).join(' · '),
    );
    _appendBullet(buffer, '时间', scene.time);
    _appendBullet(buffer, '天气', scene.weather);
    _appendBullet(buffer, '氛围', scene.atmosphere);
    _appendBullet(buffer, '预计时长', _formatSeconds(scene.durationSec));
    _appendBullet(buffer, '故事推进', scene.storyBeat);
    _appendBullet(buffer, '动作概括', scene.actionSummary);
    buffer.writeln();

    final shots = _orderedVideoShots(project, scene.id);
    if (shots.isEmpty) {
      buffer
        ..writeln('_本场暂无镜头。_')
        ..writeln();
      continue;
    }

    for (final shot in shots) {
      shotIndex++;
      final title = _singleLine(shot.title).isEmpty
          ? '未命名镜头'
          : _singleLine(shot.title);
      final primaryRole =
          roleMap[shot.primaryRoleId] ??
          (shot.roleIds.isEmpty ? null : roleMap[shot.roleIds.first]);
      final roleNames = shot.roleIds
          .map((id) => roleMap[id]?.name)
          .whereType<String>()
          .where((name) => name.trim().isNotEmpty)
          .join('、');
      buffer
        ..writeln('#### 镜头 ${shotIndex.toString().padLeft(2, '0')} · $title')
        ..writeln();
      _appendBullet(
        buffer,
        '镜头规格',
        '${shot.durationSec} 秒 · ${shot.shotSize} · ${shot.cameraAngle} · ${shot.cameraMovement} · ${shot.focalLength}mm',
      );
      _appendBullet(
        buffer,
        '出镜角色',
        roleNames.isEmpty ? primaryRole?.name ?? '角色' : roleNames,
      );
      _appendBullet(buffer, '机位位置', shot.cameraPosition);
      _appendBullet(
        buffer,
        '相机站位',
        '(${shot.blocking.cameraX}, ${shot.blocking.cameraY}) · 朝向 ${shot.blocking.cameraFacing} · FOV ${shot.blocking.fov}°',
      );
      if (shot.blocking.subjects.isNotEmpty) {
        buffer.writeln('- **人物站位**：');
        for (final subject in shot.blocking.subjects) {
          final name = roleMap[subject.roleId]?.name ?? '角色';
          final movement = _singleLine(subject.movement);
          buffer.writeln(
            '  - $name：(${subject.x}, ${subject.y})，朝向 ${subject.facing}${movement.isEmpty ? '' : '，$movement'}',
          );
        }
      }
      _appendBullet(buffer, '角色动作', shot.action);
      _appendBullet(
        buffer,
        '表情与眼神',
        [
          shot.expression,
          shot.expressionCue,
        ].where((item) => item.trim().isNotEmpty).join(' · '),
      );
      if (shot.dialogue.isNotEmpty) {
        buffer.writeln('- **台词**：');
        for (final line in shot.dialogue) {
          final name = roleMap[line.roleId]?.name ?? '角色';
          final delivery = _singleLine(line.delivery);
          buffer.writeln(
            '  - **$name**（${line.emotion}${delivery.isEmpty ? '' : ' / $delivery'}）：${_singleLine(line.text)}',
          );
        }
      } else {
        buffer.writeln('- **台词**：无');
      }
      _appendBullet(buffer, '声音设计', shot.sound);
      _appendBullet(buffer, '光线', shot.lighting);
      _appendBullet(buffer, '构图与调度提示', shot.note);
      _appendBullet(
        buffer,
        '现场状态',
        '${shot.checked ? '已完成' : '待完成'}（${shot.completedTakes}/${shot.plannedTakes} 条）',
      );
      buffer.writeln();
    }
  }

  buffer
    ..writeln('---')
    ..writeln()
    ..writeln('> 由鱼梦工具 · 视频策划一键导入');
  return '${buffer.toString().trimRight()}\n';
}
