import 'package:flutter/material.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'big_screen_text_screen.dart';
import 'crypto_tool_screen.dart';
import 'date_reminder_screen.dart';
import 'jwt_tool_screen.dart';
import 'password_tool_screen.dart';
import 'qr_code_tool_screen.dart';

class ToolboxScreen extends StatelessWidget {
  const ToolboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final entries = [
      (
        '二维码生成',
        '文本 · 网址 · Wi-Fi',
        Icons.qr_code_2_rounded,
        const [Color(0xFF3370FF), Color(0xFF6A9BFF)],
        () => const QrCodeToolScreen(),
      ),
      (
        '日期提醒',
        '倒计时 · 推算 · 纪念日',
        Icons.calendar_month_rounded,
        const [Color(0xFFF0713A), Color(0xFFFFA363)],
        () => const DateReminderScreen(),
      ),
      (
        '密码工具箱',
        '强度检测 · 随机生成',
        Icons.password_rounded,
        const [Color(0xFF0E9F8A), Color(0xFF4ACBB6)],
        () => const PasswordToolScreen(),
      ),
      (
        '加密与编码',
        'AES · Base64 · 哈希',
        Icons.enhanced_encryption_rounded,
        const [Color(0xFF7658F6), Color(0xFFA98BFF)],
        () => const CryptoToolScreen(),
      ),
      (
        'JWT 解析',
        '结构解析 · 过期检查 · 验签',
        Icons.code_rounded,
        const [Color(0xFF0891B2), Color(0xFF38BDF8)],
        () => const JwtToolScreen(),
      ),
      (
        '大屏文字',
        '手持弹幕 · 全屏展示',
        Icons.text_fields_rounded,
        const [Color(0xFFE05286), Color(0xFFFF8DB4)],
        () => const BigScreenTextScreen(),
      ),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('小工具')),
      body: PageBackdrop(
        child: ListView(
          physics: const BouncingScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 36),
          children: [
            Entrance(
              child: Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(22),
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      scheme.primary.withValues(alpha: 0.94),
                      Color.lerp(
                        scheme.primary,
                        const Color(0xFF12B7F5),
                        0.55,
                      )!,
                    ],
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: scheme.primary.withValues(alpha: 0.24),
                      blurRadius: 26,
                      offset: const Offset(0, 12),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 46,
                          height: 46,
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.18),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(
                            Icons.widgets_rounded,
                            color: Colors.white,
                            size: 24,
                          ),
                        ),
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.shield_outlined,
                                color: Colors.white,
                                size: 12,
                              ),
                              SizedBox(width: 4),
                              Text(
                                '本地运行 · 数据不上传',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      '轻量实用的小工具',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.4,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      '生成、计算与开发辅助工具全部在当前设备完成，不需要登录云端即可使用。',
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.84),
                        fontSize: 12.5,
                        height: 1.55,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),
            const SectionTitle(title: '全部工具', subtitle: '6 个本地工具 · 免登录即可使用'),
            const SizedBox(height: 11),
            LayoutBuilder(
              builder: (context, constraints) {
                final cardWidth = (constraints.maxWidth - 12) / 2;
                return Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    for (var i = 0; i < entries.length; i++)
                      SizedBox(
                        width: cardWidth,
                        child: Entrance(
                          delay: Duration(milliseconds: 45 + i * 42),
                          child: _ToolCard(
                            title: entries[i].$1,
                            subtitle: entries[i].$2,
                            icon: entries[i].$3,
                            colors: entries[i].$4,
                            onTap: () => pushPremium(context, entries[i].$5()),
                          ),
                        ),
                      ),
                  ],
                );
              },
            ),
            const SizedBox(height: 18),
            PremiumCard(
              padding: const EdgeInsets.all(14),
              backgroundColor: scheme.primary.withValues(alpha: 0.07),
              borderColor: scheme.primary.withValues(alpha: 0.16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.lock_outline_rounded,
                    size: 19,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      '除你主动点击“保存到相册”或“分享”外，工具中的输入内容不会发送到服务器。请勿在公共设备中保留敏感密钥。',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                        height: 1.55,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ToolCard extends StatelessWidget {
  const _ToolCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.colors,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final List<Color> colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return PressScale(
      onTap: onTap,
      child: Container(
        height: 148,
        padding: const EdgeInsets.all(15),
        decoration: BoxDecoration(
          color: scheme.surface,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: colors.first.withValues(alpha: dark ? 0.3 : 0.18),
          ),
          boxShadow: [
            if (!dark)
              BoxShadow(
                color: colors.first.withValues(alpha: 0.08),
                blurRadius: 20,
                offset: const Offset(0, 9),
              ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: colors,
                    ),
                    borderRadius: BorderRadius.circular(13),
                    boxShadow: [
                      BoxShadow(
                        color: colors.first.withValues(alpha: 0.24),
                        blurRadius: 12,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  child: Icon(icon, color: Colors.white, size: 22),
                ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 7,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: colors.first.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '本地',
                    style: TextStyle(
                      color: colors.first,
                      fontSize: 9.5,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const Spacer(),
            Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 14.5,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.2,
              ),
            ),
            const SizedBox(height: 3),
            Text(
              subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: scheme.onSurfaceVariant,
                fontSize: 11,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
