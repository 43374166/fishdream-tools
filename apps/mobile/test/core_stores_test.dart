import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/legal/agreement_store.dart';
import 'package:multi_ai_platform/core/legal/legal_content.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('ThemeStore', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test(
      'defaults to system mode and persists palette, mode and radius',
      () async {
        final first = ThemeStore();
        await first.initialize();
        expect(first.mode, ThemeMode.system);
        expect(first.paletteId, 'cobalt');
        expect(first.radiusStyle, AppRadiusStyle.soft);

        await first.setMode(ThemeMode.dark);
        await first.setPalette('jade');
        await first.setRadiusStyle(AppRadiusStyle.round);

        final restored = ThemeStore();
        await restored.initialize();
        expect(restored.mode, ThemeMode.dark);
        expect(restored.paletteId, 'jade');
        expect(restored.radiusStyle, AppRadiusStyle.round);
      },
    );

    test('falls back safely when a stored palette is unknown', () async {
      SharedPreferences.setMockInitialValues({
        'themeMode': 'system',
        'themePalette': 'removed-palette',
      });
      final store = ThemeStore();
      await store.initialize();
      expect(store.paletteId, 'cobalt');
    });
  });

  group('AgreementStore', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('requires consent for the current legal version', () async {
      final store = AgreementStore();
      await store.initialize();
      expect(store.accepted, isFalse);

      await store.acceptCurrentVersion();
      expect(store.accepted, isTrue);
      expect(store.acceptedVersion, currentLegalVersion);

      final restored = AgreementStore();
      await restored.initialize();
      expect(restored.accepted, isTrue);
    });

    test('old versions are not treated as accepted', () async {
      SharedPreferences.setMockInitialValues({
        'legalAcceptedVersion': '2020-01-01',
      });
      final store = AgreementStore();
      await store.initialize();
      expect(store.accepted, isFalse);
    });
  });
}
