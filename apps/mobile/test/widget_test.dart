import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/app.dart';
import 'package:multi_ai_platform/core/legal/agreement_store.dart';
import 'package:multi_ai_platform/features/legal/agreement_consent_screen.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('app renders its branded bootstrap screen immediately', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MultiAiApp());
    expect(find.text('正在准备你的创作空间…'), findsOneWidget);
  });

  testWidgets('first launch shows the versioned agreement gate', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final agreement = AgreementStore();
    await agreement.initialize();
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: agreement,
        child: const MaterialApp(home: AgreementConsentScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('开始之前，\n请确认这份约定'), findsOneWidget);
    expect(find.text('用户协议'), findsOneWidget);
    expect(find.text('隐私政策'), findsOneWidget);
    expect(find.text('同意并开始使用'), findsOneWidget);
  });
}
