import 'package:flutter/material.dart';

import '../../core/widgets/premium_widgets.dart';

class MarkdownImageScreen extends StatelessWidget {
  const MarkdownImageScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: Colors.transparent,
      body: PageBackdrop(
        safeArea: true,
        child: EmptyState(
          icon: Icons.image_outlined,
          title: 'Markdown 转图',
          message: '编辑器与高清导出将在后续阶段接入',
        ),
      ),
    );
  }
}
