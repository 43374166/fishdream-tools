import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/auth/auth_store.dart';
import 'package:multi_ai_platform/core/models/user_models.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/core/user/user_store.dart';
import 'package:multi_ai_platform/core/widgets/segment_bar.dart';
import 'package:multi_ai_platform/features/profile/profile_screen.dart';
import 'package:multi_ai_platform/features/scanner/scan_login_confirm_screen.dart';
import 'package:multi_ai_platform/features/scanner/scanner_qr_utils.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('segmented tab labels and icons are vertically centered', (
    tester,
  ) async {
    final barKey = GlobalKey();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: Scaffold(
          body: Center(
            child: SizedBox(
              width: 330,
              child: AnimatedSegmentBar<int>(
                key: barKey,
                value: 1,
                height: 52,
                onChanged: (_) {},
                options: const [
                  SegmentOption(
                    value: 0,
                    label: '资料',
                    icon: Icons.person_outline_rounded,
                  ),
                  SegmentOption(
                    value: 1,
                    label: '会员',
                    icon: Icons.workspace_premium_outlined,
                  ),
                  SegmentOption(
                    value: 2,
                    label: '账号',
                    icon: Icons.shield_outlined,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final barCenter = tester.getRect(find.byKey(barKey)).center.dy;
    for (final label in ['资料', '会员', '账号']) {
      final textCenter = tester.getRect(find.text(label)).center.dy;
      expect((textCenter - barCenter).abs(), lessThan(1.0));
    }
    for (final icon in [
      Icons.person_outline_rounded,
      Icons.workspace_premium_outlined,
      Icons.shield_outlined,
    ]) {
      final iconCenter = tester.getRect(find.byIcon(icon)).center.dy;
      expect((iconCenter - barCenter).abs(), lessThan(1.0));
    }
  });

  testWidgets('profile exposes logout in the header and account tab', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final theme = ThemeStore();
    await theme.initialize();
    final auth = AuthStore();
    final userStore = UserStore()
      ..bindAuth(auth)
      ..profile = const UserProfile(
        id: 1,
        username: 'dreamer',
        email: 'dreamer@example.com',
        phone: '',
        status: 1,
        lastLoginTime: '',
        createdAt: '2026-01-01 00:00:00',
        updatedAt: '',
        roles: ['user'],
        permissions: [],
        superadmin: false,
      )
      ..loaded = true;

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider.value(value: theme),
          ChangeNotifierProvider.value(value: userStore),
        ],
        child: MaterialApp(
          theme: AppTheme.build(
            brightness: Brightness.light,
            palette: appPalettes.first,
            radiusStyle: AppRadiusStyle.soft,
          ),
          home: const ProfileScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('扫码'), findsOneWidget);
    expect(find.text('设置'), findsOneWidget);
    expect(find.byTooltip('退出登录'), findsOneWidget);

    await tester.tap(find.text('设置'));
    await tester.pumpAndSettle();
    expect(find.text('主题与外观'), findsWidgets);
    expect(find.text('账号与安全'), findsOneWidget);
    expect(find.text('退出登录'), findsWidgets);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pumpAndSettle();

    await tester.tap(find.text('账号'));
    await tester.pumpAndSettle();
    expect(find.text('退出登录'), findsOneWidget);
    expect(find.byTooltip('退出登录'), findsOneWidget);
  });

  test('extracts QR login session from deep links and raw ids', () {
    final raw = 'a' * 32;
    expect(extractQrSessionId(raw), raw);
    expect(
      extractQrSessionId('https://tools.fishdream.xyz/auth/login?session=$raw'),
      raw,
    );
    expect(
      extractQrSessionId('https://tools.fishdream.xyz/#/login?sessionId=$raw'),
      raw,
    );
    expect(
      extractQrSessionId('https://tools.fishdream.xyz/no-session'),
      isNull,
    );
    expect(extractQrSessionId('not-a-qr-code'), isNull);
  });

  testWidgets('scan confirmation page is a dedicated safety checkpoint', (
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
          brightness: Brightness.dark,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: ScanLoginConfirmScreen(sessionId: 'a' * 32, accountName: '追光者'),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('确认登录 Web 端？'), findsOneWidget);
    expect(find.text('追光者'), findsOneWidget);
    expect(find.text('确认登录'), findsWidgets);
    expect(find.text('取消本次登录'), findsOneWidget);
    expect(find.textContaining('必须由你'), findsNothing);
    expect(find.textContaining('如果不是你本人操作'), findsOneWidget);
  });
}
