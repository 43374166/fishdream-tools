import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';
import '../utils/plan_conditions.dart';

class PhotoRoleEditorSheet extends StatefulWidget {
  const PhotoRoleEditorSheet({super.key, this.initial});

  final PhotoRole? initial;

  @override
  State<PhotoRoleEditorSheet> createState() => _PhotoRoleEditorSheetState();
}

class _PhotoRoleEditorSheetState extends State<PhotoRoleEditorSheet> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial?.name ?? '',
  );
  late final TextEditingController _identity = TextEditingController(
    text: widget.initial?.identity ?? '',
  );
  late final TextEditingController _arc = TextEditingController(
    text: widget.initial?.arc ?? '',
  );
  late final TextEditingController _wardrobe = TextEditingController(
    text: widget.initial?.wardrobe.join('、') ?? '',
  );
  late final TextEditingController _props = TextEditingController(
    text: widget.initial?.props.join('、') ?? '',
  );
  late final TextEditingController _emotionBeats = TextEditingController(
    text: widget.initial?.emotionBeats.join('、') ?? '安静观察、试探靠近、自然放松、回望余韵',
  );
  late String _gender = widget.initial?.gender ?? '未指定';
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _identity.dispose();
    _arc.dispose();
    _wardrobe.dispose();
    _props.dispose();
    _emotionBeats.dispose();
    super.dispose();
  }

  void _save() {
    final name = _name.text.trim();
    if (name.isEmpty) {
      setState(() => _error = '请输入角色名称');
      return;
    }
    if (name.length > 60) {
      setState(() => _error = '角色名称不能超过 60 个字符');
      return;
    }
    final beats = splitPreferenceList(_emotionBeats.text, limit: 8);
    final result = PhotoRole(
      id:
          widget.initial?.id ??
          'role_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
      name: name,
      gender: _gender,
      identity: _identity.text.trim().length > 160
          ? _identity.text.trim().substring(0, 160)
          : _identity.text.trim(),
      arc: _arc.text.trim().length > 400
          ? _arc.text.trim().substring(0, 400)
          : _arc.text.trim(),
      wardrobe: splitPreferenceList(_wardrobe.text, limit: 8),
      props: splitPreferenceList(_props.text, limit: 8),
      emotionBeats: beats.isEmpty ? const ['安静观察', '自然放松'] : beats,
    );
    Navigator.of(context).pop(result);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EditorHeader(
            title: widget.initial == null ? '添加角色卡' : '编辑角色卡',
            subtitle: '角色身份、造型与情绪节拍',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _name,
            maxLength: 60,
            decoration: const InputDecoration(
              labelText: '角色姓名',
              prefixIcon: Icon(Icons.person_outline_rounded),
            ),
          ),
          const SizedBox(height: 3),
          const Text('性别', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final gender in genderOptions)
                ChoiceChip(
                  label: Text(gender),
                  selected: _gender == gender,
                  onSelected: (_) => setState(() => _gender = gender),
                ),
            ],
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _identity,
            maxLength: 160,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: '角色身份',
              alignLabelWithHint: true,
              hintText: '例如：刚毕业的摄影系学生',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _arc,
            maxLength: 400,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '人物弧光',
              alignLabelWithHint: true,
              hintText: '角色在故事里的情绪变化',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _wardrobe,
            maxLength: 400,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: '服装',
              alignLabelWithHint: true,
              hintText: '用顿号、逗号或换行分隔，最多 8 项',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _props,
            maxLength: 400,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: '随身道具',
              alignLabelWithHint: true,
              hintText: '用顿号、逗号或换行分隔，最多 8 项',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _emotionBeats,
            maxLength: 400,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '情绪节拍',
              alignLabelWithHint: true,
              hintText: '安静观察、试探靠近、自然放松、回望余韵',
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 14),
          LoadingButton(
            label: '保存角色卡',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
          const SizedBox(height: 8),
          Text(
            '角色修改会立即保存到本地，并自动同步至云端',
            textAlign: TextAlign.center,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

class PhotoSceneEditorSheet extends StatefulWidget {
  const PhotoSceneEditorSheet({super.key, this.initial});

  final PhotoScene? initial;

  @override
  State<PhotoSceneEditorSheet> createState() => _PhotoSceneEditorSheetState();
}

class _PhotoSceneEditorSheetState extends State<PhotoSceneEditorSheet> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial?.name ?? '',
  );
  late final TextEditingController _location = TextEditingController(
    text: widget.initial?.location ?? '',
  );
  late final TextEditingController _time = TextEditingController(
    text: widget.initial?.time ?? sceneTimeSlots('午后').first,
  );
  late final TextEditingController _weather = TextEditingController(
    text: widget.initial?.weather ?? '晴朗',
  );
  late final TextEditingController _light = TextEditingController(
    text: widget.initial?.light ?? '',
  );
  late final TextEditingController _storyBeat = TextEditingController(
    text: widget.initial?.storyBeat ?? '',
  );
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _location.dispose();
    _time.dispose();
    _weather.dispose();
    _light.dispose();
    _storyBeat.dispose();
    super.dispose();
  }

  void _save() {
    final name = _name.text.trim();
    if (name.isEmpty) {
      setState(() => _error = '请输入场景名称');
      return;
    }
    final result = PhotoScene(
      id:
          widget.initial?.id ??
          'scene_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
      name: name,
      location: _location.text.trim(),
      time: _time.text.trim(),
      weather: _weather.text.trim(),
      light: _light.text.trim(),
      storyBeat: _storyBeat.text.trim(),
      shotIds: widget.initial?.shotIds ?? const [],
    );
    Navigator.of(context).pop(result);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EditorHeader(
            title: widget.initial == null ? '添加场景' : '编辑场景',
            subtitle: '场景地点、时间、天气、光线与故事节拍',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _name,
            maxLength: 80,
            decoration: const InputDecoration(
              labelText: '场景名称',
              hintText: '例如：初见 · 进入故事',
              prefixIcon: Icon(Icons.movie_filter_outlined),
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _location,
            maxLength: 120,
            decoration: const InputDecoration(
              labelText: '具体地点',
              prefixIcon: Icon(Icons.location_on_outlined),
            ),
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _time,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: '时间',
                    counterText: '',
                  ),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: TextField(
                  controller: _weather,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: '天气',
                    counterText: '',
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _light,
            maxLength: 240,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '光线设计',
              alignLabelWithHint: true,
              hintText: '主光方向、色温、轮廓光与补光方式',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _storyBeat,
            maxLength: 500,
            maxLines: 4,
            decoration: const InputDecoration(
              labelText: '故事节拍',
              alignLabelWithHint: true,
              hintText: '这一幕发生了什么，人物情绪如何变化',
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 14),
          LoadingButton(
            label: '保存场景',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
          const SizedBox(height: 8),
          Text(
            '季节会按当前日期自动更新',
            textAlign: TextAlign.center,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

class PhotoShotEditorSheet extends StatefulWidget {
  const PhotoShotEditorSheet({
    super.key,
    this.initial,
    required this.roles,
    required this.scenes,
    this.defaultSceneId,
  });

  final PhotoShot? initial;
  final List<PhotoRole> roles;
  final List<PhotoScene> scenes;
  final String? defaultSceneId;

  @override
  State<PhotoShotEditorSheet> createState() => _PhotoShotEditorSheetState();
}

class _PhotoShotEditorSheetState extends State<PhotoShotEditorSheet> {
  late String _sceneId;
  late String _roleId;
  late String _shotSize;
  late String _angle;
  late int _focalLength;
  late String _pose;
  late String _movement;
  late int _count;
  late int _doneCount;
  late bool _checked;
  late final TextEditingController _emotion;
  late final TextEditingController _action;
  late final TextEditingController _note;
  String? _error;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    final defaultScene =
        widget.scenes.any((item) => item.id == widget.defaultSceneId)
        ? widget.defaultSceneId!
        : widget.scenes.first.id;
    final defaultRole = widget.roles.first;
    _sceneId = initial?.sceneId ?? defaultScene;
    _roleId = initial?.roleId ?? defaultRole.id;
    _shotSize = initial?.shotSize ?? '中景';
    _angle = initial?.angle ?? '平视';
    _focalLength = initial?.focalLength ?? 50;
    _pose = initial?.pose ?? 'look_back_shoulder';
    final action = getPhotoAction(_pose);
    _movement = initial?.movement ?? action?.movement ?? inferMovement(_pose);
    _count = initial?.count ?? 2;
    _doneCount = initial?.doneCount ?? 0;
    _checked = initial?.checked ?? false;
    _emotion = TextEditingController(
      text:
          initial?.emotion ??
          (defaultRole.emotionBeats.isNotEmpty
              ? defaultRole.emotionBeats.first
              : '安静观察'),
    );
    _action = TextEditingController(
      text:
          initial?.action ??
          (action == null
              ? '自然进入画面，动作与情绪保持一致'
              : '${action.name}：${action.keyPoints}'),
    );
    _note = TextEditingController(text: initial?.note ?? '');
  }

  @override
  void dispose() {
    _emotion.dispose();
    _action.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _pickAction() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final picked = await AppBottomSheet.show<String>(
      context: context,
      builder: (_) => _ActionPickerSheet(selectedId: _pose),
    );
    if (picked == null) return;
    final action = getPhotoAction(picked);
    setState(() {
      _pose = picked;
      _movement = action?.movement ?? inferMovement(picked);
      if (action != null) {
        _action.text = '${action.name}：${action.keyPoints}';
      }
    });
  }

  void _save() {
    final emotion = _emotion.text.trim();
    final action = _action.text.trim();
    if (emotion.isEmpty) {
      setState(() => _error = '请填写镜头情绪');
      return;
    }
    if (action.isEmpty) {
      setState(() => _error = '请填写动作说明');
      return;
    }
    final result = PhotoShot(
      id:
          widget.initial?.id ??
          'sh_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
      sceneId: _sceneId,
      roleId: _roleId,
      emotion: emotion.length > 100 ? emotion.substring(0, 100) : emotion,
      shotSize: _shotSize,
      angle: _angle,
      focalLength: _focalLength,
      pose: _pose,
      movement: _movement,
      action: action.length > 300 ? action.substring(0, 300) : action,
      count: _count,
      note: _note.text.trim().length > 500
          ? _note.text.trim().substring(0, 500)
          : _note.text.trim(),
      referenceAssetId: widget.initial?.referenceAssetId,
      doneCount: _doneCount.clamp(0, _count),
      checked: _checked,
    );
    Navigator.of(context).pop(result);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final action = getPhotoAction(_pose);
    final angles = anglePresets.contains(_angle)
        ? anglePresets
        : [_angle, ...anglePresets];
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EditorHeader(
            title: widget.initial == null ? '添加镜头' : '编辑镜头',
            subtitle: '景别、角度、动作、情绪与拍摄张数',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _DropdownField<String>(
                  label: '所属场景',
                  value: _sceneId,
                  items: [
                    for (final scene in widget.scenes)
                      DropdownMenuItem(
                        value: scene.id,
                        child: Text(
                          scene.name,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                  ],
                  onChanged: (value) => setState(() => _sceneId = value!),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: _DropdownField<String>(
                  label: '出镜角色',
                  value: _roleId,
                  items: [
                    for (final role in widget.roles)
                      DropdownMenuItem(
                        value: role.id,
                        child: Text(role.name, overflow: TextOverflow.ellipsis),
                      ),
                  ],
                  onChanged: (value) => setState(() => _roleId = value!),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const _FieldLabel('景别'),
          const SizedBox(height: 7),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final size in shotSizes)
                ChoiceChip(
                  label: Text(size),
                  selected: _shotSize == size,
                  onSelected: (_) => setState(() => _shotSize = size),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _DropdownField<String>(
                  label: '拍摄角度',
                  value: _angle,
                  items: [
                    for (final angle in angles)
                      DropdownMenuItem(value: angle, child: Text(angle)),
                  ],
                  onChanged: (value) => setState(() => _angle = value!),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: _DropdownField<int>(
                  label: '焦段',
                  value: focalLengths.contains(_focalLength)
                      ? _focalLength
                      : 50,
                  items: [
                    for (final focal in focalLengths)
                      DropdownMenuItem(value: focal, child: Text('$focal mm')),
                  ],
                  onChanged: (value) => setState(() => _focalLength = value!),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const _FieldLabel('动作库姿态'),
          const SizedBox(height: 7),
          PressScale(
            onTap: _pickAction,
            child: Container(
              padding: const EdgeInsets.all(13),
              decoration: BoxDecoration(
                color: scheme.surfaceContainer.withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: scheme.outlineVariant),
              ),
              child: Row(
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: scheme.primary.withValues(alpha: 0.11),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Icon(
                      Icons.accessibility_new_rounded,
                      color: scheme.primary,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          action?.name ?? photoActionName(_pose),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${action?.category ?? '姿态'} · 动作族 $_movement',
                          style: TextStyle(
                            color: scheme.onSurfaceVariant,
                            fontSize: 11.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Icon(
                    Icons.swap_horiz_rounded,
                    color: scheme.onSurfaceVariant,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _emotion,
            maxLength: 100,
            decoration: const InputDecoration(
              labelText: '情绪',
              hintText: '安静观察、期待、松弛',
              prefixIcon: Icon(Icons.mood_outlined),
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _action,
            maxLength: 300,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '动作说明',
              alignLabelWithHint: true,
              hintText: '具体执行细节与姿态要点',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _note,
            maxLength: 500,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '拍摄备注',
              alignLabelWithHint: true,
              hintText: '机位、构图、快门时机或现场提醒',
            ),
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              const Expanded(
                child: Text(
                  '计划张数',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              _MiniStepper(
                value: _count,
                min: 2,
                max: 5,
                onChanged: (value) {
                  setState(() {
                    _count = value;
                    if (_doneCount > value) _doneCount = value;
                  });
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              const Expanded(
                child: Text(
                  '已完成张数',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              _MiniStepper(
                value: _doneCount,
                min: 0,
                max: _count,
                onChanged: (value) => setState(() => _doneCount = value),
              ),
            ],
          ),
          const SizedBox(height: 10),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _checked,
            onChanged: (value) => setState(() => _checked = value),
            title: const Text(
              '标记为已完成',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            subtitle: const Text('现场执行时勾选，方便团队核对进度'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 14),
          LoadingButton(
            label: '保存镜头',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}

class PhotoProjectSettingsSheet extends StatefulWidget {
  const PhotoProjectSettingsSheet({super.key, required this.project});

  final PhotoProjectDoc project;

  @override
  State<PhotoProjectSettingsSheet> createState() =>
      _PhotoProjectSettingsSheetState();
}

class _PhotoProjectSettingsSheetState extends State<PhotoProjectSettingsSheet> {
  late final TextEditingController _title = TextEditingController(
    text: widget.project.title,
  );
  late final TextEditingController _theme = TextEditingController(
    text: widget.project.theme,
  );
  late final TextEditingController _weather = TextEditingController(
    text: widget.project.weather,
  );
  late final TextEditingController _timePeriod = TextEditingController(
    text: widget.project.timePeriod,
  );
  late final TextEditingController _duration = TextEditingController(
    text: widget.project.duration,
  );
  late final TextEditingController _storyPremise = TextEditingController(
    text: widget.project.storyPremise,
  );
  late final TextEditingController _mood = TextEditingController(
    text: widget.project.mood.join('、'),
  );
  late final TextEditingController _lightPlan = TextEditingController(
    text: widget.project.lightPlan,
  );
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _theme.dispose();
    _weather.dispose();
    _timePeriod.dispose();
    _duration.dispose();
    _storyPremise.dispose();
    _mood.dispose();
    _lightPlan.dispose();
    super.dispose();
  }

  void _save() {
    if (_title.text.trim().isEmpty) {
      setState(() => _error = '项目标题不能为空');
      return;
    }
    Navigator.of(context).pop(
      widget.project
          .copyWith(
            title: _title.text.trim(),
            theme: _theme.text.trim().isEmpty ? '电影感纪实' : _theme.text.trim(),
            season: currentSeason(),
            weather: _weather.text.trim().isEmpty ? '晴朗' : _weather.text.trim(),
            timePeriod: _timePeriod.text.trim().isEmpty
                ? '午后'
                : _timePeriod.text.trim(),
            duration: _duration.text.trim().isEmpty
                ? '2 小时'
                : _duration.text.trim(),
            storyPremise: _storyPremise.text.trim(),
            mood: splitPreferenceList(_mood.text, limit: 10),
            lightPlan: _lightPlan.text.trim(),
          )
          .normalized(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _EditorHeader(
            title: '项目设定',
            subtitle: '调整故事设定与拍摄环境',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(13),
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Row(
              children: [
                Icon(Icons.eco_outlined, color: scheme.primary),
                const SizedBox(width: 9),
                Expanded(
                  child: Text(
                    '季节：${currentSeason()}（按当前日期自动计算）',
                    style: TextStyle(
                      color: scheme.primary,
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _title,
            maxLength: 120,
            decoration: const InputDecoration(labelText: '项目标题'),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _theme,
            maxLength: 120,
            decoration: const InputDecoration(labelText: '视觉风格'),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final preset in themePresets)
                ChoiceChip(
                  label: Text(preset),
                  selected: _theme.text.trim() == preset,
                  onSelected: (_) => setState(() => _theme.text = preset),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _weather,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: '天气',
                    counterText: '',
                  ),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: TextField(
                  controller: _duration,
                  maxLength: 60,
                  decoration: const InputDecoration(
                    labelText: '时长',
                    counterText: '',
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final preset in weatherPresets)
                ChoiceChip(
                  label: Text(preset),
                  selected: _weather.text.trim() == preset,
                  onSelected: (_) => setState(() => _weather.text = preset),
                ),
            ],
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _timePeriod,
            maxLength: 80,
            decoration: const InputDecoration(labelText: '时间段'),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final preset in timePeriodPresets)
                ChoiceChip(
                  label: Text(preset),
                  selected: _timePeriod.text.trim() == preset,
                  onSelected: (_) => setState(() => _timePeriod.text = preset),
                ),
            ],
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _storyPremise,
            maxLength: 1200,
            maxLines: 4,
            decoration: const InputDecoration(
              labelText: '故事梗概',
              alignLabelWithHint: true,
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _mood,
            maxLength: 200,
            decoration: const InputDecoration(
              labelText: '情绪关键词',
              hintText: '用顿号、逗号分隔',
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _lightPlan,
            maxLength: 1200,
            maxLines: 4,
            decoration: const InputDecoration(
              labelText: '光线规划',
              alignLabelWithHint: true,
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 14),
          LoadingButton(
            label: '保存项目设定',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}

class _ActionPickerSheet extends StatefulWidget {
  const _ActionPickerSheet({required this.selectedId});

  final String selectedId;

  @override
  State<_ActionPickerSheet> createState() => _ActionPickerSheetState();
}

class _ActionPickerSheetState extends State<_ActionPickerSheet> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final filtered = photoActionLibrary.where((action) {
      if (_query.isEmpty) return true;
      final haystack =
          '${action.name} ${action.category} ${action.id} ${action.keyPoints}';
      return haystack.toLowerCase().contains(_query.toLowerCase());
    }).toList();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 12, 10),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '选择动作库姿态',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
          child: TextField(
            controller: _search,
            onChanged: (value) => setState(() => _query = value.trim()),
            decoration: const InputDecoration(
              hintText: '搜索站姿、坐姿、背影、道具互动…',
              prefixIcon: Icon(Icons.search_rounded),
              isDense: true,
            ),
          ),
        ),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            itemCount: filtered.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final action = filtered[index];
              final selected =
                  action.id == widget.selectedId ||
                  action.name == widget.selectedId;
              return PressScale(
                onTap: () => Navigator.of(context).pop(action.id),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.all(13),
                  decoration: BoxDecoration(
                    color: selected
                        ? scheme.primary.withValues(alpha: 0.1)
                        : scheme.surface,
                    borderRadius: BorderRadius.circular(15),
                    border: Border.all(
                      color: selected
                          ? scheme.primary.withValues(alpha: 0.55)
                          : scheme.outlineVariant,
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: scheme.primary.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(11),
                        ),
                        child: Icon(
                          _actionIcon(action.category),
                          size: 19,
                          color: scheme.primary,
                        ),
                      ),
                      const SizedBox(width: 11),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    action.name,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                    ),
                                  ),
                                ),
                                AppPill(
                                  label: action.category,
                                  color: scheme.primary,
                                ),
                              ],
                            ),
                            const SizedBox(height: 5),
                            Text(
                              action.keyPoints,
                              style: TextStyle(
                                color: scheme.onSurfaceVariant,
                                fontSize: 12,
                                height: 1.45,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (selected) ...[
                        const SizedBox(width: 7),
                        Icon(
                          Icons.check_circle_rounded,
                          color: scheme.primary,
                          size: 20,
                        ),
                      ],
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _EditorHeader extends StatelessWidget {
  const _EditorHeader({
    required this.title,
    required this.subtitle,
    required this.onClose,
  });

  final String title;
  final String subtitle;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 3),
              Text(
                subtitle,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
        IconButton(onPressed: onClose, icon: const Icon(Icons.close_rounded)),
      ],
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(label, style: const TextStyle(fontWeight: FontWeight.w700));
  }
}

class _DropdownField<T> extends StatelessWidget {
  const _DropdownField({
    required this.label,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final String label;
  final T value;
  final List<DropdownMenuItem<T>> items;
  final ValueChanged<T?> onChanged;

  @override
  Widget build(BuildContext context) {
    return InputDecorator(
      decoration: InputDecoration(
        labelText: label,
        contentPadding: const EdgeInsets.symmetric(horizontal: 13, vertical: 4),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: value,
          isExpanded: true,
          isDense: true,
          items: items,
          onChanged: onChanged,
        ),
      ),
    );
  }
}

class _MiniStepper extends StatelessWidget {
  const _MiniStepper({
    required this.value,
    required this.min,
    required this.max,
    required this.onChanged,
  });

  final int value;
  final int min;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(11),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            visualDensity: VisualDensity.compact,
            onPressed: value > min ? () => onChanged(value - 1) : null,
            icon: const Icon(Icons.remove_rounded, size: 17),
          ),
          SizedBox(
            width: 30,
            child: Text(
              '$value',
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
          IconButton(
            visualDensity: VisualDensity.compact,
            onPressed: value < max ? () => onChanged(value + 1) : null,
            icon: const Icon(Icons.add_rounded, size: 17),
          ),
        ],
      ),
    );
  }
}

IconData _actionIcon(String category) {
  return switch (category) {
    '坐姿' => Icons.chair_alt_outlined,
    '蹲姿' => Icons.accessibility_new_rounded,
    '趴姿' => Icons.airline_seat_flat_rounded,
    '躺' => Icons.hotel_outlined,
    '跑' => Icons.directions_run_rounded,
    '行走' => Icons.directions_walk_rounded,
    '跳' || '跳跃' => Icons.nordic_walking_rounded,
    '回头' => Icons.u_turn_left_rounded,
    '背影' => Icons.directions_walk_outlined,
    '手部' => Icons.pan_tool_outlined,
    '道具互动' => Icons.handyman_outlined,
    '自定义' => Icons.edit_outlined,
    _ => Icons.accessibility_rounded,
  };
}
