import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../../../core/widgets/segment_bar.dart';

class ToolPageScaffold extends StatelessWidget {
  const ToolPageScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.accent,
    required this.children,
    this.badge = '本地运行 · 数据不上传',
    this.actions,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Color accent;
  final List<Widget> children;
  final String badge;
  final List<Widget>? actions;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: actions),
      body: PageBackdrop(
        child: SingleChildScrollView(
          physics: const BouncingScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 36),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Entrance(
                child: Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        accent.withValues(alpha: 0.95),
                        Color.lerp(accent, const Color(0xFF7C3AED), 0.38)!,
                      ],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: accent.withValues(alpha: 0.25),
                        blurRadius: 26,
                        offset: const Offset(0, 12),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.18),
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Icon(icon, color: Colors.white, size: 24),
                          ),
                          const Spacer(),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.shield_outlined,
                                  size: 12,
                                  color: Colors.white,
                                ),
                                const SizedBox(width: 4),
                                Text(
                                  badge,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Text(
                        title,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 21,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.4,
                        ),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        subtitle,
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.84),
                          fontSize: 12.5,
                          height: 1.55,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              for (var i = 0; i < children.length; i++) ...[
                if (i > 0) const SizedBox(height: 12),
                Entrance(
                  delay: Duration(milliseconds: 55 + i * 38),
                  child: children[i],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class ToolSectionCard extends StatelessWidget {
  const ToolSectionCard({
    super.key,
    required this.title,
    required this.child,
    this.subtitle,
    this.icon,
    this.trailing,
  });

  final String title;
  final String? subtitle;
  final IconData? icon;
  final Widget? trailing;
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
              if (icon != null) ...[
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
              ],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14.5,
                      ),
                    ),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle!,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 14),
          child,
        ],
      ),
    );
  }
}

class ToolSegment<T> extends StatelessWidget {
  const ToolSegment({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
    this.height = 42,
    this.fontSize = 12.5,
  });

  final T value;
  final List<(T, String)> options;
  final ValueChanged<T> onChanged;
  final double height;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return AnimatedSegmentBar<T>(
      value: value,
      onChanged: onChanged,
      height: height,
      padding: 3,
      indicatorRadius: 10,
      fontSize: fontSize,
      options: [
        for (final option in options)
          SegmentOption(value: option.$1, label: option.$2),
      ],
    );
  }
}

class CopyableResultBox extends StatelessWidget {
  const CopyableResultBox({
    super.key,
    required this.text,
    this.label = '处理结果',
    this.maxHeight,
    this.emptyText = '结果会显示在这里',
  });

  final String text;
  final String label;
  final double? maxHeight;
  final String emptyText;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final hasText = text.isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                label,
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
            TextButton.icon(
              onPressed: hasText
                  ? () async {
                      await Clipboard.setData(ClipboardData(text: text));
                      if (context.mounted) {
                        showToolMessage(context, '已复制到剪贴板');
                      }
                    }
                  : null,
              icon: const Icon(Icons.copy_rounded, size: 16),
              label: const Text('复制'),
            ),
          ],
        ),
        const SizedBox(height: 5),
        Container(
          constraints: BoxConstraints(
            minHeight: 96,
            maxHeight: maxHeight ?? 240,
          ),
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            color: scheme.surfaceContainer.withValues(alpha: 0.72),
            borderRadius: BorderRadius.circular(13),
            border: Border.all(color: scheme.outlineVariant),
          ),
          child: SingleChildScrollView(
            child: SelectableText(
              hasText ? text : emptyText,
              style: hasText
                  ? const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 12.5,
                      height: 1.6,
                    )
                  : TextStyle(color: scheme.onSurfaceVariant, fontSize: 12.5),
            ),
          ),
        ),
      ],
    );
  }
}

void showToolMessage(BuildContext context, String message) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}
