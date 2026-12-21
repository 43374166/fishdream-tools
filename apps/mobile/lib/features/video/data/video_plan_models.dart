import '../utils/video_constants.dart';
import '../../plan/utils/plan_conditions.dart';

List<String> _strings(dynamic value) {
  if (value is List) {
    return value
        .map((item) => item?.toString() ?? '')
        .where((item) => item.isNotEmpty)
        .toList();
  }
  return <String>[];
}

int _int(dynamic value, {int fallback = 0}) =>
    int.tryParse(value?.toString() ?? '') ?? fallback;

class VideoRole {
  const VideoRole({
    required this.id,
    required this.name,
    required this.gender,
    required this.identity,
    required this.appearance,
    required this.wardrobe,
    required this.props,
    required this.voiceTone,
    required this.arc,
    required this.emotionBeats,
  });

  final String id;
  final String name;
  final String gender;
  final String identity;
  final String appearance;
  final List<String> wardrobe;
  final List<String> props;
  final String voiceTone;
  final String arc;
  final List<String> emotionBeats;

  factory VideoRole.fromJson(Map<String, dynamic> json) => VideoRole(
    id: json['id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    gender: json['gender']?.toString() ?? '未指定',
    identity: json['identity']?.toString() ?? '',
    appearance: json['appearance']?.toString() ?? '',
    wardrobe: _strings(json['wardrobe']),
    props: _strings(json['props']),
    voiceTone: json['voiceTone']?.toString() ?? '',
    arc: json['arc']?.toString() ?? '',
    emotionBeats: _strings(json['emotionBeats']),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'gender': gender,
    'identity': identity,
    'appearance': appearance,
    'wardrobe': wardrobe,
    'props': props,
    'voiceTone': voiceTone,
    'arc': arc,
    'emotionBeats': emotionBeats,
  };

  VideoRole copyWith({
    String? id,
    String? name,
    String? gender,
    String? identity,
    String? appearance,
    List<String>? wardrobe,
    List<String>? props,
    String? voiceTone,
    String? arc,
    List<String>? emotionBeats,
  }) {
    return VideoRole(
      id: id ?? this.id,
      name: name ?? this.name,
      gender: gender ?? this.gender,
      identity: identity ?? this.identity,
      appearance: appearance ?? this.appearance,
      wardrobe: wardrobe ?? this.wardrobe,
      props: props ?? this.props,
      voiceTone: voiceTone ?? this.voiceTone,
      arc: arc ?? this.arc,
      emotionBeats: emotionBeats ?? this.emotionBeats,
    );
  }
}

class VideoScene {
  const VideoScene({
    required this.id,
    required this.name,
    required this.location,
    required this.time,
    required this.weather,
    required this.intExt,
    required this.atmosphere,
    required this.storyBeat,
    required this.actionSummary,
    required this.durationSec,
    required this.shotIds,
  });

  final String id;
  final String name;
  final String location;
  final String time;
  final String weather;
  final String intExt;
  final String atmosphere;
  final String storyBeat;
  final String actionSummary;
  final int durationSec;
  final List<String> shotIds;

  factory VideoScene.fromJson(Map<String, dynamic> json) => VideoScene(
    id: json['id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    location: json['location']?.toString() ?? '',
    time: json['time']?.toString() ?? '',
    weather: json['weather']?.toString() ?? '',
    intExt: json['intExt']?.toString() ?? '',
    atmosphere: json['atmosphere']?.toString() ?? '',
    storyBeat: json['storyBeat']?.toString() ?? '',
    actionSummary: json['actionSummary']?.toString() ?? '',
    durationSec: _int(json['durationSec'], fallback: 10),
    shotIds: _strings(json['shotIds']),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'location': location,
    'time': time,
    'weather': weather,
    'intExt': intExt,
    'atmosphere': atmosphere,
    'storyBeat': storyBeat,
    'actionSummary': actionSummary,
    'durationSec': durationSec,
    'shotIds': shotIds,
  };

  VideoScene copyWith({
    String? id,
    String? name,
    String? location,
    String? time,
    String? weather,
    String? intExt,
    String? atmosphere,
    String? storyBeat,
    String? actionSummary,
    int? durationSec,
    List<String>? shotIds,
  }) {
    return VideoScene(
      id: id ?? this.id,
      name: name ?? this.name,
      location: location ?? this.location,
      time: time ?? this.time,
      weather: weather ?? this.weather,
      intExt: intExt ?? this.intExt,
      atmosphere: atmosphere ?? this.atmosphere,
      storyBeat: storyBeat ?? this.storyBeat,
      actionSummary: actionSummary ?? this.actionSummary,
      durationSec: durationSec ?? this.durationSec,
      shotIds: shotIds ?? this.shotIds,
    );
  }
}

class VideoDialogueLine {
  const VideoDialogueLine({
    required this.id,
    required this.roleId,
    required this.text,
    required this.emotion,
    required this.delivery,
  });

  final String id;
  final String roleId;
  final String text;
  final String emotion;
  final String delivery;

  factory VideoDialogueLine.fromJson(Map<String, dynamic> json) =>
      VideoDialogueLine(
        id: json['id']?.toString() ?? '',
        roleId: json['roleId']?.toString() ?? '',
        text: json['text']?.toString() ?? '',
        emotion: json['emotion']?.toString() ?? '平静',
        delivery: json['delivery']?.toString() ?? '',
      );

  Map<String, dynamic> toJson() => {
    'id': id,
    'roleId': roleId,
    'text': text,
    'emotion': emotion,
    'delivery': delivery,
  };

  VideoDialogueLine copyWith({
    String? id,
    String? roleId,
    String? text,
    String? emotion,
    String? delivery,
  }) {
    return VideoDialogueLine(
      id: id ?? this.id,
      roleId: roleId ?? this.roleId,
      text: text ?? this.text,
      emotion: emotion ?? this.emotion,
      delivery: delivery ?? this.delivery,
    );
  }
}

class VideoBlockingSubject {
  const VideoBlockingSubject({
    required this.roleId,
    required this.x,
    required this.y,
    required this.facing,
    required this.movement,
  });

  final String roleId;
  final int x;
  final int y;
  final String facing;
  final String movement;

  factory VideoBlockingSubject.fromJson(Map<String, dynamic> json) =>
      VideoBlockingSubject(
        roleId: json['roleId']?.toString() ?? '',
        x: _int(json['x'], fallback: 50),
        y: _int(json['y'], fallback: 50),
        facing: json['facing']?.toString() ?? '下',
        movement: json['movement']?.toString() ?? '',
      );

  Map<String, dynamic> toJson() => {
    'roleId': roleId,
    'x': x,
    'y': y,
    'facing': facing,
    'movement': movement,
  };

  VideoBlockingSubject copyWith({
    String? roleId,
    int? x,
    int? y,
    String? facing,
    String? movement,
  }) {
    return VideoBlockingSubject(
      roleId: roleId ?? this.roleId,
      x: x ?? this.x,
      y: y ?? this.y,
      facing: facing ?? this.facing,
      movement: movement ?? this.movement,
    );
  }
}

class VideoBlocking {
  const VideoBlocking({
    required this.cameraX,
    required this.cameraY,
    required this.cameraFacing,
    required this.fov,
    required this.subjects,
  });

  final int cameraX;
  final int cameraY;
  final String cameraFacing;
  final int fov;
  final List<VideoBlockingSubject> subjects;

  factory VideoBlocking.fromJson(Map<String, dynamic> json) {
    final rawSubjects = json['subjects'];
    return VideoBlocking(
      cameraX: _int(json['cameraX'], fallback: 50),
      cameraY: _int(json['cameraY'], fallback: 88),
      cameraFacing: json['cameraFacing']?.toString() ?? '上',
      fov: _int(json['fov'], fallback: 60),
      subjects: [
        if (rawSubjects is List)
          for (final item in rawSubjects)
            if (item is Map)
              VideoBlockingSubject.fromJson(item.cast<String, dynamic>()),
      ],
    );
  }

  Map<String, dynamic> toJson() => {
    'cameraX': cameraX,
    'cameraY': cameraY,
    'cameraFacing': cameraFacing,
    'fov': fov,
    'subjects': subjects.map((item) => item.toJson()).toList(),
  };

  VideoBlocking copyWith({
    int? cameraX,
    int? cameraY,
    String? cameraFacing,
    int? fov,
    List<VideoBlockingSubject>? subjects,
  }) {
    return VideoBlocking(
      cameraX: cameraX ?? this.cameraX,
      cameraY: cameraY ?? this.cameraY,
      cameraFacing: cameraFacing ?? this.cameraFacing,
      fov: fov ?? this.fov,
      subjects: subjects ?? this.subjects,
    );
  }
}

class VideoShot {
  const VideoShot({
    required this.id,
    required this.sceneId,
    required this.title,
    required this.roleIds,
    required this.primaryRoleId,
    required this.durationSec,
    required this.shotSize,
    required this.cameraAngle,
    required this.cameraMovement,
    required this.focalLength,
    required this.cameraPosition,
    required this.blocking,
    required this.action,
    required this.expression,
    required this.expressionCue,
    required this.dialogue,
    required this.sound,
    required this.lighting,
    required this.note,
    required this.plannedTakes,
    required this.completedTakes,
    required this.checked,
  });

  final String id;
  final String sceneId;
  final String title;
  final List<String> roleIds;
  final String primaryRoleId;
  final int durationSec;
  final String shotSize;
  final String cameraAngle;
  final String cameraMovement;
  final int focalLength;
  final String cameraPosition;
  final VideoBlocking blocking;
  final String action;
  final String expression;
  final String expressionCue;
  final List<VideoDialogueLine> dialogue;
  final String sound;
  final String lighting;
  final String note;
  final int plannedTakes;
  final int completedTakes;
  final bool checked;

  factory VideoShot.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roleIds'];
    final rawDialogue = json['dialogue'];
    return VideoShot(
      id: json['id']?.toString() ?? '',
      sceneId: json['sceneId']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      roleIds: _strings(rawRoles),
      primaryRoleId: json['primaryRoleId']?.toString() ?? '',
      durationSec: _int(json['durationSec'], fallback: 3),
      shotSize: json['shotSize']?.toString() ?? '中景',
      cameraAngle: json['cameraAngle']?.toString() ?? '平视',
      cameraMovement: json['cameraMovement']?.toString() ?? '固定',
      focalLength: _int(json['focalLength'], fallback: 50),
      cameraPosition: json['cameraPosition']?.toString() ?? '',
      blocking: json['blocking'] is Map
          ? VideoBlocking.fromJson(
              (json['blocking'] as Map).cast<String, dynamic>(),
            )
          : const VideoBlocking(
              cameraX: 50,
              cameraY: 88,
              cameraFacing: '上',
              fov: 60,
              subjects: [],
            ),
      action: json['action']?.toString() ?? '',
      expression: json['expression']?.toString() ?? '平静',
      expressionCue: json['expressionCue']?.toString() ?? '',
      dialogue: [
        if (rawDialogue is List)
          for (final item in rawDialogue)
            if (item is Map)
              VideoDialogueLine.fromJson(item.cast<String, dynamic>()),
      ],
      sound: json['sound']?.toString() ?? '',
      lighting: json['lighting']?.toString() ?? '',
      note: json['note']?.toString() ?? '',
      plannedTakes: _int(json['plannedTakes'], fallback: 2),
      completedTakes: _int(json['completedTakes']),
      checked: json['checked'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'sceneId': sceneId,
    'title': title,
    'roleIds': roleIds,
    'primaryRoleId': primaryRoleId,
    'durationSec': durationSec,
    'shotSize': shotSize,
    'cameraAngle': cameraAngle,
    'cameraMovement': cameraMovement,
    'focalLength': focalLength,
    'cameraPosition': cameraPosition,
    'blocking': blocking.toJson(),
    'action': action,
    'expression': expression,
    'expressionCue': expressionCue,
    'dialogue': dialogue.map((item) => item.toJson()).toList(),
    'sound': sound,
    'lighting': lighting,
    'note': note,
    'plannedTakes': plannedTakes,
    'completedTakes': completedTakes,
    'checked': checked,
  };

  VideoShot copyWith({
    String? id,
    String? sceneId,
    String? title,
    List<String>? roleIds,
    String? primaryRoleId,
    int? durationSec,
    String? shotSize,
    String? cameraAngle,
    String? cameraMovement,
    int? focalLength,
    String? cameraPosition,
    VideoBlocking? blocking,
    String? action,
    String? expression,
    String? expressionCue,
    List<VideoDialogueLine>? dialogue,
    String? sound,
    String? lighting,
    String? note,
    int? plannedTakes,
    int? completedTakes,
    bool? checked,
  }) {
    return VideoShot(
      id: id ?? this.id,
      sceneId: sceneId ?? this.sceneId,
      title: title ?? this.title,
      roleIds: roleIds ?? this.roleIds,
      primaryRoleId: primaryRoleId ?? this.primaryRoleId,
      durationSec: durationSec ?? this.durationSec,
      shotSize: shotSize ?? this.shotSize,
      cameraAngle: cameraAngle ?? this.cameraAngle,
      cameraMovement: cameraMovement ?? this.cameraMovement,
      focalLength: focalLength ?? this.focalLength,
      cameraPosition: cameraPosition ?? this.cameraPosition,
      blocking: blocking ?? this.blocking,
      action: action ?? this.action,
      expression: expression ?? this.expression,
      expressionCue: expressionCue ?? this.expressionCue,
      dialogue: dialogue ?? this.dialogue,
      sound: sound ?? this.sound,
      lighting: lighting ?? this.lighting,
      note: note ?? this.note,
      plannedTakes: plannedTakes ?? this.plannedTakes,
      completedTakes: completedTakes ?? this.completedTakes,
      checked: checked ?? this.checked,
    );
  }
}

class VideoAsset {
  const VideoAsset({required this.id, required this.url});

  final String id;
  final String url;

  factory VideoAsset.fromJson(Map<String, dynamic> json) => VideoAsset(
    id: json['id']?.toString() ?? '',
    url: json['url']?.toString() ?? '',
  );

  Map<String, dynamic> toJson() => {'id': id, 'url': url};
}

class VideoShareDoc {
  const VideoShareDoc({
    required this.readToken,
    required this.collabToken,
    this.expiresAt,
  });

  final String readToken;
  final String collabToken;
  final int? expiresAt;

  factory VideoShareDoc.fromJson(Map<String, dynamic> json) => VideoShareDoc(
    readToken: json['readToken']?.toString() ?? '',
    collabToken: json['collabToken']?.toString() ?? '',
    expiresAt: int.tryParse(json['expiresAt']?.toString() ?? ''),
  );

  Map<String, dynamic> toJson() => {
    'readToken': readToken,
    'collabToken': collabToken,
    if (expiresAt != null) 'expiresAt': expiresAt,
  };
}

class VideoProjectDoc {
  const VideoProjectDoc({
    required this.id,
    required this.title,
    required this.videoType,
    required this.theme,
    required this.season,
    required this.weather,
    required this.timePeriod,
    required this.storyPremise,
    required this.mood,
    required this.colorPalette,
    required this.totalDurationSec,
    required this.aspectRatio,
    required this.lightingPlan,
    required this.soundPlan,
    required this.editingPlan,
    required this.roles,
    required this.scenes,
    required this.shots,
    required this.assets,
    required this.share,
  });

  final String id;
  final String title;
  final String videoType;
  final String theme;
  final String season;
  final String weather;
  final String timePeriod;
  final String storyPremise;
  final List<String> mood;
  final List<String> colorPalette;
  final int totalDurationSec;
  final String aspectRatio;
  final String lightingPlan;
  final String soundPlan;
  final String editingPlan;
  final List<VideoRole> roles;
  final List<VideoScene> scenes;
  final List<VideoShot> shots;
  final Map<String, VideoAsset> assets;
  final VideoShareDoc share;

  int get plannedShots => shots.fold(0, (sum, shot) => sum + shot.plannedTakes);

  int get completedShots =>
      shots.fold(0, (sum, shot) => sum + shot.completedTakes);

  factory VideoProjectDoc.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roles'];
    final rawScenes = json['scenes'];
    final rawShots = json['shots'];
    final rawAssets = json['assets'];
    final rawShare = json['share'];
    return VideoProjectDoc(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      videoType: json['videoType']?.toString() ?? '剧情短片',
      theme: json['theme']?.toString() ?? '',
      season: json['season']?.toString() ?? '',
      weather: json['weather']?.toString() ?? '',
      timePeriod: json['timePeriod']?.toString() ?? '',
      storyPremise: json['storyPremise']?.toString() ?? '',
      mood: _strings(json['mood']),
      colorPalette: _strings(json['colorPalette']),
      totalDurationSec: _int(json['totalDurationSec'], fallback: 60),
      aspectRatio: json['aspectRatio']?.toString() ?? '9:16',
      lightingPlan: json['lightingPlan']?.toString() ?? '',
      soundPlan: json['soundPlan']?.toString() ?? '',
      editingPlan: json['editingPlan']?.toString() ?? '',
      roles: [
        if (rawRoles is List)
          for (final item in rawRoles)
            if (item is Map) VideoRole.fromJson(item.cast<String, dynamic>()),
      ],
      scenes: [
        if (rawScenes is List)
          for (final item in rawScenes)
            if (item is Map) VideoScene.fromJson(item.cast<String, dynamic>()),
      ],
      shots: [
        if (rawShots is List)
          for (final item in rawShots)
            if (item is Map) VideoShot.fromJson(item.cast<String, dynamic>()),
      ],
      assets: {
        if (rawAssets is Map)
          for (final entry in rawAssets.entries)
            if (entry.value is Map)
              entry.key.toString(): VideoAsset.fromJson(
                (entry.value as Map).cast<String, dynamic>(),
              ),
      },
      share: rawShare is Map
          ? VideoShareDoc.fromJson(rawShare.cast<String, dynamic>())
          : const VideoShareDoc(readToken: '', collabToken: ''),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'videoType': videoType,
    'theme': theme,
    'season': season,
    'weather': weather,
    'timePeriod': timePeriod,
    'storyPremise': storyPremise,
    'mood': mood,
    'colorPalette': colorPalette,
    'totalDurationSec': totalDurationSec,
    'aspectRatio': aspectRatio,
    'lightingPlan': lightingPlan,
    'soundPlan': soundPlan,
    'editingPlan': editingPlan,
    'roles': roles.map((item) => item.toJson()).toList(),
    'scenes': scenes.map((item) => item.toJson()).toList(),
    'shots': shots.map((item) => item.toJson()).toList(),
    'assets': {
      for (final entry in assets.entries) entry.key: entry.value.toJson(),
    },
    'share': share.toJson(),
  };

  VideoProjectDoc normalized() {
    final normalizedRoles = [
      for (var i = 0; i < roles.length; i++)
        roles[i].copyWith(
          id: roles[i].id.isEmpty ? 'role_${i + 1}' : roles[i].id,
          name: roles[i].name.trim().isEmpty
              ? '主角 ${(i + 1).toString().padLeft(2, '0')}'
              : roles[i].name,
          gender: roles[i].gender.trim().isEmpty ? '未指定' : roles[i].gender,
          identity: roles[i].identity.trim().isEmpty
              ? '围绕「$theme」展开的核心人物'
              : roles[i].identity,
        ),
    ];
    final normalizedScenes = [
      for (var i = 0; i < scenes.length; i++)
        scenes[i].copyWith(
          id: scenes[i].id.isEmpty ? 'scene_${i + 1}' : scenes[i].id,
          name: scenes[i].name.trim().isEmpty
              ? '场景 ${(i + 1).toString().padLeft(2, '0')}'
              : scenes[i].name,
          location: scenes[i].location.trim().isEmpty
              ? '待定地点'
              : scenes[i].location,
          storyBeat: scenes[i].storyBeat.trim().isEmpty
              ? '人物进入场景并推动故事发展'
              : scenes[i].storyBeat,
          durationSec: scenes[i].durationSec.clamp(1, 300),
        ),
    ];
    final roleIds = normalizedRoles.map((item) => item.id).toSet();
    final sceneIds = normalizedScenes.map((item) => item.id).toSet();
    final normalizedShots = [
      for (var i = 0; i < shots.length; i++)
        _normalizeShot(
          shots[i],
          index: i,
          sceneIds: sceneIds,
          roleIds: roleIds,
          fallbackScene: normalizedScenes.isEmpty
              ? ''
              : normalizedScenes.first.id,
          fallbackRole: normalizedRoles.isEmpty ? '' : normalizedRoles.first.id,
        ),
    ];
    final syncedScenes = [
      for (final scene in normalizedScenes)
        scene.copyWith(
          shotIds: [
            for (final shot in normalizedShots)
              if (shot.sceneId == scene.id) shot.id,
          ],
        ),
    ];
    return VideoProjectDoc(
      id: id,
      title: title.trim().isEmpty ? '未命名视频策划' : title,
      videoType: videoType.trim().isEmpty ? '剧情短片' : videoType,
      theme: theme.trim().isEmpty ? '电影感纪实' : theme,
      season: season.trim().isEmpty ? currentSeason() : season,
      weather: weather.trim().isEmpty ? '晴朗' : weather,
      timePeriod: timePeriod.trim().isEmpty ? '午后' : timePeriod,
      storyPremise: storyPremise,
      mood: mood,
      colorPalette: colorPalette.isEmpty
          ? const ['#D9CBB4', '#728184', '#D26945', '#1B2228', '#F4EFE6']
          : colorPalette,
      totalDurationSec: totalDurationSec.clamp(5, 600),
      aspectRatio: videoAspectRatios.contains(aspectRatio)
          ? aspectRatio
          : '9:16',
      lightingPlan: lightingPlan,
      soundPlan: soundPlan,
      editingPlan: editingPlan,
      roles: normalizedRoles,
      scenes: syncedScenes,
      shots: normalizedShots,
      assets: assets,
      share: share,
    );
  }

  VideoShot _normalizeShot(
    VideoShot shot, {
    required int index,
    required Set<String> sceneIds,
    required Set<String> roleIds,
    required String fallbackScene,
    required String fallbackRole,
  }) {
    final validRoles = shot.roleIds.where(roleIds.contains).toSet().toList();
    if (validRoles.isEmpty && fallbackRole.isNotEmpty) {
      validRoles.add(fallbackRole);
    }
    final primary = validRoles.contains(shot.primaryRoleId)
        ? shot.primaryRoleId
        : (validRoles.isEmpty ? fallbackRole : validRoles.first);
    final blocking = shot.blocking;
    final seenSubjects = <String>{};
    final subjects = <VideoBlockingSubject>[];
    for (var i = 0; i < blocking.subjects.length; i++) {
      final subject = blocking.subjects[i];
      if (!validRoles.contains(subject.roleId) ||
          !seenSubjects.add(subject.roleId)) {
        continue;
      }
      subjects.add(
        subject.copyWith(
          x: subject.x.clamp(0, 100),
          y: subject.y.clamp(0, 100),
          facing: videoDirections.contains(subject.facing)
              ? subject.facing
              : '下',
        ),
      );
    }
    for (var i = 0; i < validRoles.length; i++) {
      if (seenSubjects.contains(validRoles[i])) continue;
      subjects.add(
        VideoBlockingSubject(
          roleId: validRoles[i],
          x: (42 + i * 18).clamp(0, 100),
          y: 50,
          facing: '下',
          movement: '',
        ),
      );
    }
    final validDialogues = <VideoDialogueLine>[];
    for (
      var i = 0;
      i < shot.dialogue.length && validDialogues.length < 8;
      i++
    ) {
      final line = shot.dialogue[i];
      if (!validRoles.contains(line.roleId)) continue;
      validDialogues.add(
        line.copyWith(
          id: line.id.isEmpty ? 'dlg_${shot.id}_${i + 1}' : line.id,
          text: line.text.trim().isEmpty ? '……' : line.text,
          emotion: videoExpressions.contains(line.emotion)
              ? line.emotion
              : '平静',
        ),
      );
    }
    final planned = shot.plannedTakes.clamp(1, 5);
    return shot.copyWith(
      id: shot.id.isEmpty
          ? 'vsh_${(index + 1).toString().padLeft(3, '0')}'
          : shot.id,
      sceneId: sceneIds.contains(shot.sceneId) ? shot.sceneId : fallbackScene,
      title: shot.title.trim().isEmpty
          ? '镜头 ${(index + 1).toString().padLeft(2, '0')}'
          : shot.title,
      roleIds: validRoles,
      primaryRoleId: primary,
      durationSec: shot.durationSec.clamp(1, 60),
      shotSize: videoShotSizes.contains(shot.shotSize) ? shot.shotSize : '中景',
      cameraAngle: videoCameraAngles.contains(shot.cameraAngle)
          ? shot.cameraAngle
          : '平视',
      cameraMovement: videoCameraMovements.contains(shot.cameraMovement)
          ? shot.cameraMovement
          : '固定',
      focalLength: videoFocalLengths.contains(shot.focalLength)
          ? shot.focalLength
          : 50,
      cameraPosition: shot.cameraPosition.trim().isEmpty
          ? '人物正前方平视机位'
          : shot.cameraPosition,
      blocking: blocking.copyWith(
        cameraX: blocking.cameraX.clamp(0, 100),
        cameraY: blocking.cameraY.clamp(0, 100),
        cameraFacing: videoDirections.contains(blocking.cameraFacing)
            ? blocking.cameraFacing
            : '上',
        fov: blocking.fov.clamp(25, 110),
        subjects: subjects,
      ),
      action: shot.action.trim().isEmpty ? '角色完成镜头动作' : shot.action,
      expression: videoExpressions.contains(shot.expression)
          ? shot.expression
          : '平静',
      expressionCue: shot.expressionCue.trim().isEmpty
          ? '${shot.expression}，眼神保持明确方向'
          : shot.expressionCue,
      dialogue: validDialogues,
      plannedTakes: planned,
      completedTakes: shot.completedTakes.clamp(0, planned),
    );
  }

  VideoProjectDoc copyWith({
    String? id,
    String? title,
    String? videoType,
    String? theme,
    String? season,
    String? weather,
    String? timePeriod,
    String? storyPremise,
    List<String>? mood,
    List<String>? colorPalette,
    int? totalDurationSec,
    String? aspectRatio,
    String? lightingPlan,
    String? soundPlan,
    String? editingPlan,
    List<VideoRole>? roles,
    List<VideoScene>? scenes,
    List<VideoShot>? shots,
    Map<String, VideoAsset>? assets,
    VideoShareDoc? share,
  }) {
    return VideoProjectDoc(
      id: id ?? this.id,
      title: title ?? this.title,
      videoType: videoType ?? this.videoType,
      theme: theme ?? this.theme,
      season: season ?? this.season,
      weather: weather ?? this.weather,
      timePeriod: timePeriod ?? this.timePeriod,
      storyPremise: storyPremise ?? this.storyPremise,
      mood: mood ?? this.mood,
      colorPalette: colorPalette ?? this.colorPalette,
      totalDurationSec: totalDurationSec ?? this.totalDurationSec,
      aspectRatio: aspectRatio ?? this.aspectRatio,
      lightingPlan: lightingPlan ?? this.lightingPlan,
      soundPlan: soundPlan ?? this.soundPlan,
      editingPlan: editingPlan ?? this.editingPlan,
      roles: roles ?? this.roles,
      scenes: scenes ?? this.scenes,
      shots: shots ?? this.shots,
      assets: assets ?? this.assets,
      share: share ?? this.share,
    );
  }
}

class VideoCharacterInput {
  const VideoCharacterInput({required this.name, required this.gender});

  final String name;
  final String gender;

  factory VideoCharacterInput.fromJson(Map<String, dynamic> json) =>
      VideoCharacterInput(
        name: json['name']?.toString() ?? '',
        gender: json['gender']?.toString() ?? '未指定',
      );

  Map<String, dynamic> toJson() => {'name': name, 'gender': gender};
}

class VideoGenerateInput {
  VideoGenerateInput({
    required this.topic,
    String? season,
    this.weather = '晴朗',
    this.timePeriod = '午后',
    this.characters = const [],
    this.videoType = '剧情短片',
    this.durationSec = 60,
    this.aspectRatio = '9:16',
    this.peopleCount = 1,
    this.scenePreference = '',
    this.mood = '',
    this.theme = '电影感纪实',
    this.wardrobe = '',
    this.props = '',
    this.dialogueStyle = '自然口语、短句、贴合人物',
  }) : season = season ?? currentSeason();

  final String topic;
  final String season;
  final String weather;
  final String timePeriod;
  final List<VideoCharacterInput> characters;
  final String videoType;
  final int durationSec;
  final String aspectRatio;
  final int peopleCount;
  final String scenePreference;
  final String mood;
  final String theme;
  final String wardrobe;
  final String props;
  final String dialogueStyle;

  Map<String, dynamic> toJson() => {
    'topic': topic.trim(),
    'season': season,
    'weather': weather.trim(),
    'timePeriod': timePeriod.trim(),
    'characters': characters.map((item) => item.toJson()).toList(),
    'videoType': videoType,
    'durationSec': durationSec,
    'aspectRatio': aspectRatio,
    'peopleCount': peopleCount,
    'scenePreference': scenePreference.trim(),
    'mood': mood.trim(),
    'theme': theme.trim(),
    'wardrobe': wardrobe.trim(),
    'props': props.trim(),
    'dialogueStyle': dialogueStyle.trim(),
  };
}

class VideoQuota {
  const VideoQuota({
    required this.member,
    required this.superAdmin,
    required this.freeMonthlyAiLimit,
    required this.memberMonthlyAiLimit,
    required this.monthlyAiLimit,
    required this.monthlyAiUsed,
    required this.remainingAi,
    required this.projectLimit,
    required this.freeProjectLimit,
    required this.memberProjectLimit,
    required this.projectsUsed,
  });

  final bool member;
  final bool superAdmin;
  final int freeMonthlyAiLimit;
  final int memberMonthlyAiLimit;
  final int monthlyAiLimit;
  final int monthlyAiUsed;
  final int remainingAi;
  final int projectLimit;
  final int freeProjectLimit;
  final int memberProjectLimit;
  final int projectsUsed;

  factory VideoQuota.fromJson(Map<String, dynamic> json) => VideoQuota(
    member: json['member'] == true,
    superAdmin: json['superAdmin'] == true,
    freeMonthlyAiLimit: _int(json['freeMonthlyAiLimit']),
    memberMonthlyAiLimit: _int(json['memberMonthlyAiLimit']),
    monthlyAiLimit: _int(json['monthlyAiLimit'], fallback: -1),
    monthlyAiUsed: _int(json['monthlyAiUsed']),
    remainingAi: _int(json['remainingAi'], fallback: -1),
    projectLimit: _int(json['projectLimit'], fallback: -1),
    freeProjectLimit: _int(json['freeProjectLimit']),
    memberProjectLimit: _int(json['memberProjectLimit']),
    projectsUsed: _int(json['projectsUsed']),
  );
}

class VideoGenerateResult {
  const VideoGenerateResult({
    required this.project,
    required this.mode,
    required this.fallback,
    this.warning,
    required this.quota,
    required this.revision,
    required this.updatedAt,
  });

  final VideoProjectDoc project;
  final String mode;
  final bool fallback;
  final String? warning;
  final VideoQuota quota;
  final int revision;
  final String updatedAt;

  factory VideoGenerateResult.fromJson(Map<String, dynamic> json) =>
      VideoGenerateResult(
        project: VideoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ).normalized(),
        mode: json['mode']?.toString() ?? 'template',
        fallback: json['fallback'] == true,
        warning: json['warning']?.toString(),
        quota: VideoQuota.fromJson(
          json['quota'] is Map
              ? (json['quota'] as Map).cast<String, dynamic>()
              : const {},
        ),
        revision: _int(json['revision'], fallback: 1),
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

class VideoShareStatus {
  const VideoShareStatus({
    required this.enabled,
    this.expiresAt,
    required this.allowReadOriginal,
  });

  final bool enabled;
  final int? expiresAt;
  final bool allowReadOriginal;

  factory VideoShareStatus.fromJson(Map<String, dynamic> json) =>
      VideoShareStatus(
        enabled: json['enabled'] == true,
        expiresAt: int.tryParse(json['expiresAt']?.toString() ?? ''),
        allowReadOriginal: json['allowReadOriginal'] == true,
      );

  Map<String, dynamic> toJson() => {
    'enabled': enabled,
    if (expiresAt != null) 'expiresAt': expiresAt,
    'allowReadOriginal': allowReadOriginal,
  };
}

class VideoProjectSummary {
  const VideoProjectSummary({
    required this.id,
    required this.title,
    required this.videoType,
    required this.theme,
    required this.topic,
    required this.storyPremise,
    required this.totalDurationSec,
    required this.aspectRatio,
    required this.roleCount,
    required this.sceneCount,
    required this.shotCount,
    required this.doneCount,
    required this.plannedCount,
    required this.revision,
    required this.mode,
    required this.share,
    required this.createdAt,
    required this.updatedAt,
    this.dirty = false,
    this.pendingCreate = false,
  });

  final String id;
  final String title;
  final String videoType;
  final String theme;
  final String topic;
  final String storyPremise;
  final int totalDurationSec;
  final String aspectRatio;
  final int roleCount;
  final int sceneCount;
  final int shotCount;
  final int doneCount;
  final int plannedCount;
  final int revision;
  final String mode;
  final VideoShareStatus share;
  final String createdAt;
  final String updatedAt;
  final bool dirty;
  final bool pendingCreate;

  factory VideoProjectSummary.fromJson(Map<String, dynamic> json) =>
      VideoProjectSummary(
        id: json['id']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        videoType: json['videoType']?.toString() ?? '剧情短片',
        theme: json['theme']?.toString() ?? '',
        topic: json['topic']?.toString() ?? '',
        storyPremise: json['storyPremise']?.toString() ?? '',
        totalDurationSec: _int(json['totalDurationSec'], fallback: 60),
        aspectRatio: json['aspectRatio']?.toString() ?? '9:16',
        roleCount: _int(json['roleCount']),
        sceneCount: _int(json['sceneCount']),
        shotCount: _int(json['shotCount']),
        doneCount: _int(json['doneCount']),
        plannedCount: _int(json['plannedCount']),
        revision: _int(json['revision'], fallback: 1),
        mode: json['mode']?.toString() ?? 'template',
        share: VideoShareStatus.fromJson(
          json['share'] is Map
              ? (json['share'] as Map).cast<String, dynamic>()
              : const {},
        ),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
        dirty: json['dirty'] == true,
        pendingCreate: json['pendingCreate'] == true,
      );

  factory VideoProjectSummary.fromDetail(
    VideoProjectDetail detail, {
    bool dirty = false,
    bool pendingCreate = false,
  }) {
    final project = detail.project;
    return VideoProjectSummary(
      id: project.id,
      title: project.title,
      videoType: project.videoType,
      theme: project.theme,
      topic: project.theme,
      storyPremise: project.storyPremise,
      totalDurationSec: project.totalDurationSec,
      aspectRatio: project.aspectRatio,
      roleCount: project.roles.length,
      sceneCount: project.scenes.length,
      shotCount: project.shots.length,
      doneCount: project.completedShots,
      plannedCount: project.plannedShots,
      revision: detail.revision,
      mode: detail.mode,
      share: detail.share,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt,
      dirty: dirty,
      pendingCreate: pendingCreate,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'videoType': videoType,
    'theme': theme,
    'topic': topic,
    'storyPremise': storyPremise,
    'totalDurationSec': totalDurationSec,
    'aspectRatio': aspectRatio,
    'roleCount': roleCount,
    'sceneCount': sceneCount,
    'shotCount': shotCount,
    'doneCount': doneCount,
    'plannedCount': plannedCount,
    'revision': revision,
    'mode': mode,
    'share': share.toJson(),
    'createdAt': createdAt,
    'updatedAt': updatedAt,
    'dirty': dirty,
    'pendingCreate': pendingCreate,
  };
}

class VideoProjectDetail {
  const VideoProjectDetail({
    required this.project,
    required this.revision,
    required this.mode,
    required this.lastEditedBy,
    required this.share,
    required this.createdAt,
    required this.updatedAt,
  });

  final VideoProjectDoc project;
  final int revision;
  final String mode;
  final String lastEditedBy;
  final VideoShareStatus share;
  final String createdAt;
  final String updatedAt;

  factory VideoProjectDetail.fromJson(Map<String, dynamic> json) =>
      VideoProjectDetail(
        project: VideoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ).normalized(),
        revision: _int(json['revision'], fallback: 1),
        mode: json['mode']?.toString() ?? 'template',
        lastEditedBy: json['lastEditedBy']?.toString() ?? 'owner',
        share: VideoShareStatus.fromJson(
          json['share'] is Map
              ? (json['share'] as Map).cast<String, dynamic>()
              : const {},
        ),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );

  Map<String, dynamic> toJson() => {
    'project': project.toJson(),
    'revision': revision,
    'mode': mode,
    'lastEditedBy': lastEditedBy,
    'share': share.toJson(),
    'createdAt': createdAt,
    'updatedAt': updatedAt,
  };
}

class VideoProjectListResult {
  const VideoProjectListResult({required this.projects, required this.quota});

  final List<VideoProjectSummary> projects;
  final VideoQuota quota;

  factory VideoProjectListResult.fromJson(Map<String, dynamic> json) {
    final raw = json['projects'];
    return VideoProjectListResult(
      projects: [
        if (raw is List)
          for (final item in raw)
            if (item is Map)
              VideoProjectSummary.fromJson(item.cast<String, dynamic>()),
      ],
      quota: VideoQuota.fromJson(
        json['quota'] is Map
            ? (json['quota'] as Map).cast<String, dynamic>()
            : const {},
      ),
    );
  }
}

class VideoShareResult {
  const VideoShareResult({
    required this.readToken,
    required this.collabToken,
    this.expiresAt,
    required this.allowReadOriginal,
    required this.readUrl,
    required this.collabUrl,
    required this.readQrContent,
    required this.collabQrContent,
  });

  final String readToken;
  final String collabToken;
  final int? expiresAt;
  final bool allowReadOriginal;
  final String readUrl;
  final String collabUrl;
  final String readQrContent;
  final String collabQrContent;

  factory VideoShareResult.fromJson(Map<String, dynamic> json) =>
      VideoShareResult(
        readToken: json['readToken']?.toString() ?? '',
        collabToken: json['collabToken']?.toString() ?? '',
        expiresAt: int.tryParse(json['expiresAt']?.toString() ?? ''),
        allowReadOriginal: json['allowReadOriginal'] == true,
        readUrl: json['readUrl']?.toString() ?? '',
        collabUrl: json['collabUrl']?.toString() ?? '',
        readQrContent: json['readQrContent']?.toString() ?? '',
        collabQrContent: json['collabQrContent']?.toString() ?? '',
      );
}

class VideoPendingRecord {
  const VideoPendingRecord({
    required this.project,
    required this.baseRevision,
    required this.baseProject,
    required this.updatedAt,
    required this.pendingCreate,
  });

  final VideoProjectDoc project;
  final int baseRevision;
  final VideoProjectDoc baseProject;
  final String updatedAt;
  final bool pendingCreate;

  factory VideoPendingRecord.fromJson(Map<String, dynamic> json) =>
      VideoPendingRecord(
        project: VideoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ).normalized(),
        baseRevision: _int(json['baseRevision'], fallback: 1),
        baseProject: VideoProjectDoc.fromJson(
          (json['baseProject'] as Map).cast<String, dynamic>(),
        ).normalized(),
        updatedAt: json['updatedAt']?.toString() ?? '',
        pendingCreate: json['pendingCreate'] == true,
      );

  Map<String, dynamic> toJson() => {
    'project': project.toJson(),
    'baseRevision': baseRevision,
    'baseProject': baseProject.toJson(),
    'updatedAt': updatedAt,
    'pendingCreate': pendingCreate,
  };
}
