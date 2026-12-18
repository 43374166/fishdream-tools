import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_store.dart';
import '../../core/legal/legal_content.dart';
import '../../core/models/user_models.dart';
import '../../core/theme/theme_store.dart';
import '../../core/user/user_store.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../../core/widgets/segment_bar.dart';
import '../legal/legal_document_screen.dart';
import '../scanner/scan_login_screen.dart';
import 'membership_benefits_screen.dart';
import 'profile_edit_sheets.dart';
import 'theme_settings_sheet.dart';

enum _ProfileTab { info, membership, account }

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen>
    with WidgetsBindingObserver {
  _ProfileTab _tab = _ProfileTab.info;
  bool _uploadingAvatar = false;
  bool _awaitingQqBind = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<UserStore>().ensureLoaded();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _awaitingQqBind && mounted) {
      _awaitingQqBind = false;
      _refreshAfterQqAuthorization();
    }
  }

  Future<void> _refreshAfterQqAuthorization() async {
    final store = context.read<UserStore>();
    await store.refresh();
    if (!mounted) return;
    final bound = store.profile?.qqBinding?.bound == true;
    _showMessage(bound ? 'QQ 已绑定到当前账号' : '尚未检测到绑定结果，可稍后刷新');
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _chooseAvatarSource() async {
    if (_uploadingAvatar) return;
    await AppBottomSheet.show<void>(
      context: context,
      isScrollControlled: false,
      builder: (sheetContext) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 2, 18, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              '更换头像',
              style: Theme.of(
                context,
              ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            _SheetAction(
              icon: Icons.photo_camera_outlined,
              title: '拍摄新头像',
              subtitle: '使用相机拍摄并自动压缩',
              onTap: () {
                Navigator.of(sheetContext).pop();
                _pickAvatar(ImageSource.camera);
              },
            ),
            const SizedBox(height: 9),
            _SheetAction(
              icon: Icons.photo_library_outlined,
              title: '从相册选择',
              subtitle: '支持 JPG、PNG、GIF、WebP，最大 5MB',
              onTap: () {
                Navigator.of(sheetContext).pop();
                _pickAvatar(ImageSource.gallery);
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _pickAvatar(ImageSource source) async {
    final store = context.read<UserStore>();
    try {
      final file = await ImagePicker().pickImage(
        source: source,
        maxWidth: 1280,
        imageQuality: 88,
      );
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (bytes.length > 5 * 1024 * 1024) {
        _showMessage('头像文件不能超过 5MB');
        return;
      }
      final lower = file.name.toLowerCase();
      final supported =
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg') ||
          lower.endsWith('.png') ||
          lower.endsWith('.gif') ||
          lower.endsWith('.webp');
      final fileName = supported ? file.name : 'avatar.jpg';
      final mime = fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
      setState(() => _uploadingAvatar = true);
      await store.uploadAvatar(
        bytes: bytes,
        fileName: fileName,
        mimeType: mime,
      );
      _showMessage('头像已更新');
    } catch (error) {
      _showMessage(error.toString());
    } finally {
      if (mounted) setState(() => _uploadingAvatar = false);
    }
  }

  Future<void> _editProfile(UserProfile profile) async {
    final saved = await AppBottomSheet.show<bool>(
      context: context,
      builder: (_) => EditProfileSheet(profile: profile),
    );
    if (saved == true) _showMessage('个人信息已更新');
  }

  Future<void> _changePassword() async {
    final changed = await AppBottomSheet.show<bool>(
      context: context,
      builder: (_) => const ChangePasswordSheet(),
    );
    if (changed == true) _showMessage('密码修改成功');
  }

  Future<void> _openThemeSettings() async {
    await AppBottomSheet.show<void>(
      context: context,
      builder: (_) => const ThemeSettingsSheet(),
    );
  }

  void _openLegal(LegalDocType type) {
    pushPremium(context, LegalDocumentScreen(type: type));
  }

  void _openBenefits() {
    pushPremium(context, const MembershipBenefitsScreen());
  }

  Future<void> _openScanner() async {
    final store = context.read<UserStore>();
    final auth = context.read<AuthStore>();
    final accountName = store.profile?.nickname ?? auth.username ?? '当前账号';
    final confirmed = await pushPremium<bool>(
      context,
      ScanLoginScreen(accountName: accountName),
    );
    if (confirmed == true && mounted) {
      _showMessage('已确认登录 Web 端');
    }
  }

  Future<void> _openSettingsSheet() async {
    await AppBottomSheet.show<void>(
      context: context,
      builder: (sheetContext) => _ProfileSettingsSheet(
        onTheme: () {
          Navigator.of(sheetContext).pop();
          _openThemeSettings();
        },
        onAccount: () {
          Navigator.of(sheetContext).pop();
          setState(() => _tab = _ProfileTab.account);
        },
        onBenefits: () {
          Navigator.of(sheetContext).pop();
          _openBenefits();
        },
        onTerms: () {
          Navigator.of(sheetContext).pop();
          _openLegal(LegalDocType.terms);
        },
        onPrivacy: () {
          Navigator.of(sheetContext).pop();
          _openLegal(LegalDocType.privacy);
        },
        onLogout: () {
          Navigator.of(sheetContext).pop();
          _logout();
        },
      ),
    );
  }

  Future<void> _bindQq() async {
    final store = context.read<UserStore>();
    try {
      final url = await store.startQqBind();
      final opened = await launchUrl(
        Uri.parse(url),
        mode: LaunchMode.externalApplication,
      );
      if (!opened) throw const ApiException('无法打开 QQ 授权页面');
      _awaitingQqBind = true;
      _showMessage('请在浏览器完成 QQ 授权，完成后返回应用即可自动刷新');
    } catch (error) {
      _showMessage(error.toString());
    }
  }

  Future<void> _unbindQq() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('解绑 QQ？'),
        content: const Text('解绑后将不能使用该 QQ 快捷登录当前账号，可随时重新绑定。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('确认解绑'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await context.read<UserStore>().unbindQq();
      _showMessage('QQ 已解绑');
    } catch (error) {
      _showMessage(error.toString());
    }
  }

  Future<void> _logout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('退出登录？'),
        content: const Text('本地保存的登录凭证会被清除，你的云端项目不会受到影响。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('退出登录'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    await context.read<AuthStore>().logout();
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<UserStore>();
    final profile = store.profile;
    final membership = store.membership;
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: PageBackdrop(
        child: SafeArea(
          bottom: false,
          child: profile == null
              ? _buildProfilePlaceholder(context, store)
              : RefreshIndicator(
                  onRefresh: store.refresh,
                  child: CustomScrollView(
                    physics: const BouncingScrollPhysics(
                      parent: AlwaysScrollableScrollPhysics(),
                    ),
                    slivers: [
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 10, 14, 12),
                        sliver: SliverToBoxAdapter(
                          child: Entrance(
                            child: _ProfileTopBar(
                              onScan: _openScanner,
                              onSettings: _openSettingsSheet,
                            ),
                          ),
                        ),
                      ),
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 0, 18, 0),
                        sliver: SliverToBoxAdapter(
                          child: Entrance(
                            delay: const Duration(milliseconds: 45),
                            child: _ProfileHeader(
                              profile: profile,
                              membership: membership,
                              uploadingAvatar: _uploadingAvatar,
                              onAvatarTap: _chooseAvatarSource,
                              onEdit: () => _editProfile(profile),
                              onLogout: _logout,
                            ),
                          ),
                        ),
                      ),
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
                        sliver: SliverToBoxAdapter(
                          child: Entrance(
                            delay: const Duration(milliseconds: 60),
                            child: _TabSwitcher(
                              tab: _tab,
                              onChanged: (value) =>
                                  setState(() => _tab = value),
                            ),
                          ),
                        ),
                      ),
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 0, 18, 32),
                        sliver: SliverToBoxAdapter(
                          child: FadeSlideSwitcher(
                            child: KeyedSubtree(
                              key: ValueKey(_tab),
                              child: switch (_tab) {
                                _ProfileTab.info => _InfoTab(
                                  profile: profile,
                                  onEdit: () => _editProfile(profile),
                                  onTheme: _openThemeSettings,
                                  onTerms: () => _openLegal(LegalDocType.terms),
                                  onPrivacy: () =>
                                      _openLegal(LegalDocType.privacy),
                                  onBenefits: _openBenefits,
                                  onLogout: _logout,
                                ),
                                _ProfileTab.membership => _MembershipTab(
                                  membership: membership,
                                  loading: store.loading,
                                  onRefresh: store.refresh,
                                  onOpenBenefits: _openBenefits,
                                ),
                                _ProfileTab.account => _AccountTab(
                                  profile: profile,
                                  onChangePassword: _changePassword,
                                  onBindQq: _bindQq,
                                  onUnbindQq: _unbindQq,
                                  onRefreshQq: _refreshAfterQqAuthorization,
                                  onLogout: _logout,
                                ),
                              },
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

  Widget _buildProfilePlaceholder(BuildContext context, UserStore store) {
    if (store.loading) {
      return ListView(
        padding: const EdgeInsets.all(18),
        children: const [
          ShimmerBox(height: 210, radius: 24),
          SizedBox(height: 16),
          ShimmerBox(height: 48, radius: 15),
          SizedBox(height: 18),
          ShimmerBox(height: 260, radius: 20),
        ],
      );
    }
    return EmptyState(
      icon: Icons.person_off_outlined,
      title: '无法加载个人信息',
      message: store.error ?? '请检查网络连接后重试',
      action: FilledButton.icon(
        onPressed: store.refresh,
        icon: const Icon(Icons.refresh_rounded),
        label: const Text('重新加载'),
      ),
    );
  }
}

class _ProfileTopBar extends StatelessWidget {
  const _ProfileTopBar({required this.onScan, required this.onSettings});

  final VoidCallback onScan;
  final VoidCallback onSettings;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '我的',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                '账号、会员与使用偏好',
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
              ),
            ],
          ),
        ),
        _TopActionButton(
          icon: Icons.qr_code_scanner_rounded,
          label: '扫码',
          onTap: onScan,
        ),
        const SizedBox(width: 8),
        _TopActionButton(
          icon: Icons.settings_outlined,
          label: '设置',
          onTap: onSettings,
        ),
      ],
    );
  }
}

class _TopActionButton extends StatelessWidget {
  const _TopActionButton({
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
    return PressScale(
      onTap: onTap,
      child: Container(
        height: 40,
        padding: const EdgeInsets.symmetric(horizontal: 11),
        decoration: BoxDecoration(
          color: scheme.surface.withValues(alpha: 0.9),
          borderRadius: BorderRadius.circular(13),
          border: Border.all(color: scheme.outlineVariant),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 18, color: scheme.primary),
            const SizedBox(width: 5),
            Text(
              label,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProfileSettingsSheet extends StatelessWidget {
  const _ProfileSettingsSheet({
    required this.onTheme,
    required this.onAccount,
    required this.onBenefits,
    required this.onTerms,
    required this.onPrivacy,
    required this.onLogout,
  });

  final VoidCallback onTheme;
  final VoidCallback onAccount;
  final VoidCallback onBenefits;
  final VoidCallback onTerms;
  final VoidCallback onPrivacy;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final themeStore = context.watch<ThemeStore>();
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '设置',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '外观、账号、协议与会员服务',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 14),
          PremiumCard(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                _MenuTile(
                  icon: Icons.palette_outlined,
                  title: '主题与外观',
                  subtitle:
                      '${themeStore.palette.name} · ${_themeModeName(themeStore.mode)}',
                  onTap: onTheme,
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16),
                  child: Divider(),
                ),
                _MenuTile(
                  icon: Icons.shield_outlined,
                  title: '账号与安全',
                  subtitle: '密码、QQ 绑定与登录安全',
                  onTap: onAccount,
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16),
                  child: Divider(),
                ),
                _MenuTile(
                  icon: Icons.workspace_premium_outlined,
                  title: '会员权益说明',
                  subtitle: '查看当前等级与详细权益对照',
                  onTap: onBenefits,
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          PremiumCard(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                _MenuTile(
                  icon: Icons.description_outlined,
                  title: '用户协议',
                  subtitle: '版本 ${termsDocument.version}',
                  onTap: onTerms,
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16),
                  child: Divider(),
                ),
                _MenuTile(
                  icon: Icons.privacy_tip_outlined,
                  title: '隐私政策',
                  subtitle: '版本 ${privacyDocument.version}',
                  onTap: onPrivacy,
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          OutlinedButton.icon(
            onPressed: onLogout,
            style: OutlinedButton.styleFrom(
              foregroundColor: scheme.error,
              side: BorderSide(color: scheme.error.withValues(alpha: 0.35)),
              minimumSize: const Size.fromHeight(50),
            ),
            icon: const Icon(Icons.logout_rounded, size: 19),
            label: const Text('退出登录'),
          ),
        ],
      ),
    );
  }
}

class _ProfileHeader extends StatelessWidget {
  const _ProfileHeader({
    required this.profile,
    required this.membership,
    required this.uploadingAvatar,
    required this.onAvatarTap,
    required this.onEdit,
    required this.onLogout,
  });

  final UserProfile profile;
  final MembershipStatus? membership;
  final bool uploadingAvatar;
  final VoidCallback onAvatarTap;
  final VoidCallback onEdit;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final member = membership?.isMember == true;
    final joinedDays = _daysSince(profile.createdAt);
    final qqBound = profile.qqBinding?.bound == true;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: member
              ? const [Color(0xFF18213B), Color(0xFF344D80)]
              : [
                  scheme.primary.withValues(alpha: 0.96),
                  Color.lerp(scheme.primary, scheme.tertiary, 0.58)!,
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
      child: Column(
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              PressScale(
                onTap: uploadingAvatar ? null : onAvatarTap,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(2.5),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.55),
                          width: 2,
                        ),
                      ),
                      child: AppAvatar(
                        url: profile.avatarUrl,
                        label: profile.nickname,
                        size: 68,
                        backgroundColor: Colors.white.withValues(alpha: 0.22),
                      ),
                    ),
                    if (uploadingAvatar)
                      Positioned.fill(
                        child: Container(
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.42),
                            shape: BoxShape.circle,
                          ),
                          child: const Padding(
                            padding: EdgeInsets.all(22),
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ),
                    Positioned(
                      right: -2,
                      bottom: -2,
                      child: Container(
                        width: 25,
                        height: 25,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: scheme.primary.withValues(alpha: 0.2),
                          ),
                        ),
                        child: Icon(
                          Icons.photo_camera_rounded,
                          size: 13,
                          color: scheme.primary,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            profile.nickname,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 21,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.3,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color:
                                  (member
                                          ? const Color(0xFFFFD36E)
                                          : Colors.white)
                                      .withValues(alpha: member ? 0.18 : 0.17),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  member
                                      ? Icons.workspace_premium_rounded
                                      : Icons.person_rounded,
                                  color: member
                                      ? const Color(0xFFFFD36E)
                                      : Colors.white,
                                  size: 13,
                                ),
                                const SizedBox(width: 3),
                                Flexible(
                                  child: Text(
                                    member
                                        ? (membership?.planName ?? '会员')
                                        : '免费版',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: member
                                          ? const Color(0xFFFFD36E)
                                          : Colors.white,
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '@${profile.username}',
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.76),
                        fontSize: 12.5,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      profile.signature.isEmpty
                          ? '还没有个性签名，记录此刻的想法吧'
                          : profile.signature,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.88),
                        fontSize: 12.5,
                        height: 1.45,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              IconButton(
                tooltip: '编辑资料',
                onPressed: onEdit,
                style: IconButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: 0.14),
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.edit_rounded, size: 19),
              ),
              const SizedBox(width: 3),
              IconButton(
                tooltip: '退出登录',
                onPressed: onLogout,
                style: IconButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: 0.14),
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.logout_rounded, size: 19),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 13),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(17),
              border: Border.all(color: Colors.white.withValues(alpha: 0.11)),
            ),
            child: Row(
              children: [
                _HeaderStat(
                  value: membership == null
                      ? '…'
                      : _quotaShort(membership!.monthlyQuota),
                  label: '本月审计额度',
                ),
                _HeaderDivider(),
                _HeaderStat(
                  value: joinedDays == null ? '—' : '$joinedDays 天',
                  label: '加入鱼梦',
                ),
                _HeaderDivider(),
                _HeaderStat(value: qqBound ? '已绑定' : '未绑定', label: 'QQ 账号'),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String _quotaShort(int value) => value < 0 ? '不限' : '$value 次';

class _HeaderStat extends StatelessWidget {
  const _HeaderStat({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        children: [
          Text(
            value,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 14,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            label,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.68),
              fontSize: 10.5,
            ),
          ),
        ],
      ),
    );
  }
}

class _HeaderDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      width: 1,
      height: 28,
      color: Colors.white.withValues(alpha: 0.14),
    );
  }
}

class _TabSwitcher extends StatelessWidget {
  const _TabSwitcher({required this.tab, required this.onChanged});

  final _ProfileTab tab;
  final ValueChanged<_ProfileTab> onChanged;

  @override
  Widget build(BuildContext context) {
    return AnimatedSegmentBar<_ProfileTab>(
      value: tab,
      onChanged: onChanged,
      options: const [
        SegmentOption(
          value: _ProfileTab.info,
          label: '资料',
          icon: Icons.person_outline_rounded,
        ),
        SegmentOption(
          value: _ProfileTab.membership,
          label: '会员',
          icon: Icons.workspace_premium_outlined,
        ),
        SegmentOption(
          value: _ProfileTab.account,
          label: '账号',
          icon: Icons.shield_outlined,
        ),
      ],
    );
  }
}

class _InfoTab extends StatelessWidget {
  const _InfoTab({
    required this.profile,
    required this.onEdit,
    required this.onTheme,
    required this.onTerms,
    required this.onPrivacy,
    required this.onBenefits,
    required this.onLogout,
  });

  final UserProfile profile;
  final VoidCallback onEdit;
  final VoidCallback onTheme;
  final VoidCallback onTerms;
  final VoidCallback onPrivacy;
  final VoidCallback onBenefits;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final themeStore = context.watch<ThemeStore>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(17),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '个人资料',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  TextButton.icon(
                    onPressed: onEdit,
                    icon: const Icon(Icons.edit_rounded, size: 16),
                    label: const Text('编辑'),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              _DetailRow(
                icon: Icons.mail_outline_rounded,
                label: '邮箱',
                value: profile.email,
              ),
              _DetailRow(
                icon: Icons.phone_iphone_rounded,
                label: '手机号',
                value: profile.phone,
              ),
              _DetailRow(
                icon: Icons.wc_rounded,
                label: '性别',
                value: switch (profile.gender) {
                  1 => '男',
                  2 => '女',
                  _ => '未指定',
                },
              ),
              _DetailRow(
                icon: Icons.cake_outlined,
                label: '生日',
                value: profile.birthday,
              ),
              _DetailRow(
                icon: Icons.format_quote_rounded,
                label: '个性签名',
                value: profile.signature,
                isLast: true,
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        PremiumCard(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              _MenuTile(
                icon: Icons.palette_outlined,
                title: '主题与外观',
                subtitle:
                    '${themeStore.palette.name} · ${_themeModeName(themeStore.mode)}',
                onTap: onTheme,
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: Divider(),
              ),
              _MenuTile(
                icon: Icons.workspace_premium_outlined,
                title: '会员权益说明',
                subtitle: '查看免费版与会员版详细对照',
                onTap: onBenefits,
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        PremiumCard(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              _MenuTile(
                icon: Icons.description_outlined,
                title: '用户协议',
                subtitle: '版本 ${termsDocument.version}',
                onTap: onTerms,
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: Divider(),
              ),
              _MenuTile(
                icon: Icons.privacy_tip_outlined,
                title: '隐私政策',
                subtitle: '版本 ${privacyDocument.version}',
                onTap: onPrivacy,
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        PremiumCard(
          onTap: onLogout,
          padding: const EdgeInsets.all(15),
          backgroundColor: scheme.error.withValues(alpha: 0.07),
          borderColor: scheme.error.withValues(alpha: 0.22),
          child: Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: scheme.error.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  Icons.logout_rounded,
                  size: 19,
                  color: scheme.error,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '退出登录',
                      style: TextStyle(
                        color: scheme.error,
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '清除本机登录凭证并返回登录页面',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.chevron_right_rounded,
                color: scheme.error.withValues(alpha: 0.75),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text(
          '鱼梦工具 · iOS 客户端 1.0.0',
          textAlign: TextAlign.center,
          style: Theme.of(
            context,
          ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

class _MembershipTab extends StatelessWidget {
  const _MembershipTab({
    required this.membership,
    required this.loading,
    required this.onRefresh,
    required this.onOpenBenefits,
  });

  final MembershipStatus? membership;
  final bool loading;
  final Future<void> Function() onRefresh;
  final VoidCallback onOpenBenefits;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final status = membership;
    if (status == null) {
      return PremiumCard(
        child: loading
            ? const Column(
                children: [
                  ShimmerBox(height: 28, width: 150),
                  SizedBox(height: 14),
                  ShimmerBox(height: 16),
                  SizedBox(height: 10),
                  ShimmerBox(height: 90),
                ],
              )
            : Column(
                children: [
                  const Icon(Icons.cloud_off_rounded, size: 36),
                  const SizedBox(height: 10),
                  const Text('暂时无法加载会员状态'),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: onRefresh,
                    child: const Text('重新加载'),
                  ),
                ],
              ),
      );
    }
    final f = status.features;
    final quotaValue = status.monthlyQuota > 0
        ? (status.monthlyUsed / status.monthlyQuota).clamp(0, 1).toDouble()
        : 0.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: status.isMember
                  ? const [Color(0xFF1C2743), Color(0xFF3A568B)]
                  : [
                      scheme.primary.withValues(alpha: 0.9),
                      scheme.primary.withValues(alpha: 0.64),
                    ],
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.workspace_premium_rounded,
                    color: Color(0xFFFFD36E),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      status.isMember ? status.planName : '免费版',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      status.superadmin
                          ? '超级管理员'
                          : status.isMember
                          ? '已生效'
                          : '基础权益',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 13),
              Text(
                status.superadmin
                    ? '拥有全部功能与不限量权益'
                    : status.permanent
                    ? '永久有效'
                    : status.isMember && status.expiresAt.isNotEmpty
                    ? '有效期至 ${_formatDate(status.expiresAt)}'
                    : '本地模板不扣 AI 次数，升级会员解锁更高额度',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.82),
                  fontSize: 12.5,
                  height: 1.5,
                ),
              ),
              if (status.monthlyQuota > 0) ...[
                const SizedBox(height: 17),
                Row(
                  children: [
                    const Text(
                      '本月合同审计额度',
                      style: TextStyle(color: Colors.white70, fontSize: 11.5),
                    ),
                    const Spacer(),
                    Text(
                      '${status.monthlyUsed} / ${status.monthlyQuota}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 7),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(
                    value: quotaValue,
                    minHeight: 6,
                    color: const Color(0xFFFFD36E),
                    backgroundColor: Colors.white.withValues(alpha: 0.16),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: _EntitlementTile(
                icon: Icons.camera_alt_outlined,
                title: '拍照策划',
                value: _quotaText(
                  status.isMember
                      ? f.planMemberMonthlyAiQuota
                      : f.planFreeMonthlyAiQuota,
                ),
                note: 'AI 生成 / 月',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _EntitlementTile(
                icon: Icons.movie_creation_outlined,
                title: '视频策划',
                value: _quotaText(
                  status.isMember
                      ? f.videoPlanMemberMonthlyAiQuota
                      : f.videoPlanFreeMonthlyAiQuota,
                ),
                note: 'AI 生成 / 月',
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _EntitlementTile(
                icon: Icons.folder_copy_outlined,
                title: '可保存项目',
                value: _projectText(
                  status.isMember
                      ? f.planMemberProjectLimit
                      : f.planFreeProjectLimit,
                ),
                note: '拍照 / 视频策划',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _EntitlementTile(
                icon: Icons.image_outlined,
                title: '高清导出',
                value: _maxEdgeText(
                  status.isMember
                      ? f.gadgetMemberMaxLongEdge
                      : f.gadgetFreeMaxLongEdge,
                ),
                note: '小工具 / MD 转图',
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        PremiumCard(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              _BenefitLine(
                icon: Icons.description_outlined,
                label: '合同审计记录保留',
                value: _retentionText(status.historyRetentionDays),
              ),
              const SizedBox(height: 12),
              _BenefitLine(
                icon: Icons.auto_awesome_outlined,
                label: 'Markdown AI 辅助',
                value: (!status.isMember && f.markdownAiRequired)
                    ? '会员可用'
                    : '当前可用',
              ),
              const SizedBox(height: 12),
              _BenefitLine(
                icon: Icons.water_drop_outlined,
                label: '导出水印',
                value:
                    (status.isMember
                        ? f.gadgetMemberWatermarkEnabled
                        : f.gadgetFreeWatermarkEnabled)
                    ? '添加水印'
                    : '无水印',
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        FilledButton.icon(
          onPressed: onOpenBenefits,
          icon: const Icon(Icons.compare_arrows_rounded),
          label: const Text('查看完整权益对照'),
        ),
      ],
    );
  }
}

class _AccountTab extends StatelessWidget {
  const _AccountTab({
    required this.profile,
    required this.onChangePassword,
    required this.onBindQq,
    required this.onUnbindQq,
    required this.onRefreshQq,
    required this.onLogout,
  });

  final UserProfile profile;
  final VoidCallback onChangePassword;
  final VoidCallback onBindQq;
  final VoidCallback onUnbindQq;
  final VoidCallback onRefreshQq;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final qq = profile.qqBinding;
    final bound = qq?.bound == true;
    final scheme = Theme.of(context).colorScheme;
    const qqColor = Color(0xFF12B7F5);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(17),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: qqColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(13),
                    ),
                    child: const Icon(Icons.forum_rounded, color: qqColor),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'QQ 账号绑定',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          bound ? '已绑定，可使用 QQ 快捷登录' : '绑定后可使用 QQ 快捷登录当前账号',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  AppPill(
                    label: bound ? '已绑定' : '未绑定',
                    color: bound
                        ? const Color(0xFF19A974)
                        : scheme.onSurfaceVariant,
                  ),
                ],
              ),
              if (bound && qq != null) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainer.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: [
                      AppAvatar(
                        url: qq.avatarUrl,
                        label: qq.nickname.isEmpty ? 'Q' : qq.nickname,
                        size: 38,
                        backgroundColor: qqColor,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              qq.nickname.isEmpty ? 'QQ 用户' : qq.nickname,
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                                fontSize: 13.5,
                              ),
                            ),
                            if (qq.boundAt.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                '绑定于 ${_formatDate(qq.boundAt)}',
                                style: Theme.of(context).textTheme.bodySmall
                                    ?.copyWith(color: scheme.onSurfaceVariant),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 14),
              if (bound)
                Row(
                  children: [
                    if (qq?.canUnbind == true)
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: onUnbindQq,
                          icon: const Icon(Icons.link_off_rounded, size: 18),
                          label: const Text('解绑 QQ'),
                        ),
                      )
                    else
                      Expanded(
                        child: Text(
                          '该账号由 QQ 自动创建，为避免无法登录暂不支持解绑。',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                      ),
                    const SizedBox(width: 9),
                    IconButton.outlined(
                      tooltip: '刷新绑定状态',
                      onPressed: onRefreshQq,
                      icon: const Icon(Icons.refresh_rounded, size: 19),
                    ),
                  ],
                )
              else
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: onBindQq,
                        style: FilledButton.styleFrom(
                          backgroundColor: qqColor,
                          foregroundColor: Colors.white,
                        ),
                        icon: const Icon(Icons.link_rounded, size: 18),
                        label: const Text('绑定 QQ'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.outlined(
                      tooltip: '我已授权，刷新状态',
                      onPressed: onRefreshQq,
                      icon: const Icon(Icons.refresh_rounded, size: 19),
                    ),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        PremiumCard(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              _MenuTile(
                icon: Icons.lock_outline_rounded,
                title: '修改登录密码',
                subtitle: '验证原密码后设置新密码',
                onTap: onChangePassword,
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: Divider(),
              ),
              _MenuTile(
                icon: Icons.verified_user_outlined,
                title: '账号状态',
                subtitle: profile.accountEnabled ? '正常使用中' : '账号状态异常，请联系管理员',
                trailing: AppPill(
                  label: profile.accountEnabled ? '正常' : '受限',
                  color: profile.accountEnabled
                      ? const Color(0xFF19A974)
                      : scheme.error,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: onLogout,
          style: OutlinedButton.styleFrom(
            foregroundColor: scheme.error,
            side: BorderSide(color: scheme.error.withValues(alpha: 0.35)),
            minimumSize: const Size.fromHeight(52),
          ),
          icon: const Icon(Icons.logout_rounded, size: 19),
          label: const Text('退出登录'),
        ),
        const SizedBox(height: 12),
        Text(
          '退出后会清除当前设备保存的登录凭证',
          textAlign: TextAlign.center,
          style: Theme.of(
            context,
          ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.icon,
    required this.label,
    required this.value,
    this.isLast = false,
  });

  final IconData icon;
  final String label;
  final String value;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.only(bottom: isLast ? 0 : 1),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 11),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icon, size: 19, color: scheme.onSurfaceVariant),
                const SizedBox(width: 11),
                SizedBox(
                  width: 68,
                  child: Text(
                    label,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ),
                Expanded(
                  child: Text(
                    value.trim().isEmpty ? '未填写' : value,
                    textAlign: TextAlign.right,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.4,
                      fontWeight: FontWeight.w600,
                      color: value.trim().isEmpty
                          ? scheme.onSurfaceVariant
                          : scheme.onSurface,
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (!isLast) const Divider(),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.onTap,
    this.trailing,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: scheme.primary.withValues(alpha: 0.09),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 19, color: scheme.primary),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            if (trailing != null)
              trailing!
            else if (onTap != null)
              Icon(Icons.chevron_right_rounded, color: scheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class _EntitlementTile extends StatelessWidget {
  const _EntitlementTile({
    required this.icon,
    required this.title,
    required this.value,
    required this.note,
  });

  final IconData icon;
  final String title;
  final String value;
  final String note;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: scheme.primary, size: 21),
          const SizedBox(height: 11),
          Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
          ),
          const SizedBox(height: 3),
          Text(
            value,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 2),
          Text(
            note,
            style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

class _BenefitLine extends StatelessWidget {
  const _BenefitLine({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Icon(icon, size: 19, color: scheme.onSurfaceVariant),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
          ),
        ),
        Text(
          value,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w800,
            color: scheme.primary,
          ),
        ),
      ],
    );
  }
}

class _SheetAction extends StatelessWidget {
  const _SheetAction({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      onTap: onTap,
      padding: const EdgeInsets.all(15),
      child: Row(
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(13),
            ),
            child: Icon(icon, color: scheme.primary),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14.5,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          Icon(Icons.chevron_right_rounded, color: scheme.onSurfaceVariant),
        ],
      ),
    );
  }
}

String _themeModeName(ThemeMode mode) => switch (mode) {
  ThemeMode.system => '跟随系统',
  ThemeMode.light => '亮色',
  ThemeMode.dark => '暗色',
};

String _quotaText(int value) => value < 0 ? '不限' : '$value 次';

String _projectText(int value) {
  if (value < 0) return '不限';
  if (value == 0) return '不可保存';
  return '$value 个';
}

String _maxEdgeText(int value) => value <= 0 ? '原图画质' : '${value}px';

String _retentionText(int value) {
  if (value < 0) return '长期保留';
  if (value == 0) return '不保留';
  return '最近 $value 天';
}

int? _daysSince(String raw) {
  final normalized = raw.trim().replaceFirst(' ', 'T');
  final parsed = DateTime.tryParse(normalized);
  if (parsed == null) return null;
  final diff = DateTime.now().difference(parsed);
  return diff.isNegative ? 0 : diff.inDays;
}

String _formatDate(String raw) {
  final normalized = raw.trim().replaceFirst(' ', 'T');
  final parsed = DateTime.tryParse(normalized);
  if (parsed == null) {
    return raw.length >= 10 ? raw.substring(0, 10) : raw;
  }
  return '${parsed.year}年${parsed.month.toString().padLeft(2, '0')}月${parsed.day.toString().padLeft(2, '0')}日';
}
