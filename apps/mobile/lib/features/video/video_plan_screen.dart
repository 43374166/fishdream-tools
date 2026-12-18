import 'package:flutter/material.dart';

import '../../core/widgets/premium_widgets.dart';

class VideoPlanScreen extends StatelessWidget {
  const VideoPlanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: Colors.transparent,
      body: PageBackdrop(
        safeArea: true,
        child: EmptyState(
          icon: Icons.movie_creation_outlined,
          title: '视频策划',
          message: '项目列表与编辑器将在下一阶段接入',
        ),
      ),
    );
  }
}
