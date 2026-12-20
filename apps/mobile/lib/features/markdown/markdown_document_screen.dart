import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:markdown/markdown.dart' as md;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../../core/widgets/segment_bar.dart';
import 'data/markdown_api.dart';
import 'data/markdown_image_models.dart';
import 'widgets/markdown_canvas.dart';

enum _DocumentViewMode { edit, preview }

class _DocumentThemeOption {
  const _DocumentThemeOption(this.id, this.label, this.description);

  final String id;
  final String label;
  final String description;
}

const _documentThemes = [
  _DocumentThemeOption('minimal', '极简商务', '干净利落的正式排版'),
  _DocumentThemeOption('paper', '学术纸张', '沉稳书卷气的阅读版式'),
  _DocumentThemeOption('magazine', '杂志排版', '强标题与编辑设计感'),
];

class MarkdownDocumentScreen extends StatefulWidget {
  const MarkdownDocumentScreen({
    super.key,
    this.initialMarkdown,
    this.importedFrom,
    this.showBackButton = false,
  });

  final String? initialMarkdown;
  final String? importedFrom;
  final bool showBackButton;

  @override
  State<MarkdownDocumentScreen> createState() => _MarkdownDocumentScreenState();
}

class _MarkdownDocumentScreenState extends State<MarkdownDocumentScreen> {
  static const _stateKey = 'markdown_document_state_v1';

  final TextEditingController _markdownController = TextEditingController();
  final FocusNode _editorFocus = FocusNode();
  String _themeId = 'paper';
  _DocumentViewMode _viewMode = _DocumentViewMode.preview;
  Timer? _saveTimer;
  bool _initialized = false;
  bool _dirty = false;
  bool _exporting = false;

  @override
  void initState() {
    super.initState();
    _markdownController.addListener(_onMarkdownChanged);
    unawaited(_restoreState());
  }

  @override
  void dispose() {
    _saveTimer?.cancel();
    _markdownController.removeListener(_onMarkdownChanged);
    if (_initialized) {
      unawaited(_persistNow());
    }
    _markdownController.dispose();
    _editorFocus.dispose();
    super.dispose();
  }

  Future<void> _restoreState() async {
    final prefs = await SharedPreferences.getInstance();
    var markdown = sampleMarkdown;
    var themeId = 'paper';
    final raw = prefs.getString(_stateKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
        final savedMarkdown = map['markdown']?.toString();
        if (savedMarkdown != null && savedMarkdown.isNotEmpty) {
          markdown = savedMarkdown;
        }
        final savedTheme = map['themeId']?.toString() ?? '';
        if (_documentThemes.any((theme) => theme.id == savedTheme)) {
          themeId = savedTheme;
        }
      } catch (_) {
        // Corrupted local state falls back to the sample document.
      }
    }
    final imported = widget.initialMarkdown;
    if (imported != null && imported.trim().isNotEmpty) {
      markdown = imported;
    }
    if (!mounted) return;
    _markdownController.text = markdown;
    _themeId = themeId;
    _initialized = true;
    _dirty = false;
    _recomputeView();
    if (imported != null && imported.trim().isNotEmpty) {
      await _persistNow();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _showMessage('已导入 ${widget.importedFrom ?? '策划'} 内容');
        }
      });
    }
  }

  void _recomputeView() {
    if (!mounted) return;
    setState(() {});
  }

  void _onMarkdownChanged() {
    if (!_initialized) return;
    _dirty = true;
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 450), () {
      if (mounted) unawaited(_persistNow());
    });
    if (mounted) setState(() {});
  }

  Future<void> _persistNow() async {
    final snapshot = jsonEncode({
      'version': 1,
      'markdown': _markdownController.text,
      'themeId': _themeId,
    });
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_stateKey, snapshot);
    if (mounted && _dirty) {
      setState(() => _dirty = false);
    }
  }

  void _applyTheme(String themeId) {
    if (_themeId == themeId) return;
    setState(() {
      _themeId = themeId;
      _dirty = true;
    });
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 300), () {
      if (mounted) unawaited(_persistNow());
    });
  }

  Future<void> _copyMarkdown() async {
    await Clipboard.setData(ClipboardData(text: _markdownController.text));
    _showMessage('Markdown 已复制');
  }

  Future<void> _exportWord() async {
    final markdown = _markdownController.text.trim();
    if (markdown.isEmpty) {
      _showMessage('请先输入 Markdown 内容');
      return;
    }
    if (_exporting) return;
    _editorFocus.unfocus();
    setState(() => _exporting = true);
    try {
      if (_dirty) await _persistNow();
      final resolved = _resolveMarkdownImages(_markdownController.text);
      final body = md.markdownToHtml(
        resolved,
        extensionSet: md.ExtensionSet.gitHubFlavored,
      );
      final title = _documentTitle(_markdownController.text);
      final html = _buildWordHtml(title, body);
      final directory = await getTemporaryDirectory();
      final file = File('${directory.path}/${_safeFileName(title)}.doc');
      await file.writeAsString(html, encoding: utf8, flush: true);
      if (!mounted) return;
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: 'application/msword')],
          subject: title,
          text: '由鱼梦工具生成',
        ),
      );
    } catch (error) {
      _showMessage('导出 Word 失败：$error');
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  String _resolveMarkdownImages(String markdown) {
    final pattern = RegExp(r'!\[([^\]]*)\]\(([^)\s]+)(\s+"[^"]*")?\)');
    return markdown.replaceAllMapped(pattern, (match) {
      final alt = match.group(1) ?? '';
      final rawUrl = match.group(2) ?? '';
      final title = match.group(3) ?? '';
      final resolved = resolveMediaUrl(rawUrl);
      return '![$alt]($resolved$title)';
    });
  }

  String _buildWordHtml(String title, String body) {
    final theme = markdownThemeById(_themeId);
    final accent = _cssColor(theme.accent);
    final heading = _cssColor(theme.heading);
    final text = _cssColor(theme.foreground);
    final muted = _cssColor(theme.muted);
    final border = _cssColor(theme.border);
    final headingFont = _themeId == 'paper'
        ? 'SimSun, Songti SC, serif'
        : 'Microsoft YaHei, PingFang SC, sans-serif';
    return '''<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<title>${_escapeHtml(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>
@page { size: A4; margin: 20mm; }
body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: $text; font-size: 11pt; line-height: 1.75; }
h1, h2, h3, h4 { font-family: $headingFont; color: $heading; line-height: 1.35; }
h1 { font-size: 24pt; border-bottom: 2px solid $accent; padding-bottom: 8pt; }
h2 { font-size: 17pt; margin-top: 20pt; border-left: 4px solid $accent; padding-left: 8pt; }
h3 { font-size: 13.5pt; margin-top: 16pt; color: $accent; }
h4 { font-size: 12pt; margin-top: 13pt; }
p { margin: 6pt 0; }
blockquote { margin: 10pt 0; padding: 8pt 12pt; border-left: 3px solid $accent; color: $muted; background: #f6f7f9; }
img { display: block; max-width: 100%; height: auto; margin: 10pt auto; }
table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
th, td { border: 1px solid $border; padding: 5pt 7pt; text-align: left; }
code { font-family: Consolas, monospace; background: #f1f3f5; padding: 1pt 3pt; }
pre { background: #f4f5f7; padding: 8pt; border: 1px solid $border; white-space: pre-wrap; }
li { margin: 3pt 0; }
</style>
</head>
<body>$body</body>
</html>''';
  }

  String _documentTitle(String markdown) {
    final heading = RegExp(
      r'^#\s+(.+)$',
      multiLine: true,
    ).firstMatch(markdown)?.group(1)?.trim();
    if (heading != null && heading.isNotEmpty) {
      return heading.replaceAll(RegExp(r'[*_`>#]'), '').trim();
    }
    final firstLine = markdown
        .split('\n')
        .map((line) => line.trim())
        .firstWhere((line) => line.isNotEmpty, orElse: () => '未命名文档');
    return firstLine.replaceAll(RegExp(r'[*_`>#]'), '').trim();
  }

  String _safeFileName(String value) {
    final cleaned = value.replaceAll(RegExp(r'[\\/:*?"<>|]'), '-').trim();
    return cleaned.isEmpty
        ? '鱼梦文档'
        : cleaned.substring(0, cleaned.length.clamp(0, 60));
  }

  String _cssColor(Color color) {
    final rgb = color.toARGB32() & 0xFFFFFF;
    return '#${rgb.toRadixString(16).padLeft(6, '0')}';
  }

  String _escapeHtml(String value) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
  }

  MarkdownImageSettings _previewSettings(BuildContext context) {
    final width = (MediaQuery.sizeOf(context).width - 32)
        .clamp(260, 760)
        .round();
    return MarkdownImageSettings(
      themeId: _themeId,
      splitMode: MarkdownSplitMode.single,
      width: width,
      padding: 28,
      radius: 14,
      fontSize: 14.5,
      showBorder: true,
      showFooter: false,
    );
  }

  String _themeLabel(String id) {
    return _documentThemes
            .where((theme) => theme.id == id)
            .map((theme) => theme.label)
            .firstOrNull ??
        '文档样式';
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final charCount = _markdownController.text
        .replaceAll(RegExp(r'\s+'), '')
        .runes
        .length;
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Stack(
        children: [
          PageBackdrop(
            child: SafeArea(
              bottom: false,
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                    child: Row(
                      children: [
                        if (widget.showBackButton)
                          IconButton(
                            tooltip: '返回',
                            onPressed: () => Navigator.of(context).pop(),
                            icon: const Icon(
                              Icons.arrow_back_ios_new_rounded,
                              size: 19,
                            ),
                          ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'MD 转文档',
                                style: Theme.of(context).textTheme.headlineSmall
                                    ?.copyWith(
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: -0.5,
                                    ),
                              ),
                              const SizedBox(height: 3),
                              Row(
                                children: [
                                  Container(
                                    width: 7,
                                    height: 7,
                                    decoration: BoxDecoration(
                                      color: _dirty
                                          ? const Color(0xFFF08C00)
                                          : const Color(0xFF19A974),
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Flexible(
                                    child: Text(
                                      '${_dirty ? '正在保存' : '已自动保存'} · $charCount 字 · ${_themeLabel(_themeId)}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: Theme.of(context)
                                          .textTheme
                                          .bodySmall
                                          ?.copyWith(
                                            color: scheme.onSurfaceVariant,
                                            fontWeight: FontWeight.w500,
                                          ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        _DocumentHeaderButton(
                          icon: Icons.copy_rounded,
                          label: '复制',
                          onTap: _copyMarkdown,
                        ),
                        const SizedBox(width: 6),
                        _DocumentHeaderButton(
                          icon: Icons.description_outlined,
                          label: 'Word',
                          primary: true,
                          onTap: _exporting ? null : _exportWord,
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                    child: AnimatedSegmentBar<_DocumentViewMode>(
                      value: _viewMode,
                      height: 42,
                      padding: 3,
                      indicatorRadius: 10,
                      fontSize: 12.5,
                      onChanged: (value) {
                        _editorFocus.unfocus();
                        setState(() => _viewMode = value);
                      },
                      options: const [
                        SegmentOption(
                          value: _DocumentViewMode.preview,
                          label: '文档预览',
                          icon: Icons.article_outlined,
                        ),
                        SegmentOption(
                          value: _DocumentViewMode.edit,
                          label: '编辑 Markdown',
                          icon: Icons.edit_note_rounded,
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: !_initialized
                        ? const Center(child: CircularProgressIndicator())
                        : _viewMode == _DocumentViewMode.edit
                        ? _buildEditor(scheme)
                        : _buildPreview(context),
                  ),
                ],
              ),
            ),
          ),
          if (_exporting)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.black.withValues(alpha: 0.45),
                child: const Center(
                  child: PremiumCard(
                    padding: EdgeInsets.symmetric(horizontal: 24, vertical: 18),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2.2),
                        ),
                        SizedBox(width: 12),
                        Text(
                          '正在生成 Word 文档…',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildPreview(BuildContext context) {
    return Column(
      children: [
        SizedBox(
          height: 42,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: _documentThemes.length,
            separatorBuilder: (_, _) => const SizedBox(width: 7),
            itemBuilder: (context, index) {
              final theme = _documentThemes[index];
              return ChoiceChip(
                label: Text(theme.label),
                selected: _themeId == theme.id,
                onSelected: (_) => _applyTheme(theme.id),
              );
            },
          ),
        ),
        const SizedBox(height: 6),
        Expanded(
          child: SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 28),
            child: Center(
              child: MarkdownCanvas(
                markdown: _markdownController.text,
                settings: _previewSettings(context),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildEditor(ColorScheme scheme) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 16),
      child: Container(
        decoration: BoxDecoration(
          color: scheme.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: scheme.outlineVariant),
        ),
        clipBehavior: Clip.antiAlias,
        child: TextField(
          controller: _markdownController,
          focusNode: _editorFocus,
          expands: true,
          maxLines: null,
          minLines: null,
          textAlignVertical: TextAlignVertical.top,
          keyboardType: TextInputType.multiline,
          style: TextStyle(
            fontFamily: 'monospace',
            fontSize: 13,
            height: 1.65,
            color: scheme.onSurface,
          ),
          decoration: InputDecoration(
            filled: false,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            contentPadding: const EdgeInsets.all(15),
            hintText: '# 输入 Markdown，导出 Word 文档…',
            hintStyle: TextStyle(
              color: scheme.onSurfaceVariant.withValues(alpha: 0.7),
            ),
          ),
        ),
      ),
    );
  }
}

class _DocumentHeaderButton extends StatelessWidget {
  const _DocumentHeaderButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.primary = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final bool primary;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PressScale(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 7),
        decoration: BoxDecoration(
          color: primary
              ? scheme.primary
              : scheme.surfaceContainer.withValues(alpha: 0.9),
          borderRadius: BorderRadius.circular(10),
          border: primary ? null : Border.all(color: scheme.outlineVariant),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 15,
              color: primary ? Colors.white : scheme.onSurface,
            ),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                color: primary ? Colors.white : scheme.onSurface,
                fontSize: 10.5,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
