import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/widgets/keyboard_dismiss.dart';

void main() {
  testWidgets(
    'iOS text input dismisses on outside tap, focus switch and scroll drag',
    (tester) async {
      final firstFocus = FocusNode();
      final secondFocus = FocusNode();
      final controller = TextEditingController();
      addTearDown(firstFocus.dispose);
      addTearDown(secondFocus.dispose);
      addTearDown(controller.dispose);

      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) =>
              KeyboardDismissRegion(child: child ?? const SizedBox.shrink()),
          home: Scaffold(
            body: ListView(
              children: [
                TextField(
                  key: const ValueKey('first-field'),
                  focusNode: firstFocus,
                  controller: controller,
                  decoration: InputDecoration(
                    suffixIcon: IconButton(
                      key: const ValueKey('suffix-action'),
                      onPressed: () {},
                      icon: const Icon(Icons.clear_rounded),
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                TextField(
                  key: const ValueKey('second-field'),
                  focusNode: secondFocus,
                ),
                const SizedBox(height: 24),
                Container(
                  key: const ValueKey('outside-area'),
                  height: 88,
                  color: Colors.transparent,
                ),
                const SizedBox(height: 480),
              ],
            ),
          ),
        ),
      );

      await tester.tap(find.byKey(const ValueKey('first-field')));
      await tester.pump();
      expect(firstFocus.hasFocus, isTrue);

      await tester.tap(find.byKey(const ValueKey('outside-area')));
      await tester.pump();
      expect(firstFocus.hasFocus, isFalse);

      await tester.tap(find.byKey(const ValueKey('first-field')));
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('suffix-action')));
      await tester.pump();
      expect(firstFocus.hasFocus, isTrue);

      await tester.tap(find.byKey(const ValueKey('second-field')));
      await tester.pump();
      expect(firstFocus.hasFocus, isFalse);
      expect(secondFocus.hasFocus, isTrue);

      await tester.drag(
        find.byKey(const ValueKey('first-field')),
        const Offset(0, -90),
      );
      await tester.pumpAndSettle();
      expect(secondFocus.hasFocus, isFalse);
      expect(firstFocus.hasFocus, isFalse);
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );
}
