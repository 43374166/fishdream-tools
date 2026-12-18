import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/features/tools/big_screen_text_screen.dart';
import 'package:multi_ai_platform/features/tools/date_reminder_screen.dart';
import 'package:multi_ai_platform/features/tools/qr_code_tool_screen.dart';
import 'package:multi_ai_platform/features/tools/toolbox_screen.dart';
import 'package:multi_ai_platform/features/tools/utils/date_tool_utils.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('calendar day arithmetic and differences do not drift', () {
    final base = DateTime(2026, 12, 18);
    expect(addCalendarDays(base, 14), DateTime(2027, 1, 1));
    expect(addCalendarDays(base, -18), DateTime(2026, 11, 30));
    expect(daysBetweenDates(base, DateTime(2027, 1, 1)), 14);
    expect(daysBetweenDates(DateTime(2027, 1, 1), base), -14);
    expect(dateFromKey(dateKey(base)), base);
    expect(dateFromKey('2026-02-30'), isNull);
  });

  testWidgets('toolbox only exposes the three retained local tools', (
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
        home: const ToolboxScreen(),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('二维码生成'), findsOneWidget);
    expect(find.text('日期提醒'), findsOneWidget);
    expect(find.text('大屏文字'), findsOneWidget);
    expect(find.text('密码工具箱'), findsNothing);
    expect(find.text('加密与编码'), findsNothing);
    expect(find.text('JWT 解析'), findsNothing);
  });

  testWidgets('retained local tools render cleanly on a phone viewport', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final theme = AppTheme.build(
      brightness: Brightness.light,
      palette: appPalettes.first,
      radiusStyle: AppRadiusStyle.soft,
    );
    final screens = <String, Widget>{
      '二维码生成': const QrCodeToolScreen(),
      '日期提醒': const DateReminderScreen(),
      '大屏文字': const BigScreenTextScreen(),
    };
    var index = 0;
    for (final entry in screens.entries) {
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey('tool-${index++}'),
          theme: theme,
          home: entry.value,
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: entry.key);
      expect(find.text(entry.key), findsWidgets, reason: entry.key);
    }
  });
}
