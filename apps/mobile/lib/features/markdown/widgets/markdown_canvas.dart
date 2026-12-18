import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

import '../data/markdown_api.dart';
import '../data/markdown_image_models.dart';

class MarkdownCanvas extends StatelessWidget {
  const MarkdownCanvas({
    super.key,
    required this.markdown,
    required this.settings,
    this.pageIndex = 0,
    this.pageCount = 1,
  });

  final String markdown;
  final MarkdownImageSettings settings;
  final int pageIndex;
  final int pageCount;

  @override
  Widget build(BuildContext context) {
    final theme = settings.theme;
    final contentWidth = settings.width - settings.padding * 2;
    final styleSheet = _markdownStyle(theme, settings.fontSize);
    final maxCodeRunes = math.max(
      18,
      (contentWidth / (settings.fontSize * 0.87 * 0.62)).floor(),
    );
    final displayMarkdown = _wrapLongCodeLines(markdown, maxCodeRunes);
    return SizedBox(
      width: settings.width.toDouble(),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(settings.radius.toDouble()),
        child: CustomPaint(
          painter: _PatternPainter(
            pattern: settings.pattern,
            theme: theme,
            borderRadius: settings.radius.toDouble(),
          ),
          child: Container(
            decoration: BoxDecoration(
              color: theme.background,
              border: settings.showBorder
                  ? Border.all(color: theme.border, width: 1)
                  : null,
            ),
            padding: EdgeInsets.all(settings.padding.toDouble()),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (markdown.trim().isEmpty)
                  Padding(
                    padding: EdgeInsets.symmetric(
                      vertical: settings.fontSize * 3,
                    ),
                    child: Text(
                      '开始输入 Markdown，右侧的选择会实时呈现在这里。',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: theme.muted,
                        fontSize: settings.fontSize,
                        height: 1.6,
                      ),
                    ),
                  )
                else
                  MarkdownBody(
                    data: displayMarkdown,
                    selectable: false,
                    softLineBreak: true,
                    styleSheet: styleSheet,
                    sizedImageBuilder: (config) =>
                        _buildImage(config, theme, contentWidth),
                  ),
                if (settings.showFooter) ...[
                  SizedBox(height: settings.fontSize * 1.4),
                  Container(
                    padding: const EdgeInsets.only(top: 11),
                    decoration: BoxDecoration(
                      border: Border(
                        top: BorderSide(color: theme.border, width: 1),
                      ),
                    ),
                    child: Row(
                      children: [
                        Text(
                          '鱼梦工具',
                          style: TextStyle(
                            color: theme.muted,
                            fontSize: settings.fontSize * 0.72,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.5,
                          ),
                        ),
                        const Spacer(),
                        Text(
                          pageCount > 1
                              ? 'Markdown to Image · ${pageIndex + 1}/$pageCount'
                              : 'Markdown to Image',
                          style: TextStyle(
                            color: theme.muted,
                            fontSize: settings.fontSize * 0.68,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  MarkdownStyleSheet _markdownStyle(MarkdownThemeDef theme, double fontSize) {
    final paragraph = TextStyle(
      color: theme.foreground,
      fontSize: fontSize,
      height: 1.72,
      fontWeight: FontWeight.w400,
    );
    return MarkdownStyleSheet(
      p: paragraph,
      pPadding: EdgeInsets.only(bottom: fontSize * 0.55),
      a: TextStyle(
        color: theme.accent,
        fontSize: fontSize,
        decoration: TextDecoration.underline,
        decorationColor: theme.accent.withValues(alpha: 0.45),
      ),
      em: TextStyle(
        color: theme.foreground,
        fontSize: fontSize,
        fontStyle: FontStyle.italic,
      ),
      strong: TextStyle(
        color: theme.accent,
        fontSize: fontSize,
        fontWeight: FontWeight.w800,
      ),
      del: TextStyle(
        color: theme.muted,
        fontSize: fontSize,
        decoration: TextDecoration.lineThrough,
      ),
      code: TextStyle(
        color: theme.accent,
        backgroundColor: theme.accentSoft,
        fontFamily: 'monospace',
        fontSize: fontSize * 0.88,
        height: 1.6,
      ),
      h1: TextStyle(
        color: theme.heading,
        fontSize: fontSize * 1.95,
        fontWeight: FontWeight.w800,
        height: 1.32,
        letterSpacing: -0.75,
      ),
      h1Padding: const EdgeInsets.only(top: 0, bottom: 14),
      h2: TextStyle(
        color: theme.heading,
        fontSize: fontSize * 1.35,
        fontWeight: FontWeight.w800,
        height: 1.4,
        letterSpacing: -0.3,
      ),
      h2Padding: EdgeInsets.only(top: fontSize * 1.15, bottom: fontSize * 0.45),
      h3: TextStyle(
        color: theme.heading,
        fontSize: fontSize * 1.12,
        fontWeight: FontWeight.w700,
        height: 1.45,
      ),
      h3Padding: EdgeInsets.only(top: fontSize * 0.9, bottom: fontSize * 0.35),
      h4: TextStyle(
        color: theme.heading,
        fontSize: fontSize,
        fontWeight: FontWeight.w700,
      ),
      h4Padding: EdgeInsets.only(top: fontSize * 0.7, bottom: 4),
      blockquote: TextStyle(
        color: theme.muted,
        fontSize: fontSize * 0.95,
        height: 1.6,
      ),
      blockquotePadding: const EdgeInsets.fromLTRB(14, 11, 12, 11),
      blockquoteDecoration: BoxDecoration(
        color: theme.accentSoft,
        border: Border(left: BorderSide(color: theme.accent, width: 4)),
        borderRadius: const BorderRadius.horizontal(right: Radius.circular(10)),
      ),
      codeblockPadding: const EdgeInsets.all(15),
      codeblockDecoration: BoxDecoration(
        color: theme.codeBackground,
        borderRadius: BorderRadius.circular(12),
      ),
      tableHead: TextStyle(
        color: theme.heading,
        fontSize: fontSize * 0.9,
        fontWeight: FontWeight.w700,
        height: 1.5,
      ),
      tableBody: TextStyle(
        color: theme.foreground,
        fontSize: fontSize * 0.9,
        height: 1.5,
      ),
      tableBorder: TableBorder.all(color: theme.border, width: 1),
      tableCellsPadding: const EdgeInsets.symmetric(horizontal: 9, vertical: 8),
      tableHeadAlign: TextAlign.left,
      blockSpacing: 10,
      listIndent: 20,
      listBullet: TextStyle(
        color: theme.accent,
        fontSize: fontSize,
        fontWeight: FontWeight.w800,
      ),
      listBulletPadding: const EdgeInsets.only(right: 7),
      horizontalRuleDecoration: BoxDecoration(
        border: Border(top: BorderSide(color: theme.border, width: 1)),
      ),
      textAlign: WrapAlignment.start,
    );
  }

  Widget _buildImage(
    MarkdownImageConfig config,
    MarkdownThemeDef theme,
    int contentWidth,
  ) {
    final rawUri = config.uri.toString();
    final resolved = resolveMediaUrl(rawUri);
    final width = contentWidth.toDouble();
    final placeholder = _ImagePlaceholder(
      width: width,
      height: (width * 0.56).clamp(120, 260).toDouble(),
      theme: theme,
      label: config.alt ?? '图片加载失败',
    );
    try {
      if (resolved.startsWith('data:image/')) {
        final comma = resolved.indexOf(',');
        if (comma < 0) return placeholder;
        final bytes = base64Decode(resolved.substring(comma + 1));
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: Image.memory(
              bytes,
              width: width,
              fit: BoxFit.fitWidth,
              errorBuilder: (_, _, _) => placeholder,
            ),
          ),
        );
      }
      if (resolved.startsWith('file://')) {
        final file = File(Uri.parse(resolved).toFilePath());
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: Image.file(
              file,
              width: width,
              fit: BoxFit.fitWidth,
              errorBuilder: (_, _, _) => placeholder,
            ),
          ),
        );
      }
      if (!resolved.startsWith('http://') && !resolved.startsWith('https://')) {
        return placeholder;
      }
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: Image.network(
            resolved,
            width: width,
            fit: BoxFit.fitWidth,
            frameBuilder: (context, child, frame, wasSynchronouslyLoaded) {
              if (wasSynchronouslyLoaded || frame != null) return child;
              return placeholder;
            },
            errorBuilder: (_, _, _) => placeholder,
          ),
        ),
      );
    } catch (_) {
      return placeholder;
    }
  }

  String _wrapLongCodeLines(String markdown, int maxRunes) {
    final lines = markdown.split('\n');
    final result = <String>[];
    final fencePattern = RegExp(r'^ {0,3}(`{3,}|~{3,})');
    String? fenceChar;
    var fenceLength = 0;
    for (final line in lines) {
      final match = fencePattern.firstMatch(line);
      if (match != null) {
        final marker = match.group(1)!;
        if (fenceChar == null) {
          fenceChar = marker[0];
          fenceLength = marker.length;
          result.add(line);
          continue;
        }
        if (marker[0] == fenceChar &&
            marker.length >= fenceLength &&
            line.trim().replaceAll(marker, '').isEmpty) {
          fenceChar = null;
          fenceLength = 0;
          result.add(line);
          continue;
        }
      }
      if (fenceChar == null) {
        result.add(line);
        continue;
      }
      final runes = line.runes.toList();
      if (runes.length <= maxRunes) {
        result.add(line);
        continue;
      }
      for (var start = 0; start < runes.length; start += maxRunes) {
        final end = math.min(runes.length, start + maxRunes);
        result.add(String.fromCharCodes(runes.sublist(start, end)));
      }
    }
    return result.join('\n');
  }
}

class _ImagePlaceholder extends StatelessWidget {
  const _ImagePlaceholder({
    required this.width,
    required this.height,
    required this.theme,
    required this.label,
  });

  final double width;
  final double height;
  final MarkdownThemeDef theme;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: theme.accentSoft,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: theme.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.image_outlined, color: theme.muted, size: 28),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: TextStyle(color: theme.muted, fontSize: 11),
            ),
          ),
        ],
      ),
    );
  }
}

class _PatternPainter extends CustomPainter {
  const _PatternPainter({
    required this.pattern,
    required this.theme,
    required this.borderRadius,
  });

  final MarkdownPattern pattern;
  final MarkdownThemeDef theme;
  final double borderRadius;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    switch (pattern) {
      case MarkdownPattern.none:
        return;
      case MarkdownPattern.dots:
        final paint = Paint()..color = theme.accent.withValues(alpha: 0.38);
        for (var x = 8.5; x < size.width; x += 17) {
          for (var y = 8.5; y < size.height; y += 17) {
            canvas.drawCircle(Offset(x, y), 0.95, paint);
          }
        }
      case MarkdownPattern.grid:
        final paint = Paint()
          ..color = theme.accent.withValues(alpha: 0.17)
          ..strokeWidth = 1;
        for (var x = 0.0; x < size.width; x += 24) {
          canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
        }
        for (var y = 0.0; y < size.height; y += 24) {
          canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
        }
      case MarkdownPattern.aurora:
        final secondColor = switch (theme.id) {
          'sakura' => const Color(0xFFFFD1DC),
          'rose' => const Color(0xFFF9A8D4),
          'berry' => const Color(0xFFA855F7),
          _ => const Color(0xFF22C55E),
        };
        final firstPaint = Paint()
          ..shader =
              RadialGradient(
                colors: [
                  theme.accent.withValues(alpha: 0.24),
                  theme.accent.withValues(alpha: 0),
                ],
              ).createShader(
                Rect.fromCircle(
                  center: Offset(size.width * 0.1, 0),
                  radius: size.width * 0.55,
                ),
              );
        final secondPaint = Paint()
          ..shader =
              RadialGradient(
                colors: [
                  secondColor.withValues(
                    alpha: theme.id == 'sakura' || theme.id == 'rose'
                        ? 0.42
                        : 0.18,
                  ),
                  secondColor.withValues(alpha: 0),
                ],
              ).createShader(
                Rect.fromCircle(
                  center: Offset(size.width * 0.95, size.height * 0.85),
                  radius: size.width * 0.62,
                ),
              );
        canvas.drawRect(rect, firstPaint);
        canvas.drawRect(rect, secondPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _PatternPainter oldDelegate) {
    return oldDelegate.pattern != pattern ||
        oldDelegate.theme.id != theme.id ||
        oldDelegate.borderRadius != borderRadius;
  }
}
