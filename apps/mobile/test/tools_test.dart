import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/features/tools/big_screen_text_screen.dart';
import 'package:multi_ai_platform/features/tools/crypto_tool_screen.dart';
import 'package:multi_ai_platform/features/tools/date_reminder_screen.dart';
import 'package:multi_ai_platform/features/tools/jwt_tool_screen.dart';
import 'package:multi_ai_platform/features/tools/password_tool_screen.dart';
import 'package:multi_ai_platform/features/tools/qr_code_tool_screen.dart';
import 'package:multi_ai_platform/features/tools/toolbox_screen.dart';
import 'package:multi_ai_platform/features/tools/utils/crypto_tool_utils.dart';
import 'package:multi_ai_platform/features/tools/utils/date_tool_utils.dart';
import 'package:multi_ai_platform/features/tools/utils/jwt_utils.dart';
import 'package:multi_ai_platform/features/tools/utils/password_utils.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('password tools', () {
    test('detects weak and strong passwords with actionable checks', () {
      final weak = evaluatePasswordStrength('123456');
      expect(weak.score, lessThanOrEqualTo(1));
      expect(weak.checks.any((item) => !item.$2), isTrue);
      expect(weak.suggestions, isNotEmpty);

      final strong = evaluatePasswordStrength(r'X7!vQ2#mN9pL@4zR');
      expect(strong.score, 4);
      expect(strong.checks.every((item) => item.$2), isTrue);
    });

    test(
      'generates passwords with requested classes and no ambiguous chars',
      () {
        final generated = generateSecurePassword(
          length: 32,
          excludeAmbiguous: true,
          random: Random(7),
        );
        expect(generated.length, 32);
        expect(RegExp(r'[A-Z]').hasMatch(generated), isTrue);
        expect(RegExp(r'[a-z]').hasMatch(generated), isTrue);
        expect(RegExp(r'[0-9]').hasMatch(generated), isTrue);
        expect(RegExp(r'[^A-Za-z0-9]').hasMatch(generated), isTrue);
        expect(RegExp(r'[Il1O0o]').hasMatch(generated), isFalse);
        expect(evaluatePasswordStrength(generated).score, 4);
      },
    );
  });

  group('crypto tools', () {
    test('AES text encrypts and decrypts with the same secret', () {
      final encrypted = encryptAesText(
        '鱼梦工具 · 本地加密测试',
        'test-secret',
        random: Random(11),
      );
      expect(encrypted, startsWith('FD-AES1:'));
      expect(encrypted, isNot(contains('鱼梦工具')));
      expect(decryptAesText(encrypted, 'test-secret'), '鱼梦工具 · 本地加密测试');
      expect(
        () => decryptAesText(encrypted, 'wrong-secret'),
        throwsA(anything),
      );
    });

    test('generated key is URL-safe and represents 256 random bits', () {
      final key = generateAesKey(random: Random(3));
      expect(key, isNot(contains('=')));
      expect(key.length, greaterThanOrEqualTo(42));
    });
  });

  group('jwt tools', () {
    String makeToken({
      required Map<String, dynamic> payload,
      String secret = 'fishdream-secret',
    }) {
      String encode(Map<String, dynamic> value) =>
          base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
      final header = encode({'alg': 'HS256', 'typ': 'JWT'});
      final body = encode(payload);
      final input = '$header.$body';
      final signature = base64Url
          .encode(
            Hmac(sha256, utf8.encode(secret)).convert(utf8.encode(input)).bytes,
          )
          .replaceAll('=', '');
      return '$input.$signature';
    }

    test('decodes header/payload and verifies HS256 signatures', () {
      final future = DateTime.now().toUtc().add(const Duration(hours: 1));
      final token = makeToken(
        payload: {
          'sub': '7',
          'name': '追光者',
          'exp': future.millisecondsSinceEpoch ~/ 1000,
        },
      );
      final decoded = decodeJwt('Bearer $token');
      expect(decoded.algorithm, 'HS256');
      expect(decoded.payload['name'], '追光者');
      expect(decoded.isExpired, isFalse);
      expect(verifyJwtHmac(token, 'fishdream-secret'), isTrue);
      expect(verifyJwtHmac(token, 'wrong-secret'), isFalse);
      expect(prettyJson(decoded.header), contains('"alg": "HS256"'));
    });

    test('marks expired tokens clearly', () {
      final past = DateTime.now().toUtc().subtract(const Duration(minutes: 5));
      final token = makeToken(
        payload: {'exp': past.millisecondsSinceEpoch ~/ 1000},
      );
      expect(decodeJwt(token).isExpired, isTrue);
    });
  });

  group('date tools', () {
    test('calendar day arithmetic and differences do not drift', () {
      final base = DateTime(2026, 12, 18);
      expect(addCalendarDays(base, 14), DateTime(2027, 1, 1));
      expect(addCalendarDays(base, -18), DateTime(2026, 11, 30));
      expect(daysBetweenDates(base, DateTime(2027, 1, 1)), 14);
      expect(daysBetweenDates(DateTime(2027, 1, 1), base), -14);
      expect(dateFromKey(dateKey(base)), base);
      expect(dateFromKey('2026-02-30'), isNull);
    });
  });

  testWidgets('all local tools render cleanly on a phone viewport', (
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
      '小工具': const ToolboxScreen(),
      '二维码生成': const QrCodeToolScreen(),
      '日期提醒': const DateReminderScreen(),
      '密码工具箱': const PasswordToolScreen(),
      '加密与编码': const CryptoToolScreen(),
      'JWT 解析': const JwtToolScreen(),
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
