import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/legal/agreement_store.dart';
import '../../core/legal/legal_content.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'legal_document_screen.dart';

class AgreementConsentScreen extends StatefulWidget {
  const AgreementConsentScreen({super.key});

  @override
  State<AgreementConsentScreen> createState() => _AgreementConsentScreenState();
}

class _AgreementConsentScreenState extends State<AgreementConsentScreen> {
  bool _checked = false;
  bool _saving = false;

  Future<void> _accept() async {
    if (!_checked) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('请先阅读并勾选同意用户协议和隐私政策')));
      return;
    }
    setState(() => _saving = true);
    await context.read<AgreementStore>().acceptCurrentVersion();
    if (mounted) setState(() => _saving = false);
  }

  void _openDocument(LegalDocType type) {
    pushPremium(context, LegalDocumentScreen(type: type));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Scaffold(
      body: PageBackdrop(
        safeArea: true,
        child: Center(
          child: SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(22, 24, 22, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Entrance(
                    child: Row(
                      children: [
                        Container(
                          width: 50,
                          height: 50,
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors:
                                  scheme.primary.withValues(alpha: 0.95) ==
                                      scheme.primary
                                  ? [scheme.primary, scheme.secondary]
                                  : [scheme.primary, scheme.tertiary],
                            ),
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: [
                              BoxShadow(
                                color: scheme.primary.withValues(alpha: 0.28),
                                blurRadius: 20,
                                offset: const Offset(0, 8),
                              ),
                            ],
                          ),
                          child: const Icon(
                            Icons.auto_awesome_rounded,
                            color: Colors.white,
                            size: 27,
                          ),
                        ),
                        const SizedBox(width: 14),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '鱼梦工具',
                                style: TextStyle(
                                  fontSize: 21,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -0.3,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text('让创意与效率自然发生'),
                            ],
                          ),
                        ),
                        AppPill(
                          label: '首次使用',
                          color: scheme.primary,
                          icon: Icons.shield_outlined,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 34),
                  Entrance(
                    delay: const Duration(milliseconds: 70),
                    child: Text(
                      '开始之前，\n请确认这份约定',
                      style: Theme.of(context).textTheme.headlineMedium
                          ?.copyWith(
                            fontWeight: FontWeight.w800,
                            height: 1.18,
                            letterSpacing: -0.8,
                          ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Entrance(
                    delay: const Duration(milliseconds: 120),
                    child: Text(
                      '我们重视你的账号安全与个人信息。请阅读以下文件，了解服务规则、数据使用方式及你享有的权利。',
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: scheme.onSurfaceVariant,
                        height: 1.65,
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  Entrance(
                    delay: const Duration(milliseconds: 170),
                    child: PremiumCard(
                      onTap: () => _openDocument(LegalDocType.terms),
                      padding: const EdgeInsets.all(17),
                      child: _DocumentRow(
                        icon: Icons.description_outlined,
                        title: '用户协议',
                        subtitle: '账号使用、服务规范与双方权利义务',
                        badge: termsDocument.version,
                      ),
                    ),
                  ),
                  const SizedBox(height: 11),
                  Entrance(
                    delay: const Duration(milliseconds: 220),
                    child: PremiumCard(
                      onTap: () => _openDocument(LegalDocType.privacy),
                      padding: const EdgeInsets.all(17),
                      child: _DocumentRow(
                        icon: Icons.privacy_tip_outlined,
                        title: '隐私政策',
                        subtitle: '个人信息收集、使用与保护规则',
                        badge: privacyDocument.version,
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Entrance(
                    delay: const Duration(milliseconds: 270),
                    child: PressScale(
                      onTap: () => setState(() => _checked = !_checked),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        curve: Curves.easeOutCubic,
                        padding: const EdgeInsets.all(15),
                        decoration: BoxDecoration(
                          color: _checked
                              ? scheme.primary.withValues(alpha: 0.1)
                              : scheme.surface.withValues(
                                  alpha: dark ? 0.7 : 0.82,
                                ),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: _checked
                                ? scheme.primary.withValues(alpha: 0.48)
                                : scheme.outlineVariant,
                            width: _checked ? 1.4 : 1,
                          ),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            AnimatedContainer(
                              duration: const Duration(milliseconds: 200),
                              width: 23,
                              height: 23,
                              decoration: BoxDecoration(
                                color: _checked
                                    ? scheme.primary
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(7),
                                border: Border.all(
                                  color: _checked
                                      ? scheme.primary
                                      : scheme.onSurfaceVariant,
                                  width: 1.5,
                                ),
                              ),
                              child: AnimatedSwitcher(
                                duration: const Duration(milliseconds: 160),
                                child: _checked
                                    ? const Icon(
                                        Icons.check_rounded,
                                        key: ValueKey('checked'),
                                        size: 17,
                                        color: Colors.white,
                                      )
                                    : const SizedBox(key: ValueKey('empty')),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text.rich(
                                TextSpan(
                                  style: Theme.of(
                                    context,
                                  ).textTheme.bodyMedium?.copyWith(height: 1.5),
                                  children: [
                                    const TextSpan(text: '我已阅读并同意'),
                                    WidgetSpan(
                                      alignment: PlaceholderAlignment.baseline,
                                      baseline: TextBaseline.alphabetic,
                                      child: GestureDetector(
                                        onTap: () =>
                                            _openDocument(LegalDocType.terms),
                                        child: Text(
                                          '《用户协议》',
                                          style: TextStyle(
                                            color: scheme.primary,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                    ),
                                    const TextSpan(text: '和'),
                                    WidgetSpan(
                                      alignment: PlaceholderAlignment.baseline,
                                      baseline: TextBaseline.alphabetic,
                                      child: GestureDetector(
                                        onTap: () =>
                                            _openDocument(LegalDocType.privacy),
                                        child: Text(
                                          '《隐私政策》',
                                          style: TextStyle(
                                            color: scheme.primary,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Entrance(
                    delay: const Duration(milliseconds: 320),
                    child: LoadingButton(
                      label: '同意并开始使用',
                      icon: Icons.arrow_forward_rounded,
                      loading: _saving,
                      onPressed: _accept,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    '协议版本 $currentLegalVersion · 内容更新后会再次征得你的同意',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DocumentRow extends StatelessWidget {
  const _DocumentRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.badge,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String badge;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
            color: scheme.primary.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(13),
          ),
          child: Icon(icon, color: scheme.primary, size: 22),
        ),
        const SizedBox(width: 13),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                subtitle,
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Icon(Icons.chevron_right_rounded, color: scheme.onSurfaceVariant),
      ],
    );
  }
}
