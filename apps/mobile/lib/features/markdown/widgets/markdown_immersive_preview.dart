import 'package:flutter/material.dart';

import '../data/markdown_image_models.dart';
import 'markdown_canvas.dart';

class MarkdownImmersivePreview extends StatefulWidget {
  const MarkdownImmersivePreview({
    super.key,
    required this.pages,
    required this.settings,
    this.initialIndex = 0,
  });

  final List<String> pages;
  final MarkdownImageSettings settings;
  final int initialIndex;

  @override
  State<MarkdownImmersivePreview> createState() =>
      _MarkdownImmersivePreviewState();
}

class _MarkdownImmersivePreviewState extends State<MarkdownImmersivePreview> {
  late final PageController _controller = PageController(
    initialPage: widget.initialIndex.clamp(0, widget.pages.length - 1),
  );
  late int _index = widget.initialIndex.clamp(0, widget.pages.length - 1);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      backgroundColor: const Color(0xFF06080D),
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.black.withValues(alpha: 0.35),
        foregroundColor: Colors.white,
        titleTextStyle: const TextStyle(
          color: Colors.white,
          fontSize: 16,
          fontWeight: FontWeight.w700,
        ),
        title: Text('预览 ${_index + 1} / ${widget.pages.length}'),
        actions: [
          IconButton(
            tooltip: '关闭预览',
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(Icons.close_rounded),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: Stack(
        children: [
          PageView.builder(
            controller: _controller,
            onPageChanged: (value) => setState(() => _index = value),
            itemCount: widget.pages.length,
            itemBuilder: (context, index) {
              return InteractiveViewer(
                key: PageStorageKey('immersive-$index'),
                minScale: 0.8,
                maxScale: 4,
                boundaryMargin: const EdgeInsets.all(80),
                child: Center(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(12, 84, 12, 54),
                    child: FittedBox(
                      fit: BoxFit.contain,
                      child: MarkdownCanvas(
                        markdown: widget.pages[index],
                        settings: widget.settings,
                        pageIndex: index,
                        pageCount: widget.pages.length,
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 16,
            child: SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 9,
                ),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.48),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.12),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(
                      Icons.pinch_rounded,
                      color: Colors.white60,
                      size: 15,
                    ),
                    const SizedBox(width: 6),
                    const Text(
                      '双指缩放 · 左右滑动切页',
                      style: TextStyle(
                        color: Colors.white70,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (widget.pages.length > 1) ...[
                      const SizedBox(width: 10),
                      for (var i = 0; i < widget.pages.length && i < 8; i++)
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          width: i == _index ? 13 : 5,
                          height: 5,
                          margin: const EdgeInsets.only(left: 4),
                          decoration: BoxDecoration(
                            color: i == _index
                                ? scheme.primary
                                : Colors.white30,
                            borderRadius: BorderRadius.circular(99),
                          ),
                        ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
