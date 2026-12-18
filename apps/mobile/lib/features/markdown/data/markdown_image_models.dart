import 'package:flutter/material.dart';

enum MarkdownSplitMode { single, auto, divider }

enum MarkdownPattern { none, dots, grid, aurora }

class MarkdownThemeDef {
  const MarkdownThemeDef({
    required this.id,
    required this.name,
    required this.description,
    required this.background,
    required this.foreground,
    required this.heading,
    required this.muted,
    required this.accent,
    required this.accentSoft,
    required this.border,
    required this.codeBackground,
    required this.codeText,
    required this.tableHead,
  });

  final String id;
  final String name;
  final String description;
  final Color background;
  final Color foreground;
  final Color heading;
  final Color muted;
  final Color accent;
  final Color accentSoft;
  final Color border;
  final Color codeBackground;
  final Color codeText;
  final Color tableHead;
}

const List<MarkdownThemeDef> markdownThemes = [
  MarkdownThemeDef(
    id: 'minimal',
    name: '极简白',
    description: '干净、专业、适合知识分享',
    background: Color(0xFFFFFFFF),
    foreground: Color(0xFF162033),
    heading: Color(0xFF111827),
    muted: Color(0xFF64748B),
    accent: Color(0xFF2563EB),
    accentSoft: Color(0xFFE8F0FF),
    border: Color(0xFFDCE3ED),
    codeBackground: Color(0xFF101827),
    codeText: Color(0xFFE5EDF9),
    tableHead: Color(0xFFF3F6FA),
  ),
  MarkdownThemeDef(
    id: 'warm',
    name: '暖阳',
    description: '柔和暖色，阅读友好',
    background: Color(0xFFFFF8F1),
    foreground: Color(0xFF4A2F24),
    heading: Color(0xFF9A3412),
    muted: Color(0xFF8B6B5A),
    accent: Color(0xFFF97316),
    accentSoft: Color(0xFFFFEAD7),
    border: Color(0xFFF3D7C3),
    codeBackground: Color(0xFF3C251D),
    codeText: Color(0xFFFFEADC),
    tableHead: Color(0xFFFFEAD7),
  ),
  MarkdownThemeDef(
    id: 'ocean',
    name: '深海',
    description: '深色背景与青蓝强调',
    background: Color(0xFF0D1B2A),
    foreground: Color(0xFFE9F4F4),
    heading: Color(0xFFFFFFFF),
    muted: Color(0xFF9FB8C5),
    accent: Color(0xFF4FD1C5),
    accentSoft: Color(0xFF123A40),
    border: Color(0xFF27404F),
    codeBackground: Color(0xFF07121D),
    codeText: Color(0xFFD8F6F2),
    tableHead: Color(0xFF153041),
  ),
  MarkdownThemeDef(
    id: 'morandi',
    name: '莫兰迪',
    description: '低饱和高级灰与柔雾色',
    background: Color(0xFFF0EEEA),
    foreground: Color(0xFF44413D),
    heading: Color(0xFF34312D),
    muted: Color(0xFF7C756D),
    accent: Color(0xFF8A7866),
    accentSoft: Color(0xFFE1D9CF),
    border: Color(0xFFD7D0C7),
    codeBackground: Color(0xFF403B35),
    codeText: Color(0xFFF1ECE5),
    tableHead: Color(0xFFE3DDD5),
  ),
  MarkdownThemeDef(
    id: 'magazine',
    name: '杂志',
    description: '强标题与专业编辑排版',
    background: Color(0xFFF8F5EF),
    foreground: Color(0xFF25211C),
    heading: Color(0xFF11100E),
    muted: Color(0xFF756E64),
    accent: Color(0xFFC2410C),
    accentSoft: Color(0xFFF6DFD3),
    border: Color(0xFFDDD5C9),
    codeBackground: Color(0xFF201D19),
    codeText: Color(0xFFF8E9DD),
    tableHead: Color(0xFFECE5DA),
  ),
  MarkdownThemeDef(
    id: 'cyber',
    name: '赛博',
    description: '霓虹渐变与科技感',
    background: Color(0xFF0B1020),
    foreground: Color(0xFFEEF2FF),
    heading: Color(0xFFFFFFFF),
    muted: Color(0xFFA5B4FC),
    accent: Color(0xFF67E8F9),
    accentSoft: Color(0xFF16254A),
    border: Color(0xFF293C66),
    codeBackground: Color(0xFF050812),
    codeText: Color(0xFFC7F9FF),
    tableHead: Color(0xFF121D38),
  ),
  MarkdownThemeDef(
    id: 'paper',
    name: '纸张',
    description: '书页纹理与沉稳学术风',
    background: Color(0xFFFBF7ED),
    foreground: Color(0xFF3F372D),
    heading: Color(0xFF28231D),
    muted: Color(0xFF837665),
    accent: Color(0xFF7C5C3B),
    accentSoft: Color(0xFFEEE3D0),
    border: Color(0xFFDED2BE),
    codeBackground: Color(0xFF322B24),
    codeText: Color(0xFFF6ECDC),
    tableHead: Color(0xFFEEE5D5),
  ),
  MarkdownThemeDef(
    id: 'forest',
    name: '森系',
    description: '自然绿意与轻户外质感',
    background: Color(0xFFF1F7EF),
    foreground: Color(0xFF243A2D),
    heading: Color(0xFF153522),
    muted: Color(0xFF667A6D),
    accent: Color(0xFF2F855A),
    accentSoft: Color(0xFFDCEFE0),
    border: Color(0xFFCCDFCF),
    codeBackground: Color(0xFF1E3327),
    codeText: Color(0xFFE4F5E8),
    tableHead: Color(0xFFDEECE1),
  ),
  MarkdownThemeDef(
    id: 'sakura',
    name: '樱花粉',
    description: '轻盈柔粉，适合生活、美妆与日常分享',
    background: Color(0xFFFFF5F8),
    foreground: Color(0xFF4B2837),
    heading: Color(0xFF8F1F4D),
    muted: Color(0xFF8A6171),
    accent: Color(0xFFE85D8F),
    accentSoft: Color(0xFFFFE0EB),
    border: Color(0xFFF0C8D6),
    codeBackground: Color(0xFF3D1E2D),
    codeText: Color(0xFFFFE7EF),
    tableHead: Color(0xFFFFE7F0),
  ),
  MarkdownThemeDef(
    id: 'rose',
    name: '玫瑰粉',
    description: '浓郁玫红与花瓣底色，适合品牌与情绪内容',
    background: Color(0xFFFFF0F3),
    foreground: Color(0xFF491B2A),
    heading: Color(0xFF7F102F),
    muted: Color(0xFF8A5A68),
    accent: Color(0xFFBE123C),
    accentSoft: Color(0xFFFBD5DF),
    border: Color(0xFFEDBAC8),
    codeBackground: Color(0xFF381521),
    codeText: Color(0xFFFFE4EC),
    tableHead: Color(0xFFF9DCE4),
  ),
  MarkdownThemeDef(
    id: 'berry',
    name: '莓果粉',
    description: '深莓夜色搭配柔亮粉光，适合夜间氛围内容',
    background: Color(0xFF24121B),
    foreground: Color(0xFFFFF1F5),
    heading: Color(0xFFFFFFFF),
    muted: Color(0xFFD4A4B4),
    accent: Color(0xFFFB7185),
    accentSoft: Color(0xFF4A2335),
    border: Color(0xFF522B3E),
    codeBackground: Color(0xFF160A10),
    codeText: Color(0xFFFFE0E9),
    tableHead: Color(0xFF3A1C2C),
  ),
];

MarkdownThemeDef markdownThemeById(String id) {
  return markdownThemes.firstWhere(
    (item) => item.id == id,
    orElse: () => markdownThemes.first,
  );
}

class MarkdownImageSettings {
  const MarkdownImageSettings({
    this.themeId = 'minimal',
    this.splitMode = MarkdownSplitMode.auto,
    this.autoHeight = 1200,
    this.width = 420,
    this.padding = 32,
    this.radius = 22,
    this.fontSize = 15,
    this.pattern = MarkdownPattern.none,
    this.showBorder = true,
    this.showFooter = true,
  });

  final String themeId;
  final MarkdownSplitMode splitMode;
  final int autoHeight;
  final int width;
  final int padding;
  final int radius;
  final double fontSize;
  final MarkdownPattern pattern;
  final bool showBorder;
  final bool showFooter;

  MarkdownThemeDef get theme => markdownThemeById(themeId);

  MarkdownImageSettings copyWith({
    String? themeId,
    MarkdownSplitMode? splitMode,
    int? autoHeight,
    int? width,
    int? padding,
    int? radius,
    double? fontSize,
    MarkdownPattern? pattern,
    bool? showBorder,
    bool? showFooter,
  }) {
    return MarkdownImageSettings(
      themeId: themeId ?? this.themeId,
      splitMode: splitMode ?? this.splitMode,
      autoHeight: autoHeight ?? this.autoHeight,
      width: width ?? this.width,
      padding: padding ?? this.padding,
      radius: radius ?? this.radius,
      fontSize: fontSize ?? this.fontSize,
      pattern: pattern ?? this.pattern,
      showBorder: showBorder ?? this.showBorder,
      showFooter: showFooter ?? this.showFooter,
    );
  }

  factory MarkdownImageSettings.fromJson(Map<String, dynamic> json) {
    return MarkdownImageSettings(
      themeId: json['theme']?.toString() ?? 'minimal',
      splitMode: MarkdownSplitMode.values.firstWhere(
        (item) => item.name == json['splitMode']?.toString(),
        orElse: () => MarkdownSplitMode.auto,
      ),
      autoHeight: int.tryParse(json['autoHeight']?.toString() ?? '') ?? 1200,
      width: int.tryParse(json['width']?.toString() ?? '') ?? 420,
      padding: int.tryParse(json['padding']?.toString() ?? '') ?? 32,
      radius: int.tryParse(json['radius']?.toString() ?? '') ?? 22,
      fontSize: double.tryParse(json['fontSize']?.toString() ?? '') ?? 15.0,
      pattern: MarkdownPattern.values.firstWhere(
        (item) => item.name == json['pattern']?.toString(),
        orElse: () => MarkdownPattern.none,
      ),
      showBorder: json['showBorder'] != false,
      showFooter: json['showFooter'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
    'theme': themeId,
    'splitMode': splitMode.name,
    'autoHeight': autoHeight,
    'width': width,
    'padding': padding,
    'radius': radius,
    'fontSize': fontSize,
    'pattern': pattern.name,
    'showBorder': showBorder,
    'showFooter': showFooter,
  };
}

class MarkdownImageState {
  const MarkdownImageState({required this.markdown, required this.settings});

  final String markdown;
  final MarkdownImageSettings settings;

  factory MarkdownImageState.fromJson(Map<String, dynamic> json) {
    return MarkdownImageState(
      markdown: json['markdown']?.toString() ?? sampleMarkdown,
      settings: MarkdownImageSettings.fromJson(
        json['settings'] is Map
            ? (json['settings'] as Map).cast<String, dynamic>()
            : const {},
      ),
    );
  }

  Map<String, dynamic> toJson() => {
    'version': 1,
    'markdown': markdown,
    'settings': settings.toJson(),
  };
}

class MarkdownImageItem {
  const MarkdownImageItem({
    required this.imageId,
    required this.fileName,
    required this.url,
    required this.mimeType,
    required this.fileSize,
    required this.width,
    required this.height,
    required this.createdAt,
  });

  final String imageId;
  final String fileName;
  final String url;
  final String mimeType;
  final int fileSize;
  final int width;
  final int height;
  final String createdAt;

  factory MarkdownImageItem.fromJson(Map<String, dynamic> json) {
    return MarkdownImageItem(
      imageId: json['imageId']?.toString() ?? '',
      fileName: json['fileName']?.toString() ?? '',
      url: json['url']?.toString() ?? '',
      mimeType: json['mimeType']?.toString() ?? '',
      fileSize: int.tryParse(json['fileSize']?.toString() ?? '') ?? 0,
      width: int.tryParse(json['width']?.toString() ?? '') ?? 0,
      height: int.tryParse(json['height']?.toString() ?? '') ?? 0,
      createdAt: json['createdAt']?.toString() ?? '',
    );
  }
}

const String sampleMarkdown = '''# 把想法变成一张好看的图片

Markdown 不只是文档格式，也可以成为稳定、清晰、适合分享的视觉内容。

> 输入 Markdown，实时预览，一键导出高质量图片。

## 核心能力

- **11 套主题**：极简、暖阳、深海、莫兰迪、杂志、赛博、纸张、森系与粉色系列
- **多图拆分**：按内容块自动分页，也可用单独一行的 `---` 手动拆分
- 支持表格、任务列表、引用和代码
- 支持 PNG 高清导出、保存相册与系统分享

## 数据展示

| 功能 | 状态 |
| --- | --- |
| 实时预览 | 支持 |
| 多主题 | 支持 |
| 高清导出 | 支持 |

### 一段代码

```dart
const idea = "Markdown";
final output = "Image";
print("\$idea → \$output");
```

---

现在开始编辑你的内容。''';

const List<({String key, String label, String content})> markdownTemplates = [
  (key: 'knowledge', label: '知识卡片', content: sampleMarkdown),
  (
    key: 'photography',
    label: '摄影方案',
    content: '''# 故事感拍照策划

## 主题

在冬日的午后，用自然光记录一次安静的城市漫游。

## 角色

- 主角：林夏，女，摄影系学生
- 同行者：陈屿，男，建筑师

## 场景

1. 老街路口 · 初见
2. 咖啡馆窗边 · 靠近
3. 日落天台 · 余韵

## 镜头清单

| 镜头 | 景别 | 角度 | 张数 |
| --- | --- | --- | --- |
| 01 | 全景 | 平视 | 3 |
| 02 | 中景 | 过肩 | 2 |
| 03 | 近景 | 仰拍 | 2 |

> 让故事先发生，再按下快门。''',
  ),
  (
    key: 'product',
    label: '产品介绍',
    content: '''# 一个更高效的工作方式

## 为什么选择我们

- 更快的处理速度
- 更清晰的结果
- 更稳定的使用体验

> 让复杂工作变得简单。

## 核心功能

| 能力 | 说明 |
| --- | --- |
| 自动处理 | 减少重复劳动 |
| 智能分析 | 快速发现重点 |
| 一键导出 | 即刻分享成果 |''',
  ),
  (
    key: 'meeting',
    label: '会议纪要',
    content: '''# 产品周会纪要

**时间：** 2026-12-18  
**参会人：** 产品、研发、设计

## 本周结论

- 完成首页改版评审
- 确定新版本发布范围
- 风险项在本周五前关闭

## 待办事项

- [ ] 产品补充验收标准
- [ ] 研发完成接口联调
- [x] 设计交付最终稿

## 风险与问题

> 当前核心风险是验收时间不足。''',
  ),
  (
    key: 'study',
    label: '学习笔记',
    content: '''# 思维模型：第一性原理

## 是什么

从最基本、不可再简化的事实出发，重新推导解决方案。

## 怎么做

1. 识别当前假设
2. 拆解到基础事实
3. 从事实重新构建方案
4. 验证结果

## 适用场景

- 成本结构优化
- 产品创新
- 复杂决策

> 不要问别人怎么做，先问事情本质上是什么。''',
  ),
];
