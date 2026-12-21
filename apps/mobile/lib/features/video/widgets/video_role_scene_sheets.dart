import 'package:flutter/material.dart';

import '../../../core/widgets/premium_widgets.dart';
import '../../plan/utils/plan_conditions.dart';
import '../data/video_plan_models.dart';
import '../utils/video_constants.dart';

class VideoRoleEditorSheet extends StatefulWidget {
  const VideoRoleEditorSheet({super.key, this.initial});

  final VideoRole? initial;

  @override
  State<VideoRoleEditorSheet> createState() => _VideoRoleEditorSheetState();
}

class _VideoRoleEditorSheetState extends State<VideoRoleEditorSheet> {
  late final _name = TextEditingController(text: widget.initial?.name ?? '');
  late final _identity = TextEditingController(
    text: widget.initial?.identity ?? '',
  );
  late final _appearance = TextEditingController(
    text: widget.initial?.appearance ?? '',
  );
  late final _wardrobe = TextEditingController(
    text: widget.initial?.wardrobe.join('、') ?? '',
  );
  late final _props = TextEditingController(
    text: widget.initial?.props.join('、') ?? '',
  );
  late final _voiceTone = TextEditingController(
    text: widget.initial?.voiceTone ?? '',
  );
  late final _arc = TextEditingController(text: widget.initial?.arc ?? '');
  late final _emotionBeats = TextEditingController(
    text: widget.initial?.emotionBeats.join('、') ?? '平静观察、试探靠近、情绪波动、坚定行动、松弛余韵',
  );
  late String _gender = widget.initial?.gender ?? '未指定';
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _identity.dispose();
    _appearance.dispose();
    _wardrobe.dispose();
    _props.dispose();
    _voiceTone.dispose();
    _arc.dispose();
    _emotionBeats.dispose();
    super.dispose();
  }

  void _save() {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = '请输入角色名称');
      return;
    }
    if (_identity.text.trim().isEmpty) {
      setState(() => _error = '请输入角色身份');
      return;
    }
    Navigator.of(context).pop(
      VideoRole(
        id:
            widget.initial?.id ??
            'role_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
        name: _name.text.trim(),
        gender: _gender,
        identity: _identity.text.trim(),
        appearance: _appearance.text.trim(),
        wardrobe: splitPreferenceList(_wardrobe.text, limit: 10),
        props: splitPreferenceList(_props.text, limit: 10),
        voiceTone: _voiceTone.text.trim(),
        arc: _arc.text.trim(),
        emotionBeats: splitPreferenceList(_emotionBeats.text, limit: 10),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _EditorScaffold(
      title: widget.initial == null ? '添加视频角色' : '编辑视频角色',
      subtitle: '身份、外形、服装、声音与人物弧光',
      onClose: () => Navigator.of(context).pop(),
      children: [
        TextField(
          controller: _name,
          maxLength: 60,
          decoration: const InputDecoration(
            labelText: '角色姓名',
            prefixIcon: Icon(Icons.person_outline_rounded),
          ),
        ),
        const SizedBox(height: 3),
        const _FieldTitle('性别'),
        const SizedBox(height: 7),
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
          maxLength: 180,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: '角色身份',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _appearance,
          maxLength: 300,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '外形特征',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _wardrobe,
          maxLength: 400,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: '服装',
            hintText: '用顿号或逗号分隔',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _props,
          maxLength: 400,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: '道具',
            hintText: '用顿号或逗号分隔',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _voiceTone,
          maxLength: 120,
          decoration: const InputDecoration(
            labelText: '声音与语气',
            prefixIcon: Icon(Icons.record_voice_over_outlined),
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _arc,
          maxLength: 500,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '人物弧光',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _emotionBeats,
          maxLength: 400,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '情绪节拍',
            hintText: '用顿号或逗号分隔',
            alignLabelWithHint: true,
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 8),
          AppErrorBanner(message: _error!),
        ],
        const SizedBox(height: 14),
        LoadingButton(
          label: '保存角色',
          icon: Icons.check_rounded,
          onPressed: _save,
        ),
      ],
    );
  }
}

class VideoSceneEditorSheet extends StatefulWidget {
  const VideoSceneEditorSheet({super.key, this.initial});

  final VideoScene? initial;

  @override
  State<VideoSceneEditorSheet> createState() => _VideoSceneEditorSheetState();
}

class _VideoSceneEditorSheetState extends State<VideoSceneEditorSheet> {
  late final _name = TextEditingController(text: widget.initial?.name ?? '');
  late final _location = TextEditingController(
    text: widget.initial?.location ?? '',
  );
  late final _time = TextEditingController(
    text: widget.initial?.time ?? sceneTimeSlots('午后').first,
  );
  late final _weather = TextEditingController(
    text: widget.initial?.weather ?? '晴朗',
  );
  late final _atmosphere = TextEditingController(
    text: widget.initial?.atmosphere ?? '',
  );
  late final _storyBeat = TextEditingController(
    text: widget.initial?.storyBeat ?? '',
  );
  late final _actionSummary = TextEditingController(
    text: widget.initial?.actionSummary ?? '',
  );
  late final _duration = TextEditingController(
    text: '${widget.initial?.durationSec ?? 20}',
  );
  late String _intExt = widget.initial?.intExt ?? '外景';
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _location.dispose();
    _time.dispose();
    _weather.dispose();
    _atmosphere.dispose();
    _storyBeat.dispose();
    _actionSummary.dispose();
    _duration.dispose();
    super.dispose();
  }

  void _save() {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = '请输入场景名称');
      return;
    }
    if (_location.text.trim().isEmpty) {
      setState(() => _error = '请输入场景地点');
      return;
    }
    if (_storyBeat.text.trim().isEmpty) {
      setState(() => _error = '请输入场景故事节拍');
      return;
    }
    final duration = int.tryParse(_duration.text.trim())?.clamp(1, 300) ?? 20;
    Navigator.of(context).pop(
      VideoScene(
        id:
            widget.initial?.id ??
            'scene_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
        name: _name.text.trim(),
        location: _location.text.trim(),
        time: _time.text.trim(),
        weather: _weather.text.trim(),
        intExt: _intExt,
        atmosphere: _atmosphere.text.trim(),
        storyBeat: _storyBeat.text.trim(),
        actionSummary: _actionSummary.text.trim(),
        durationSec: duration,
        shotIds: widget.initial?.shotIds ?? const [],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _EditorScaffold(
      title: widget.initial == null ? '添加视频场景' : '编辑视频场景',
      subtitle: '地点、时空、内外景与场面调度',
      onClose: () => Navigator.of(context).pop(),
      children: [
        TextField(
          controller: _name,
          maxLength: 80,
          decoration: const InputDecoration(
            labelText: '场景名称',
            prefixIcon: Icon(Icons.movie_filter_outlined),
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _location,
          maxLength: 140,
          decoration: const InputDecoration(
            labelText: '场景地点',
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
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _duration,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: '场景时长',
                  suffixText: '秒',
                ),
              ),
            ),
            const SizedBox(width: 9),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: videoIntExtOptions.contains(_intExt)
                    ? _intExt
                    : '外景',
                decoration: const InputDecoration(labelText: '内外景'),
                items: [
                  for (final item in videoIntExtOptions)
                    DropdownMenuItem(value: item, child: Text(item)),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => _intExt = value);
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _atmosphere,
          maxLength: 200,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: '环境氛围',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _storyBeat,
          maxLength: 600,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '故事节拍',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _actionSummary,
          maxLength: 600,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '场面动作概要',
            alignLabelWithHint: true,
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
      ],
    );
  }
}

class VideoProjectSettingsSheet extends StatefulWidget {
  const VideoProjectSettingsSheet({super.key, required this.project});

  final VideoProjectDoc project;

  @override
  State<VideoProjectSettingsSheet> createState() =>
      _VideoProjectSettingsSheetState();
}

class _VideoProjectSettingsSheetState extends State<VideoProjectSettingsSheet> {
  late final _title = TextEditingController(text: widget.project.title);
  late final _theme = TextEditingController(text: widget.project.theme);
  late final _weather = TextEditingController(text: widget.project.weather);
  late final _timePeriod = TextEditingController(
    text: widget.project.timePeriod,
  );
  late final _duration = TextEditingController(
    text: '${widget.project.totalDurationSec}',
  );
  late final _storyPremise = TextEditingController(
    text: widget.project.storyPremise,
  );
  late final _mood = TextEditingController(text: widget.project.mood.join('、'));
  late final _lighting = TextEditingController(
    text: widget.project.lightingPlan,
  );
  late final _sound = TextEditingController(text: widget.project.soundPlan);
  late final _editing = TextEditingController(text: widget.project.editingPlan);
  late String _videoType = videoTypes.contains(widget.project.videoType)
      ? widget.project.videoType
      : '剧情短片';
  late String _aspectRatio =
      videoAspectRatios.contains(widget.project.aspectRatio)
      ? widget.project.aspectRatio
      : '9:16';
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
    _lighting.dispose();
    _sound.dispose();
    _editing.dispose();
    super.dispose();
  }

  void _save() {
    if (_title.text.trim().isEmpty) {
      setState(() => _error = '项目标题不能为空');
      return;
    }
    final seconds = int.tryParse(_duration.text.trim())?.clamp(5, 600) ?? 60;
    Navigator.of(context).pop(
      widget.project
          .copyWith(
            title: _title.text.trim(),
            videoType: _videoType,
            theme: _theme.text.trim().isEmpty ? '电影感纪实' : _theme.text.trim(),
            season: currentSeason(),
            weather: _weather.text.trim().isEmpty ? '晴朗' : _weather.text.trim(),
            timePeriod: _timePeriod.text.trim().isEmpty
                ? '午后'
                : _timePeriod.text.trim(),
            storyPremise: _storyPremise.text.trim(),
            mood: splitPreferenceList(_mood.text, limit: 10),
            totalDurationSec: seconds,
            aspectRatio: _aspectRatio,
            lightingPlan: _lighting.text.trim(),
            soundPlan: _sound.text.trim(),
            editingPlan: _editing.text.trim(),
          )
          .normalized(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return _EditorScaffold(
      title: '视频项目设定',
      subtitle: '调整类型、画幅、故事与视听语言',
      onClose: () => Navigator.of(context).pop(),
      children: [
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
        const _FieldTitle('视频类型'),
        const SizedBox(height: 7),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final type in videoTypes)
              ChoiceChip(
                label: Text(type),
                selected: _videoType == type,
                onSelected: (_) => setState(() => _videoType = type),
              ),
          ],
        ),
        const SizedBox(height: 14),
        const _FieldTitle('画幅'),
        const SizedBox(height: 7),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final ratio in videoAspectRatios)
              ChoiceChip(
                label: Text(aspectRatioLabel(ratio)),
                selected: _aspectRatio == ratio,
                onSelected: (_) => setState(() => _aspectRatio = ratio),
              ),
          ],
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _duration,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: '总时长',
                  suffixText: '秒',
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
          controller: _timePeriod,
          maxLength: 80,
          decoration: const InputDecoration(labelText: '时间段'),
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final value in timePeriodPresets)
              ChoiceChip(
                label: Text(value),
                selected: _timePeriod.text.trim() == value,
                onSelected: (_) => setState(() => _timePeriod.text = value),
              ),
          ],
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _theme,
          maxLength: 120,
          decoration: const InputDecoration(labelText: '视觉风格'),
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final value in videoStylePresets)
              ChoiceChip(
                label: Text(value),
                selected: _theme.text.trim() == value,
                onSelected: (_) => setState(() => _theme.text = value),
              ),
          ],
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _storyPremise,
          maxLength: 1400,
          maxLines: 4,
          decoration: const InputDecoration(
            labelText: '故事梗概',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _mood,
          maxLength: 240,
          decoration: const InputDecoration(
            labelText: '情绪标签',
            hintText: '用顿号或逗号分隔',
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _lighting,
          maxLength: 1400,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '灯光规划',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _sound,
          maxLength: 1400,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: '声音规划',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _editing,
          maxLength: 1800,
          maxLines: 4,
          decoration: const InputDecoration(
            labelText: '剪辑思路',
            alignLabelWithHint: true,
            hintText: '开场钩子、镜头节奏、转场、声画衔接与结尾处理',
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
    );
  }
}

class _EditorScaffold extends StatelessWidget {
  const _EditorScaffold({
    required this.title,
    required this.subtitle,
    required this.onClose,
    required this.children,
  });

  final String title;
  final String subtitle;
  final VoidCallback onClose;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          VideoEditorHeader(title: title, subtitle: subtitle, onClose: onClose),
          const SizedBox(height: 16),
          ...children,
        ],
      ),
    );
  }
}

class VideoEditorHeader extends StatelessWidget {
  const VideoEditorHeader({
    super.key,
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

class _FieldTitle extends StatelessWidget {
  const _FieldTitle(this.value);

  final String value;

  @override
  Widget build(BuildContext context) {
    return Text(value, style: const TextStyle(fontWeight: FontWeight.w700));
  }
}
