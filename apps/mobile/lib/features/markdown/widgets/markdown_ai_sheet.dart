import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/markdown_api.dart';

class MarkdownAiSheet extends StatefulWidget {
  const MarkdownAiSheet({super.key, required this.content});

  final String content;

  @override
  State<MarkdownAiSheet> createState() => _MarkdownAiSheetState();
}

class _MarkdownAiSheetState extends State<MarkdownAiSheet> {
  final _prompt = TextEditingController();
  String _mode = 'polish';
  bool _loading = false;
  String? _error;
  MarkdownAiResult? _result;

  static const _modes = [
    ('generate', '生成新稿', Icons.auto_awesome_rounded),
    ('polish', '润色', Icons.auto_fix_high_rounded),
    ('expand', '扩写', Icons.unfold_more_rounded),
    ('shorten', '精简', Icons.compress_rounded),
    ('structure', '结构化', Icons.account_tree_outlined),
    ('custom', '自定义', Icons.tune_rounded),
  ];

  @override
  void initState() {
    super.initState();
    if (widget.content.trim().isEmpty) _mode = 'generate';
  }

  @override
  void dispose() {
    _prompt.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    final content = widget.content.trim();
    final prompt = _prompt.text.trim();
    if (_mode == 'generate' && prompt.isEmpty) {
      setState(() => _error = '请告诉 AI 你想生成什么内容');
      return;
    }
    if (_mode != 'generate' && content.isEmpty) {
      setState(() => _error = '请先输入需要处理的 Markdown 内容');
      return;
    }
    if (_mode == 'custom' && prompt.isEmpty) {
      setState(() => _error = '请填写自定义 AI 指令');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await MarkdownAiApi.instance.assist(
        mode: _mode,
        prompt: prompt,
        content: content,
      );
      if (mounted) setState(() => _result = result);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: FadeSlideSwitcher(
        child: _result == null ? _buildConfig(scheme) : _buildResult(scheme),
      ),
    );
  }

  Widget _buildConfig(ColorScheme scheme) {
    return Column(
      key: const ValueKey('ai-config'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Markdown AI 助手',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'AI 会生成适合图片卡片阅读的 Markdown 排版',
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
        const Text('选择处理方式', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final mode in _modes)
              ChoiceChip(
                avatar: Icon(mode.$3, size: 16),
                label: Text(mode.$2),
                selected: _mode == mode.$1,
                onSelected: _loading
                    ? null
                    : (_) => setState(() {
                        _mode = mode.$1;
                        _error = null;
                      }),
              ),
          ],
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _prompt,
          maxLength: 6000,
          maxLines: 4,
          decoration: InputDecoration(
            labelText: _mode == 'generate' ? '生成要求' : '补充要求（选填）',
            hintText: _mode == 'generate'
                ? '例如：写一张关于冬日摄影技巧的知识卡片，结构清晰、有重点'
                : _mode == 'custom'
                ? '描述你希望 AI 如何处理当前内容'
                : '例如：保留核心观点，让标题更有吸引力',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: scheme.primary.withValues(alpha: 0.07),
            borderRadius: BorderRadius.circular(13),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.info_outline_rounded, size: 18, color: scheme.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  '当前正文约 ${widget.content.trim().runes.length} 字，AI 处理结果会先展示，由你确认后再替换当前内容。',
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 12,
                    height: 1.5,
                  ),
                ),
              ),
            ],
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          AppErrorBanner(message: _error!),
        ],
        const SizedBox(height: 16),
        LoadingButton(
          label: '开始 AI 处理',
          icon: Icons.auto_awesome_rounded,
          loading: _loading,
          onPressed: _run,
        ),
      ],
    );
  }

  Widget _buildResult(ColorScheme scheme) {
    final result = _result!;
    return Column(
      key: const ValueKey('ai-result'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    result.title.isEmpty ? 'AI 处理结果' : result.title,
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    result.cached ? '已使用相同请求的缓存结果' : '结果尚未替换当前 Markdown',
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
        if (result.summary.isNotEmpty) ...[
          const SizedBox(height: 13),
          PremiumCard(
            padding: const EdgeInsets.all(13),
            backgroundColor: scheme.primary.withValues(alpha: 0.07),
            borderColor: scheme.primary.withValues(alpha: 0.17),
            child: Text(
              result.summary,
              style: const TextStyle(fontSize: 12.5, height: 1.55),
            ),
          ),
        ],
        if (result.suggestions.isNotEmpty) ...[
          const SizedBox(height: 12),
          for (final suggestion in result.suggestions)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.lightbulb_outline_rounded,
                    size: 16,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      suggestion,
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 12,
                        height: 1.45,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
        const SizedBox(height: 10),
        PremiumCard(
          padding: const EdgeInsets.all(14),
          child: SelectableText(
            result.markdown,
            style: const TextStyle(
              fontFamily: 'monospace',
              fontSize: 12.5,
              height: 1.6,
            ),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => setState(() {
                  _result = null;
                  _error = null;
                }),
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('重新处理'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 2,
              child: FilledButton.icon(
                onPressed: () => Navigator.of(context).pop(result.markdown),
                icon: const Icon(Icons.check_rounded, size: 18),
                label: const Text('应用到编辑器'),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
