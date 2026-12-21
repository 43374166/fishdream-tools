import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/widgets/premium_widgets.dart';
import '../data/photo_plan_models.dart';
import '../utils/plan_conditions.dart';
import 'plan_select_field.dart';

class PhotoGenerateSheet extends StatefulWidget {
  const PhotoGenerateSheet({super.key});

  @override
  State<PhotoGenerateSheet> createState() => _PhotoGenerateSheetState();
}

class _PhotoGenerateSheetState extends State<PhotoGenerateSheet> {
  final _topic = TextEditingController();
  final _story = TextEditingController();
  final _weather = TextEditingController(text: '晴朗');
  final _scenePreference = TextEditingController();
  final _mood = TextEditingController();
  final _theme = TextEditingController(text: '电影感纪实');
  final _wardrobe = TextEditingController();
  final _props = TextEditingController();
  final _duration = TextEditingController(text: '2 小时');
  final _customAction = TextEditingController();
  final _customAngle = TextEditingController();
  final _customFocal = TextEditingController();
  final List<TextEditingController> _characterNames = [TextEditingController()];
  final List<String> _characterGenders = ['女'];

  int _peopleCount = 1;
  String _timePeriod = '午后';
  final Set<String> _actions = {};
  final Set<String> _angles = {'远景', '中景', '近景', '特写'};
  final Set<int> _focalLengths = {};
  String? _error;

  @override
  void dispose() {
    _topic.dispose();
    _story.dispose();
    _weather.dispose();
    _scenePreference.dispose();
    _mood.dispose();
    _theme.dispose();
    _wardrobe.dispose();
    _props.dispose();
    _duration.dispose();
    _customAction.dispose();
    _customAngle.dispose();
    _customFocal.dispose();
    for (final controller in _characterNames) {
      controller.dispose();
    }
    super.dispose();
  }

  void _setPeopleCount(int count) {
    final next = count.clamp(1, 6);
    if (next == _peopleCount) return;
    setState(() {
      while (_characterNames.length < next) {
        _characterNames.add(TextEditingController());
        _characterGenders.add('女');
      }
      while (_characterNames.length > next) {
        _characterNames.removeLast().dispose();
        _characterGenders.removeLast();
      }
      _peopleCount = next;
    });
  }

  void _addCustomPreference({required bool action}) {
    final controller = action ? _customAction : _customAngle;
    final target = action ? _actions : _angles;
    final value = controller.text.trim();
    if (value.isEmpty || target.length >= 8) return;
    setState(() {
      target.add(value);
      controller.clear();
    });
  }

  void _toggleFocal(int value) {
    setState(() {
      if (_focalLengths.contains(value)) {
        _focalLengths.remove(value);
      } else if (_focalLengths.length < 8) {
        _focalLengths.add(value);
      }
    });
  }

  void _addCustomFocal() {
    final value = int.tryParse(_customFocal.text.trim());
    if (value == null || value < minFocalLength || value > maxFocalLength) {
      setState(
        () => _error = '请输入 $minFocalLength–${maxFocalLength}mm 之间的镜头焦段',
      );
      return;
    }
    if (_focalLengths.length >= 8 && !_focalLengths.contains(value)) {
      setState(() => _error = '可用焦段最多选择 8 项');
      return;
    }
    setState(() {
      _focalLengths.add(value);
      _customFocal.clear();
      _error = null;
    });
  }

  void _submit() {
    final topic = _topic.text.trim();
    if (topic.length < 2) {
      setState(() => _error = '请输入至少 2 个字的拍摄主题');
      return;
    }
    final pendingFocalText = _customFocal.text.trim();
    int? pendingFocal;
    if (pendingFocalText.isNotEmpty) {
      pendingFocal = int.tryParse(pendingFocalText);
      if (pendingFocal == null ||
          pendingFocal < minFocalLength ||
          pendingFocal > maxFocalLength) {
        setState(
          () => _error = '请输入 $minFocalLength–${maxFocalLength}mm 之间的镜头焦段',
        );
        return;
      }
      if (_focalLengths.length >= 8 && !_focalLengths.contains(pendingFocal)) {
        setState(() => _error = '可用焦段最多选择 8 项');
        return;
      }
    }
    final focals = <int>{..._focalLengths};
    if (pendingFocal != null) focals.add(pendingFocal);
    final input = PhotoGenerateInput(
      topic: topic,
      story: _story.text.trim(),
      season: currentSeason(),
      weather: _weather.text.trim().isEmpty ? '晴朗' : _weather.text.trim(),
      timePeriod: _timePeriod,
      characters: [
        for (var i = 0; i < _peopleCount; i++)
          PhotoCharacterInput(
            name: _characterNames[i].text.trim(),
            gender: _characterGenders[i],
          ),
      ],
      peopleCount: _peopleCount,
      duration: _duration.text.trim().isEmpty ? '2 小时' : _duration.text.trim(),
      scenePreference: _scenePreference.text.trim(),
      mood: _mood.text.trim(),
      theme: _theme.text.trim().isEmpty ? '电影感纪实' : _theme.text.trim(),
      wardrobe: _wardrobe.text.trim(),
      props: _props.text.trim(),
      actions: expandPhotoPostureActions(_actions),
      angles: _angles.toList(),
      focalLengths: focals.toList(),
    );
    Navigator.of(context).pop(input);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '生成故事感拍照策划',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '填写故事条件，AI 或本地模板会生成完整角色、场景与镜头',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _FormSection(
            icon: Icons.auto_stories_outlined,
            title: '故事主题',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _topic,
                  autofocus: false,
                  maxLength: 80,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    labelText: '拍摄主题',
                    hintText: '例如：夏日海边的告别、校园毕业季',
                    prefixIcon: Icon(Icons.lightbulb_outline_rounded),
                  ),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _story,
                  maxLength: 800,
                  minLines: 3,
                  maxLines: 5,
                  textInputAction: TextInputAction.newline,
                  decoration: const InputDecoration(
                    labelText: '剧情设定（可选）',
                    alignLabelWithHint: true,
                    hintText: '大概写一下故事即可，例如：女生放学后在老街等朋友，两人沿着旧街走到海边，在日落时告别。',
                    helperText: '填写后 AI 会严格按你的剧情拆解，不会自行改主线',
                    helperMaxLines: 2,
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        '拍摄人数',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    _CountStepper(
                      value: _peopleCount,
                      min: 1,
                      max: 6,
                      onChange: _setPeopleCount,
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.wb_cloudy_outlined,
            title: '环境与时间',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 11,
                        ),
                        decoration: BoxDecoration(
                          color: scheme.primary.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(
                            color: scheme.primary.withValues(alpha: 0.18),
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              Icons.eco_outlined,
                              size: 19,
                              color: scheme.primary,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '当前季节 · ${currentSeason()}',
                                    style: TextStyle(
                                      color: scheme.primary,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '根据设备当前日期自动计算，无需手动选择',
                                    style: TextStyle(
                                      color: scheme.onSurfaceVariant,
                                      fontSize: 10.5,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 13),
                TextField(
                  controller: _weather,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: '天气',
                    prefixIcon: Icon(Icons.sunny_snowing),
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final weather in weatherPresets)
                      ChoiceChip(
                        label: Text(weather),
                        selected: _weather.text.trim() == weather,
                        onSelected: (_) =>
                            setState(() => _weather.text = weather),
                      ),
                  ],
                ),
                const SizedBox(height: 15),
                const Text(
                  '时间段',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final period in timePeriodPresets)
                      ChoiceChip(
                        label: Text(period),
                        selected: _timePeriod == period,
                        onSelected: (_) => setState(() => _timePeriod = period),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.people_alt_outlined,
            title: '角色设定',
            child: Column(
              children: [
                for (var i = 0; i < _peopleCount; i++) ...[
                  if (i > 0) const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        flex: 5,
                        child: TextField(
                          controller: _characterNames[i],
                          maxLength: 60,
                          decoration: InputDecoration(
                            labelText: '角色 ${i + 1} 姓名',
                            counterText: '',
                            prefixIcon: const Icon(
                              Icons.person_outline_rounded,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        flex: 3,
                        child: PlanSelectField<String>(
                          label: '性别',
                          value: _characterGenders[i],
                          items: [
                            for (final gender in genderOptions)
                              DropdownMenuItem(
                                value: gender,
                                child: Text(gender),
                              ),
                          ],
                          onChanged: (value) {
                            if (value != null) {
                              setState(() => _characterGenders[i] = value);
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.palette_outlined,
            title: '风格与画面',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _theme,
                  maxLength: 120,
                  decoration: const InputDecoration(
                    labelText: '视觉风格',
                    prefixIcon: Icon(Icons.auto_awesome_outlined),
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 7),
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
                const SizedBox(height: 12),
                TextField(
                  controller: _scenePreference,
                  maxLength: 300,
                  decoration: const InputDecoration(
                    labelText: '场景偏好',
                    hintText: '海边、老街、天台，用顿号或逗号分隔',
                    prefixIcon: Icon(Icons.landscape_outlined),
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _wardrobe,
                        maxLength: 400,
                        decoration: const InputDecoration(
                          labelText: '服装',
                          hintText: '白衬衫、风衣...',
                          counterText: '',
                        ),
                      ),
                    ),
                    const SizedBox(width: 9),
                    Expanded(
                      child: TextField(
                        controller: _props,
                        maxLength: 400,
                        decoration: const InputDecoration(
                          labelText: '道具',
                          hintText: '相机、雨伞...',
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
                        controller: _mood,
                        maxLength: 200,
                        decoration: const InputDecoration(
                          labelText: '情绪关键词',
                          hintText: '克制、期待、松弛',
                          counterText: '',
                        ),
                      ),
                    ),
                    const SizedBox(width: 9),
                    SizedBox(
                      width: 112,
                      child: TextField(
                        controller: _duration,
                        maxLength: 50,
                        decoration: const InputDecoration(
                          labelText: '时长',
                          counterText: '',
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.accessibility_new_rounded,
            title: '姿势偏好',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '站、蹲、坐、运动（运动包含跑、跳等动态姿势），可多选。',
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 11.5,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 9),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final movement in photoPosturePresets)
                      FilterChip(
                        label: Text(movement),
                        selected: _actions.contains(movement),
                        onSelected: (selected) => setState(() {
                          if (selected) {
                            if (_actions.length < 8) _actions.add(movement);
                          } else {
                            _actions.remove(movement);
                          }
                        }),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                _AddPreferenceField(
                  controller: _customAction,
                  hint: '添加自定义动作，例如“回头看向镜头”',
                  onAdd: () => _addCustomPreference(action: true),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.photo_camera_outlined,
            title: '拍摄角度偏好',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final angle in anglePresets)
                      FilterChip(
                        label: Text(angle),
                        selected: _angles.contains(angle),
                        onSelected: (selected) => setState(() {
                          if (selected) {
                            if (_angles.length < 8) _angles.add(angle);
                          } else {
                            _angles.remove(angle);
                          }
                        }),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                _AddPreferenceField(
                  controller: _customAngle,
                  hint: '添加自定义角度，例如“低机位仰拍 45°”',
                  onAdd: () => _addCustomPreference(action: false),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _FormSection(
            icon: Icons.camera_outlined,
            title: '可用镜头焦段',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '可选：选择或输入你实际拥有的焦段，生成时只使用这些焦段；不选则使用默认搭配。',
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 11.5,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final focal in focalLengths)
                      FilterChip(
                        label: Text('$focal mm'),
                        selected: _focalLengths.contains(focal),
                        onSelected: (_) => _toggleFocal(focal),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      child: TextField(
                        key: const ValueKey('generate-custom-focal-input'),
                        controller: _customFocal,
                        keyboardType: TextInputType.number,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        maxLength: 4,
                        onSubmitted: (_) => _addCustomFocal(),
                        decoration: const InputDecoration(
                          labelText: '自定义焦段',
                          hintText: '例如 28、40、70',
                          suffixText: 'mm',
                          counterText: '',
                          prefixIcon: Icon(Icons.camera_outlined),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filledTonal(
                      tooltip: '添加焦段',
                      onPressed: _addCustomFocal,
                      icon: const Icon(Icons.add_rounded),
                    ),
                  ],
                ),
                if (_focalLengths.any(
                  (value) => !focalLengths.contains(value),
                )) ...[
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 7,
                    runSpacing: 7,
                    children: [
                      for (final custom in _focalLengths.where(
                        (value) => !focalLengths.contains(value),
                      ))
                        InputChip(
                          label: Text('${custom}mm'),
                          selected: true,
                          showCheckmark: false,
                          onDeleted: () =>
                              setState(() => _focalLengths.remove(custom)),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 18),
          LoadingButton(
            label: '生成拍摄策划',
            icon: Icons.auto_awesome_rounded,
            onPressed: _submit,
          ),
          const SizedBox(height: 8),
          Text(
            'AI 不可用时会自动降级为本地结构化模板，不消耗 AI 次数',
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

class _FormSection extends StatelessWidget {
  const _FormSection({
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

class _CountStepper extends StatelessWidget {
  const _CountStepper({
    required this.value,
    required this.min,
    required this.max,
    required this.onChange,
  });

  final int value;
  final int min;
  final int max;
  final ValueChanged<int> onChange;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            visualDensity: VisualDensity.compact,
            onPressed: value > min ? () => onChange(value - 1) : null,
            icon: const Icon(Icons.remove_rounded, size: 18),
          ),
          SizedBox(
            width: 26,
            child: Text(
              '$value',
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
          IconButton(
            visualDensity: VisualDensity.compact,
            onPressed: value < max ? () => onChange(value + 1) : null,
            icon: const Icon(Icons.add_rounded, size: 18),
          ),
        ],
      ),
    );
  }
}

class _AddPreferenceField extends StatelessWidget {
  const _AddPreferenceField({
    required this.controller,
    required this.hint,
    required this.onAdd,
  });

  final TextEditingController controller;
  final String hint;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: TextField(
            controller: controller,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => onAdd(),
            decoration: InputDecoration(hintText: hint, isDense: true),
          ),
        ),
        const SizedBox(width: 8),
        IconButton.filledTonal(
          tooltip: '添加',
          onPressed: onAdd,
          icon: const Icon(Icons.add_rounded),
        ),
      ],
    );
  }
}
