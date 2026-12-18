import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/video_plan_models.dart';
import '../utils/video_constants.dart';
import 'video_blocking_stage.dart';
import 'video_role_scene_sheets.dart';

class VideoShotEditorSheet extends StatefulWidget {
  const VideoShotEditorSheet({
    super.key,
    this.initial,
    required this.roles,
    required this.scenes,
    this.defaultSceneId,
  }) : assert(roles.length > 0),
       assert(scenes.length > 0);

  final VideoShot? initial;
  final List<VideoRole> roles;
  final List<VideoScene> scenes;
  final String? defaultSceneId;

  @override
  State<VideoShotEditorSheet> createState() => _VideoShotEditorSheetState();
}

class _VideoShotEditorSheetState extends State<VideoShotEditorSheet> {
  late String _sceneId;
  late Set<String> _roleIds;
  late String _primaryRoleId;
  late String _shotSize;
  late String _cameraAngle;
  late String _cameraMovement;
  late int _focalLength;
  late String _expression;
  late int _plannedTakes;
  late int _completedTakes;
  late bool _checked;
  late VideoBlocking _blocking;
  late List<VideoDialogueLine> _dialogue;
  late final TextEditingController _title;
  late final TextEditingController _duration;
  late final TextEditingController _cameraPosition;
  late final TextEditingController _action;
  late final TextEditingController _expressionCue;
  late final TextEditingController _sound;
  late final TextEditingController _lighting;
  late final TextEditingController _note;
  BlockingEditMode _blockingMode = BlockingEditMode.camera;
  String? _selectedSubjectId;
  String? _error;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    final scene = widget.scenes.where(
      (item) => item.id == widget.defaultSceneId,
    );
    _sceneId =
        initial != null &&
            widget.scenes.any((item) => item.id == initial.sceneId)
        ? initial.sceneId
        : (scene.isNotEmpty ? scene.first.id : widget.scenes.first.id);
    final roleIdSet = widget.roles.map((item) => item.id).toSet();
    final initialRoles =
        initial?.roleIds.where(roleIdSet.contains).toSet() ?? {};
    _roleIds = initialRoles.isEmpty ? {widget.roles.first.id} : initialRoles;
    _primaryRoleId = initial != null && _roleIds.contains(initial.primaryRoleId)
        ? initial.primaryRoleId
        : _roleIds.first;
    _shotSize = initial?.shotSize ?? '中景';
    _cameraAngle = initial?.cameraAngle ?? '平视';
    _cameraMovement = initial?.cameraMovement ?? '固定';
    _focalLength = initial?.focalLength ?? 50;
    _expression = initial?.expression ?? '平静';
    _plannedTakes = initial?.plannedTakes ?? 2;
    _completedTakes = initial?.completedTakes ?? 0;
    _checked = initial?.checked ?? false;
    _dialogue = [
      for (final line in initial?.dialogue ?? const <VideoDialogueLine>[])
        if (_roleIds.contains(line.roleId))
          line.copyWith(
            emotion: videoExpressions.contains(line.emotion)
                ? line.emotion
                : '平静',
          ),
    ];
    _blocking = _reconcileBlocking(
      initial?.blocking ??
          VideoBlocking(
            cameraX: 50,
            cameraY: 88,
            cameraFacing: '上',
            fov: 60,
            subjects: const [],
          ),
    );
    _selectedSubjectId = _roleIds.contains(_primaryRoleId)
        ? _primaryRoleId
        : _roleIds.first;
    _title = TextEditingController(
      text:
          initial?.title ??
          '${widget.scenes.firstWhere((item) => item.id == _sceneId).name} · 新镜头',
    );
    _duration = TextEditingController(text: '${initial?.durationSec ?? 3}');
    _cameraPosition = TextEditingController(
      text: initial?.cameraPosition ?? '人物正前方平视机位，距离约 3 米',
    );
    _action = TextEditingController(
      text: initial?.action ?? '角色进入画面，停顿观察后完成一个明确动作。',
    );
    _expressionCue = TextEditingController(
      text: initial?.expressionCue ?? '$_expression，眼神保持明确方向。',
    );
    _sound = TextEditingController(text: initial?.sound ?? '环境声铺底，对白清晰靠前。');
    _lighting = TextEditingController(
      text: initial?.lighting ?? '人物面部补亮，保持与背景的光比层次。',
    );
    _note = TextEditingController(text: initial?.note ?? '');
  }

  @override
  void dispose() {
    _title.dispose();
    _duration.dispose();
    _cameraPosition.dispose();
    _action.dispose();
    _expressionCue.dispose();
    _sound.dispose();
    _lighting.dispose();
    _note.dispose();
    super.dispose();
  }

  VideoBlocking _reconcileBlocking(VideoBlocking source) {
    final byRole = {for (final item in source.subjects) item.roleId: item};
    final subjects = <VideoBlockingSubject>[];
    final ordered = widget.roles.where((role) => _roleIds.contains(role.id));
    for (var i = 0; i < ordered.length; i++) {
      final role = ordered.elementAt(i);
      final existing = byRole[role.id];
      subjects.add(
        existing?.copyWith(
              x: existing.x.clamp(0, 100),
              y: existing.y.clamp(0, 100),
              facing: videoDirections.contains(existing.facing)
                  ? existing.facing
                  : '下',
            ) ??
            VideoBlockingSubject(
              roleId: role.id,
              x: (44 + i * 18).clamp(0, 100),
              y: 50 + (i.isOdd ? 8 : 0),
              facing: i == 0 ? '下' : '左下',
              movement: '',
            ),
      );
    }
    return source.copyWith(
      cameraX: source.cameraX.clamp(0, 100),
      cameraY: source.cameraY.clamp(0, 100),
      cameraFacing: videoDirections.contains(source.cameraFacing)
          ? source.cameraFacing
          : '上',
      fov: source.fov.clamp(25, 110),
      subjects: subjects,
    );
  }

  void _toggleRole(String roleId, bool selected) {
    if (selected) {
      if (_roleIds.length >= 6 || _roleIds.contains(roleId)) return;
      _roleIds.add(roleId);
    } else {
      if (_roleIds.length <= 1) {
        _showMessage('镜头至少需要保留一个角色');
        return;
      }
      _roleIds.remove(roleId);
      if (_primaryRoleId == roleId) {
        _primaryRoleId = _roleIds.first;
      }
      if (_selectedSubjectId == roleId) {
        _selectedSubjectId = _primaryRoleId;
      }
      _dialogue = _dialogue.where((line) => line.roleId != roleId).toList();
    }
    setState(() {
      _blocking = _reconcileBlocking(_blocking);
      if (!_roleIds.contains(_selectedSubjectId)) {
        _selectedSubjectId = _primaryRoleId;
      }
      if (_primaryRoleId != _roleIds.first &&
          !_roleIds.contains(_primaryRoleId)) {
        _primaryRoleId = _roleIds.first;
      }
    });
  }

  void _setPrimaryRole(String? roleId) {
    if (roleId == null || !_roleIds.contains(roleId)) return;
    setState(() {
      _primaryRoleId = roleId;
      _selectedSubjectId = roleId;
    });
  }

  void _updateCamera(int x, int y) {
    setState(() {
      _blocking = _blocking.copyWith(cameraX: x, cameraY: y);
    });
  }

  void _updateSubject(String roleId, int x, int y) {
    setState(() {
      _blocking = _blocking.copyWith(
        subjects: [
          for (final item in _blocking.subjects)
            if (item.roleId == roleId) item.copyWith(x: x, y: y) else item,
        ],
      );
    });
  }

  void _updateSubjectFacing(String facing) {
    final roleId = _selectedSubjectId;
    if (roleId == null) return;
    setState(() {
      _blocking = _blocking.copyWith(
        subjects: [
          for (final item in _blocking.subjects)
            if (item.roleId == roleId) item.copyWith(facing: facing) else item,
        ],
      );
    });
  }

  void _updateSubjectMovement(String movement) {
    final roleId = _selectedSubjectId;
    if (roleId == null) return;
    _blocking = _blocking.copyWith(
      subjects: [
        for (final item in _blocking.subjects)
          if (item.roleId == roleId)
            item.copyWith(movement: movement)
          else
            item,
      ],
    );
  }

  Future<void> _editDialogue([int? index]) async {
    final selectedRoles = [
      for (final role in widget.roles)
        if (_roleIds.contains(role.id)) role,
    ];
    final line = await AppBottomSheet.show<VideoDialogueLine>(
      context: context,
      builder: (_) => _DialogueEditorSheet(
        roles: selectedRoles,
        initial: index == null ? null : _dialogue[index],
        shotId: widget.initial?.id ?? 'new_shot',
        defaultIndex: _dialogue.length,
      ),
    );
    if (line == null) return;
    setState(() {
      if (index == null) {
        _dialogue = [..._dialogue, line];
      } else {
        _dialogue = [
          for (var i = 0; i < _dialogue.length; i++)
            if (i == index) line else _dialogue[i],
        ];
      }
    });
  }

  void _removeDialogue(int index) {
    setState(() {
      _dialogue = [
        for (var i = 0; i < _dialogue.length; i++)
          if (i != index) _dialogue[i],
      ];
    });
  }

  void _save() {
    final title = _title.text.trim().isEmpty ? '未命名镜头' : _title.text.trim();
    final duration = int.tryParse(_duration.text.trim());
    if (duration == null || duration < 1 || duration > 60) {
      setState(() => _error = '镜头时长必须在 1 到 60 秒之间');
      return;
    }
    if (_cameraPosition.text.trim().isEmpty) {
      setState(() => _error = '请填写机位说明');
      return;
    }
    if (_action.text.trim().isEmpty) {
      setState(() => _error = '请填写角色动作');
      return;
    }
    if (_expressionCue.text.trim().isEmpty) {
      setState(() => _error = '请填写表情与表演提示');
      return;
    }
    final shot = VideoShot(
      id:
          widget.initial?.id ??
          'vsh_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
      sceneId: _sceneId,
      title: title,
      roleIds: _roleIds.toList(),
      primaryRoleId: _primaryRoleId,
      durationSec: duration,
      shotSize: _shotSize,
      cameraAngle: _cameraAngle,
      cameraMovement: _cameraMovement,
      focalLength: _focalLength,
      cameraPosition: _cameraPosition.text.trim(),
      blocking: _reconcileBlocking(_blocking),
      action: _action.text.trim(),
      expression: _expression,
      expressionCue: _expressionCue.text.trim(),
      dialogue: _dialogue,
      sound: _sound.text.trim(),
      lighting: _lighting.text.trim(),
      note: _note.text.trim(),
      plannedTakes: _plannedTakes,
      completedTakes: _completedTakes.clamp(0, _plannedTakes),
      checked: _checked,
    );
    Navigator.of(context).pop(shot);
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final roleMap = {for (final role in widget.roles) role.id: role};
    final selectedSubject = _blocking.subjects
        .where((item) => item.roleId == _selectedSubjectId)
        .firstOrNull;
    final selectedRole = selectedSubject == null
        ? null
        : roleMap[selectedSubject.roleId];
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          VideoEditorHeader(
            title: widget.initial == null ? '添加视频镜头' : '编辑视频镜头',
            subtitle: '机位站位、运镜、台词表情与拍摄计数',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          _ShotSection(
            icon: Icons.movie_creation_outlined,
            title: '镜头与场景',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _title,
                  maxLength: 100,
                  decoration: const InputDecoration(
                    labelText: '镜头标题',
                    prefixIcon: Icon(Icons.title_rounded),
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Expanded(
                      child: _VideoDropdown<String>(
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
                    SizedBox(
                      width: 112,
                      child: TextField(
                        controller: _duration,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: '时长',
                          suffixText: '秒',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                const _GroupLabel('出镜角色（可多选）'),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final role in widget.roles)
                      FilterChip(
                        label: Text(role.name),
                        selected: _roleIds.contains(role.id),
                        onSelected: (value) => _toggleRole(role.id, value),
                      ),
                  ],
                ),
                const SizedBox(height: 11),
                _VideoDropdown<String>(
                  label: '主角色',
                  value: _primaryRoleId,
                  items: [
                    for (final role in widget.roles)
                      if (_roleIds.contains(role.id))
                        DropdownMenuItem(
                          value: role.id,
                          child: Text(role.name),
                        ),
                  ],
                  onChanged: _setPrimaryRole,
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _ShotSection(
            icon: Icons.video_camera_back_outlined,
            title: '机位、景别与站位',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const _GroupLabel('景别'),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final value in videoShotSizes)
                      ChoiceChip(
                        label: Text(value),
                        selected: _shotSize == value,
                        onSelected: (_) => setState(() => _shotSize = value),
                      ),
                  ],
                ),
                const SizedBox(height: 13),
                Row(
                  children: [
                    Expanded(
                      child: _VideoDropdown<String>(
                        label: '机位角度',
                        value: _cameraAngle,
                        items: [
                          for (final value in videoCameraAngles)
                            DropdownMenuItem(value: value, child: Text(value)),
                        ],
                        onChanged: (value) =>
                            setState(() => _cameraAngle = value!),
                      ),
                    ),
                    const SizedBox(width: 9),
                    Expanded(
                      child: _VideoDropdown<int>(
                        label: '焦段',
                        value: _focalLength,
                        items: [
                          for (final value in videoFocalLengths)
                            DropdownMenuItem(
                              value: value,
                              child: Text('$value mm'),
                            ),
                        ],
                        onChanged: (value) =>
                            setState(() => _focalLength = value!),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 13),
                const _GroupLabel('运镜方式'),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final value in videoCameraMovements)
                      ChoiceChip(
                        label: Text(value),
                        selected: _cameraMovement == value,
                        onSelected: (_) =>
                            setState(() => _cameraMovement = value),
                      ),
                  ],
                ),
                const SizedBox(height: 13),
                TextField(
                  controller: _cameraPosition,
                  maxLength: 300,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: '机位说明',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 8),
                const _GroupLabel('站位图（俯视图）'),
                const SizedBox(height: 8),
                VideoBlockingStage(
                  blocking: _blocking,
                  roles: widget.roles,
                  palette: const ['#D9CBB4', '#728184', '#D26945'],
                  height: 218,
                  interactive: true,
                  selectedRoleId: _selectedSubjectId,
                  mode: _blockingMode,
                  onCameraChanged: _updateCamera,
                  onSubjectChanged: _updateSubject,
                ),
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainer,
                    borderRadius: BorderRadius.circular(13),
                  ),
                  child: Row(
                    children: [
                      _ModeButton(
                        icon: Icons.videocam_outlined,
                        label: '移动机位',
                        selected: _blockingMode == BlockingEditMode.camera,
                        onTap: () => setState(
                          () => _blockingMode = BlockingEditMode.camera,
                        ),
                      ),
                      _ModeButton(
                        icon: Icons.open_with_rounded,
                        label: '移动角色',
                        selected: _blockingMode == BlockingEditMode.subject,
                        onTap: () => setState(
                          () => _blockingMode = BlockingEditMode.subject,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                if (_blockingMode == BlockingEditMode.camera) ...[
                  Row(
                    children: [
                      Expanded(
                        child: _VideoDropdown<String>(
                          label: '镜头朝向',
                          value: _blocking.cameraFacing,
                          items: [
                            for (final value in videoDirections)
                              DropdownMenuItem(
                                value: value,
                                child: Text(value),
                              ),
                          ],
                          onChanged: (value) => setState(
                            () => _blocking = _blocking.copyWith(
                              cameraFacing: value!,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 9,
                        ),
                        decoration: BoxDecoration(
                          color: scheme.surfaceContainer,
                          borderRadius: BorderRadius.circular(13),
                        ),
                        child: Text(
                          '机位 ${_blocking.cameraX},${_blocking.cameraY}',
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      const Text(
                        '视野角度',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                      Expanded(
                        child: Slider(
                          value: _blocking.fov.toDouble(),
                          min: 25,
                          max: 110,
                          divisions: 85,
                          label: '${_blocking.fov}°',
                          onChanged: (value) => setState(
                            () => _blocking = _blocking.copyWith(
                              fov: value.round(),
                            ),
                          ),
                        ),
                      ),
                      SizedBox(
                        width: 38,
                        child: Text(
                          '${_blocking.fov}°',
                          textAlign: TextAlign.right,
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ),
                  Text(
                    '点击或拖动站位画布调整机位，浅色扇形表示当前视野。',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                    ),
                  ),
                ] else ...[
                  Wrap(
                    spacing: 7,
                    runSpacing: 7,
                    children: [
                      for (final role in widget.roles)
                        if (_roleIds.contains(role.id))
                          ChoiceChip(
                            label: Text(role.name),
                            selected: _selectedSubjectId == role.id,
                            onSelected: (_) =>
                                setState(() => _selectedSubjectId = role.id),
                          ),
                    ],
                  ),
                  if (selectedSubject != null) ...[
                    const SizedBox(height: 11),
                    _VideoDropdown<String>(
                      label: '${selectedRole?.name ?? '角色'}的朝向',
                      value: selectedSubject.facing,
                      items: [
                        for (final value in videoDirections)
                          DropdownMenuItem(value: value, child: Text(value)),
                      ],
                      onChanged: (value) {
                        if (value != null) _updateSubjectFacing(value);
                      },
                    ),
                    const SizedBox(height: 10),
                    TextFormField(
                      key: ValueKey('movement-${selectedSubject.roleId}'),
                      initialValue: selectedSubject.movement,
                      maxLength: 160,
                      onChanged: _updateSubjectMovement,
                      decoration: const InputDecoration(
                        labelText: '走位 / 移动说明',
                        hintText: '例如：向画面中心靠近半步',
                      ),
                    ),
                    Text(
                      '点击站位画布移动「${selectedRole?.name ?? '角色'}」，当前位置 ${selectedSubject.x},${selectedSubject.y}。',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          _ShotSection(
            icon: Icons.record_voice_over_outlined,
            title: '动作、表情与台词',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _VideoDropdown<String>(
                  label: '表情',
                  value: _expression,
                  items: [
                    for (final value in videoExpressions)
                      DropdownMenuItem(value: value, child: Text(value)),
                  ],
                  onChanged: (value) => setState(() => _expression = value!),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _action,
                  maxLength: 600,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: '角色动作',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 4),
                TextField(
                  controller: _expressionCue,
                  maxLength: 300,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: '表情 / 表演提示',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '台词（${_dialogue.length}/8）',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _dialogue.length >= 8
                          ? null
                          : () => _editDialogue(),
                      icon: const Icon(Icons.add_rounded, size: 17),
                      label: const Text('添加台词'),
                    ),
                  ],
                ),
                if (_dialogue.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(13),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainer.withValues(alpha: 0.65),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      '当前镜头没有台词，可点击上方按钮添加角色台词。',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 12,
                      ),
                    ),
                  )
                else
                  for (var i = 0; i < _dialogue.length; i++) ...[
                    if (i > 0) const SizedBox(height: 7),
                    _DialogueCard(
                      line: _dialogue[i],
                      roleName: roleMap[_dialogue[i].roleId]?.name ?? '角色',
                      onEdit: () => _editDialogue(i),
                      onDelete: () => _removeDialogue(i),
                    ),
                  ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          _ShotSection(
            icon: Icons.graphic_eq_rounded,
            title: '声音、灯光与备注',
            child: Column(
              children: [
                TextField(
                  controller: _sound,
                  maxLength: 400,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: '声音设计',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 4),
                TextField(
                  controller: _lighting,
                  maxLength: 300,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: '灯光说明',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 4),
                TextField(
                  controller: _note,
                  maxLength: 600,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: '现场备注',
                    alignLabelWithHint: true,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _ShotSection(
            icon: Icons.filter_2_outlined,
            title: '拍摄计数',
            child: Column(
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        '计划拍摄条数',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    _TakeStepper(
                      value: _plannedTakes,
                      min: 1,
                      max: 5,
                      onChanged: (value) => setState(() {
                        _plannedTakes = value;
                        if (_completedTakes > value) _completedTakes = value;
                      }),
                    ),
                  ],
                ),
                const SizedBox(height: 11),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        '已完成条数',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    _TakeStepper(
                      value: _completedTakes,
                      min: 0,
                      max: _plannedTakes,
                      onChanged: (value) =>
                          setState(() => _completedTakes = value),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _checked,
                  onChanged: (value) => setState(() => _checked = value),
                  title: const Text(
                    '标记镜头已完成',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 16),
          LoadingButton(
            label: '保存视频镜头',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}

class _DialogueEditorSheet extends StatefulWidget {
  const _DialogueEditorSheet({
    required this.roles,
    required this.initial,
    required this.shotId,
    required this.defaultIndex,
  });

  final List<VideoRole> roles;
  final VideoDialogueLine? initial;
  final String shotId;
  final int defaultIndex;

  @override
  State<_DialogueEditorSheet> createState() => _DialogueEditorSheetState();
}

class _DialogueEditorSheetState extends State<_DialogueEditorSheet> {
  late String _roleId =
      widget.initial != null &&
          widget.roles.any((item) => item.id == widget.initial!.roleId)
      ? widget.initial!.roleId
      : widget.roles.first.id;
  late String _emotion = videoExpressions.contains(widget.initial?.emotion)
      ? widget.initial!.emotion
      : '平静';
  late final _text = TextEditingController(text: widget.initial?.text ?? '');
  late final _delivery = TextEditingController(
    text: widget.initial?.delivery ?? '',
  );
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    _delivery.dispose();
    super.dispose();
  }

  void _save() {
    final text = _text.text.trim();
    if (text.isEmpty) {
      setState(() => _error = '请输入台词内容');
      return;
    }
    Navigator.of(context).pop(
      VideoDialogueLine(
        id:
            widget.initial?.id ??
            'dlg_${widget.shotId}_${widget.defaultIndex + 1}_${DateTime.now().millisecondsSinceEpoch}',
        roleId: _roleId,
        text: text,
        emotion: _emotion,
        delivery: _delivery.text.trim(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 26),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          VideoEditorHeader(
            title: widget.initial == null ? '添加台词' : '编辑台词',
            subtitle: '角色、内容、情绪与表演语气',
            onClose: () => Navigator.of(context).pop(),
          ),
          const SizedBox(height: 16),
          _VideoDropdown<String>(
            label: '说话角色',
            value: _roleId,
            items: [
              for (final role in widget.roles)
                DropdownMenuItem(value: role.id, child: Text(role.name)),
            ],
            onChanged: (value) => setState(() => _roleId = value!),
          ),
          const SizedBox(height: 13),
          TextField(
            controller: _text,
            maxLength: 500,
            maxLines: 4,
            autofocus: true,
            decoration: const InputDecoration(
              labelText: '台词内容',
              alignLabelWithHint: true,
              prefixIcon: Icon(Icons.format_quote_rounded),
            ),
          ),
          const SizedBox(height: 8),
          const Text('表达情绪', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 7),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final value in videoExpressions)
                ChoiceChip(
                  label: Text(value),
                  selected: _emotion == value,
                  onSelected: (_) => setState(() => _emotion = value),
                ),
            ],
          ),
          const SizedBox(height: 13),
          TextField(
            controller: _delivery,
            maxLength: 180,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: '表演 / 语气提示',
              hintText: '例如：压低声音，停顿半拍',
              alignLabelWithHint: true,
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 14),
          LoadingButton(
            label: '保存台词',
            icon: Icons.check_rounded,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}

class _DialogueCard extends StatelessWidget {
  const _DialogueCard({
    required this.line,
    required this.roleName,
    required this.onEdit,
    required this.onDelete,
  });

  final VideoDialogueLine line;
  final String roleName;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer.withValues(alpha: 0.62),
        borderRadius: BorderRadius.circular(13),
        border: Border.all(color: scheme.outlineVariant),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 34,
            height: 34,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.12),
              shape: BoxShape.circle,
            ),
            child: Icon(
              Icons.record_voice_over_rounded,
              size: 17,
              color: scheme.primary,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        roleName,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                    AppPill(label: line.emotion, color: scheme.primary),
                  ],
                ),
                const SizedBox(height: 5),
                Text(
                  line.text,
                  style: const TextStyle(fontSize: 13, height: 1.5),
                ),
                if (line.delivery.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    '表演：${line.delivery}',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                    ),
                  ),
                ],
              ],
            ),
          ),
          Column(
            children: [
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 18),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: onDelete,
                icon: Icon(
                  Icons.delete_outline_rounded,
                  size: 18,
                  color: scheme.error,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ShotSection extends StatelessWidget {
  const _ShotSection({
    required this.icon,
    required this.title,
    required this.child,
  });

  final IconData icon;
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: scheme.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: Icon(icon, size: 18, color: scheme.primary),
              ),
              const SizedBox(width: 10),
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 15,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          child,
        ],
      ),
    );
  }
}

class _GroupLabel extends StatelessWidget {
  const _GroupLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(label, style: const TextStyle(fontWeight: FontWeight.w700));
  }
}

class _VideoDropdown<T> extends StatelessWidget {
  const _VideoDropdown({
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

class _ModeButton extends StatelessWidget {
  const _ModeButton({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 190),
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: selected ? scheme.surface : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 16,
                color: selected ? scheme.primary : scheme.onSurfaceVariant,
              ),
              const SizedBox(width: 5),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                  color: selected ? scheme.primary : scheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TakeStepper extends StatelessWidget {
  const _TakeStepper({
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
