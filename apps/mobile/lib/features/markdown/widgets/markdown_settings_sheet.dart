import 'package:flutter/material.dart';

import '../../../core/widgets/premium_widgets.dart';
import '../data/markdown_image_models.dart';

class MarkdownSettingsSheet extends StatefulWidget {
  const MarkdownSettingsSheet({
    super.key,
    required this.initialSettings,
    required this.onChanged,
  });

  final MarkdownImageSettings initialSettings;
  final ValueChanged<MarkdownImageSettings> onChanged;

  @override
  State<MarkdownSettingsSheet> createState() => _MarkdownSettingsSheetState();
}

class _MarkdownSettingsSheetState extends State<MarkdownSettingsSheet> {
  late MarkdownImageSettings _settings = widget.initialSettings;

  void _update(MarkdownImageSettings next) {
    setState(() => _settings = next);
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final theme = _settings.theme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 30),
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
                      '视觉设计',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '修改会立即应用到实时预览并自动保存',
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
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: theme.background,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: theme.border),
            ),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: theme.accent,
                    borderRadius: BorderRadius.circular(13),
                  ),
                  child: Icon(Icons.article_rounded, color: theme.background),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        theme.name,
                        style: TextStyle(
                          color: theme.heading,
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        theme.description,
                        style: TextStyle(color: theme.muted, fontSize: 11.5),
                      ),
                    ],
                  ),
                ),
                Text(
                  '${_settings.width}px',
                  style: TextStyle(
                    color: theme.accent,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          _SettingCard(
            title: '图片拆分',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _Segment<MarkdownSplitMode>(
                  value: _settings.splitMode,
                  options: const [
                    (MarkdownSplitMode.single, '单张长图'),
                    (MarkdownSplitMode.auto, '自动分页'),
                    (MarkdownSplitMode.divider, '分割线'),
                  ],
                  onChanged: (value) =>
                      _update(_settings.copyWith(splitMode: value)),
                ),
                const SizedBox(height: 10),
                if (_settings.splitMode == MarkdownSplitMode.auto) ...[
                  const Text(
                    '每张最大高度',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
                  ),
                  const SizedBox(height: 7),
                  _Segment<int>(
                    value: _settings.autoHeight,
                    options: const [
                      (960, '960px'),
                      (1200, '1200px'),
                      (1500, '1500px'),
                    ],
                    onChanged: (value) =>
                        _update(_settings.copyWith(autoHeight: value)),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '按段落、列表、表格行与代码行智能分页，避免内容被硬切。',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      height: 1.45,
                    ),
                  ),
                ] else if (_settings.splitMode == MarkdownSplitMode.divider)
                  Text(
                    '在 Markdown 中把 --- 单独写在一行作为分页线，也支持 <!-- split -->。',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      height: 1.45,
                    ),
                  )
                else
                  Text(
                    '全部内容保持为一张长图，适合需要连续阅读的场景。',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      height: 1.45,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _SettingCard(
            title: '主题配色',
            child: LayoutBuilder(
              builder: (context, constraints) {
                final width = (constraints.maxWidth - 16) / 3;
                return Wrap(
                  spacing: 8,
                  runSpacing: 9,
                  children: [
                    for (final item in markdownThemes)
                      SizedBox(
                        width: width,
                        child: _ThemeTile(
                          theme: item,
                          selected: item.id == _settings.themeId,
                          onTap: () =>
                              _update(_settings.copyWith(themeId: item.id)),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
          const SizedBox(height: 12),
          _SettingCard(
            title: '画布与排版',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const _SubLabel('画布宽度'),
                const SizedBox(height: 7),
                _Segment<int>(
                  value: _settings.width,
                  options: const [(360, '360'), (420, '420'), (520, '520')],
                  onChanged: (value) =>
                      _update(_settings.copyWith(width: value)),
                ),
                const SizedBox(height: 13),
                const _SubLabel('内边距'),
                const SizedBox(height: 7),
                _Segment<int>(
                  value: _settings.padding,
                  options: const [
                    (24, '24'),
                    (32, '32'),
                    (40, '40'),
                    (48, '48'),
                  ],
                  onChanged: (value) =>
                      _update(_settings.copyWith(padding: value)),
                ),
                const SizedBox(height: 13),
                const _SubLabel('圆角'),
                const SizedBox(height: 7),
                _Segment<int>(
                  value: _settings.radius,
                  options: const [
                    (0, '直角'),
                    (12, '12'),
                    (22, '22'),
                    (32, '32'),
                  ],
                  onChanged: (value) =>
                      _update(_settings.copyWith(radius: value)),
                ),
                const SizedBox(height: 13),
                const _SubLabel('背景纹理'),
                const SizedBox(height: 7),
                _Segment<MarkdownPattern>(
                  value: _settings.pattern,
                  options: const [
                    (MarkdownPattern.none, '纯色'),
                    (MarkdownPattern.dots, '点阵'),
                    (MarkdownPattern.grid, '网格'),
                    (MarkdownPattern.aurora, '光晕'),
                  ],
                  onChanged: (value) =>
                      _update(_settings.copyWith(pattern: value)),
                ),
                const SizedBox(height: 13),
                Row(
                  children: [
                    const Expanded(child: _SubLabel('字体大小')),
                    Text(
                      _settings.fontSize.toStringAsFixed(0),
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
                Slider(
                  value: _settings.fontSize,
                  min: 12,
                  max: 22,
                  divisions: 10,
                  label: _settings.fontSize.toStringAsFixed(0),
                  onChanged: (value) => _update(
                    _settings.copyWith(fontSize: value.roundToDouble()),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          PremiumCard(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Column(
              children: [
                SwitchListTile(
                  value: _settings.showBorder,
                  onChanged: (value) =>
                      _update(_settings.copyWith(showBorder: value)),
                  title: const Text(
                    '显示卡片边框',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                ),
                const Divider(),
                SwitchListTile(
                  value: _settings.showFooter,
                  onChanged: (value) =>
                      _update(_settings.copyWith(showFooter: value)),
                  title: const Text(
                    '显示品牌页脚',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  subtitle: const Text('页脚包含鱼梦工具与页码'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SettingCard extends StatelessWidget {
  const _SettingCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return PremiumCard(
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
          ),
          const SizedBox(height: 11),
          child,
        ],
      ),
    );
  }
}

class _SubLabel extends StatelessWidget {
  const _SubLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
    );
  }
}

class _Segment<T> extends StatelessWidget {
  const _Segment({
    required this.value,
    required this.options,
    required this.onChanged,
  });

  final T value;
  final List<(T, String)> options;
  final ValueChanged<T> onChanged;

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
        children: [
          for (final option in options)
            Expanded(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onChanged(option.$1),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: BoxDecoration(
                    color: value == option.$1
                        ? scheme.surface
                        : Colors.transparent,
                    borderRadius: BorderRadius.circular(9),
                    boxShadow: value == option.$1
                        ? [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.06),
                              blurRadius: 7,
                              offset: const Offset(0, 2),
                            ),
                          ]
                        : null,
                  ),
                  child: Text(
                    option.$2,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: value == option.$1
                          ? scheme.primary
                          : scheme.onSurfaceVariant,
                      fontSize: 12,
                      fontWeight: value == option.$1
                          ? FontWeight.w800
                          : FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ThemeTile extends StatelessWidget {
  const _ThemeTile({
    required this.theme,
    required this.selected,
    required this.onTap,
  });

  final MarkdownThemeDef theme;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 190),
        padding: const EdgeInsets.all(7),
        decoration: BoxDecoration(
          color: scheme.surfaceContainer.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? theme.accent : scheme.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        child: Column(
          children: [
            Container(
              height: 34,
              width: double.infinity,
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: theme.background,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: theme.border),
              ),
              child: Row(
                children: [
                  Container(
                    width: 18,
                    height: 5,
                    decoration: BoxDecoration(
                      color: theme.accent,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Container(
                      height: 3,
                      decoration: BoxDecoration(
                        color: theme.foreground.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(99),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 2),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text(
                    theme.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                if (selected) ...[
                  const SizedBox(width: 3),
                  Icon(
                    Icons.check_circle_rounded,
                    size: 13,
                    color: theme.accent,
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}
