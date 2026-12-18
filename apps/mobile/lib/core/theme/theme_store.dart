import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum AppRadiusStyle { compact, soft, round }

class AppPalette {
  const AppPalette({
    required this.id,
    required this.name,
    required this.description,
    required this.seed,
    required this.gradient,
  });

  final String id;
  final String name;
  final String description;
  final Color seed;
  final List<Color> gradient;
}

const List<AppPalette> appPalettes = [
  AppPalette(
    id: 'cobalt',
    name: '深海蓝',
    description: '克制、清晰，适合长时间阅读',
    seed: Color(0xFF3370FF),
    gradient: [Color(0xFF2F6BFF), Color(0xFF5B8CFF)],
  ),
  AppPalette(
    id: 'jade',
    name: '青岚绿',
    description: '清透自然，轻盈有呼吸感',
    seed: Color(0xFF0E9F8A),
    gradient: [Color(0xFF0B9A87), Color(0xFF43C6AE)],
  ),
  AppPalette(
    id: 'violet',
    name: '暮光紫',
    description: '柔和且富有创作氛围',
    seed: Color(0xFF7658F6),
    gradient: [Color(0xFF6F54F5), Color(0xFFA183FF)],
  ),
  AppPalette(
    id: 'sunset',
    name: '落日橙',
    description: '温暖明快，强调重点操作',
    seed: Color(0xFFF0713A),
    gradient: [Color(0xFFF06A36), Color(0xFFFFA361)],
  ),
  AppPalette(
    id: 'rose',
    name: '玫瑰粉',
    description: '柔和精致，适合影像内容',
    seed: Color(0xFFE05286),
    gradient: [Color(0xFFDD4F84), Color(0xFFFF8DB4)],
  ),
  AppPalette(
    id: 'ink',
    name: '石墨黑',
    description: '冷静专注，专业工具质感',
    seed: Color(0xFF475569),
    gradient: [Color(0xFF3D4B60), Color(0xFF718096)],
  ),
];

AppPalette paletteById(String id) {
  return appPalettes.firstWhere(
    (palette) => palette.id == id,
    orElse: () => appPalettes.first,
  );
}

class ThemeStore extends ChangeNotifier {
  static const _modeKey = 'themeMode';
  static const _paletteKey = 'themePalette';
  static const _radiusKey = 'themeRadius';

  ThemeMode _mode = ThemeMode.system;
  String _paletteId = appPalettes.first.id;
  AppRadiusStyle _radiusStyle = AppRadiusStyle.soft;
  bool initialized = false;

  ThemeMode get mode => _mode;
  String get paletteId => _paletteId;
  AppPalette get palette => paletteById(_paletteId);
  AppRadiusStyle get radiusStyle => _radiusStyle;

  Future<void> initialize() async {
    final prefs = await SharedPreferences.getInstance();
    _mode = switch (prefs.getString(_modeKey)) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
    final savedPalette = prefs.getString(_paletteKey);
    if (savedPalette != null &&
        appPalettes.any((item) => item.id == savedPalette)) {
      _paletteId = savedPalette;
    }
    _radiusStyle = switch (prefs.getString(_radiusKey)) {
      'compact' => AppRadiusStyle.compact,
      'round' => AppRadiusStyle.round,
      _ => AppRadiusStyle.soft,
    };
    initialized = true;
    notifyListeners();
  }

  Future<void> setMode(ThemeMode mode) async {
    if (_mode == mode) return;
    _mode = mode;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_modeKey, switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    });
  }

  Future<void> toggleForBrightness(Brightness current) {
    return setMode(
      current == Brightness.dark ? ThemeMode.light : ThemeMode.dark,
    );
  }

  Future<void> setPalette(String id) async {
    if (_paletteId == id || !appPalettes.any((item) => item.id == id)) return;
    _paletteId = id;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_paletteKey, id);
  }

  Future<void> setRadiusStyle(AppRadiusStyle style) async {
    if (_radiusStyle == style) return;
    _radiusStyle = style;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_radiusKey, style.name);
  }
}
