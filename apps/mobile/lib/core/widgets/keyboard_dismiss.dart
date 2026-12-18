import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';

/// Dismisses the keyboard when tapping outside text fields or dragging a
/// scrollable. Flutter intentionally keeps focus on iOS touch taps by default,
/// so this wrapper makes the behavior consistent across the whole app.
class KeyboardDismissRegion extends StatelessWidget {
  const KeyboardDismissRegion({super.key, required this.child});

  final Widget child;

  bool _isTextFieldHit(PointerDownEvent event) {
    final result = BoxHitTestResult();
    RendererBinding.instance.hitTestInView(
      result,
      event.position,
      event.viewId,
    );
    for (final entry in result.path) {
      final target = entry.target;
      if (target is RenderTapRegion && target.groupId == EditableText) {
        return true;
      }
    }
    return false;
  }

  void _handlePointerDown(PointerDownEvent event) {
    final primaryFocus = FocusManager.instance.primaryFocus;
    if (primaryFocus == null || !primaryFocus.hasFocus) return;
    if (!_isTextFieldHit(event)) {
      primaryFocus.unfocus();
    }
  }

  bool _handleScrollNotification(ScrollNotification notification) {
    if (notification is ScrollStartNotification &&
        notification.dragDetails != null) {
      FocusManager.instance.primaryFocus?.unfocus();
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    return NotificationListener<ScrollNotification>(
      onNotification: _handleScrollNotification,
      child: Listener(
        behavior: HitTestBehavior.translucent,
        onPointerDown: _handlePointerDown,
        child: child,
      ),
    );
  }
}
