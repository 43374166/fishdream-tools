import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ThemeStore extends ChangeNotifier {
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  ThemeMode _mode = ThemeMode.light;

  ThemeMode get mode => _mode;

  Future<void> initialize() async {
    final value = await _storage.read(key: 'themeMode');
    _mode = switch (value) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.light,
    };
    notifyListeners();
  }

  Future<void> toggle(Brightness brightness) async {
    _mode = brightness == Brightness.dark ? ThemeMode.light : ThemeMode.dark;
    await _storage.write(
      key: 'themeMode',
      value: _mode == ThemeMode.dark ? 'dark' : 'light',
    );
    notifyListeners();
  }
}

