import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/auth/auth_store.dart';
import '../../core/legal/legal_content.dart';
import '../../core/user/user_store.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../contract/contract_screen.dart';
import '../history/history_screen.dart';
import '../legal/legal_document_screen.dart';
import '../profile/membership_benefits_screen.dart';
import '../profile/theme_settings_sheet.dart';
import '../scanner/scan_login_screen.dart';
import '../tools/toolbox_screen.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key, required this.onSelectTab});

  final ValueChanged<int> onSelectTab;

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<UserStore>().ensureLoaded();
    });
  }

  Future<void> _openTheme() {
    return AppBottomSheet.show<void>(
      context: context,
      builder: (_) => const ThemeSettingsSheet(),
    );
  }

  void _openContract() {
    pushPremium(
      context,
      Scaffold(
        appBar: AppBar(title: const Text('合同智能审计')),
        body: const PageBackdrop(child: ContractScreen()),
      ),
    );
  }

  void _openHistory() {
    pushPremium(
      context,
      Scaffold(
        appBar: AppBar(title: const Text('审计记录')),
        body: const PageBackdrop(child: HistoryScreen()),
      ),
    );
  }

  Future<void> _openScanner() async {
    final profile = context.read<UserStore>().profile;
    final accountName =
        profile?.nickname ?? context.read<AuthStore>().username ?? '当前账号';
    final confirmed = await pushPremium<bool>(
      context,
      ScanLoginScreen(accountName: accountName),
    );
    if (confirmed == true && mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('已确认登录 Web 端')));
    }
  }

  void _openTools() {
    pushPremium(context, const ToolboxScreen());
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final userStore = context.watch<UserStore>();
    final scheme = Theme.of(context).colorScheme;
    final profile = userStore.profile;
    final membership = userStore.membership;
    final brightness = Theme.of(context).brightness;
    final now = DateTime.now();
    final nickname = profile?.nickname ?? auth.username ?? '创作者';
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: PageBackdrop(
        child: SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: userStore.refresh,
            child: CustomScrollView(
              physics: const BouncingScrollPhysics(
                parent: AlwaysScrollableScrollPhysics(),
              ),
              slivers: [
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
                  sliver: SliverToBoxAdapter(
                    child: Entrance(
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${_greeting(now)}，$nickname',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.titleLarge
                                      ?.copyWith(
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: -0.4,
                                      ),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  '${now.month}月${now.day}日 · ${_weekday(now)} · ${_seasonLabel(_currentSeason(now))}',
                                  style: Theme.of(context).textTheme.bodySmall
                                      ?.copyWith(
                                        color: scheme.onSurfaceVariant,
                                        fontWeight: FontWeight.w500,
                                      ),
                                ),
                              ],
                            ),
                          ),
                          PressScale(
                            onTap: _openTheme,
                            child: Container(
                              width: 42,
                              height: 42,
                              decoration: BoxDecoration(
                                color: scheme.surface.withValues(alpha: 0.82),
                                borderRadius: BorderRadius.circular(13),
                                border: Border.all(
                                  color: scheme.outlineVariant,
                                ),
                              ),
                              child: Icon(
                                brightness == Brightness.dark
                                    ? Icons.light_mode_rounded
                                    : Icons.dark_mode_rounded,
                                size: 20,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          PressScale(
                            onTap: () => widget.onSelectTab(4),
                            child: AppAvatar(
                              url: profile?.avatarUrl ?? '',
                              label: nickname,
                              size: 42,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(18, 18, 18, 0),
                  sliver: SliverToBoxAdapter(
                    child: Entrance(
                      delay: const Duration(milliseconds: 60),
                      child: _HeroCard(
                        nickname: nickname,
                        membershipPlan: membership?.isMember == true
                            ? membership!.planName
                            : '免费版',
                        isMember: membership?.isMember == true,
                        onStartPhoto: () => widget.onSelectTab(1),
                        onOpenMembership: () => pushPremium(
                          context,
                          const MembershipBenefitsScreen(),
                        ),
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(18, 24, 18, 12),
                  sliver: SliverToBoxAdapter(
                    child: Entrance(
                      delay: const Duration(milliseconds: 100),
                      child: SectionTitle(
                        title: '创作工作台',
                        subtitle: '选择一个工具，开始今天的创作',
                        trailing: TextButton(
                          onPressed: () => widget.onSelectTab(1),
                          child: const Text('开始创作'),
                        ),
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  sliver: SliverToBoxAdapter(
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final width = (constraints.maxWidth - 12) / 2;
                        final cards = [
                          _FeatureCard(
                            title: '故事感拍照',
                            subtitle: '角色 · 场景 · 镜头',
                            icon: Icons.camera_alt_rounded,
                            colors: const [
                              Color(0xFF4F7FFF),
                              Color(0xFF6FA0FF),
                            ],
                            onTap: () => widget.onSelectTab(1),
                          ),
                          _FeatureCard(
                            title: '视频策划',
                            subtitle: '机位 · 站位 · 台词',
                            icon: Icons.movie_filter_rounded,
                            colors: const [
                              Color(0xFF7B5CF6),
                              Color(0xFFA98BFF),
                            ],
                            onTap: () => widget.onSelectTab(2),
                          ),
                          _FeatureCard(
                            title: 'MD 转图',
                            subtitle: '排版 · 分页 · 高清图',
                            icon: Icons.auto_awesome_mosaic_rounded,
                            colors: const [
                              Color(0xFF0EA58F),
                              Color(0xFF4ACBB6),
                            ],
                            onTap: () => widget.onSelectTab(3),
                          ),
                          _FeatureCard(
                            title: '小工具',
                            subtitle: '二维码 · 日期 · 大屏文字',
                            icon: Icons.widgets_rounded,
                            colors: const [
                              Color(0xFF0891B2),
                              Color(0xFF38BDF8),
                            ],
                            onTap: _openTools,
                          ),
                          _FeatureCard(
                            title: '合同智能审计',
                            subtitle: '风险条款 · 完整报告',
                            icon: Icons.description_rounded,
                            colors: const [
                              Color(0xFFF0713A),
                              Color(0xFFFFA363),
                            ],
                            onTap: _openContract,
                          ),
                          _FeatureCard(
                            title: '审计记录',
                            subtitle: '历史任务与风险结果',
                            icon: Icons.history_rounded,
                            colors: const [
                              Color(0xFF475569),
                              Color(0xFF718096),
                            ],
                            onTap: _openHistory,
                          ),
                          _FeatureCard(
                            title: '扫码确认',
                            subtitle: 'Web 端安全登录',
                            icon: Icons.qr_code_scanner_rounded,
                            colors: const [
                              Color(0xFFE05286),
                              Color(0xFFFF8DB4),
                            ],
                            onTap: _openScanner,
                          ),
                          _FeatureCard(
                            title: '主题与外观',
                            subtitle: '亮暗模式 · 调色板',
                            icon: Icons.palette_rounded,
                            colors: const [
                              Color(0xFF0E9F8A),
                              Color(0xFF4ACBB6),
                            ],
                            onTap: _openTheme,
                          ),
                        ];
                        return Wrap(
                          spacing: 12,
                          runSpacing: 12,
                          children: [
                            for (var i = 0; i < cards.length; i++)
                              SizedBox(
                                width: width,
                                child: Entrance(
                                  delay: Duration(milliseconds: 130 + i * 38),
                                  child: cards[i],
                                ),
                              ),
                          ],
                        );
                      },
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(18, 24, 18, 12),
                  sliver: SliverToBoxAdapter(
                    child: Entrance(
                      delay: const Duration(milliseconds: 300),
                      child: SectionTitle(
                        title: '账号与服务',
                        subtitle: membership == null
                            ? '正在读取会员状态…'
                            : membership.isMember
                            ? '${membership.planName} 正在生效'
                            : '当前使用免费版权益',
                        trailing: TextButton(
                          onPressed: () => widget.onSelectTab(4),
                          child: const Text('个人中心'),
                        ),
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(18, 0, 18, 32),
                  sliver: SliverToBoxAdapter(
                    child: Entrance(
                      delay: const Duration(milliseconds: 330),
                      child: Column(
                        children: [
                          PremiumCard(
                            onTap: () => widget.onSelectTab(4),
                            padding: const EdgeInsets.all(16),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: scheme.primary.withValues(
                                      alpha: 0.11,
                                    ),
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  child: Icon(
                                    Icons.workspace_premium_rounded,
                                    color: scheme.primary,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        membership?.isMember == true
                                            ? membership!.planName
                                            : '免费版',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 15,
                                        ),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        _membershipHint(membership),
                                        style: Theme.of(context)
                                            .textTheme
                                            .bodySmall
                                            ?.copyWith(
                                              color: scheme.onSurfaceVariant,
                                            ),
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  Icons.chevron_right_rounded,
                                  color: scheme.onSurfaceVariant,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 10),
                          PremiumCard(
                            padding: const EdgeInsets.symmetric(vertical: 4),
                            child: Row(
                              children: [
                                Expanded(
                                  child: _TextLink(
                                    icon: Icons.description_outlined,
                                    label: '用户协议',
                                    onTap: () => pushPremium(
                                      context,
                                      const LegalDocumentScreen(
                                        type: LegalDocType.terms,
                                      ),
                                    ),
                                  ),
                                ),
                                Container(
                                  width: 1,
                                  height: 24,
                                  color: scheme.outlineVariant,
                                ),
                                Expanded(
                                  child: _TextLink(
                                    icon: Icons.privacy_tip_outlined,
                                    label: '隐私政策',
                                    onTap: () => pushPremium(
                                      context,
                                      const LegalDocumentScreen(
                                        type: LegalDocType.privacy,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            '鱼梦工具 · 让创意与效率自然发生',
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(color: scheme.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _HeroCard extends StatelessWidget {
  const _HeroCard({
    required this.nickname,
    required this.membershipPlan,
    required this.isMember,
    required this.onStartPhoto,
    required this.onOpenMembership,
  });

  final String nickname;
  final String membershipPlan;
  final bool isMember;
  final VoidCallback onStartPhoto;
  final VoidCallback onOpenMembership;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(21),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(25),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: isMember
              ? const [Color(0xFF17213A), Color(0xFF38548A)]
              : [
                  scheme.primary.withValues(alpha: 0.96),
                  Color.lerp(scheme.primary, scheme.tertiary, 0.62)!,
                ],
        ),
        boxShadow: [
          BoxShadow(
            color: scheme.primary.withValues(alpha: 0.24),
            blurRadius: 30,
            offset: const Offset(0, 14),
          ),
        ],
      ),
      child: Stack(
        children: [
          Positioned(
            right: -30,
            top: -46,
            child: Container(
              width: 150,
              height: 150,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.07),
              ),
            ),
          ),
          Positioned(
            right: 28,
            bottom: -62,
            child: Container(
              width: 120,
              height: 120,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.05),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 5,
                ),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      isMember
                          ? Icons.workspace_premium_rounded
                          : Icons.auto_awesome_rounded,
                      color: isMember ? const Color(0xFFFFD36E) : Colors.white,
                      size: 14,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      membershipPlan,
                      style: TextStyle(
                        color: isMember
                            ? const Color(0xFFFFD36E)
                            : Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 15),
              const Text(
                '把脑海里的画面，\n变成可执行的拍摄计划',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 23,
                  fontWeight: FontWeight.w800,
                  height: 1.25,
                  letterSpacing: -0.6,
                ),
              ),
              const SizedBox(height: 9),
              Text(
                '$nickname，从故事设定到现场执行，让每一个镜头都有迹可循。',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.8),
                  fontSize: 12.5,
                  height: 1.55,
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: onStartPhoto,
                      style: FilledButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: const Color(0xFF1B2745),
                        minimumSize: const Size(0, 46),
                      ),
                      icon: const Icon(Icons.camera_alt_rounded, size: 18),
                      label: const Text('开始拍照策划'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  PressScale(
                    onTap: onOpenMembership,
                    child: Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.13),
                        borderRadius: BorderRadius.circular(15),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.12),
                        ),
                      ),
                      child: const Icon(
                        Icons.workspace_premium_outlined,
                        color: Colors.white,
                        size: 21,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _FeatureCard extends StatelessWidget {
  const _FeatureCard({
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
        height: 142,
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
                  width: 40,
                  height: 40,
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
                  child: Icon(icon, color: Colors.white, size: 21),
                ),
                const Spacer(),
                Icon(
                  Icons.north_east_rounded,
                  size: 17,
                  color: scheme.onSurfaceVariant.withValues(alpha: 0.75),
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
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
            ),
          ],
        ),
      ),
    );
  }
}

class _TextLink extends StatelessWidget {
  const _TextLink({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 17, color: scheme.onSurfaceVariant),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: scheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _greeting(DateTime now) {
  if (now.hour < 6) return '夜深了';
  if (now.hour < 12) return '早上好';
  if (now.hour < 18) return '下午好';
  return '晚上好';
}

String _weekday(DateTime date) =>
    const ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'][date.weekday - 1];

String _currentSeason(DateTime date) {
  final month = date.month;
  if (month >= 3 && month <= 5) return '春季';
  if (month >= 6 && month <= 8) return '夏季';
  if (month >= 9 && month <= 11) return '秋季';
  return '冬季';
}

String _seasonLabel(String season) => '当前$season';

String _membershipHint(dynamic membership) {
  if (membership == null) return '正在同步会员状态';
  if (membership.isMember as bool) {
    return membership.permanent == true ? '永久有效' : '查看当前权益与到期时间';
  }
  return '本地模板不扣 AI 次数 · 查看权益说明';
}
