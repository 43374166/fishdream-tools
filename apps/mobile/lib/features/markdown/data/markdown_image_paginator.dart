import 'dart:math' as math;

import 'markdown_image_models.dart';

List<String> paginateMarkdown(String markdown, MarkdownImageSettings settings) {
  final source = markdown
      .replaceAll('\r\n', '\n')
      .replaceAll('\r', '\n')
      .trim();
  if (source.isEmpty) return [''];
  switch (settings.splitMode) {
    case MarkdownSplitMode.single:
      return [source];
    case MarkdownSplitMode.divider:
      return splitMarkdownByDivider(source);
    case MarkdownSplitMode.auto:
      return _paginateAuto(source, settings);
  }
}

List<String> splitMarkdownByDivider(String markdown) {
  final lines = markdown
      .replaceAll('\r\n', '\n')
      .replaceAll('\r', '\n')
      .split('\n');
  final segments = <String>[];
  var current = <String>[];
  String? fenceChar;
  var fenceLength = 0;
  final fencePattern = RegExp(r'^ {0,3}(`{3,}|~{3,})(.*)$');
  final dashDivider = RegExp(r'^ {0,3}-{3,}\s*$');
  final commentDivider = RegExp(
    r'^ {0,3}<!--\s*(?:split|pagebreak)\s*-->\s*$',
    caseSensitive: false,
  );

  for (final line in lines) {
    final fenceMatch = fencePattern.firstMatch(line);
    if (fenceMatch != null) {
      final marker = fenceMatch.group(1)!;
      final rest = fenceMatch.group(2) ?? '';
      if (fenceChar == null) {
        if (marker[0] != '`' || !rest.contains('`')) {
          fenceChar = marker[0];
          fenceLength = marker.length;
        }
      } else if (marker[0] == fenceChar &&
          marker.length >= fenceLength &&
          rest.trim().isEmpty) {
        fenceChar = null;
        fenceLength = 0;
      }
    }
    final isDivider =
        fenceChar == null &&
        (dashDivider.hasMatch(line) || commentDivider.hasMatch(line));
    if (isDivider) {
      segments.add(current.join('\n').trim());
      current = [];
    } else {
      current.add(line);
    }
  }
  segments.add(current.join('\n').trim());
  final nonEmpty = segments.where((item) => item.isNotEmpty).toList();
  return nonEmpty.isEmpty ? [''] : nonEmpty;
}

List<String> _paginateAuto(String markdown, MarkdownImageSettings settings) {
  final contentWidth = (settings.width - settings.padding * 2).toDouble();
  final maxHeight =
      (settings.autoHeight -
              settings.padding * 2 -
              (settings.showFooter ? 48 : 0) -
              8)
          .toDouble();
  final blocks = _splitBlocks(markdown);
  final pieces = <_BlockPiece>[];
  for (final block in blocks) {
    pieces.addAll(_normalizeBlock(block, settings, contentWidth, maxHeight));
  }

  final pages = <String>[];
  var current = <_BlockPiece>[];
  var currentHeight = 0.0;

  void pushCurrent({bool carryHeadings = false}) {
    final carried = <_BlockPiece>[];
    if (carryHeadings) {
      while (current.length > 1 && current.last.isHeading) {
        carried.insert(0, current.removeLast());
      }
    }
    if (current.isNotEmpty) {
      pages.add(current.map((item) => item.source).join('\n\n').trim());
    }
    current = carried;
    currentHeight = carried.fold<double>(
      0,
      (sum, item) => sum + item.height + 14,
    );
  }

  for (final piece in pieces) {
    final spacing = current.isEmpty ? 0.0 : 16.0;
    if (current.isNotEmpty &&
        currentHeight + spacing + piece.height > maxHeight) {
      pushCurrent(carryHeadings: true);
    }
    final nextSpacing = current.isEmpty ? 0.0 : 16.0;
    if (current.isNotEmpty &&
        currentHeight + nextSpacing + piece.height > maxHeight) {
      // The carried heading plus this piece is still too tall: let the piece
      // start a fresh page instead of leaving an orphan heading.
      if (current.every((item) => item.isHeading)) {
        final headings = [...current];
        current = [];
        currentHeight = 0;
        pages.add(headings.map((item) => item.source).join('\n\n'));
      } else {
        pages.add(current.map((item) => item.source).join('\n\n').trim());
        current = [];
        currentHeight = 0;
      }
    }
    if (current.isNotEmpty) currentHeight += 16;
    current.add(piece);
    currentHeight += piece.height;
  }
  if (current.isNotEmpty) {
    pages.add(current.map((item) => item.source).join('\n\n').trim());
  }
  final nonEmpty = pages.where((page) => page.trim().isNotEmpty).toList();
  return nonEmpty.isEmpty ? [markdown] : nonEmpty;
}

List<String> _splitBlocks(String markdown) {
  final lines = markdown.split('\n');
  final blocks = <String>[];
  var current = <String>[];
  var inFence = false;

  void flush() {
    if (current.isNotEmpty) {
      blocks.add(current.join('\n').trimRight());
      current = [];
    }
  }

  for (final line in lines) {
    final fenceMatch = RegExp(r'^ {0,3}(`{3,}|~{3,})').firstMatch(line);
    if (fenceMatch != null) {
      final marker = fenceMatch.group(1)!;
      if (!inFence) {
        if (current.isNotEmpty) flush();
        inFence = true;
      } else if (line.trimLeft().startsWith(
            marker[0].padRight(marker.length, marker[0]),
          ) &&
          line.trim().replaceAll(marker, '').isEmpty) {
        inFence = false;
      }
      current.add(line);
      if (!inFence) flush();
      continue;
    }
    if (inFence) {
      current.add(line);
      continue;
    }
    if (line.trim().isEmpty) {
      flush();
      continue;
    }
    if (RegExp(r'^#{1,6}\s+').hasMatch(line) && current.isNotEmpty) {
      flush();
    }
    current.add(line);
  }
  flush();
  return blocks.where((item) => item.trim().isNotEmpty).toList();
}

List<_BlockPiece> _normalizeBlock(
  String block,
  MarkdownImageSettings settings,
  double contentWidth,
  double maxHeight,
) {
  final runes = block.runes.length;
  final fontSize = settings.fontSize;
  final charsPerLine = math.max(8, (contentWidth / (fontSize * 0.96)).floor());
  final baseLine = fontSize * 1.7;

  final heading = RegExp(r'^(#{1,6})\s+(.*)$', dotAll: true).firstMatch(block);
  if (heading != null) {
    final level = heading.group(1)!.length;
    final scale = switch (level) {
      1 => 1.95,
      2 => 1.35,
      3 => 1.12,
      4 => 1.0,
      5 => 0.95,
      _ => 0.9,
    };
    final textRunes = heading.group(2)!.runes.length;
    final lines = math.max(1, (textRunes / charsPerLine).ceil());
    return [
      _BlockPiece(
        source: block,
        height: fontSize * scale * 1.35 * lines + 30,
        isHeading: true,
      ),
    ];
  }

  if (RegExp(r'^ {0,3}(`{3,}|~{3,})').hasMatch(block)) {
    final lines = block.split('\n');
    final markerLine = lines.first;
    final markerMatch = RegExp(r'^ {0,3}(`{3,}|~{3,})').firstMatch(markerLine);
    final marker = markerMatch?.group(1) ?? '```';
    final contentStart = lines.length > 1 ? 1 : 0;
    final contentEnd =
        lines.length > 1 && lines.last.trim().startsWith(marker[0])
        ? lines.length - 1
        : lines.length;
    final codeLines = lines.sublist(contentStart, contentEnd);
    final codeFont = fontSize * 0.87;
    final lineHeight = codeFont * 1.65;
    final available = math.max(80.0, maxHeight - 36);
    final maxLines = math.max(1, (available / lineHeight).floor());
    if (codeLines.length <= maxLines && runes < charsPerLine * 8) {
      return [
        _BlockPiece(source: block, height: codeLines.length * lineHeight + 36),
      ];
    }
    final result = <_BlockPiece>[];
    for (var start = 0; start < codeLines.length; start += maxLines) {
      final end = math.min(codeLines.length, start + maxLines);
      final chunk = codeLines.sublist(start, end);
      result.add(
        _BlockPiece(
          source: [markerLine, ...chunk, marker].join('\n'),
          height: chunk.length * lineHeight + 36,
        ),
      );
    }
    return result;
  }

  if (block.contains('|') && block.split('\n').length >= 2) {
    final lines = block.split('\n');
    final header = lines.take(2).toList();
    final rows = lines.skip(2).toList();
    final rowHeight = baseLine * 1.55;
    final availableRows = math.max(1, ((maxHeight - 28) / rowHeight).floor());
    if (rows.length + 2 <= availableRows) {
      return [
        _BlockPiece(source: block, height: (rows.length + 2) * rowHeight + 22),
      ];
    }
    final result = <_BlockPiece>[];
    final rowsPerPage = math.max(1, availableRows - 2);
    for (var start = 0; start < rows.length; start += rowsPerPage) {
      final end = math.min(rows.length, start + rowsPerPage);
      final chunk = rows.sublist(start, end);
      result.add(
        _BlockPiece(
          source: [...header, ...chunk].join('\n'),
          height: (chunk.length + 2) * rowHeight + 22,
        ),
      );
    }
    return result;
  }

  if (RegExp(r'^\s*(?:[-*+]|\d+\.)\s+', multiLine: true).hasMatch(block)) {
    final lines = block
        .split('\n')
        .where((line) => line.trim().isNotEmpty)
        .toList();
    final itemHeights = [
      for (final line in lines)
        math.max(1, (line.runes.length / charsPerLine).ceil()) *
            baseLine *
            1.55,
    ];
    final result = <_BlockPiece>[];
    var currentLines = <String>[];
    var currentHeight = 14.0;
    for (var i = 0; i < lines.length; i++) {
      if (currentLines.isNotEmpty &&
          currentHeight + itemHeights[i] > maxHeight) {
        result.add(
          _BlockPiece(source: currentLines.join('\n'), height: currentHeight),
        );
        currentLines = [];
        currentHeight = 14;
      }
      currentLines.add(lines[i]);
      currentHeight += itemHeights[i];
    }
    if (currentLines.isNotEmpty) {
      result.add(
        _BlockPiece(source: currentLines.join('\n'), height: currentHeight),
      );
    }
    return result;
  }

  if (block.trimLeft().startsWith('>')) {
    final text = block
        .split('\n')
        .map((line) => line.replaceFirst(RegExp(r'^\s*>\s?'), ''))
        .join(' ');
    final lines = math.max(1, (text.runes.length / charsPerLine).ceil());
    return [_BlockPiece(source: block, height: lines * baseLine * 1.45 + 28)];
  }

  final imageMatches = RegExp(r'!\[[^\]]*\]\([^)]+\)').allMatches(block).length;
  if (imageMatches > 0 &&
      block.replaceAll(RegExp(r'!\[[^\]]*\]\([^)]+\)'), '').trim().isEmpty) {
    final imageHeight = math.min(280.0, contentWidth * 0.68);
    final perPage = math.max(1, (maxHeight / (imageHeight + 18)).floor());
    final matches = RegExp(r'!\[[^\]]*\]\([^)]+\)').allMatches(block).toList();
    final result = <_BlockPiece>[];
    for (var start = 0; start < matches.length; start += perPage) {
      final end = math.min(matches.length, start + perPage);
      final chunk = matches
          .sublist(start, end)
          .map((item) => item.group(0)!)
          .toList();
      result.add(
        _BlockPiece(
          source: chunk.join('\n\n'),
          height: chunk.length * imageHeight + 20,
        ),
      );
    }
    return result;
  }

  final lines = math.max(1, (runes / charsPerLine).ceil());
  final estimated = lines * baseLine * 1.45 + 14;
  if (estimated <= maxHeight) {
    return [_BlockPiece(source: block, height: estimated)];
  }
  final maxRunes = math.max(
    charsPerLine,
    (maxHeight / (baseLine * 1.45)).floor() * charsPerLine,
  );
  final allRunes = block.runes.toList();
  final result = <_BlockPiece>[];
  for (var start = 0; start < allRunes.length; start += maxRunes) {
    final end = math.min(allRunes.length, start + maxRunes);
    final chunk = String.fromCharCodes(allRunes.sublist(start, end)).trim();
    if (chunk.isEmpty) continue;
    final chunkLines = math.max(1, (chunk.runes.length / charsPerLine).ceil());
    result.add(
      _BlockPiece(source: chunk, height: chunkLines * baseLine * 1.45 + 14),
    );
  }
  return result;
}

class _BlockPiece {
  const _BlockPiece({
    required this.source,
    required this.height,
    this.isHeading = false,
  });

  final String source;
  final double height;
  final bool isHeading;
}
