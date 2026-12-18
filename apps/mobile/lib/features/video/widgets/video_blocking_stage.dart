import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../plan/widgets/photo_views.dart';
import '../data/video_plan_models.dart';

class VideoBlockingStage extends StatelessWidget {
  const VideoBlockingStage({
    super.key,
    required this.blocking,
    required this.roles,
    required this.palette,
    this.height = 230,
    this.interactive = false,
    this.selectedRoleId,
    this.mode = BlockingEditMode.camera,
    this.onCameraChanged,
    this.onSubjectChanged,
  });

  final VideoBlocking blocking;
  final List<VideoRole> roles;
  final List<String> palette;
  final double height;
  final bool interactive;
  final String? selectedRoleId;
  final BlockingEditMode mode;
  final void Function(int x, int y)? onCameraChanged;
  final void Function(String roleId, int x, int y)? onSubjectChanged;

  void _handlePosition(Offset position, Size size) {
    final x = ((position.dx / size.width) * 100).round().clamp(0, 100);
    final y = ((position.dy / size.height) * 100).round().clamp(0, 100);
    if (mode == BlockingEditMode.subject &&
        selectedRoleId != null &&
        onSubjectChanged != null) {
      onSubjectChanged!(selectedRoleId!, x, y);
    } else if (onCameraChanged != null) {
      onCameraChanged!(x, y);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final roleMap = {for (final role in roles) role.id: role};
    final accent = photoPaletteColor(palette, 0, scheme.primary);
    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final size = Size(constraints.maxWidth, height);
          final stage = SizedBox(
            width: size.width,
            height: size.height,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned.fill(
                  child: CustomPaint(
                    painter: _StagePainter(
                      blocking: blocking,
                      accent: accent,
                      isDark: Theme.of(context).brightness == Brightness.dark,
                    ),
                  ),
                ),
                if (!interactive)
                  Positioned(
                    left: 10,
                    top: 10,
                    child: _StageLegend(
                      icon: Icons.video_camera_back_rounded,
                      label:
                          '机位 ${blocking.cameraX},${blocking.cameraY} · ${blocking.cameraFacing}',
                    ),
                  ),
                Positioned(
                  left: (blocking.cameraX / 100 * size.width - 18).clamp(
                    2,
                    size.width - 38,
                  ),
                  top: (blocking.cameraY / 100 * size.height - 18).clamp(
                    2,
                    size.height - 38,
                  ),
                  child: Transform.rotate(
                    angle: _directionAngle(blocking.cameraFacing) + math.pi / 2,
                    child: Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: accent,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2),
                        boxShadow: [
                          BoxShadow(
                            color: accent.withValues(alpha: 0.35),
                            blurRadius: 12,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.videocam_rounded,
                        color: Colors.white,
                        size: 19,
                      ),
                    ),
                  ),
                ),
                for (final subject in blocking.subjects)
                  Positioned(
                    left: (subject.x / 100 * size.width - 23).clamp(
                      0,
                      math.max(0, size.width - 46),
                    ),
                    top: (subject.y / 100 * size.height - 29).clamp(
                      0,
                      math.max(0, size.height - 58),
                    ),
                    child: _SubjectMarker(
                      role: roleMap[subject.roleId],
                      subject: subject,
                      accent: accent,
                      selected: interactive && subject.roleId == selectedRoleId,
                    ),
                  ),
              ],
            ),
          );
          if (!interactive) return stage;
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (details) =>
                _handlePosition(details.localPosition, size),
            onPanStart: (details) =>
                _handlePosition(details.localPosition, size),
            onPanUpdate: (details) =>
                _handlePosition(details.localPosition, size),
            child: stage,
          );
        },
      ),
    );
  }
}

enum BlockingEditMode { camera, subject }

class _StagePainter extends CustomPainter {
  const _StagePainter({
    required this.blocking,
    required this.accent,
    required this.isDark,
  });

  final VideoBlocking blocking;
  final Color accent;
  final bool isDark;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final background = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: isDark
            ? const [Color(0xFF111927), Color(0xFF0B1019)]
            : const [Color(0xFFF9FBFE), Color(0xFFEDF2F9)],
      ).createShader(rect);
    canvas.drawRect(rect, background);

    final gridPaint = Paint()
      ..color = (isDark ? Colors.white : const Color(0xFF334155)).withValues(
        alpha: isDark ? 0.08 : 0.07,
      )
      ..strokeWidth = 1;
    for (var i = 1; i < 5; i++) {
      final x = size.width * i / 5;
      final y = size.height * i / 5;
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }
    canvas.drawLine(
      Offset(0, size.height * 0.5),
      Offset(size.width, size.height * 0.5),
      gridPaint..strokeWidth = 1.4,
    );

    final cam = Offset(
      blocking.cameraX / 100 * size.width,
      blocking.cameraY / 100 * size.height,
    );
    final angle = _directionAngle(blocking.cameraFacing);
    final halfAngle = blocking.fov / 180 * math.pi / 2;
    final radius = size.longestSide * 0.78;
    final fovPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          accent.withValues(alpha: isDark ? 0.34 : 0.24),
          accent.withValues(alpha: 0),
        ],
      ).createShader(Rect.fromCircle(center: cam, radius: radius));
    final path = Path()
      ..moveTo(cam.dx, cam.dy)
      ..lineTo(
        cam.dx + math.cos(angle - halfAngle) * radius,
        cam.dy + math.sin(angle - halfAngle) * radius,
      )
      ..lineTo(
        cam.dx + math.cos(angle + halfAngle) * radius,
        cam.dy + math.sin(angle + halfAngle) * radius,
      )
      ..close();
    canvas.drawPath(path, fovPaint);
    canvas.drawLine(
      cam,
      Offset(cam.dx + math.cos(angle) * 40, cam.dy + math.sin(angle) * 40),
      Paint()
        ..color = accent.withValues(alpha: 0.75)
        ..strokeWidth = 2,
    );
  }

  @override
  bool shouldRepaint(covariant _StagePainter oldDelegate) {
    return oldDelegate.blocking.toJson().toString() !=
            blocking.toJson().toString() ||
        oldDelegate.accent != accent ||
        oldDelegate.isDark != isDark;
  }
}

class _SubjectMarker extends StatelessWidget {
  const _SubjectMarker({
    required this.role,
    required this.subject,
    required this.accent,
    required this.selected,
  });

  final VideoRole? role;
  final VideoBlockingSubject subject;
  final Color accent;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final name = role?.name ?? '角色';
    return TweenAnimationBuilder<Offset>(
      tween: Tween(
        begin: Offset(subject.x / 100, subject.y / 100),
        end: Offset(subject.x / 100, subject.y / 100),
      ),
      duration: const Duration(milliseconds: 180),
      builder: (context, _, child) => child!,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            width: 44,
            height: 44,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: selected ? accent : (dark ? Colors.white : Colors.white),
              shape: BoxShape.circle,
              border: Border.all(
                color: selected ? Colors.white : accent,
                width: selected ? 3 : 2,
              ),
              boxShadow: [
                BoxShadow(
                  color: createdShadow(accent),
                  blurRadius: selected ? 16 : 9,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Stack(
              alignment: Alignment.center,
              children: [
                Text(
                  name.characters.first,
                  style: TextStyle(
                    color: selected ? Colors.white : accent,
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                  ),
                ),
                Positioned(
                  right: -4,
                  bottom: -3,
                  child: Transform.rotate(
                    angle: _directionAngle(subject.facing) + math.pi / 2,
                    child: Container(
                      width: 17,
                      height: 17,
                      decoration: BoxDecoration(
                        color: dark ? const Color(0xFF171E2B) : Colors.white,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        Icons.arrow_upward_rounded,
                        size: 12,
                        color: selected ? accent : Colors.grey.shade600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 3),
          Container(
            constraints: const BoxConstraints(maxWidth: 72),
            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
            decoration: BoxDecoration(
              color: (dark ? const Color(0xFF0D121C) : Colors.white).withValues(
                alpha: 0.86,
              ),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: dark ? Colors.white : const Color(0xFF1A2233),
                fontSize: 9.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StageLegend extends StatelessWidget {
  const _StageLegend({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: scheme.surface.withValues(alpha: 0.84),
        borderRadius: BorderRadius.circular(9),
        border: Border.all(color: scheme.outlineVariant),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: scheme.primary),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

double _directionAngle(String direction) {
  return switch (direction) {
    '右上' => -math.pi / 4,
    '右' => 0,
    '右下' => math.pi / 4,
    '下' => math.pi / 2,
    '左下' => 3 * math.pi / 4,
    '左' => math.pi,
    '左上' => -3 * math.pi / 4,
    _ => -math.pi / 2,
  };
}

Color createdShadow(Color color) => color.withValues(alpha: 0.26);
