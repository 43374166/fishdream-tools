import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'utils/password_utils.dart';
import 'widgets/tool_components.dart';

enum _PasswordTab { meter, generator }

class PasswordToolScreen extends StatefulWidget {
  const PasswordToolScreen({super.key});

  @override
  State<PasswordToolScreen> createState() => _PasswordToolScreenState();
}

class _PasswordToolScreenState extends State<PasswordToolScreen> {
  final _password = TextEditingController();
  bool _obscure = false;
  _PasswordTab _tab = _PasswordTab.meter;
  int _length = 20;
  bool _uppercase = true;
  bool _lowercase = true;
  bool _numbers = true;
  bool _symbols = true;
  bool _excludeAmbiguous = false;
  String _generated = '';

  @override
  void initState() {
    super.initState();
    _generate();
  }

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  void _generate() {
    final next = generateSecurePassword(
      length: _length,
      uppercase: _uppercase,
      lowercase: _lowercase,
      numbers: _numbers,
      symbols: _symbols,
      excludeAmbiguous: _excludeAmbiguous,
    );
    setState(() => _generated = next);
  }

  Future<void> _copy(String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (mounted) showToolMessage(context, '已复制到剪贴板');
  }

  @override
  Widget build(BuildContext context) {
    return ToolPageScaffold(
      title: '密码工具箱',
      subtitle: '实时检测密码强度，并可在本地生成高强度随机密码。所有计算均在设备完成。',
      icon: Icons.password_rounded,
      accent: const Color(0xFF0E9F8A),
      children: [
        ToolSegment<_PasswordTab>(
          value: _tab,
          options: const [
            (_PasswordTab.meter, '强度检测'),
            (_PasswordTab.generator, '随机生成'),
          ],
          onChanged: (value) => setState(() => _tab = value),
        ),
        FadeSlideSwitcher(
          child: _tab == _PasswordTab.meter
              ? _buildMeter(context)
              : _buildGenerator(context),
        ),
      ],
    );
  }

  Widget _buildMeter(BuildContext context) {
    final result = evaluatePasswordStrength(_password.text);
    final color = _scoreColor(result.score);
    final scheme = Theme.of(context).colorScheme;
    return Column(
      key: const ValueKey('meter'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ToolSectionCard(
          title: '输入要检测的密码',
          subtitle: '密码不会离开当前设备',
          icon: Icons.lock_outline_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _password,
                obscureText: _obscure,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: '测试密码',
                  prefixIcon: const Icon(Icons.key_rounded),
                  suffixIcon: IconButton(
                    tooltip: _obscure ? '显示密码' : '隐藏密码',
                    onPressed: () => setState(() => _obscure = !_obscure),
                    icon: Icon(
                      _obscure
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 15),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '密码强度：${result.label}',
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                  Text(
                    '${(result.percent * 100).round()}%',
                    style: TextStyle(color: color, fontWeight: FontWeight.w800),
                  ),
                ],
              ),
              const SizedBox(height: 9),
              Row(
                children: [
                  for (var i = 0; i < 4; i++)
                    Expanded(
                      child: Padding(
                        padding: EdgeInsets.only(right: i == 3 ? 0 : 5),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 240),
                          height: 8,
                          decoration: BoxDecoration(
                            color: i < result.score
                                ? color
                                : scheme.surfaceContainerHigh,
                            borderRadius: BorderRadius.circular(99),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '安全项检查',
          icon: Icons.fact_check_outlined,
          child: Column(
            children: [
              for (final check in result.checks)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    children: [
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 180),
                        child: Icon(
                          check.$2
                              ? Icons.check_circle_rounded
                              : Icons.radio_button_unchecked_rounded,
                          key: ValueKey(check.$2),
                          size: 19,
                          color: check.$2
                              ? const Color(0xFF19A974)
                              : scheme.outline,
                        ),
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          check.$1,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: check.$2
                                ? scheme.onSurface
                                : scheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        PremiumCard(
          padding: const EdgeInsets.all(15),
          backgroundColor: color.withValues(alpha: 0.08),
          borderColor: color.withValues(alpha: 0.2),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(Icons.lightbulb_outline_rounded, color: color, size: 19),
                  const SizedBox(width: 8),
                  const Text(
                    '改进建议',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ],
              ),
              const SizedBox(height: 9),
              for (final suggestion in result.suggestions)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Icon(Icons.circle, size: 5, color: color),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          suggestion,
                          style: TextStyle(
                            color: scheme.onSurfaceVariant,
                            fontSize: 12.5,
                            height: 1.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildGenerator(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final result = evaluatePasswordStrength(_generated);
    final color = _scoreColor(result.score);
    return Column(
      key: const ValueKey('generator'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ToolSectionCard(
          title: '生成高强度密码',
          subtitle: '使用系统安全随机源，仅在本地生成',
          icon: Icons.auto_awesome_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      '密码长度',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                  Text(
                    '$_length 位',
                    style: TextStyle(
                      color: scheme.primary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
              Slider(
                value: _length.toDouble(),
                min: 8,
                max: 48,
                divisions: 40,
                label: '$_length',
                onChanged: (value) => setState(() => _length = value.round()),
              ),
              _SwitchRow(
                label: '大写字母 A-Z',
                value: _uppercase,
                onChanged: (value) => setState(() => _uppercase = value),
              ),
              _SwitchRow(
                label: '小写字母 a-z',
                value: _lowercase,
                onChanged: (value) => setState(() => _lowercase = value),
              ),
              _SwitchRow(
                label: '数字 0-9',
                value: _numbers,
                onChanged: (value) => setState(() => _numbers = value),
              ),
              _SwitchRow(
                label: '特殊符号 !@#',
                value: _symbols,
                onChanged: (value) => setState(() => _symbols = value),
              ),
              _SwitchRow(
                label: '排除易混淆字符（I、l、1、O、0）',
                value: _excludeAmbiguous,
                onChanged: (value) => setState(() => _excludeAmbiguous = value),
              ),
              const SizedBox(height: 8),
              FilledButton.icon(
                onPressed: _generate,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('重新生成密码'),
              ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '生成结果',
          icon: Icons.key_rounded,
          trailing: AppPill(label: result.label, color: color),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.all(15),
                decoration: BoxDecoration(
                  color: scheme.surfaceContainer.withValues(alpha: 0.72),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: scheme.outlineVariant),
                ),
                child: SelectableText(
                  _generated,
                  style: const TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.5,
                    height: 1.55,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _copy(_generated),
                      icon: const Icon(Icons.copy_rounded, size: 18),
                      label: const Text('复制密码'),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _generate,
                      icon: const Icon(Icons.casino_outlined, size: 18),
                      label: const Text('再生成一个'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.label,
    required this.value,
    required this.onChanged,
  });

  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return SwitchListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      value: value,
      onChanged: onChanged,
      title: Text(
        label,
        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
      ),
    );
  }
}

Color _scoreColor(int score) {
  return switch (score) {
    0 || 1 => const Color(0xFFD14343),
    2 => const Color(0xFFF08C00),
    3 => const Color(0xFFEAB308),
    _ => const Color(0xFF19A974),
  };
}
