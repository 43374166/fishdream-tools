import '../utils/plan_conditions.dart';

List<String> _stringList(dynamic value) {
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

class PhotoRole {
  const PhotoRole({
    required this.id,
    required this.name,
    required this.gender,
    required this.identity,
    required this.arc,
    required this.wardrobe,
    required this.props,
    required this.emotionBeats,
  });

  final String id;
  final String name;
  final String gender;
  final String identity;
  final String arc;
  final List<String> wardrobe;
  final List<String> props;
  final List<String> emotionBeats;

  factory PhotoRole.fromJson(Map<String, dynamic> json) => PhotoRole(
    id: json['id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    gender: json['gender']?.toString() ?? '女',
    identity: json['identity']?.toString() ?? '',
    arc: json['arc']?.toString() ?? '',
    wardrobe: _stringList(json['wardrobe']),
    props: _stringList(json['props']),
    emotionBeats: _stringList(json['emotionBeats']),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'gender': gender,
    'identity': identity,
    'arc': arc,
    'wardrobe': wardrobe,
    'props': props,
    'emotionBeats': emotionBeats,
  };

  PhotoRole copyWith({
    String? id,
    String? name,
    String? gender,
    String? identity,
    String? arc,
    List<String>? wardrobe,
    List<String>? props,
    List<String>? emotionBeats,
  }) {
    return PhotoRole(
      id: id ?? this.id,
      name: name ?? this.name,
      gender: gender ?? this.gender,
      identity: identity ?? this.identity,
      arc: arc ?? this.arc,
      wardrobe: wardrobe ?? this.wardrobe,
      props: props ?? this.props,
      emotionBeats: emotionBeats ?? this.emotionBeats,
    );
  }
}

class PhotoScene {
  const PhotoScene({
    required this.id,
    required this.name,
    required this.location,
    required this.time,
    required this.weather,
    required this.light,
    required this.storyBeat,
    required this.shotIds,
  });

  final String id;
  final String name;
  final String location;
  final String time;
  final String weather;
  final String light;
  final String storyBeat;
  final List<String> shotIds;

  factory PhotoScene.fromJson(Map<String, dynamic> json) => PhotoScene(
    id: json['id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    location: json['location']?.toString() ?? '',
    time: json['time']?.toString() ?? '',
    weather: json['weather']?.toString() ?? '',
    light: json['light']?.toString() ?? '',
    storyBeat: json['storyBeat']?.toString() ?? '',
    shotIds: _stringList(json['shotIds']),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'location': location,
    'time': time,
    'weather': weather,
    'light': light,
    'storyBeat': storyBeat,
    'shotIds': shotIds,
  };

  PhotoScene copyWith({
    String? id,
    String? name,
    String? location,
    String? time,
    String? weather,
    String? light,
    String? storyBeat,
    List<String>? shotIds,
  }) {
    return PhotoScene(
      id: id ?? this.id,
      name: name ?? this.name,
      location: location ?? this.location,
      time: time ?? this.time,
      weather: weather ?? this.weather,
      light: light ?? this.light,
      storyBeat: storyBeat ?? this.storyBeat,
      shotIds: shotIds ?? this.shotIds,
    );
  }
}

class PhotoShot {
  const PhotoShot({
    required this.id,
    required this.sceneId,
    required this.roleId,
    required this.emotion,
    required this.shotSize,
    required this.angle,
    required this.focalLength,
    required this.pose,
    required this.movement,
    required this.action,
    required this.count,
    required this.note,
    this.referenceAssetId,
    required this.doneCount,
    required this.checked,
  });

  final String id;
  final String sceneId;
  final String roleId;
  final String emotion;
  final String shotSize;
  final String angle;
  final int focalLength;
  final String pose;
  final String movement;
  final String action;
  final int count;
  final String note;
  final String? referenceAssetId;
  final int doneCount;
  final bool checked;

  factory PhotoShot.fromJson(Map<String, dynamic> json) => PhotoShot(
    id: json['id']?.toString() ?? '',
    sceneId: json['sceneId']?.toString() ?? '',
    roleId: json['roleId']?.toString() ?? '',
    emotion: json['emotion']?.toString() ?? '',
    shotSize: json['shotSize']?.toString() ?? '中景',
    angle: json['angle']?.toString() ?? '平视',
    focalLength: _int(json['focalLength'], fallback: 50),
    pose: json['pose']?.toString() ?? 'basic_stand',
    movement: json['movement']?.toString() ?? '站',
    action: json['action']?.toString() ?? '',
    count: _int(json['count'], fallback: 2),
    note: json['note']?.toString() ?? '',
    referenceAssetId: json['referenceAssetId']?.toString(),
    doneCount: _int(json['doneCount']),
    checked: json['checked'] == true,
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'sceneId': sceneId,
    'roleId': roleId,
    'emotion': emotion,
    'shotSize': shotSize,
    'angle': angle,
    'focalLength': focalLength,
    'pose': pose,
    'movement': movement,
    'action': action,
    'count': count,
    'note': note,
    if (referenceAssetId != null && referenceAssetId!.isNotEmpty)
      'referenceAssetId': referenceAssetId,
    'doneCount': doneCount,
    'checked': checked,
  };

  PhotoShot copyWith({
    String? id,
    String? sceneId,
    String? roleId,
    String? emotion,
    String? shotSize,
    String? angle,
    int? focalLength,
    String? pose,
    String? movement,
    String? action,
    int? count,
    String? note,
    String? referenceAssetId,
    bool clearReference = false,
    int? doneCount,
    bool? checked,
  }) {
    return PhotoShot(
      id: id ?? this.id,
      sceneId: sceneId ?? this.sceneId,
      roleId: roleId ?? this.roleId,
      emotion: emotion ?? this.emotion,
      shotSize: shotSize ?? this.shotSize,
      angle: angle ?? this.angle,
      focalLength: focalLength ?? this.focalLength,
      pose: pose ?? this.pose,
      movement: movement ?? this.movement,
      action: action ?? this.action,
      count: count ?? this.count,
      note: note ?? this.note,
      referenceAssetId: clearReference
          ? null
          : (referenceAssetId ?? this.referenceAssetId),
      doneCount: doneCount ?? this.doneCount,
      checked: checked ?? this.checked,
    );
  }
}

class PhotoAsset {
  const PhotoAsset({required this.id, required this.url, this.thumbUrl});

  final String id;
  final String url;
  final String? thumbUrl;

  factory PhotoAsset.fromJson(Map<String, dynamic> json) => PhotoAsset(
    id: json['id']?.toString() ?? '',
    url: json['url']?.toString() ?? '',
    thumbUrl: json['thumbUrl']?.toString(),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'url': url,
    if (thumbUrl != null && thumbUrl!.isNotEmpty) 'thumbUrl': thumbUrl,
  };
}

class PhotoAssetUploadResult {
  const PhotoAssetUploadResult({
    required this.asset,
    required this.revision,
    required this.updatedAt,
  });

  final PhotoAsset asset;
  final int revision;
  final String updatedAt;

  factory PhotoAssetUploadResult.fromJson(Map<String, dynamic> json) =>
      PhotoAssetUploadResult(
        asset: PhotoAsset.fromJson(
          json['asset'] is Map
              ? (json['asset'] as Map).cast<String, dynamic>()
              : const {},
        ),
        revision: _int(json['revision'], fallback: 1),
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

class PhotoShareDoc {
  const PhotoShareDoc({
    required this.readToken,
    required this.collabToken,
    this.expiresAt,
  });

  final String readToken;
  final String collabToken;
  final int? expiresAt;

  factory PhotoShareDoc.fromJson(Map<String, dynamic> json) => PhotoShareDoc(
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

class PhotoProjectDoc {
  const PhotoProjectDoc({
    required this.id,
    required this.title,
    required this.theme,
    required this.season,
    required this.weather,
    required this.timePeriod,
    required this.storyPremise,
    required this.mood,
    required this.colorPalette,
    required this.duration,
    required this.lightPlan,
    required this.roles,
    required this.scenes,
    required this.shots,
    required this.assets,
    required this.share,
  });

  final String id;
  final String title;
  final String theme;
  final String season;
  final String weather;
  final String timePeriod;
  final String storyPremise;
  final List<String> mood;
  final List<String> colorPalette;
  final String duration;
  final String lightPlan;
  final List<PhotoRole> roles;
  final List<PhotoScene> scenes;
  final List<PhotoShot> shots;
  final Map<String, PhotoAsset> assets;
  final PhotoShareDoc share;

  int get plannedCount => shots.fold(0, (sum, shot) => sum + shot.count);

  int get doneCount => shots.fold(0, (sum, shot) => sum + shot.doneCount);

  factory PhotoProjectDoc.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roles'];
    final rawScenes = json['scenes'];
    final rawShots = json['shots'];
    final rawAssets = json['assets'];
    final rawShare = json['share'];
    return PhotoProjectDoc(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      theme: json['theme']?.toString() ?? '',
      season: json['season']?.toString() ?? '',
      weather: json['weather']?.toString() ?? '',
      timePeriod: json['timePeriod']?.toString() ?? '',
      storyPremise: json['storyPremise']?.toString() ?? '',
      mood: _stringList(json['mood']),
      colorPalette: _stringList(json['colorPalette']),
      duration: json['duration']?.toString() ?? '',
      lightPlan: json['lightPlan']?.toString() ?? '',
      roles: [
        if (rawRoles is List)
          for (final item in rawRoles)
            if (item is Map) PhotoRole.fromJson(item.cast<String, dynamic>()),
      ],
      scenes: [
        if (rawScenes is List)
          for (final item in rawScenes)
            if (item is Map) PhotoScene.fromJson(item.cast<String, dynamic>()),
      ],
      shots: [
        if (rawShots is List)
          for (final item in rawShots)
            if (item is Map) PhotoShot.fromJson(item.cast<String, dynamic>()),
      ],
      assets: {
        if (rawAssets is Map)
          for (final entry in rawAssets.entries)
            if (entry.value is Map)
              entry.key.toString(): PhotoAsset.fromJson(
                (entry.value as Map).cast<String, dynamic>(),
              ),
      },
      share: rawShare is Map
          ? PhotoShareDoc.fromJson(rawShare.cast<String, dynamic>())
          : const PhotoShareDoc(readToken: '', collabToken: ''),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'theme': theme,
    'season': season,
    'weather': weather,
    'timePeriod': timePeriod,
    'storyPremise': storyPremise,
    'mood': mood,
    'colorPalette': colorPalette,
    'duration': duration,
    'lightPlan': lightPlan,
    'roles': roles.map((item) => item.toJson()).toList(),
    'scenes': scenes.map((item) => item.toJson()).toList(),
    'shots': shots.map((item) => item.toJson()).toList(),
    'assets': {
      for (final entry in assets.entries) entry.key: entry.value.toJson(),
    },
    'share': share.toJson(),
  };

  PhotoProjectDoc normalized() {
    final nowSeason = currentSeason();
    final normalizedRoles = [
      for (var i = 0; i < roles.length; i++)
        roles[i].copyWith(
          id: roles[i].id.isEmpty ? 'role_${i + 1}' : roles[i].id,
          name: roles[i].name.trim().isEmpty
              ? '主角 ${(i + 1).toString().padLeft(2, '0')}'
              : roles[i].name,
          gender: roles[i].gender.trim().isEmpty ? '女' : roles[i].gender,
          identity: roles[i].identity.trim().isEmpty
              ? '围绕「$theme」展开的故事角色'
              : roles[i].identity,
          emotionBeats: roles[i].emotionBeats.isEmpty
              ? const ['安静观察', '试探靠近', '自然放松', '回望余韵']
              : roles[i].emotionBeats,
        ),
    ];
    final validRoleIds = normalizedRoles.map((item) => item.id).toSet();
    final normalizedScenes = [
      for (var i = 0; i < scenes.length; i++)
        scenes[i].copyWith(
          id: scenes[i].id.isEmpty ? 'scene_${i + 1}' : scenes[i].id,
          name: scenes[i].name.trim().isEmpty
              ? '场景 ${(i + 1).toString().padLeft(2, '0')}'
              : scenes[i].name,
        ),
    ];
    final validSceneIds = normalizedScenes.map((item) => item.id).toSet();
    final fallbackScene = normalizedScenes.isEmpty
        ? ''
        : normalizedScenes.first.id;
    final fallbackRole = normalizedRoles.isEmpty
        ? ''
        : normalizedRoles.first.id;
    final validAssetIds = assets.keys.toSet();
    final normalizedShots = [
      for (var i = 0; i < shots.length; i++)
        _normalizeShot(
          shots[i],
          index: i,
          fallbackScene: fallbackScene,
          fallbackRole: fallbackRole,
          validSceneIds: validSceneIds,
          validRoleIds: validRoleIds,
          validAssetIds: validAssetIds,
        ),
    ];
    final updatedScenes = [
      for (final scene in normalizedScenes)
        scene.copyWith(
          shotIds: [
            for (final shot in normalizedShots)
              if (shot.sceneId == scene.id) shot.id,
          ],
        ),
    ];
    return PhotoProjectDoc(
      id: id,
      title: title.trim().isEmpty ? '未命名拍摄策划' : title,
      theme: theme.trim().isEmpty ? '电影感纪实' : theme,
      season: season.trim().isEmpty ? nowSeason : season,
      weather: weather.trim().isEmpty ? '晴朗' : weather,
      timePeriod: timePeriod.trim().isEmpty ? '午后' : timePeriod,
      storyPremise: storyPremise,
      mood: mood,
      colorPalette: colorPalette.isEmpty
          ? const ['#E4D9C4', '#8E9B8C', '#C97854']
          : colorPalette,
      duration: duration.trim().isEmpty ? '2 小时' : duration,
      lightPlan: lightPlan,
      roles: normalizedRoles,
      scenes: updatedScenes,
      shots: normalizedShots,
      assets: assets,
      share: share,
    );
  }

  PhotoShot _normalizeShot(
    PhotoShot shot, {
    required int index,
    required String fallbackScene,
    required String fallbackRole,
    required Set<String> validSceneIds,
    required Set<String> validRoleIds,
    required Set<String> validAssetIds,
  }) {
    final count = shot.count.clamp(2, 5);
    final referenceId = shot.referenceAssetId?.trim() ?? '';
    final hasValidReference =
        referenceId.isNotEmpty && validAssetIds.contains(referenceId);
    return shot.copyWith(
      id: shot.id.isEmpty
          ? 'sh_${(index + 1).toString().padLeft(2, '0')}'
          : shot.id,
      sceneId: validSceneIds.contains(shot.sceneId)
          ? shot.sceneId
          : fallbackScene,
      roleId: validRoleIds.contains(shot.roleId) ? shot.roleId : fallbackRole,
      emotion: shot.emotion.trim().isEmpty ? '安静观察' : shot.emotion,
      shotSize: shotSizes.contains(shot.shotSize) ? shot.shotSize : '中景',
      angle: shot.angle.trim().isEmpty ? '平视' : shot.angle,
      focalLength:
          shot.focalLength >= minFocalLength &&
              shot.focalLength <= maxFocalLength
          ? shot.focalLength
          : 50,
      pose: shot.pose.trim().isEmpty ? 'basic_stand' : shot.pose,
      note: shot.note,
      referenceAssetId: hasValidReference ? referenceId : null,
      clearReference: !hasValidReference,
      count: count,
      doneCount: shot.doneCount.clamp(0, count),
    );
  }

  PhotoProjectDoc copyWith({
    String? id,
    String? title,
    String? theme,
    String? season,
    String? weather,
    String? timePeriod,
    String? storyPremise,
    List<String>? mood,
    List<String>? colorPalette,
    String? duration,
    String? lightPlan,
    List<PhotoRole>? roles,
    List<PhotoScene>? scenes,
    List<PhotoShot>? shots,
    Map<String, PhotoAsset>? assets,
    PhotoShareDoc? share,
  }) {
    return PhotoProjectDoc(
      id: id ?? this.id,
      title: title ?? this.title,
      theme: theme ?? this.theme,
      season: season ?? this.season,
      weather: weather ?? this.weather,
      timePeriod: timePeriod ?? this.timePeriod,
      storyPremise: storyPremise ?? this.storyPremise,
      mood: mood ?? this.mood,
      colorPalette: colorPalette ?? this.colorPalette,
      duration: duration ?? this.duration,
      lightPlan: lightPlan ?? this.lightPlan,
      roles: roles ?? this.roles,
      scenes: scenes ?? this.scenes,
      shots: shots ?? this.shots,
      assets: assets ?? this.assets,
      share: share ?? this.share,
    );
  }
}

class PhotoCharacterInput {
  const PhotoCharacterInput({required this.name, required this.gender});

  final String name;
  final String gender;

  factory PhotoCharacterInput.fromJson(Map<String, dynamic> json) =>
      PhotoCharacterInput(
        name: json['name']?.toString() ?? '',
        gender: json['gender']?.toString() ?? '女',
      );

  Map<String, dynamic> toJson() => {'name': name, 'gender': gender};
}

class PhotoGenerateInput {
  PhotoGenerateInput({
    required this.topic,
    this.story = '',
    String? season,
    this.weather = '晴朗',
    this.timePeriod = '午后',
    this.characters = const [],
    this.peopleCount = 1,
    this.duration = '2 小时',
    this.scenePreference = '',
    this.mood = '',
    this.theme = '电影感纪实',
    this.wardrobe = '',
    this.props = '',
    this.actions = const [],
    this.angles = const [],
    this.focalLengths = const [],
  }) : season = season ?? currentSeason();

  final String topic;
  final String story;
  final String season;
  final String weather;
  final String timePeriod;
  final List<PhotoCharacterInput> characters;
  final int peopleCount;
  final String duration;
  final String scenePreference;
  final String mood;
  final String theme;
  final String wardrobe;
  final String props;
  final List<String> actions;
  final List<String> angles;
  final List<int> focalLengths;

  Map<String, dynamic> toJson() => {
    'topic': topic.trim(),
    'story': story.trim(),
    'season': season,
    'weather': weather.trim(),
    'timePeriod': timePeriod.trim(),
    'characters': characters.map((item) => item.toJson()).toList(),
    'peopleCount': peopleCount,
    'duration': duration.trim(),
    'scenePreference': scenePreference.trim(),
    'mood': mood.trim(),
    'theme': theme.trim(),
    'wardrobe': wardrobe.trim(),
    'props': props.trim(),
    'actions': actions,
    'angles': angles,
    'focalLengths': focalLengths,
  };
}

class PhotoQuota {
  const PhotoQuota({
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

  factory PhotoQuota.fromJson(Map<String, dynamic> json) => PhotoQuota(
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

  Map<String, dynamic> toJson() => {
    'member': member,
    'superAdmin': superAdmin,
    'freeMonthlyAiLimit': freeMonthlyAiLimit,
    'memberMonthlyAiLimit': memberMonthlyAiLimit,
    'monthlyAiLimit': monthlyAiLimit,
    'monthlyAiUsed': monthlyAiUsed,
    'remainingAi': remainingAi,
    'projectLimit': projectLimit,
    'freeProjectLimit': freeProjectLimit,
    'memberProjectLimit': memberProjectLimit,
    'projectsUsed': projectsUsed,
  };
}

class PhotoGenerateResult {
  const PhotoGenerateResult({
    required this.project,
    required this.mode,
    required this.fallback,
    this.warning,
    this.usage,
    required this.quota,
    required this.revision,
    required this.updatedAt,
  });

  final PhotoProjectDoc project;
  final String mode;
  final bool fallback;
  final String? warning;
  final Map<String, dynamic>? usage;
  final PhotoQuota quota;
  final int revision;
  final String updatedAt;

  factory PhotoGenerateResult.fromJson(Map<String, dynamic> json) =>
      PhotoGenerateResult(
        project: PhotoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ),
        mode: json['mode']?.toString() ?? 'template',
        fallback: json['fallback'] == true,
        warning: json['warning']?.toString(),
        usage: json['usage'] is Map
            ? (json['usage'] as Map).cast<String, dynamic>()
            : null,
        quota: PhotoQuota.fromJson(
          json['quota'] is Map
              ? (json['quota'] as Map).cast<String, dynamic>()
              : const {},
        ),
        revision: _int(json['revision'], fallback: 1),
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

class PhotoShareStatus {
  const PhotoShareStatus({
    required this.enabled,
    this.expiresAt,
    required this.allowReadOriginal,
  });

  final bool enabled;
  final int? expiresAt;
  final bool allowReadOriginal;

  factory PhotoShareStatus.fromJson(Map<String, dynamic> json) =>
      PhotoShareStatus(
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

class PhotoProjectSummary {
  const PhotoProjectSummary({
    required this.id,
    required this.title,
    required this.theme,
    required this.topic,
    required this.storyPremise,
    required this.roleCount,
    required this.sceneCount,
    required this.shotCount,
    required this.plannedCount,
    required this.doneCount,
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
  final String theme;
  final String topic;
  final String storyPremise;
  final int roleCount;
  final int sceneCount;
  final int shotCount;
  final int plannedCount;
  final int doneCount;
  final int revision;
  final String mode;
  final PhotoShareStatus share;
  final String createdAt;
  final String updatedAt;
  final bool dirty;
  final bool pendingCreate;

  factory PhotoProjectSummary.fromJson(Map<String, dynamic> json) =>
      PhotoProjectSummary(
        id: json['id']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        theme: json['theme']?.toString() ?? '',
        topic: json['topic']?.toString() ?? '',
        storyPremise: json['storyPremise']?.toString() ?? '',
        roleCount: _int(json['roleCount']),
        sceneCount: _int(json['sceneCount']),
        shotCount: _int(json['shotCount']),
        plannedCount: _int(json['plannedCount']),
        doneCount: _int(json['doneCount']),
        revision: _int(json['revision'], fallback: 1),
        mode: json['mode']?.toString() ?? 'template',
        share: PhotoShareStatus.fromJson(
          json['share'] is Map
              ? (json['share'] as Map).cast<String, dynamic>()
              : const {},
        ),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
        dirty: json['dirty'] == true,
        pendingCreate: json['pendingCreate'] == true,
      );

  factory PhotoProjectSummary.fromDetail(
    PhotoProjectDetail detail, {
    bool dirty = false,
    bool pendingCreate = false,
  }) {
    final project = detail.project;
    return PhotoProjectSummary(
      id: project.id,
      title: project.title,
      theme: project.theme,
      topic: project.theme,
      storyPremise: project.storyPremise,
      roleCount: project.roles.length,
      sceneCount: project.scenes.length,
      shotCount: project.shots.length,
      plannedCount: project.plannedCount,
      doneCount: project.doneCount,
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
    'theme': theme,
    'topic': topic,
    'storyPremise': storyPremise,
    'roleCount': roleCount,
    'sceneCount': sceneCount,
    'shotCount': shotCount,
    'plannedCount': plannedCount,
    'doneCount': doneCount,
    'revision': revision,
    'mode': mode,
    'share': share.toJson(),
    'createdAt': createdAt,
    'updatedAt': updatedAt,
    'dirty': dirty,
    'pendingCreate': pendingCreate,
  };
}

class PhotoProjectDetail {
  const PhotoProjectDetail({
    required this.project,
    required this.revision,
    required this.mode,
    required this.lastEditedBy,
    required this.share,
    required this.createdAt,
    required this.updatedAt,
  });

  final PhotoProjectDoc project;
  final int revision;
  final String mode;
  final String lastEditedBy;
  final PhotoShareStatus share;
  final String createdAt;
  final String updatedAt;

  factory PhotoProjectDetail.fromJson(Map<String, dynamic> json) =>
      PhotoProjectDetail(
        project: PhotoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ).normalized(),
        revision: _int(json['revision'], fallback: 1),
        mode: json['mode']?.toString() ?? 'template',
        lastEditedBy: json['lastEditedBy']?.toString() ?? 'owner',
        share: PhotoShareStatus.fromJson(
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

class PhotoProjectListResult {
  const PhotoProjectListResult({required this.projects, required this.quota});

  final List<PhotoProjectSummary> projects;
  final PhotoQuota quota;

  factory PhotoProjectListResult.fromJson(Map<String, dynamic> json) {
    final raw = json['projects'];
    return PhotoProjectListResult(
      projects: [
        if (raw is List)
          for (final item in raw)
            if (item is Map)
              PhotoProjectSummary.fromJson(item.cast<String, dynamic>()),
      ],
      quota: PhotoQuota.fromJson(
        json['quota'] is Map
            ? (json['quota'] as Map).cast<String, dynamic>()
            : const {},
      ),
    );
  }
}

class PhotoShareResult {
  const PhotoShareResult({
    required this.readToken,
    required this.collabToken,
    this.expiresAt,
    required this.allowReadOriginal,
    required this.readPath,
    required this.collabPath,
    required this.readUrl,
    required this.collabUrl,
    required this.readQrContent,
    required this.collabQrContent,
  });

  final String readToken;
  final String collabToken;
  final int? expiresAt;
  final bool allowReadOriginal;
  final String readPath;
  final String collabPath;
  final String readUrl;
  final String collabUrl;
  final String readQrContent;
  final String collabQrContent;

  factory PhotoShareResult.fromJson(Map<String, dynamic> json) =>
      PhotoShareResult(
        readToken: json['readToken']?.toString() ?? '',
        collabToken: json['collabToken']?.toString() ?? '',
        expiresAt: int.tryParse(json['expiresAt']?.toString() ?? ''),
        allowReadOriginal: json['allowReadOriginal'] == true,
        readPath: json['readPath']?.toString() ?? '',
        collabPath: json['collabPath']?.toString() ?? '',
        readUrl: json['readUrl']?.toString() ?? '',
        collabUrl: json['collabUrl']?.toString() ?? '',
        readQrContent: json['readQrContent']?.toString() ?? '',
        collabQrContent: json['collabQrContent']?.toString() ?? '',
      );
}

class PhotoPendingRecord {
  const PhotoPendingRecord({
    required this.project,
    required this.baseRevision,
    required this.baseProject,
    required this.updatedAt,
    required this.pendingCreate,
  });

  final PhotoProjectDoc project;
  final int baseRevision;
  final PhotoProjectDoc baseProject;
  final String updatedAt;
  final bool pendingCreate;

  factory PhotoPendingRecord.fromJson(Map<String, dynamic> json) =>
      PhotoPendingRecord(
        project: PhotoProjectDoc.fromJson(
          (json['project'] as Map).cast<String, dynamic>(),
        ).normalized(),
        baseRevision: _int(json['baseRevision'], fallback: 1),
        baseProject: PhotoProjectDoc.fromJson(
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
