import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/auth/auth_store.dart';
import 'package:multi_ai_platform/core/legal/agreement_store.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/features/auth/login_screen.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('login form blocks submission until agreements are checked', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final theme = ThemeStore();
    final agreement = AgreementStore();
    await theme.initialize();
    await agreement.initialize();

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider.value(value: theme),
          ChangeNotifierProvider.value(value: agreement),
          ChangeNotifierProvider(create: (_) => AuthStore()),
        ],
        child: const MaterialApp(home: LoginScreen()),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'dreamer');
    await tester.enterText(fields.at(1), 'password123');
    await tester.tap(find.widgetWithText(FilledButton, '登录'));
    await tester.pumpAndSettle();

    expect(find.text('请先阅读并勾选同意《用户协议》和《隐私政策》'), findsOneWidget);
  });
}
