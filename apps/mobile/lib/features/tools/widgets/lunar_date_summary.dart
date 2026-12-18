import 'package:flutter/material.dart';

import '../../../core/widgets/premium_widgets.dart';
import '../utils/date_tool_utils.dart';

/// Shared Chinese lunar calendar and GanZhi summary used by date tools.
class LunarDateSummary extends StatelessWidget {
  const LunarDateSummary({
    super.key,
    required this.date,
    this.includeTime = false,
    this.accent,
    this.dense = false,
    this.framed = true,
  });

  final DateTime date;
  final bool includeTime;
  final Color? accent;
  final bool dense;
  final bool framed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final info = lunarDateInfo(date, includeTime: includeTime);
    final tone = accent ?? scheme.primary;
    final secondaryStyle = TextStyle(
      color: scheme.onSurfaceVariant,
      fontSize: dense ? 11.5 : 12,
      height: 1.45,
      fontWeight: FontWeight.w600,
    );

    final content = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (dense)
          Text(
            '${info.lunarLabel} · ${info.zodiacLabel}',
            style: TextStyle(
              color: scheme.onSurface,
              fontSize: 12,
              height: 1.4,
              fontWeight: FontWeight.w700,
            ),
          )
        else
          Row(
            children: [
              Container(
                width: 29,
                height: 29,
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: dark ? 0.18 : 0.11),
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Icon(Icons.dark_mode_outlined, size: 15, color: tone),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  info.lunarLabel,
                  style: const TextStyle(
                    fontSize: 13.5,
                    height: 1.35,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 7),
              AppPill(label: info.zodiacLabel, color: tone),
            ],
          ),
        SizedBox(height: dense ? 3 : 9),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (!dense) ...[
              Container(
                margin: const EdgeInsets.only(top: 1),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: dark ? 0.18 : 0.1),
                  borderRadius: BorderRadius.circular(7),
                ),
                child: Text(
                  info.timeGanZhi == null ? '干支' : '干支时间',
                  style: TextStyle(
                    color: tone,
                    fontSize: 10,
                    height: 1.2,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 7),
            ],
            Expanded(
              child: Text(
                dense ? '干支 ${info.ganZhiLabel}' : info.ganZhiLabel,
                style: secondaryStyle,
              ),
            ),
          ],
        ),
      ],
    );

    if (!framed) return content;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(
        horizontal: dense ? 11 : 13,
        vertical: dense ? 10 : 12,
      ),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: dark ? 0.13 : 0.07),
        borderRadius: BorderRadius.circular(dense ? 12 : 14),
        border: Border.all(color: tone.withValues(alpha: dark ? 0.23 : 0.16)),
      ),
      child: content,
    );
  }
}
