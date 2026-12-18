import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/widgets/motion.dart';
import 'widgets/tool_components.dart';

enum _BigTextMode { staticText, scroll }

class _BigTextSettings {
  const _BigTextSettings({
    this.mainText = '欢迎光临',
    this.subText = 'WELCOME',
    this.textColorValue = 0xFFFFFFFF,
    this.backgroundColorValue = 0xFF000000,
    this.gradient = true,
    this.gradientEndValue = 0xFFFFD36E,
    this.fontSize = 86,
    this.speed = 5,
    this.mode = _BigTextMode.staticText,
    this.rotate = false,
  });

  final String mainText;
  final String subText;
  final int textColorValue;
  final int backgroundColorValue;
  final bool gradient;
  final int gradientEndValue;
  final double fontSize;
  final double speed;
  final _BigTextMode mode;
  final bool rotate;

  Color get textColor => Color(textColorValue);
  Color get backgroundColor => Color(backgroundColorValue);
  Color get gradientEndColor => Color(gradientEndValue);

  _BigTextSettings copyWith({
    String? mainText,
    String? subText,
    int? textColorValue,
    int? backgroundColorValue,
    bool? gradient,
    int? gradientEndValue,
    double? fontSize,
    double? speed,
    _BigTextMode? mode,
    bool? rotate,
  }) {
    return _BigTextSettings(
      mainText: mainText ?? this.mainText,
      subText: subText ?? this.subText,
      textColorValue: textColorValue ?? this.textColorValue,
      backgroundColorValue: backgroundColorValue ?? this.backgroundColorValue,
      gradient: gradient ?? this.gradient,
      gradientEndValue: gradientEndValue ?? this.gradientEndValue,
      fontSize: fontSize ?? this.fontSize,
      speed: speed ?? this.speed,
      mode: mode ?? this.mode,
      rotate: rotate ?? this.rotate,
    );
  }

  factory _BigTextSettings.fromJson(Map<String, dynamic> json) {
    return _BigTextSettings(
      mainText: json['mainText']?.toString() ?? '欢迎光临',
      subText: json['subText']?.toString() ?? '',
      textColorValue:
          int.tryParse(json['textColorValue']?.toString() ?? '') ?? 0xFFFFFFFF,
      backgroundColorValue:
          int.tryParse(json['backgroundColorValue']?.toString() ?? '') ??
          0xFF000000,
      gradient: json['gradient'] != false,
      gradientEndValue:
          int.tryParse(json['gradientEndValue']?.toString() ?? '') ??
          0xFFFFD36E,
      fontSize: double.tryParse(json['fontSize']?.toString() ?? '') ?? 86,
      speed: double.tryParse(json['speed']?.toString() ?? '') ?? 5,
      mode: json['mode'] == 'scroll'
          ? _BigTextMode.scroll
          : _BigTextMode.staticText,
      rotate: json['rotate'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
    'mainText': mainText,
    'subText': subText,
    'textColorValue': textColorValue,
    'backgroundColorValue': backgroundColorValue,
    'gradient': gradient,
    'gradientEndValue': gradientEndValue,
    'fontSize': fontSize,
    'speed': speed,
    'mode': mode.name,
    'rotate': rotate,
  };
}

class BigScreenTextScreen extends StatefulWidget {
  const BigScreenTextScreen({super.key});

  @override
  State<BigScreenTextScreen> createState() => _BigScreenTextScreenState();
}

class _BigScreenTextScreenState extends State<BigScreenTextScreen> {
  static const _stateKey = 'big_screen_text_v1';
  static const _textColors = [
    Color(0xFFFFFFFF),
    Color(0xFFFFE066),
    Color(0xFFFF5A5F),
    Color(0xFF4ADE80),
    Color(0xFF67E8F9),
    Color(0xFFFF9F43),
    Color(0xFFFB7185),
    Color(0xFFC4B5FD),
    Color(0xFF111827),
  ];
  static const _backgrounds = [
    Color(0xFF000000),
    Color(0xFF0B1736),
    Color(0xFF3A0B12),
    Color(0xFF0A2C1F),
    Color(0xFF2A1645),
    Color(0xFF111827),
    Color(0xFFF8FAFC),
  ];
  static const _gradientEnds = [
    Color(0xFFFFD36E),
    Color(0xFFFF7A7A),
    Color(0xFF67E8F9),
    Color(0xFF4ADE80),
    Color(0xFFC4B5FD),
    Color(0xFFFB7185),
  ];

  final _main = TextEditingController(text: '欢迎光临');
  final _sub = TextEditingController(text: 'WELCOME');
  _BigTextSettings _settings = const _BigTextSettings();
  Timer? _saveTimer;
  bool _initialized = false;

  List<(String, _BigTextSettings)> get _templates => [
    (
      '欢迎光临',
      const _BigTextSettings(
        mainText: '欢迎光临',
        subText: 'WELCOME',
        textColorValue: 0xFFFFE066,
        backgroundColorValue: 0xFF000000,
        gradientEndValue: 0xFFFF9F43,
      ),
    ),
    (
      '生日快乐',
      const _BigTextSettings(
        mainText: '生日快乐',
        subText: 'HAPPY BIRTHDAY',
        textColorValue: 0xFFFB7185,
        backgroundColorValue: 0xFF2A1645,
        gradientEndValue: 0xFFFFE066,
        speed: 4,
      ),
    ),
    (
      '正在直播',
      const _BigTextSettings(
        mainText: '正在直播',
        subText: 'LIVE · 点击关注不迷路',
        textColorValue: 0xFFFFFFFF,
        backgroundColorValue: 0xFF3A0B12,
        gradientEndValue: 0xFFFF5A5F,
        speed: 5,
      ),
    ),
    (
      '扫码关注',
      const _BigTextSettings(
        mainText: '扫码关注',
        subText: '关注鱼梦工具',
        textColorValue: 0xFF67E8F9,
        backgroundColorValue: 0xFF0B1736,
        gradientEndValue: 0xFFFFFFFF,
      ),
    ),
    (
      '加油',
      const _BigTextSettings(
        mainText: '加油！',
        subText: '你可以的',
        textColorValue: 0xFF4ADE80,
        backgroundColorValue: 0xFF0A2C1F,
        gradientEndValue: 0xFFFFE066,
      ),
    ),
    (
      '新年快乐',
      const _BigTextSettings(
        mainText: '新年快乐',
        subText: 'HAPPY NEW YEAR',
        textColorValue: 0xFFFF5A5F,
        backgroundColorValue: 0xFF2A1645,
        gradientEndValue: 0xFFFFD36E,
        speed: 4,
      ),
    ),
  ];

  @override
  void initState() {
    super.initState();
    _restore();
    _main.addListener(_onTextChanged);
    _sub.addListener(_onTextChanged);
  }

  @override
  void dispose() {
    _saveTimer?.cancel();
    _main.removeListener(_onTextChanged);
    _sub.removeListener(_onTextChanged);
    _main.dispose();
    _sub.dispose();
    super.dispose();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_stateKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        _settings = _BigTextSettings.fromJson(
          (jsonDecode(raw) as Map).cast<String, dynamic>(),
        );
        _main.text = _settings.mainText;
        _sub.text = _settings.subText;
      } catch (_) {
        // Use default settings when persisted state is invalid.
      }
    }
    if (mounted) setState(() => _initialized = true);
  }

  void _onTextChanged() {
    if (!_initialized) return;
    _update(_settings.copyWith(mainText: _main.text, subText: _sub.text));
  }

  void _update(_BigTextSettings next) {
    setState(() => _settings = next);
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 350), _save);
  }

  Future<void> _save() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_stateKey, jsonEncode(_settings.toJson()));
  }

  void _applyTemplate(_BigTextSettings template) {
    _main.text = template.mainText;
    _sub.text = template.subText;
    _settings = template;
    _update(template);
  }

  void _openFullscreen() {
    if (_settings.mainText.trim().isEmpty) {
      showToolMessage(context, '请先输入要展示的文字');
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    pushPremium(context, _BigTextDisplayPage(settings: _settings));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ToolPageScaffold(
      title: '大屏文字',
      subtitle: '输入文字、选择配色与滚动效果，进入全屏后可直接用另一台手机拍照或录制。',
      icon: Icons.text_fields_rounded,
      accent: const Color(0xFFE05286),
      badge: '全屏手持展示',
      children: [
        _BigTextPreview(settings: _settings, onOpen: _openFullscreen),
        ToolSectionCard(
          title: '快速模板',
          icon: Icons.auto_awesome_mosaic_outlined,
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final template in _templates)
                ActionChip(
                  label: Text(template.$1),
                  onPressed: () => _applyTemplate(template.$2),
                ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '文字内容',
          icon: Icons.edit_note_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _main,
                maxLength: 80,
                maxLines: 3,
                minLines: 2,
                decoration: const InputDecoration(
                  labelText: '主文字',
                  hintText: '输入要放大展示的文字',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: 4),
              TextField(
                controller: _sub,
                maxLength: 100,
                decoration: const InputDecoration(
                  labelText: '副文字（选填）',
                  hintText: '例如：愿所有美好如约而至',
                ),
              ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '配色与背景',
          icon: Icons.palette_outlined,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                '文字颜色',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 9,
                runSpacing: 9,
                children: [
                  for (final color in _textColors)
                    _ColorDot(
                      color: color,
                      selected: _settings.textColorValue == color.toARGB32(),
                      onTap: () => _update(
                        _settings.copyWith(textColorValue: color.toARGB32()),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 13),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _settings.gradient,
                onChanged: (value) =>
                    _update(_settings.copyWith(gradient: value)),
                title: const Text(
                  '渐变文字',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                ),
                subtitle: const Text('主文字使用双色渐变填充'),
              ),
              if (_settings.gradient) ...[
                const SizedBox(height: 2),
                Wrap(
                  spacing: 9,
                  runSpacing: 9,
                  children: [
                    for (final color in _gradientEnds)
                      _ColorDot(
                        color: color,
                        selected:
                            _settings.gradientEndValue == color.toARGB32(),
                        onTap: () => _update(
                          _settings.copyWith(
                            gradientEndValue: color.toARGB32(),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 15),
              const Text(
                '背景颜色',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 9,
                runSpacing: 9,
                children: [
                  for (final color in _backgrounds)
                    _ColorDot(
                      color: color,
                      selected:
                          _settings.backgroundColorValue == color.toARGB32(),
                      outlined: true,
                      onTap: () => _update(
                        _settings.copyWith(
                          backgroundColorValue: color.toARGB32(),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '展示效果',
          icon: Icons.animation_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ToolSegment<_BigTextMode>(
                value: _settings.mode,
                options: const [
                  (_BigTextMode.staticText, '静止展示'),
                  (_BigTextMode.scroll, '循环滚动'),
                ],
                onChanged: (value) => _update(_settings.copyWith(mode: value)),
              ),
              const SizedBox(height: 12),
              ToolSegment<bool>(
                value: _settings.rotate,
                options: const [(false, '竖屏展示'), (true, '横屏旋转 90°')],
                onChanged: (value) =>
                    _update(_settings.copyWith(rotate: value)),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      '文字大小',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                  Text(
                    '${_settings.fontSize.round()}',
                    style: TextStyle(
                      color: scheme.primary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
              Slider(
                value: _settings.fontSize.clamp(48, 140),
                min: 48,
                max: 140,
                divisions: 23,
                label: '${_settings.fontSize.round()}',
                onChanged: (value) => _update(
                  _settings.copyWith(fontSize: value.roundToDouble()),
                ),
              ),
              if (_settings.mode == _BigTextMode.scroll) ...[
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        '滚动速度',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    Text(
                      '${_settings.speed.round()} 档',
                      style: TextStyle(
                        color: scheme.primary,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
                Slider(
                  value: _settings.speed.clamp(1, 10),
                  min: 1,
                  max: 10,
                  divisions: 9,
                  label: '${_settings.speed.round()}',
                  onChanged: (value) =>
                      _update(_settings.copyWith(speed: value.roundToDouble())),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _BigTextPreview extends StatelessWidget {
  const _BigTextPreview({required this.settings, required this.onOpen});

  final _BigTextSettings settings;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    return ToolSectionCard(
      title: '效果预览',
      icon: Icons.phone_iphone_rounded,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: Container(
              height: 170,
              color: settings.backgroundColor,
              padding: const EdgeInsets.all(16),
              child: Center(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _GradientText(
                        text: settings.mainText.trim().isEmpty
                            ? '输入文字'
                            : settings.mainText,
                        fontSize: math.min(settings.fontSize, 88),
                        color: settings.textColor,
                        gradient: settings.gradient,
                        gradientEnd: settings.gradientEndColor,
                        align: TextAlign.center,
                      ),
                      if (settings.subText.trim().isNotEmpty) ...[
                        const SizedBox(height: 7),
                        Text(
                          settings.subText,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: settings.textColor.withValues(alpha: 0.78),
                            fontSize: math.max(14, settings.fontSize * 0.25),
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.2,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: onOpen,
            icon: const Icon(Icons.fullscreen_rounded, size: 20),
            label: const Text('进入全屏展示'),
          ),
          const SizedBox(height: 7),
          Text(
            '全屏后单指点击暂停 / 继续，长按或点击右上角关闭',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

class _ColorDot extends StatelessWidget {
  const _ColorDot({
    required this.color,
    required this.selected,
    required this.onTap,
    this.outlined = false,
  });

  final Color color;
  final bool selected;
  final VoidCallback onTap;
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 170),
        width: 32,
        height: 32,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: Border.all(
            color: selected
                ? scheme.primary
                : (outlined ? scheme.outlineVariant : Colors.transparent),
            width: selected ? 3 : 1,
          ),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: scheme.primary.withValues(alpha: 0.24),
                    blurRadius: 10,
                  ),
                ]
              : null,
        ),
        child: selected
            ? Icon(
                Icons.check_rounded,
                size: 17,
                color: color.computeLuminance() > 0.55
                    ? const Color(0xFF111827)
                    : Colors.white,
              )
            : null,
      ),
    );
  }
}

class _GradientText extends StatelessWidget {
  const _GradientText({
    required this.text,
    required this.fontSize,
    required this.color,
    required this.gradient,
    required this.gradientEnd,
    this.align = TextAlign.left,
    this.singleLine = false,
  });

  final String text;
  final double fontSize;
  final Color color;
  final bool gradient;
  final Color gradientEnd;
  final TextAlign align;
  final bool singleLine;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      color: gradient ? Colors.white : color,
      fontSize: fontSize,
      fontWeight: FontWeight.w900,
      letterSpacing: 2,
      height: 1.12,
      shadows: gradient
          ? null
          : [
              Shadow(
                color: Colors.black.withValues(alpha: 0.28),
                blurRadius: 8,
                offset: const Offset(0, 3),
              ),
            ],
    );
    final child = Text(
      text,
      textAlign: align,
      maxLines: singleLine ? 1 : null,
      softWrap: !singleLine,
      style: style,
    );
    if (!gradient) return child;
    return ShaderMask(
      blendMode: BlendMode.srcIn,
      shaderCallback: (bounds) => LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [color, gradientEnd],
      ).createShader(bounds),
      child: child,
    );
  }
}

class _BigTextDisplayPage extends StatefulWidget {
  const _BigTextDisplayPage({required this.settings});

  final _BigTextSettings settings;

  @override
  State<_BigTextDisplayPage> createState() => _BigTextDisplayPageState();
}

class _BigTextDisplayPageState extends State<_BigTextDisplayPage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  bool _playing = true;
  bool _showHint = true;
  Timer? _hintTimer;

  Duration get _scrollDuration {
    final chars = math.max(2, widget.settings.mainText.runes.length);
    final seconds =
        (chars * widget.settings.fontSize / (widget.settings.speed * 22)).clamp(
          4.0,
          40.0,
        );
    return Duration(milliseconds: (seconds * 1000).round());
  }

  @override
  void initState() {
    super.initState();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    _controller = AnimationController(vsync: this, duration: _scrollDuration);
    if (widget.settings.mode == _BigTextMode.scroll) {
      _controller.repeat();
    }
    _hintTimer = Timer(const Duration(seconds: 3), () {
      if (mounted) setState(() => _showHint = false);
    });
  }

  @override
  void dispose() {
    _hintTimer?.cancel();
    _controller.dispose();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  void _togglePlaying() {
    if (widget.settings.mode != _BigTextMode.scroll) return;
    setState(() {
      _playing = !_playing;
      if (_playing) {
        _controller.repeat();
      } else {
        _controller.stop();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.settings;
    final mainText = settings.mainText.trim().isEmpty
        ? '请输入文字'
        : settings.mainText;
    final content = LayoutBuilder(
      builder: (context, constraints) {
        final mainStyle = TextStyle(
          color: settings.gradient ? Colors.white : settings.textColor,
          fontSize: settings.fontSize,
          fontWeight: FontWeight.w900,
          letterSpacing: 3,
          height: 1.12,
        );
        return Stack(
          children: [
            if (settings.mode == _BigTextMode.scroll)
              _buildScrollingText(
                constraints: constraints,
                mainText: mainText,
                style: mainStyle,
              )
            else
              Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 32),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        _GradientText(
                          text: mainText,
                          fontSize: settings.fontSize,
                          color: settings.textColor,
                          gradient: settings.gradient,
                          gradientEnd: settings.gradientEndColor,
                          align: TextAlign.center,
                        ),
                        if (settings.subText.trim().isNotEmpty) ...[
                          const SizedBox(height: 18),
                          _SubText(settings: settings),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            if (settings.mode == _BigTextMode.scroll &&
                settings.subText.trim().isNotEmpty)
              Positioned(
                left: 20,
                right: 20,
                bottom: 42,
                child: Center(child: _SubText(settings: settings)),
              ),
            Positioned(
              top: 12,
              right: 12,
              child: SafeArea(
                child: IconButton(
                  tooltip: '退出全屏',
                  onPressed: () => Navigator.of(context).pop(),
                  style: IconButton.styleFrom(
                    backgroundColor: Colors.black.withValues(alpha: 0.36),
                    foregroundColor: Colors.white,
                  ),
                  icon: const Icon(Icons.close_rounded),
                ),
              ),
            ),
            if (!_playing && settings.mode == _BigTextMode.scroll)
              const Center(
                child: Icon(
                  Icons.pause_circle_filled_rounded,
                  size: 64,
                  color: Colors.white54,
                ),
              ),
            if (_showHint)
              Positioned(
                left: 20,
                right: 20,
                bottom: 16,
                child: SafeArea(
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.48),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        settings.mode == _BigTextMode.scroll
                            ? '点击暂停 / 继续 · 长按退出全屏'
                            : '点击右上角关闭全屏',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
    return Scaffold(
      backgroundColor: settings.backgroundColor,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          if (_showHint) setState(() => _showHint = false);
          _togglePlaying();
        },
        onLongPress: () => Navigator.of(context).pop(),
        child: RotatedBox(
          quarterTurns: settings.rotate ? 1 : 0,
          child: SizedBox.expand(child: content),
        ),
      ),
    );
  }

  Widget _buildScrollingText({
    required BoxConstraints constraints,
    required String mainText,
    required TextStyle style,
  }) {
    final painter = TextPainter(
      text: TextSpan(text: mainText, style: style),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout();
    final textWidth = painter.width;
    painter.dispose();
    final travel = constraints.maxWidth + textWidth + 80;
    return ClipRect(
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          final left = constraints.maxWidth - _controller.value * travel;
          return Stack(
            children: [
              Positioned(
                left: left,
                top: 0,
                bottom: 0,
                child: Center(
                  child: _GradientText(
                    text: mainText,
                    fontSize: widget.settings.fontSize,
                    color: widget.settings.textColor,
                    gradient: widget.settings.gradient,
                    gradientEnd: widget.settings.gradientEndColor,
                    singleLine: true,
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _SubText extends StatelessWidget {
  const _SubText({required this.settings});

  final _BigTextSettings settings;

  @override
  Widget build(BuildContext context) {
    return Text(
      settings.subText,
      textAlign: TextAlign.center,
      style: TextStyle(
        color: settings.textColor.withValues(alpha: 0.82),
        fontSize: math.max(16, settings.fontSize * 0.27),
        fontWeight: FontWeight.w700,
        letterSpacing: 2.2,
      ),
    );
  }
}
