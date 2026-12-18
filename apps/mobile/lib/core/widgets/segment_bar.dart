import 'package:flutter/material.dart';

class SegmentOption<T> {
  const SegmentOption({required this.value, required this.label, this.icon});

  final T value;
  final String label;
  final IconData? icon;
}

/// Shared horizontal segmented control used across authentication, profile,
/// planning workspaces and settings. Items are explicitly centered on both
/// axes so every tab has identical vertical alignment.
class AnimatedSegmentBar<T> extends StatelessWidget {
  const AnimatedSegmentBar({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
    this.height = 48,
    this.padding = 4,
    this.indicatorRadius = 12,
    this.fontSize = 13,
    this.iconSize = 17,
  }) : assert(options.length > 0);

  final T value;
  final List<SegmentOption<T>> options;
  final ValueChanged<T> onChanged;
  final double height;
  final double padding;
  final double indicatorRadius;
  final double fontSize;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    var selectedIndex = options.indexWhere((item) => item.value == value);
    if (selectedIndex < 0) selectedIndex = 0;
    return Container(
      height: height,
      padding: EdgeInsets.all(padding),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(indicatorRadius + padding),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final itemWidth = constraints.maxWidth / options.length;
          return Stack(
            children: [
              AnimatedPositioned(
                duration: const Duration(milliseconds: 250),
                curve: Curves.easeOutCubic,
                left: selectedIndex * itemWidth,
                top: 0,
                bottom: 0,
                width: itemWidth,
                child: Container(
                  decoration: BoxDecoration(
                    color: scheme.surface,
                    borderRadius: BorderRadius.circular(indicatorRadius),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.065),
                        blurRadius: 9,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                ),
              ),
              Positioned.fill(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final option in options)
                      Expanded(
                        child: Semantics(
                          button: true,
                          selected: option.value == value,
                          child: GestureDetector(
                            behavior: HitTestBehavior.opaque,
                            onTap: () => onChanged(option.value),
                            child: Center(
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  crossAxisAlignment: CrossAxisAlignment.center,
                                  children: [
                                    if (option.icon != null) ...[
                                      Icon(
                                        option.icon,
                                        size: iconSize,
                                        color: option.value == value
                                            ? scheme.primary
                                            : scheme.onSurfaceVariant,
                                      ),
                                      const SizedBox(width: 5),
                                    ],
                                    Text(
                                      option.label,
                                      maxLines: 1,
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        color: option.value == value
                                            ? scheme.primary
                                            : scheme.onSurfaceVariant,
                                        fontSize: fontSize,
                                        fontWeight: option.value == value
                                            ? FontWeight.w800
                                            : FontWeight.w600,
                                        height: 1.1,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
