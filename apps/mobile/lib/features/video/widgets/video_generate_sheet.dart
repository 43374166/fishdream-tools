import 'package:flutter/material.dart';

import '../../../core/widgets/premium_widgets.dart';
import '../../plan/utils/plan_conditions.dart';
import '../data/video_plan_models.dart';
import '../utils/video_constants.dart';

class VideoGenerateSheet extends StatefulWidget {
  const VideoGenerateSheet({super.key});

  @override
  State<VideoGenerateSheet> createState() => _VideoGenerateSheetState();
}

class _VideoGenerateSheetState extends State<VideoGenerateSheet> {
  final _topic = TextEditingController();
  final _weather = TextEditingController(text: '晴朗');
  final _scenePreference = TextEditingController();
  final _mood = TextEditingController();
  final _theme = TextEditingController(text: '电影感纪实');
  final _wardrobe = TextEditingController();
  final _props = TextEditingController();
  final _dialogueStyle = TextEditingController(text: '自然口语、短句、贴合人物');
  final List<TextEditingController> _characterNames = [TextEditingController()];
  final List<String> _characterGenders = ['未指定'];
  int _peopleCount = 1;
  String _videoType = '剧情短片';
  int _durationSec = 60;
  String _aspectRatio = '9:16';
  String _timePeriod = '午后';
  String? _error;

  @override
  void dispose() {
    _topic.dispose();
    _weather.dispose();
    _scenePreference.dispose();
    _mood.dispose();
    _theme.dispose();
    _wardrobe.dispose();
    _props.dispose();
    _dialogueStyle.dispose();
    for (final controller in _characterNames) {
      controller.dispose();
    }
    super.dispose();
  }

  void _setPeopleCount(int next) {
    final count = next.clamp(1, 6);
    if (count == _peopleCount) return;
    setState(() {
      while (_characterNames.length < count) {
        _characterNames.add(TextEditingController());
        _characterGenders.add('未指定');
      }
      while (_characterNames.length > count) {
        _characterNames.removeLast().dispose();
        _characterGenders.removeLast();
      }
      _peopleCount = count;
    });
  }

  void _submit() {
    final topic = _topic.text.trim();
    if (topic.length < 2) {
      setState(() => _error = '请输入至少 2 个字的视频主题');
      return;
    }
    Navigator.of(context).pop(
      VideoGenerateInput(
        topic: topic,
        season: currentSeason(),
        weather: _weather.text.trim().isEmpty ? '晴朗' : _weather.text.trim(),
        timePeriod: _timePeriod,
        characters: [
          for (var i = 0; i < _peopleCount; i++)
            VideoCharacterInput(
              name: _characterNames[i].text.trim(),
              gender: _characterGenders[i],
            ),
        ],
        videoType: _videoType,
        durationSec: _durationSec,
        aspectRatio: _aspectRatio,
        peopleCount: _peopleCount,
        scenePreference: _scenePreference.text.trim(),
        mood: _mood.text.trim(),
        theme: _theme.text.trim().isEmpty ? '电影感纪实' : _theme.text.trim(),
        wardrobe: _wardrobe.text.trim(),
        props: _props.text.trim(),
        dialogueStyle: _dialogueStyle.text.trim(),
      ),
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
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '生成视频策划',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '设置故事、画幅与角色，生成含站位、台词与拍摄计数的分镜方案',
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
          _Section(
            icon: Icons.movie_filter_outlined,
            title: '视频主题与规格',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _topic,
                  maxLength: 100,
                  decoration: const InputDecoration(
                    labelText: '视频主题 / 故事或产品',
                    hintText: '例如：雨夜校园重逢短片、咖啡店 30 秒宣传片',
                    prefixIcon: Icon(Icons.lightbulb_outline_rounded),
                  ),
                ),
                const SizedBox(height: 5),
                const _Label('视频类型'),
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
                const _Label('画幅'),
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
                const _Label('目标总时长'),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final seconds in videoDurationPresets)
                      ChoiceChip(
                        label: Text(formatDuration(seconds)),
                        selected: _durationSec == seconds,
                        onSelected: (_) =>
                            setState(() => _durationSec = seconds),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _Section(
            icon: Icons.wb_cloudy_outlined,
            title: '季节、天气与时间',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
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
                      Icon(Icons.eco_outlined, size: 19, color: scheme.primary),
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
                              '根据当前日期自动计算',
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
                const SizedBox(height: 6),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final value in weatherPresets)
                      ChoiceChip(
                        label: Text(value),
                        selected: _weather.text.trim() == value,
                        onSelected: (_) =>
                            setState(() => _weather.text = value),
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                const _Label('时间段'),
                const SizedBox(height: 7),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final value in timePeriodPresets)
                      ChoiceChip(
                        label: Text(value),
                        selected: _timePeriod == value,
                        onSelected: (_) => setState(() => _timePeriod = value),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _Section(
            icon: Icons.people_alt_outlined,
            title: '角色姓名与人数',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        '出镜人数',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    _Stepper(
                      value: _peopleCount,
                      min: 1,
                      max: 6,
                      onChanged: _setPeopleCount,
                    ),
                  ],
                ),
                const SizedBox(height: 11),
                for (var i = 0; i < _peopleCount; i++) ...[
                  if (i > 0) const SizedBox(height: 9),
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
                          ),
                        ),
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        flex: 3,
                        child: DropdownButtonFormField<String>(
                          initialValue: _characterGenders[i],
                          isExpanded: true,
                          decoration: const InputDecoration(labelText: '性别'),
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
          _Section(
            icon: Icons.palette_outlined,
            title: '场景、造型与台词风格',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _scenePreference,
                  maxLength: 400,
                  decoration: const InputDecoration(
                    labelText: '场景偏好',
                    hintText: '教学楼长廊、雨夜街口、天台',
                    prefixIcon: Icon(Icons.landscape_outlined),
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _wardrobe,
                        maxLength: 400,
                        decoration: const InputDecoration(
                          labelText: '服装',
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
                          counterText: '',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _theme,
                  maxLength: 120,
                  decoration: const InputDecoration(
                    labelText: '拍摄风格',
                    prefixIcon: Icon(Icons.auto_awesome_outlined),
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final preset in videoStylePresets)
                      ChoiceChip(
                        label: Text(preset),
                        selected: _theme.text.trim() == preset,
                        onSelected: (_) => setState(() => _theme.text = preset),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _mood,
                  maxLength: 240,
                  decoration: const InputDecoration(
                    labelText: '情绪 / 氛围',
                    hintText: '克制、紧张、温柔、悬疑',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _dialogueStyle,
                  maxLength: 240,
                  decoration: const InputDecoration(
                    labelText: '台词风格',
                    hintText: '自然口语、少对白、旁白感',
                    prefixIcon: Icon(Icons.chat_bubble_outline_rounded),
                    counterText: '',
                  ),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 18),
          LoadingButton(
            label: '生成视频策划',
            icon: Icons.movie_creation_rounded,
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

class _Section extends StatelessWidget {
  const _Section({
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

class _Label extends StatelessWidget {
  const _Label(this.value);

  final String value;

  @override
  Widget build(BuildContext context) {
    return Text(value, style: const TextStyle(fontWeight: FontWeight.w700));
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({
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
            onPressed: value > min ? () => onChanged(value - 1) : null,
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
            onPressed: value < max ? () => onChanged(value + 1) : null,
            icon: const Icon(Icons.add_rounded, size: 18),
          ),
        ],
      ),
    );
  }
}
