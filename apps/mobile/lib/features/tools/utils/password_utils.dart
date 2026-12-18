import 'dart:math';

class PasswordStrengthResult {
  const PasswordStrengthResult({
    required this.score,
    required this.label,
    required this.checks,
    required this.suggestions,
  });

  final int score;
  final String label;
  final List<(String, bool)> checks;
  final List<String> suggestions;

  double get percent => score / 4;
}

PasswordStrengthResult evaluatePasswordStrength(String password) {
  if (password.isEmpty) {
    return const PasswordStrengthResult(
      score: 0,
      label: '尚未输入',
      checks: [
        ('至少 12 位', false),
        ('包含大小写字母', false),
        ('包含数字', false),
        ('包含特殊符号', false),
        ('不包含常见弱口令或连续字符', true),
      ],
      suggestions: ['输入密码后会实时评估强度'],
    );
  }
  final hasLower = RegExp(r'[a-z]').hasMatch(password);
  final hasUpper = RegExp(r'[A-Z]').hasMatch(password);
  final hasDigit = RegExp(r'\d').hasMatch(password);
  final hasSymbol = RegExp(r'[^A-Za-z0-9]').hasMatch(password);
  final lower = password.toLowerCase();
  const commonWords = [
    '123456',
    'password',
    'qwerty',
    'admin',
    'abc123',
    '111111',
    '888888',
    'iloveyou',
    'letmein',
    'welcome',
  ];
  final hasCommon = commonWords.any(lower.contains);
  final hasSequence = RegExp(
    r'(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf|zxcv)',
  ).hasMatch(lower);
  final hasRepeat = RegExp(r'(.)\1{2,}').hasMatch(password);
  final noWeakPattern = !hasCommon && !hasSequence && !hasRepeat;
  final length12 = password.length >= 12;
  final length16 = password.length >= 16;
  final categories = [
    hasLower,
    hasUpper,
    hasDigit,
    hasSymbol,
  ].where((item) => item).length;
  final uniqueRatio = password.runes.toSet().length / password.runes.length;

  var score = 0;
  if (password.length >= 8) score++;
  if (length12) score++;
  if (length16) score++;
  if (categories >= 2) score++;
  if (categories >= 3 && uniqueRatio >= 0.55) score++;
  if (!noWeakPattern) score -= 2;
  if (password.length < 8) score = min(score, 1);
  if (categories == 1 && hasDigit) score = min(score, 1);
  score = score.clamp(0, 4);

  const labels = ['非常弱', '较弱', '一般', '强', '非常强'];
  final suggestions = <String>[];
  if (!length12) suggestions.add('建议至少使用 12 位密码，并优先达到 16 位');
  if (!(hasLower && hasUpper)) suggestions.add('混合使用大写和小写字母');
  if (!hasDigit) suggestions.add('加入数字，但不要使用生日或连续数字');
  if (!hasSymbol) suggestions.add('加入 ! @ # 等特殊符号');
  if (hasCommon) suggestions.add('避免 password、admin、123456 等常见弱口令');
  if (hasSequence || hasRepeat) suggestions.add('避免 1234、abcd、qwer 或重复字符');
  if (suggestions.isEmpty) suggestions.add('长度与字符组合都很出色，请妥善保管');

  return PasswordStrengthResult(
    score: score,
    label: labels[score],
    checks: [
      ('至少 12 位', length12),
      ('包含大小写字母', hasLower && hasUpper),
      ('包含数字', hasDigit),
      ('包含特殊符号', hasSymbol),
      ('不包含常见弱口令或连续字符', noWeakPattern),
    ],
    suggestions: suggestions,
  );
}

String generateSecurePassword({
  required int length,
  bool uppercase = true,
  bool lowercase = true,
  bool numbers = true,
  bool symbols = true,
  bool excludeAmbiguous = false,
  Random? random,
}) {
  final rng = random ?? Random.secure();
  var upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  var lower = 'abcdefghijkmnopqrstuvwxyz';
  var digits = '23456789';
  var symbolSet = '!@#\$%^&*()-_=+[]{}:,.?';
  if (!excludeAmbiguous) {
    upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    lower = 'abcdefghijklmnopqrstuvwxyz';
    digits = '0123456789';
  }
  final pools = <String>[
    if (uppercase) upper,
    if (lowercase) lower,
    if (numbers) digits,
    if (symbols) symbolSet,
  ];
  if (pools.isEmpty) pools.add(lower);
  final safeLength = length.clamp(pools.length, 128);
  final chars = <String>[
    for (final pool in pools) pool[rng.nextInt(pool.length)],
  ];
  final all = pools.join();
  while (chars.length < safeLength) {
    chars.add(all[rng.nextInt(all.length)]);
  }
  for (var i = chars.length - 1; i > 0; i--) {
    final j = rng.nextInt(i + 1);
    final temp = chars[i];
    chars[i] = chars[j];
    chars[j] = temp;
  }
  return chars.take(safeLength).join();
}
