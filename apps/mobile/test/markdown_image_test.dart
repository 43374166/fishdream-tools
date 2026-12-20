import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/features/markdown/data/markdown_api.dart';
import 'package:multi_ai_platform/features/markdown/data/markdown_image_models.dart';
import 'package:multi_ai_platform/features/markdown/data/markdown_image_paginator.dart';
import 'package:multi_ai_platform/features/markdown/data/markdown_import_bridge.dart';
import 'package:multi_ai_platform/features/markdown/markdown_document_screen.dart';
import 'package:multi_ai_platform/features/markdown/markdown_image_screen.dart';
import 'package:multi_ai_platform/features/markdown/widgets/markdown_canvas.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('split mode respects manual dividers outside fenced code blocks', () {
    const markdown = '''# 第一页

内容一

```md
---
<!-- split -->
```

---

<!-- split -->

# 第三页
''';
    final pages = splitMarkdownByDivider(markdown);
    expect(pages.length, 2);
    expect(pages.first, contains('# 第一页'));
    expect(pages.first, contains('```md'));
    expect(pages.first, contains('---'));
    expect(pages.first, isNot(contains('# 第三页')));
    expect(pages.last, contains('# 第三页'));
  });

  test('single mode keeps the whole document as one image', () {
    final pages = paginateMarkdown(
      sampleMarkdown,
      const MarkdownImageSettings(splitMode: MarkdownSplitMode.single),
    );
    expect(pages.length, 1);
    expect(pages.single, sampleMarkdown.trim());
  });

  test('auto mode paginates long blocks and splits oversized code fences', () {
    final code = List.generate(
      90,
      (index) => 'final value$index = $index;',
    ).join('\n');
    final markdown =
        '''# 自动分页测试

## 长段落

${List.filled(80, '这是一段用于验证自动分页的中文内容。').join()}

## 列表

- 第一项
- 第二项
- 第三项

## 表格

| 名称 | 说明 |
| --- | --- |
| 自动分页 | 按内容块估算高度 |
| 高清导出 | 支持多张 PNG |

## 代码

```dart
$code
```
''';
    final pages = paginateMarkdown(
      markdown,
      const MarkdownImageSettings(
        splitMode: MarkdownSplitMode.auto,
        autoHeight: 960,
        width: 360,
        padding: 24,
      ),
    );
    expect(pages.length, greaterThan(2));
    expect(pages.every((page) => page.trim().isNotEmpty), isTrue);
    expect(
      pages
          .expand((page) => page.split('\n'))
          .any((line) => line.contains('final value89')),
      isTrue,
    );
    final codePages = pages.where((page) => page.contains('```dart')).toList();
    expect(codePages.length, greaterThan(1));
    expect(codePages.every((page) => page.trim().endsWith('```')), isTrue);
  });

  test('settings round-trip all visual options and themes are complete', () {
    const settings = MarkdownImageSettings(
      themeId: 'berry',
      splitMode: MarkdownSplitMode.divider,
      autoHeight: 1500,
      width: 520,
      padding: 48,
      radius: 32,
      fontSize: 18,
      pattern: MarkdownPattern.aurora,
      showBorder: false,
      showFooter: false,
    );
    final restored = MarkdownImageSettings.fromJson(settings.toJson());
    expect(restored.themeId, 'berry');
    expect(restored.splitMode, MarkdownSplitMode.divider);
    expect(restored.autoHeight, 1500);
    expect(restored.width, 520);
    expect(restored.padding, 48);
    expect(restored.radius, 32);
    expect(restored.fontSize, 18);
    expect(restored.pattern, MarkdownPattern.aurora);
    expect(restored.showBorder, isFalse);
    expect(restored.showFooter, isFalse);
    expect(markdownThemes.length, 11);
    expect(markdownThemeById('missing').id, 'minimal');
  });

  test('resolves backend relative media URLs against the configured host', () {
    expect(
      resolveMediaUrl('/uploads/md-images/a.png'),
      'https://tools.fishdream.xyz:10443/uploads/md-images/a.png',
    );
    expect(
      resolveMediaUrl('https://cdn.example.com/image.png'),
      'https://cdn.example.com/image.png',
    );
    expect(resolveMediaUrl('data:image/png;base64,AA=='), startsWith('data:'));
  });

  testWidgets('markdown workspace uses edit/preview and top export actions', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: const MarkdownImageScreen(),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('MD 转图'), findsOneWidget);
    expect(find.text('保存'), findsOneWidget);
    expect(find.text('分享'), findsOneWidget);
    expect(find.text('保存到相册'), findsNothing);
    expect(find.text('分享高清图'), findsNothing);
    expect(find.text('分屏'), findsNothing);
    expect(find.textContaining('点击放大'), findsWidgets);

    await tester.tap(find.byType(MarkdownCanvas).first);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.textContaining('预览 1 /'), findsOneWidget);
    expect(find.text('双指缩放 · 左右滑动切页'), findsOneWidget);
    await tester.tap(find.byTooltip('关闭预览'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('编辑'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('图片库'), findsOneWidget);
    expect(find.text('AI 助手'), findsOneWidget);
    expect(find.text('保存到相册'), findsNothing);
  });

  testWidgets('RepaintBoundary exports MarkdownCanvas at high pixel ratio', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(520 * 3, 1400 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final key = GlobalKey();
    const settings = MarkdownImageSettings(
      themeId: 'ocean',
      splitMode: MarkdownSplitMode.single,
      width: 420,
      autoHeight: 1200,
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: Center(
              child: RepaintBoundary(
                key: key,
                child: const MarkdownCanvas(
                  markdown: '# 导出测试\n\n这是一段用于验证高清导出的正文。',
                  settings: settings,
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final boundary =
        key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final bytes = await tester.runAsync(() async {
      final image = await boundary.toImage(pixelRatio: 2);
      expect(image.width, 840);
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      image.dispose();
      return data?.buffer.asUint8List();
    });
    expect(bytes, isNotNull);
    expect(bytes!.length, greaterThan(1000));
  });

  testWidgets('markdown image screen accepts a one-click plan import', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: const MarkdownImageScreen(),
      ),
    );
    await tester.pumpAndSettle();

    requestMarkdownImageImport(
      markdown: '# 导入测试\n\n这是从策划导入的内容。',
      source: '测试策划',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('编辑'));
    await tester.pumpAndSettle();
    final field = tester.widget<TextField>(find.byType(TextField).first);
    expect(field.controller?.text, contains('# 导入测试'));
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('markdown_image_state_v1'), contains('导入测试'));
    expect(tester.takeException(), isNull);
  });

  testWidgets('markdown document screen renders and edits imported Markdown', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: const MarkdownDocumentScreen(
          initialMarkdown: '# 导入文档\n\n这是策划生成的文档正文。',
          importedFrom: '测试策划',
          showBackButton: true,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('MD 转文档'), findsOneWidget);
    expect(find.text('Word'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('编辑 Markdown'));
    await tester.pumpAndSettle();
    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.controller?.text, contains('# 导入文档'));
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('markdown_document_state_v1'), contains('导入文档'));
  });

  testWidgets('markdown document screen fits a narrow dark phone', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(320 * 3, 568 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.dark,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: const MarkdownDocumentScreen(
          initialMarkdown: '# 窄屏文档\n\n这是一段适配暗色模式的正文。',
          importedFrom: '测试策划',
          showBackButton: true,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('MD 转文档'), findsOneWidget);
    expect(find.text('Word'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
