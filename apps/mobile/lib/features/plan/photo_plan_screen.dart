import 'package:flutter/material.dart';

import '../../core/widgets/premium_widgets.dart';

class PhotoPlanScreen extends StatelessWidget {
  const PhotoPlanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: Colors.transparent,
      body: PageBackdrop(
        safeArea: true,
        child: EmptyState(
          icon: Icons.camera_alt_outlined,
          title: '故事感拍照策划',
          message: '项目列表与编辑器将在下一阶段接入',
        ),
      ),
    );
  }
}
