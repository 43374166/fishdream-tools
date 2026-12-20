import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:gal/gal.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../../core/widgets/segment_bar.dart';
import 'data/markdown_api.dart';
import 'data/markdown_image_models.dart';
import 'data/markdown_import_bridge.dart';
import 'data/markdown_image_paginator.dart';
import 'markdown_document_screen.dart';
import 'widgets/image_library_sheet.dart';
import 'widgets/markdown_ai_sheet.dart';
import 'widgets/markdown_canvas.dart';
import 'widgets/markdown_immersive_preview.dart';
import 'widgets/markdown_settings_sheet.dart';

enum _MarkdownViewMode { edit, preview }

class MarkdownImageScreen extends StatefulWidget {
  const MarkdownImageScreen({
    super.key,
    this.initialMarkdown,
    this.importedFrom,
    this.showBackButton = false,
  });

  final String? initialMarkdown;
  final String? importedFrom;
  final bool showBackButton;

  @override
  State<MarkdownImageScreen> createState() => _MarkdownImageScreenState();
}

class _MarkdownImageScreenState extends State<MarkdownImageScreen> {
  static const _stateKey = 'markdown_image_state_v1';

  final TextEditingController _markdownController = TextEditingController();
  final FocusNode _editorFocus = FocusNode();
  MarkdownImageSettings _settings = const MarkdownImageSettings();
  _MarkdownViewMode _viewMode = _MarkdownViewMode.preview;
  List<String> _pages = const [];
  List<GlobalKey> _pageKeys = const [];
  Timer? _paginateTimer;
  Timer? _saveTimer;
  bool _initialized = false;
  bool _dirty = false;
  bool _exporting = false;
  String _exportStatus = '';
  double? _exportProgress;
  ImportedMarkdownPayload? _lastExternalImport;

  @override
  void initState() {
    super.initState();
    _markdownController.addListener(_onMarkdownChanged);
    markdownImageImportRequests.addListener(_onExternalImport);
    unawaited(_restoreState());
  }

  @override
  void dispose() {
    _paginateTimer?.cancel();
    _saveTimer?.cancel();
    _markdownController.removeListener(_onMarkdownChanged);
    markdownImageImportRequests.removeListener(_onExternalImport);
    if (_initialized) {
      unawaited(_persistNow());
    }
    _markdownController.dispose();
    _editorFocus.dispose();
    super.dispose();
  }

  Future<void> _restoreState() async {
    final prefs = await SharedPreferences.getInstance();
    MarkdownImageState state = const MarkdownImageState(
      markdown: sampleMarkdown,
      settings: MarkdownImageSettings(),
    );
    final raw = prefs.getString(_stateKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        state = MarkdownImageState.fromJson(
          (jsonDecode(raw) as Map).cast<String, dynamic>(),
        );
      } catch (_) {
        // Corrupted local state falls back to the sample document.
      }
    }
    final imported = widget.initialMarkdown;
    final hasImport = imported != null && imported.trim().isNotEmpty;
    if (hasImport) {
      state = MarkdownImageState(markdown: imported, settings: state.settings);
    }
    if (!mounted) return;
    _markdownController.text = state.markdown;
    _settings = state.settings;
    _initialized = true;
    _dirty = hasImport;
    _recomputePages();
    if (hasImport) {
      await _persistNow();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _showMessage('已导入 ${widget.importedFrom ?? '策划'} 内容');
        }
      });
    }
  }

  void _onExternalImport() {
    final payload = markdownImageImportRequests.value;
    if (!mounted ||
        payload == null ||
        identical(payload, _lastExternalImport)) {
      return;
    }
    _lastExternalImport = payload;
    _setMarkdown(payload.markdown);
    _saveTimer?.cancel();
    unawaited(_persistNow());
    _showMessage('已导入 ${payload.source} 内容');
  }

  void _onMarkdownChanged() {
    if (!_initialized) return;
    _dirty = true;
    _paginateTimer?.cancel();
    _paginateTimer = Timer(const Duration(milliseconds: 130), () {
      if (mounted) _recomputePages();
    });
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 450), () {
      if (mounted) unawaited(_persistNow());
    });
    if (mounted) setState(() {});
  }

  void _recomputePages() {
    final pages = paginateMarkdown(_markdownController.text, _settings);
    if (!mounted) return;
    setState(() {
      _pages = pages;
      _pageKeys = List.generate(pages.length, (_) => GlobalKey());
    });
  }

  void _applySettings(MarkdownImageSettings next) {
    _settings = next;
    _dirty = true;
    _recomputePages();
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 350), () {
      if (mounted) unawaited(_persistNow());
    });
  }

  Future<void> _persistNow() async {
    final snapshot = jsonEncode(
      MarkdownImageState(
        markdown: _markdownController.text,
        settings: _settings,
      ).toJson(),
    );
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_stateKey, snapshot);
    if (mounted && _dirty) {
      setState(() => _dirty = false);
    }
  }

  Future<void> _openSettings() async {
    _editorFocus.unfocus();
    await AppBottomSheet.show<void>(
      context: context,
      builder: (_) => MarkdownSettingsSheet(
        initialSettings: _settings,
        onChanged: _applySettings,
      ),
    );
  }

  Future<void> _chooseTemplate() async {
    _editorFocus.unfocus();
    final content = await AppBottomSheet.show<String>(
      context: context,
      isScrollControlled: false,
      builder: (sheetContext) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 2, 18, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    '选择 Markdown 模板',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(sheetContext).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: 10),
            for (final template in markdownTemplates)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: PremiumCard(
                  onTap: () => Navigator.of(sheetContext).pop(template.content),
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: Theme.of(
                            context,
                          ).colorScheme.primary.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(
                          Icons.article_outlined,
                          color: Theme.of(context).colorScheme.primary,
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 11),
                      Expanded(
                        child: Text(
                          template.label,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                      ),
                      Icon(
                        Icons.chevron_right_rounded,
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
    if (content != null) {
      _setMarkdown(content);
      _showMessage('已载入模板');
    }
  }

  Future<void> _importFile() async {
    _editorFocus.unfocus();
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: const ['md', 'markdown', 'txt'],
        withData: true,
      );
      if (result == null || result.files.isEmpty) return;
      final file = result.files.single;
      Uint8List? bytes = file.bytes;
      if (bytes == null && file.path != null) {
        bytes = await File(file.path!).readAsBytes();
      }
      if (bytes == null) throw Exception('无法读取文件内容');
      final text = utf8.decode(bytes, allowMalformed: true);
      if (text.trim().isEmpty) throw Exception('文件内容为空');
      _setMarkdown(text);
      _showMessage('已导入 ${file.name}');
    } catch (error) {
      _showMessage(error.toString().replaceFirst('Exception: ', ''));
    }
  }

  void _setMarkdown(String text) {
    _markdownController.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
    _recomputePages();
  }

  void _insertAtCursor(String snippet) {
    final text = _markdownController.text;
    final selection = _markdownController.selection;
    final start = selection.isValid ? selection.start : text.length;
    final end = selection.isValid ? selection.end : text.length;
    final before = text.substring(0, start);
    final after = text.substring(end);
    final prefix = before.isEmpty
        ? ''
        : before.endsWith('\n\n')
        ? ''
        : before.endsWith('\n')
        ? '\n'
        : '\n\n';
    final suffix = after.isEmpty
        ? ''
        : after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
        ? '\n'
        : '\n\n';
    final insertion = '$prefix$snippet$suffix';
    final next = '$before$insertion$after';
    final caret = before.length + prefix.length + snippet.length;
    _markdownController.value = TextEditingValue(
      text: next,
      selection: TextSelection.collapsed(offset: caret),
    );
    _recomputePages();
    _editorFocus.requestFocus();
  }

  void _insertDivider() {
    final nextSettings = _settings.copyWith(
      splitMode: MarkdownSplitMode.divider,
    );
    _applySettings(nextSettings);
    _insertAtCursor('---');
    _showMessage('已插入分割线，并切换到分割线拆分模式');
  }

  Future<void> _openImageLibrary() async {
    _editorFocus.unfocus();
    final selection = await AppBottomSheet.show<MarkdownLibrarySelection>(
      context: context,
      builder: (_) => const ImageLibrarySheet(),
    );
    if (selection == null) return;
    final image = selection.image;
    final alt = selection.alt.isNotEmpty
        ? selection.alt
        : image.fileName.replaceFirst(RegExp(r'\.[^.]+$'), '');
    final safeAlt = alt.replaceAll(']', r'\]');
    final url = resolveMediaUrl(image.url);
    _insertAtCursor('![$safeAlt]($url)');
    _showMessage('图片已插入 Markdown');
  }

  Future<void> _openAi() async {
    _editorFocus.unfocus();
    final markdown = await AppBottomSheet.show<String>(
      context: context,
      builder: (_) => MarkdownAiSheet(content: _markdownController.text),
    );
    if (markdown == null || markdown.trim().isEmpty) return;
    _setMarkdown(markdown);
    _showMessage('AI 结果已应用到编辑器');
  }

  Future<void> _openDocument() async {
    _editorFocus.unfocus();
    await pushPremium(
      context,
      MarkdownDocumentScreen(
        initialMarkdown: _markdownController.text,
        importedFrom: 'MD 转图',
        showBackButton: true,
      ),
    );
  }

  void _openImmersivePreview(int initialIndex) {
    if (_pages.isEmpty) return;
    _editorFocus.unfocus();
    pushPremium(
      context,
      MarkdownImmersivePreview(
        pages: List<String>.from(_pages),
        settings: _settings,
        initialIndex: initialIndex,
      ),
    );
  }

  Future<void> _copyMarkdown() async {
    await Clipboard.setData(ClipboardData(text: _markdownController.text));
    _showMessage('Markdown 已复制');
  }

  Future<void> _clearContent() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('清空 Markdown？'),
        content: const Text('当前编辑内容会被清空，此操作无法撤销。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('清空'),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      _setMarkdown('');
    }
  }

  Future<void> _precacheImages() async {
    final urls = RegExp(r'!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)')
        .allMatches(_markdownController.text)
        .map((match) => match.group(1) ?? '')
        .where((url) => url.startsWith('http') || url.startsWith('/'))
        .map(resolveMediaUrl)
        .toSet();
    if (urls.isEmpty) return;
    await Future.wait(
      urls.map((url) async {
        try {
          await precacheImage(
            NetworkImage(url),
            context,
            onError: (_, _) {},
          ).timeout(const Duration(seconds: 5));
        } catch (_) {
          // A failed image renders a placeholder; export still continues.
        }
      }),
    );
  }

  Future<List<Uint8List>> _capturePages() async {
    if (_dirty) await _persistNow();
    await _precacheImages();
    await WidgetsBinding.instance.endOfFrame;
    final bytesList = <Uint8List>[];
    for (var index = 0; index < _pages.length; index++) {
      if (!mounted) break;
      setState(() {
        _exportStatus = '正在渲染第 ${index + 1}/${_pages.length} 张高清图';
        _exportProgress = _pages.isEmpty ? 0 : index / _pages.length;
      });
      await WidgetsBinding.instance.endOfFrame;
      final boundary = _pageKeys[index].currentContext?.findRenderObject();
      if (boundary is! RenderRepaintBoundary) {
        continue;
      }
      final size = boundary.size;
      if (size.isEmpty) continue;
      const maxPixels = 24_000_000.0;
      const maxSide = 12000.0;
      var pixelRatio = 3.0;
      pixelRatio = math.min(
        pixelRatio,
        math.sqrt(maxPixels / (size.width * size.height)),
      );
      pixelRatio = math.min(
        pixelRatio,
        maxSide / math.max(size.width, size.height),
      );
      pixelRatio = pixelRatio.clamp(0.75, 3.0).toDouble();
      final image = await boundary.toImage(pixelRatio: pixelRatio);
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      image.dispose();
      if (data == null) continue;
      bytesList.add(data.buffer.asUint8List());
    }
    if (mounted) {
      setState(() {
        _exportStatus = '高清图渲染完成';
        _exportProgress = 1;
      });
    }
    return bytesList;
  }

  Future<void> _runExport(Future<void> Function(List<Uint8List>) action) async {
    if (_exporting) return;
    _editorFocus.unfocus();
    final previousMode = _viewMode;
    if (previousMode == _MarkdownViewMode.edit) {
      setState(() => _viewMode = _MarkdownViewMode.preview);
    }
    _recomputePages();
    await WidgetsBinding.instance.endOfFrame;
    setState(() {
      _exporting = true;
      _exportStatus = '准备渲染图片';
      _exportProgress = 0;
    });
    try {
      final images = await _capturePages();
      if (images.isEmpty) {
        throw Exception('没有可导出的页面');
      }
      if (previousMode == _MarkdownViewMode.edit && mounted) {
        setState(() => _viewMode = previousMode);
      }
      if (mounted) {
        setState(() {
          _exportStatus = '正在处理 ${images.length} 张图片';
          _exportProgress = null;
        });
      }
      await action(images);
    } catch (error) {
      _showMessage('导出失败：${error.toString().replaceFirst('Exception: ', '')}');
    } finally {
      if (mounted) {
        setState(() {
          if (previousMode == _MarkdownViewMode.edit &&
              _viewMode != previousMode) {
            _viewMode = previousMode;
          }
          _exporting = false;
          _exportStatus = '';
          _exportProgress = null;
        });
      }
    }
  }

  Future<void> _saveToGallery() {
    return _runExport((images) async {
      var granted = await Gal.hasAccess();
      if (!granted) granted = await Gal.requestAccess();
      if (!granted) {
        throw Exception('未获得相册写入权限，请在系统设置中允许添加照片');
      }
      final baseName = _exportBaseName();
      for (var i = 0; i < images.length; i++) {
        if (mounted) {
          setState(() {
            _exportStatus = '正在保存第 ${i + 1}/${images.length} 张到相册';
            _exportProgress = i / images.length;
          });
        }
        final suffix = images.length > 1
            ? '_${(i + 1).toString().padLeft(2, '0')}'
            : '';
        await Gal.putImageBytes(images[i], name: '$baseName$suffix');
      }
      _showMessage('已保存 ${images.length} 张高清图片到相册');
    });
  }

  Future<void> _shareImages() {
    final renderBox = context.findRenderObject();
    final origin = renderBox is RenderBox && renderBox.hasSize
        ? renderBox.localToGlobal(Offset.zero) & renderBox.size
        : null;
    return _runExport((images) async {
      final tempDir = await getTemporaryDirectory();
      final folder = Directory(
        '${tempDir.path}/fishdream_md_${DateTime.now().millisecondsSinceEpoch}',
      );
      await folder.create(recursive: true);
      final baseName = _exportBaseName();
      final files = <XFile>[];
      for (var i = 0; i < images.length; i++) {
        final suffix = images.length > 1
            ? '_${(i + 1).toString().padLeft(2, '0')}'
            : '';
        final file = File('${folder.path}/$baseName$suffix.png');
        await file.writeAsBytes(images[i], flush: true);
        files.add(XFile(file.path, mimeType: 'image/png'));
      }
      await SharePlus.instance.share(
        ShareParams(
          files: files,
          subject: _markdownTitle(),
          text: '由鱼梦工具生成的 Markdown 高清图片',
          sharePositionOrigin: origin,
        ),
      );
    });
  }

  String _markdownTitle() {
    final heading = RegExp(
      r'^\s*#\s+(.+)$',
      multiLine: true,
    ).firstMatch(_markdownController.text)?.group(1)?.trim();
    if (heading != null && heading.isNotEmpty) return heading;
    return 'Markdown 图片';
  }

  String _exportBaseName() {
    final title = _markdownTitle();
    final sanitized = title
        .replaceAll(RegExp(r'[\\/:*?"<>|\s]+'), '_')
        .replaceAll(RegExp(r'_+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
    final clipped = sanitized.runes.length > 36
        ? String.fromCharCodes(sanitized.runes.take(36))
        : sanitized;
    return 'fishdream_${clipped.isEmpty ? 'markdown' : clipped}';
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
                    padding: EdgeInsets.fromLTRB(
                      widget.showBackButton ? 8 : 18,
                      12,
                      10,
                      8,
                    ),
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
                                'MD 转图',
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
                                      '${_dirty ? '正在保存' : '已自动保存'} · ${_pages.length} 张 · $charCount 字',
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
                        _HeaderExportButton(
                          icon: Icons.save_alt_rounded,
                          label: '保存',
                          onTap: _exporting ? null : _saveToGallery,
                        ),
                        const SizedBox(width: 6),
                        _HeaderExportButton(
                          icon: Icons.ios_share_rounded,
                          label: '分享',
                          primary: true,
                          onTap: _exporting ? null : _shareImages,
                        ),
                        const SizedBox(width: 2),
                        PopupMenuButton<String>(
                          enabled: !_exporting,
                          tooltip: '更多操作',
                          padding: EdgeInsets.zero,
                          onSelected: (value) {
                            if (value == 'appearance') _openSettings();
                            if (value == 'ai') _openAi();
                            if (value == 'document') _openDocument();
                            if (value == 'copy') _copyMarkdown();
                            if (value == 'import') _importFile();
                            if (value == 'clear') _clearContent();
                          },
                          itemBuilder: (_) => const [
                            PopupMenuItem(
                              value: 'appearance',
                              child: Text('主题与外观'),
                            ),
                            PopupMenuItem(value: 'ai', child: Text('AI 助手')),
                            PopupMenuItem(
                              value: 'document',
                              child: Text('转到 MD 文档'),
                            ),
                            PopupMenuItem(
                              value: 'copy',
                              child: Text('复制 Markdown'),
                            ),
                            PopupMenuItem(
                              value: 'import',
                              child: Text('导入 Markdown 文件'),
                            ),
                            PopupMenuItem(value: 'clear', child: Text('清空编辑区')),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 2, 16, 10),
                    child: _ViewModeBar(
                      mode: _viewMode,
                      onChanged: (value) {
                        _editorFocus.unfocus();
                        setState(() => _viewMode = value);
                      },
                    ),
                  ),
                  Expanded(
                    child: !_initialized
                        ? const Center(child: CircularProgressIndicator())
                        : switch (_viewMode) {
                            _MarkdownViewMode.edit => _buildEditorPane(),
                            _MarkdownViewMode.preview => _buildPreviewPane(),
                          },
                  ),
                ],
              ),
            ),
          ),
          if (_exporting)
            Positioned.fill(
              child: _ExportOverlay(
                status: _exportStatus,
                progress: _exportProgress,
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildEditorPane() {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        children: [
          SizedBox(
            height: 40,
            child: ListView(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              children: [
                _ToolButton(
                  icon: Icons.file_open_outlined,
                  label: '导入',
                  onTap: _importFile,
                ),
                _ToolButton(
                  icon: Icons.dashboard_customize_outlined,
                  label: '模板',
                  onTap: _chooseTemplate,
                ),
                _ToolButton(
                  icon: Icons.photo_library_outlined,
                  label: '图片库',
                  onTap: _openImageLibrary,
                ),
                _ToolButton(
                  icon: Icons.horizontal_rule_rounded,
                  label: '分割线',
                  onTap: _insertDivider,
                ),
                _ToolButton(
                  icon: Icons.auto_awesome_rounded,
                  label: 'AI 助手',
                  onTap: _openAi,
                ),
                _ToolButton(
                  icon: Icons.tune_rounded,
                  label: '外观',
                  onTap: _openSettings,
                ),
                _ToolButton(
                  icon: Icons.copy_rounded,
                  label: '复制',
                  onTap: _copyMarkdown,
                ),
              ],
            ),
          ),
          const SizedBox(height: 7),
          Expanded(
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
                  hintText: '# 输入 Markdown 开始创作…',
                  hintStyle: TextStyle(
                    color: scheme.onSurfaceVariant.withValues(alpha: 0.65),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }

  Widget _buildPreviewPane() {
    if (_pages.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    final theme = _settings.theme;
    final scheme = Theme.of(context).colorScheme;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 0, 14, 8),
          child: Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  color: theme.accent,
                  shape: BoxShape.circle,
                  border: Border.all(color: theme.border),
                ),
              ),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  '${theme.name} · ${_settings.width}px · 点击页面可全屏放大',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: scheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              TextButton.icon(
                onPressed: _openSettings,
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 6,
                  ),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                icon: const Icon(Icons.tune_rounded, size: 16),
                label: const Text('外观'),
              ),
            ],
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 24),
            physics: const BouncingScrollPhysics(),
            child: Column(
              children: [
                for (var index = 0; index < _pages.length; index++)
                  _PreviewSheet(
                    key: ValueKey('preview-$index-${_pages[index].hashCode}'),
                    pageKey: _pageKeys.length > index ? _pageKeys[index] : null,
                    markdown: _pages[index],
                    settings: _settings,
                    index: index,
                    pageCount: _pages.length,
                    onTap: () => _openImmersivePreview(index),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _PreviewSheet extends StatelessWidget {
  const _PreviewSheet({
    super.key,
    required this.pageKey,
    required this.markdown,
    required this.settings,
    required this.index,
    required this.pageCount,
    required this.onTap,
  });

  final GlobalKey? pageKey;
  final String markdown;
  final MarkdownImageSettings settings;
  final int index;
  final int pageCount;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = settings.theme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        children: [
          SizedBox(
            width: math.min(
              settings.width.toDouble(),
              MediaQuery.sizeOf(context).width - 32,
            ),
            child: Row(
              children: [
                Text(
                  '第 ${index + 1} / $pageCount 张',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const Spacer(),
                Text(
                  '点击放大 · ${settings.width}px',
                  style: TextStyle(
                    color: theme.accent,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          PressScale(
            onTap: onTap,
            scale: 0.985,
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.topCenter,
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(
                    settings.radius.toDouble(),
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.12),
                      blurRadius: 28,
                      offset: const Offset(0, 12),
                    ),
                  ],
                ),
                child: RepaintBoundary(
                  key: pageKey,
                  child: MarkdownCanvas(
                    markdown: markdown,
                    settings: settings,
                    pageIndex: index,
                    pageCount: pageCount,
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

class _ViewModeBar extends StatelessWidget {
  const _ViewModeBar({required this.mode, required this.onChanged});

  final _MarkdownViewMode mode;
  final ValueChanged<_MarkdownViewMode> onChanged;

  @override
  Widget build(BuildContext context) {
    return AnimatedSegmentBar<_MarkdownViewMode>(
      value: mode,
      onChanged: onChanged,
      height: 44,
      indicatorRadius: 11,
      iconSize: 16,
      fontSize: 12.5,
      options: const [
        SegmentOption(
          value: _MarkdownViewMode.edit,
          label: '编辑',
          icon: Icons.edit_note_rounded,
        ),
        SegmentOption(
          value: _MarkdownViewMode.preview,
          label: '预览',
          icon: Icons.visibility_outlined,
        ),
      ],
    );
  }
}

class _ToolButton extends StatelessWidget {
  const _ToolButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(right: 7),
      child: PressScale(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: scheme.surface,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(color: scheme.outlineVariant),
          ),
          child: Row(
            children: [
              Icon(icon, size: 15, color: scheme.primary),
              const SizedBox(width: 5),
              Text(
                label,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HeaderExportButton extends StatelessWidget {
  const _HeaderExportButton({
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
    final enabled = onTap != null;
    final background = primary
        ? (enabled ? scheme.primary : scheme.surfaceContainerHighest)
        : scheme.surface.withValues(alpha: 0.9);
    final foreground = primary
        ? (enabled ? scheme.onPrimary : scheme.onSurfaceVariant)
        : (enabled ? scheme.onSurface : scheme.onSurfaceVariant);
    return PressScale(
      onTap: onTap,
      child: Container(
        height: 38,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: primary ? Colors.transparent : scheme.outlineVariant,
          ),
          boxShadow: primary && enabled
              ? [
                  BoxShadow(
                    color: scheme.primary.withValues(alpha: 0.24),
                    blurRadius: 12,
                    offset: const Offset(0, 5),
                  ),
                ]
              : null,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: foreground),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                color: foreground,
                fontSize: 12,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ExportOverlay extends StatelessWidget {
  const _ExportOverlay({required this.status, required this.progress});

  final String status;
  final double? progress;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ColoredBox(
      color: Colors.black.withValues(alpha: 0.46),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(30),
          child: PremiumCard(
            padding: const EdgeInsets.all(22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 58,
                  height: 58,
                  decoration: BoxDecoration(
                    color: scheme.primary.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Icon(
                    Icons.high_quality_rounded,
                    color: scheme.primary,
                    size: 29,
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  '正在生成高清图片',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Text(
                  status.isEmpty ? '请稍候…' : status,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 15),
                LinearProgressIndicator(value: progress),
                const SizedBox(height: 9),
                Text(
                  '高清渲染会占用少量内存，请保持应用在前台',
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 10.5,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
