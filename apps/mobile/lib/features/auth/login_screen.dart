import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/user_api.dart';
import '../../core/auth/auth_store.dart';
import '../../core/legal/agreement_store.dart';
import '../../core/legal/legal_content.dart';
import '../../core/models/auth_models.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../legal/legal_document_screen.dart';
import 'qq_login_sheet.dart';

enum _AuthMode { login, register, reset }

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _loginAccount = TextEditingController();
  final _loginPassword = TextEditingController();
  final _registerUsername = TextEditingController();
  final _registerEmail = TextEditingController();
  final _registerPhone = TextEditingController();
  final _registerCode = TextEditingController();
  final _registerPassword = TextEditingController();
  final _registerConfirm = TextEditingController();
  final _resetAccount = TextEditingController();
  final _resetCode = TextEditingController();
  final _resetPasswordInput = TextEditingController();
  final _resetConfirm = TextEditingController();

  _AuthMode _mode = _AuthMode.login;
  bool _busy = false;
  bool _agreed = false;
  bool _agreedInitialized = false;
  bool _obscureLogin = true;
  bool _obscureRegister = true;
  bool _obscureRegisterConfirm = true;
  bool _obscureReset = true;
  bool _obscureResetConfirm = true;
  String? _error;
  String? _notice;
  int _registerCooldown = 0;
  int _resetCooldown = 0;
  Timer? _countdownTimer;
  QqAvailability? _qqAvailability;
  bool _qqLoading = false;
  int _registerVipDays = 0;

  @override
  void initState() {
    super.initState();
    _loadPublicConfig();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_agreedInitialized) {
      _agreedInitialized = true;
      _agreed = context.read<AgreementStore>().accepted;
    }
  }

  Future<void> _loadPublicConfig() async {
    try {
      final results = await Future.wait<dynamic>([
        ApiClient.instance
            .qqAvailability()
            .then<dynamic>((value) => QqAvailability.fromJson(value))
            .catchError((Object _) => null),
        UserApi.instance
            .fetchMembershipPublicInfo()
            .then<dynamic>((value) => value.registerVipDays)
            .catchError((Object _) => 0),
      ]);
      if (!mounted) return;
      setState(() {
        _qqAvailability = results[0] as QqAvailability?;
        _registerVipDays = results[1] as int? ?? 0;
      });
    } catch (_) {
      // Optional entry points must never block username/password login.
    }
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    for (final controller in [
      _loginAccount,
      _loginPassword,
      _registerUsername,
      _registerEmail,
      _registerPhone,
      _registerCode,
      _registerPassword,
      _registerConfirm,
      _resetAccount,
      _resetCode,
      _resetPasswordInput,
      _resetConfirm,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  void _switchMode(_AuthMode mode) {
    if (_mode == mode || _busy) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _mode = mode;
      _error = null;
      _notice = null;
    });
  }

  Future<void> _ensureAgreementAccepted() async {
    if (!_agreed) {
      throw const ApiException('请先阅读并勾选同意《用户协议》和《隐私政策》');
    }
    final store = context.read<AgreementStore>();
    if (!store.accepted) {
      await store.acceptCurrentVersion();
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    if (_busy) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      await action();
    } catch (error) {
      if (mounted) {
        setState(() => _error = _messageFor(error));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _messageFor(Object error) {
    if (error is ApiException) return error.message;
    return error.toString().replaceFirst('Exception: ', '');
  }

  Future<void> _login() => _run(() async {
    final account = _loginAccount.text.trim();
    final password = _loginPassword.text;
    if (account.isEmpty || password.isEmpty) {
      throw const ApiException('请输入用户名/邮箱和密码');
    }
    final auth = context.read<AuthStore>();
    await _ensureAgreementAccepted();
    await auth.login(account, password);
  });

  Future<void> _register() => _run(() async {
    final username = _registerUsername.text.trim();
    final email = _registerEmail.text.trim();
    final code = _registerCode.text.trim();
    final password = _registerPassword.text;
    if (username.isEmpty || email.isEmpty || code.isEmpty) {
      throw const ApiException('请完整填写用户名、邮箱和验证码');
    }
    if (!_isEmail(email)) {
      throw const ApiException('请输入正确的邮箱地址');
    }
    if (password.length < 8) {
      throw const ApiException('密码至少需要 8 位');
    }
    if (password != _registerConfirm.text) {
      throw const ApiException('两次输入的密码不一致');
    }
    final auth = context.read<AuthStore>();
    await _ensureAgreementAccepted();
    await auth.register(
      username: username,
      password: password,
      email: email,
      emailCode: code,
      phone: _registerPhone.text.trim(),
    );
  });

  Future<void> _sendRegisterCode() => _run(() async {
    final email = _registerEmail.text.trim();
    if (!_isEmail(email)) {
      throw const ApiException('请先输入正确的邮箱地址');
    }
    await ApiClient.instance.sendRegisterCode(email);
    if (!mounted) return;
    _startCountdown(register: true);
    setState(() => _notice = '验证码已发送，请查收邮箱');
  });

  Future<void> _resetPassword() => _run(() async {
    final account = _resetAccount.text.trim();
    final code = _resetCode.text.trim();
    final password = _resetPasswordInput.text;
    if (account.isEmpty || code.isEmpty || password.isEmpty) {
      throw const ApiException('请完整填写账号、验证码和新密码');
    }
    if (password.length < 8) {
      throw const ApiException('新密码至少需要 8 位');
    }
    if (password != _resetConfirm.text) {
      throw const ApiException('两次输入的新密码不一致');
    }
    await ApiClient.instance.resetPassword(
      account: account,
      emailCode: code,
      newPassword: password,
    );
    if (!mounted) return;
    _loginAccount.text = account;
    setState(() {
      _mode = _AuthMode.login;
      _notice = '密码已重置，请使用新密码登录';
      _error = null;
    });
  });

  Future<void> _sendResetCode() => _run(() async {
    final account = _resetAccount.text.trim();
    if (account.isEmpty) {
      throw const ApiException('请先输入用户名或邮箱');
    }
    await ApiClient.instance.sendResetCode(account);
    if (!mounted) return;
    _startCountdown(register: false);
    setState(() => _notice = '重置验证码已发送，请查收绑定邮箱');
  });

  void _startCountdown({required bool register}) {
    if (register) {
      _registerCooldown = 60;
    } else {
      _resetCooldown = 60;
    }
    _countdownTimer?.cancel();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      setState(() {
        if (_registerCooldown > 0) _registerCooldown--;
        if (_resetCooldown > 0) _resetCooldown--;
        if (_registerCooldown == 0 && _resetCooldown == 0) timer.cancel();
      });
    });
  }

  Future<void> _startQqLogin() => _run(() async {
    final availability = _qqAvailability;
    if (availability == null || !availability.enabled) {
      throw const ApiException('QQ 登录暂未开启，请联系管理员完成服务端配置');
    }
    final auth = context.read<AuthStore>();
    await _ensureAgreementAccepted();
    setState(() => _qqLoading = true);
    try {
      final raw = await ApiClient.instance.createQqQrLogin(from: '/');
      final session = QqQrSession.fromJson(raw);
      if (session.authorizeUrl.isEmpty ||
          session.sessionId.isEmpty ||
          session.pollSecret.isEmpty) {
        throw const ApiException('后端返回的 QQ 授权信息不完整');
      }
      if (!mounted) return;
      await AppBottomSheet.show<void>(
        context: context,
        builder: (sheetContext) => QqLoginSheet(
          initialSession: session,
          onAuthenticated: (tokenData) => auth.completeQqLogin(tokenData),
        ),
      );
    } finally {
      if (mounted) setState(() => _qqLoading = false);
    }
  });

  void _openLegal(LegalDocType type) {
    pushPremium(context, LegalDocumentScreen(type: type));
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final themeStore = context.watch<ThemeStore>();
    final brightness = Theme.of(context).brightness;
    final busy = _busy || auth.loading;
    return Scaffold(
      body: PageBackdrop(
        safeArea: true,
        child: Center(
          child: SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Entrance(
                    child: _BrandHeader(
                      brightness: brightness,
                      onToggleTheme: () =>
                          themeStore.toggleForBrightness(brightness),
                    ),
                  ),
                  const SizedBox(height: 30),
                  Entrance(
                    delay: const Duration(milliseconds: 70),
                    child: FadeSlideSwitcher(
                      child: Column(
                        key: ValueKey(_mode),
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            switch (_mode) {
                              _AuthMode.login => '欢迎回来',
                              _AuthMode.register => '创建你的账号',
                              _AuthMode.reset => '找回登录密码',
                            },
                            style: Theme.of(context).textTheme.headlineMedium
                                ?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -0.8,
                                  height: 1.15,
                                ),
                          ),
                          const SizedBox(height: 7),
                          Text(
                            switch (_mode) {
                              _AuthMode.login => '登录后继续你的策划、创作与历史项目',
                              _AuthMode.register => '一个账号，连接鱼梦工具全部能力',
                              _AuthMode.reset => '通过绑定邮箱验证码安全重设密码',
                            },
                            style: Theme.of(context).textTheme.bodyMedium
                                ?.copyWith(
                                  color: Theme.of(
                                    context,
                                  ).colorScheme.onSurfaceVariant,
                                ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Entrance(
                    delay: const Duration(milliseconds: 120),
                    child: PremiumCard(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _AuthModeBar(mode: _mode, onChanged: _switchMode),
                          const SizedBox(height: 16),
                          AnimatedSize(
                            duration: const Duration(milliseconds: 320),
                            curve: Curves.easeOutCubic,
                            alignment: Alignment.topCenter,
                            child: FadeSlideSwitcher(
                              duration: const Duration(milliseconds: 240),
                              child: KeyedSubtree(
                                key: ValueKey(_mode),
                                child: switch (_mode) {
                                  _AuthMode.login => _buildLoginForm(busy),
                                  _AuthMode.register => _buildRegisterForm(
                                    busy,
                                  ),
                                  _AuthMode.reset => _buildResetForm(busy),
                                },
                              ),
                            ),
                          ),
                          if (_mode != _AuthMode.reset) ...[
                            const SizedBox(height: 15),
                            _AgreementRow(
                              checked: _agreed,
                              onChanged: (value) =>
                                  setState(() => _agreed = value),
                              onTerms: () => _openLegal(LegalDocType.terms),
                              onPrivacy: () => _openLegal(LegalDocType.privacy),
                            ),
                          ],
                          if (_error != null) ...[
                            const SizedBox(height: 14),
                            AppErrorBanner(message: _error!),
                          ],
                          if (_notice != null) ...[
                            const SizedBox(height: 14),
                            _NoticeBanner(message: _notice!),
                          ],
                        ],
                      ),
                    ),
                  ),
                  if (_mode != _AuthMode.reset) ...[
                    const SizedBox(height: 18),
                    Entrance(
                      delay: const Duration(milliseconds: 190),
                      child: Row(
                        children: [
                          const Expanded(child: Divider()),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text(
                              '其他登录方式',
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    color: Theme.of(
                                      context,
                                    ).colorScheme.onSurfaceVariant,
                                  ),
                            ),
                          ),
                          const Expanded(child: Divider()),
                        ],
                      ),
                    ),
                    const SizedBox(height: 13),
                    Entrance(
                      delay: const Duration(milliseconds: 230),
                      child: _QqLoginButton(
                        availability: _qqAvailability,
                        loading: _qqLoading,
                        onPressed: busy ? null : _startQqLogin,
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  Text(
                    '登录状态经系统安全存储保存 · Token 到期前自动续签',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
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

  Widget _buildLoginForm(bool busy) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          controller: _loginAccount,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.username, AutofillHints.email],
          decoration: const InputDecoration(
            labelText: '用户名或邮箱',
            hintText: '输入用户名或注册邮箱',
            prefixIcon: Icon(Icons.alternate_email_rounded),
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _loginPassword,
          obscureText: _obscureLogin,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.password],
          onSubmitted: (_) => _login(),
          decoration: InputDecoration(
            labelText: '密码',
            prefixIcon: const Icon(Icons.lock_outline_rounded),
            suffixIcon: IconButton(
              tooltip: _obscureLogin ? '显示密码' : '隐藏密码',
              onPressed: () => setState(() => _obscureLogin = !_obscureLogin),
              icon: Icon(
                _obscureLogin
                    ? Icons.visibility_outlined
                    : Icons.visibility_off_outlined,
              ),
            ),
          ),
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            onPressed: busy ? null : () => _switchMode(_AuthMode.reset),
            child: const Text('忘记密码？'),
          ),
        ),
        const SizedBox(height: 4),
        LoadingButton(
          label: '登录',
          icon: Icons.arrow_forward_rounded,
          loading: busy,
          onPressed: _login,
        ),
      ],
    );
  }

  Widget _buildRegisterForm(bool busy) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_registerVipDays > 0) ...[
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  Theme.of(context).colorScheme.primary.withValues(alpha: 0.14),
                  Theme.of(context).colorScheme.tertiary.withValues(alpha: 0.1),
                ],
              ),
              borderRadius: BorderRadius.circular(13),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.workspace_premium_rounded,
                  size: 18,
                  color: Theme.of(context).colorScheme.primary,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '新用户注册即送 $_registerVipDays 天 VIP 权益',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        TextField(
          controller: _registerUsername,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.newUsername],
          decoration: const InputDecoration(
            labelText: '用户名',
            prefixIcon: Icon(Icons.person_outline_rounded),
          ),
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _registerEmail,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.email],
          decoration: const InputDecoration(
            labelText: '邮箱',
            hintText: '用于接收验证码与找回密码',
            prefixIcon: Icon(Icons.mail_outline_rounded),
          ),
        ),
        const SizedBox(height: 11),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextField(
                controller: _registerCode,
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.oneTimeCode],
                decoration: const InputDecoration(
                  labelText: '邮箱验证码',
                  prefixIcon: Icon(Icons.verified_outlined),
                ),
              ),
            ),
            const SizedBox(width: 9),
            SizedBox(
              height: 56,
              child: OutlinedButton(
                onPressed: busy || _registerCooldown > 0
                    ? null
                    : _sendRegisterCode,
                child: Text(
                  _registerCooldown > 0 ? '${_registerCooldown}s' : '发送验证码',
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _registerPassword,
          obscureText: _obscureRegister,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.newPassword],
          decoration: InputDecoration(
            labelText: '密码（至少 8 位）',
            prefixIcon: const Icon(Icons.lock_outline_rounded),
            suffixIcon: IconButton(
              onPressed: () =>
                  setState(() => _obscureRegister = !_obscureRegister),
              icon: Icon(
                _obscureRegister
                    ? Icons.visibility_outlined
                    : Icons.visibility_off_outlined,
              ),
            ),
          ),
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _registerConfirm,
          obscureText: _obscureRegisterConfirm,
          textInputAction: TextInputAction.next,
          onSubmitted: (_) => _register(),
          decoration: InputDecoration(
            labelText: '确认密码',
            prefixIcon: const Icon(Icons.lock_reset_rounded),
            suffixIcon: IconButton(
              onPressed: () => setState(
                () => _obscureRegisterConfirm = !_obscureRegisterConfirm,
              ),
              icon: Icon(
                _obscureRegisterConfirm
                    ? Icons.visibility_outlined
                    : Icons.visibility_off_outlined,
              ),
            ),
          ),
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _registerPhone,
          keyboardType: TextInputType.phone,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.telephoneNumber],
          decoration: const InputDecoration(
            labelText: '手机号（选填）',
            prefixIcon: Icon(Icons.phone_iphone_rounded),
          ),
        ),
        const SizedBox(height: 18),
        LoadingButton(
          label: '注册并登录',
          icon: Icons.person_add_alt_1_rounded,
          loading: busy,
          onPressed: _register,
        ),
      ],
    );
  }

  Widget _buildResetForm(bool busy) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          controller: _resetAccount,
          textInputAction: TextInputAction.next,
          decoration: const InputDecoration(
            labelText: '用户名或邮箱',
            prefixIcon: Icon(Icons.account_circle_outlined),
          ),
        ),
        const SizedBox(height: 11),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextField(
                controller: _resetCode,
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: '邮箱验证码',
                  prefixIcon: Icon(Icons.verified_outlined),
                ),
              ),
            ),
            const SizedBox(width: 9),
            SizedBox(
              height: 56,
              child: OutlinedButton(
                onPressed: busy || _resetCooldown > 0 ? null : _sendResetCode,
                child: Text(
                  _resetCooldown > 0 ? '${_resetCooldown}s' : '发送验证码',
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _resetPasswordInput,
          obscureText: _obscureReset,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(
            labelText: '新密码（至少 8 位）',
            prefixIcon: const Icon(Icons.key_rounded),
            suffixIcon: IconButton(
              onPressed: () => setState(() => _obscureReset = !_obscureReset),
              icon: Icon(
                _obscureReset
                    ? Icons.visibility_outlined
                    : Icons.visibility_off_outlined,
              ),
            ),
          ),
        ),
        const SizedBox(height: 11),
        TextField(
          controller: _resetConfirm,
          obscureText: _obscureResetConfirm,
          textInputAction: TextInputAction.done,
          onSubmitted: (_) => _resetPassword(),
          decoration: InputDecoration(
            labelText: '确认新密码',
            prefixIcon: const Icon(Icons.lock_reset_rounded),
            suffixIcon: IconButton(
              onPressed: () =>
                  setState(() => _obscureResetConfirm = !_obscureResetConfirm),
              icon: Icon(
                _obscureResetConfirm
                    ? Icons.visibility_outlined
                    : Icons.visibility_off_outlined,
              ),
            ),
          ),
        ),
        const SizedBox(height: 18),
        LoadingButton(
          label: '确认重置密码',
          icon: Icons.check_rounded,
          loading: busy,
          onPressed: _resetPassword,
        ),
      ],
    );
  }
}

bool _isEmail(String value) =>
    RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value);

class _BrandHeader extends StatelessWidget {
  const _BrandHeader({required this.brightness, required this.onToggleTheme});

  final Brightness brightness;
  final VoidCallback onToggleTheme;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Container(
          width: 46,
          height: 46,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [scheme.primary, scheme.tertiary],
            ),
            borderRadius: BorderRadius.circular(15),
            boxShadow: [
              BoxShadow(
                color: scheme.primary.withValues(alpha: 0.26),
                blurRadius: 18,
                offset: const Offset(0, 7),
              ),
            ],
          ),
          child: const Icon(
            Icons.auto_awesome_rounded,
            color: Colors.white,
            size: 24,
          ),
        ),
        const SizedBox(width: 12),
        const Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '鱼梦工具',
                style: TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.3,
                ),
              ),
              Text(
                'FISH DREAM · AI CREATIVE SUITE',
                style: TextStyle(
                  fontSize: 9.5,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1.15,
                ),
              ),
            ],
          ),
        ),
        PressScale(
          onTap: onToggleTheme,
          child: Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: scheme.surface.withValues(alpha: 0.82),
              borderRadius: BorderRadius.circular(13),
              border: Border.all(color: scheme.outlineVariant),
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
      ],
    );
  }
}

class _AuthModeBar extends StatelessWidget {
  const _AuthModeBar({required this.mode, required this.onChanged});

  final _AuthMode mode;
  final ValueChanged<_AuthMode> onChanged;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    const labels = {
      _AuthMode.login: '登录',
      _AuthMode.register: '注册',
      _AuthMode.reset: '找回密码',
    };
    return Container(
      height: 46,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(14),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final itemWidth = (constraints.maxWidth - 8) / 3;
          return Stack(
            children: [
              AnimatedPositioned(
                duration: const Duration(milliseconds: 260),
                curve: Curves.easeOutCubic,
                left: mode.index * itemWidth,
                top: 0,
                bottom: 0,
                width: itemWidth,
                child: Container(
                  decoration: BoxDecoration(
                    color: scheme.surface,
                    borderRadius: BorderRadius.circular(11),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.06),
                        blurRadius: 10,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                ),
              ),
              Row(
                children: [
                  for (final item in _AuthMode.values)
                    Expanded(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => onChanged(item),
                        child: Center(
                          child: AnimatedDefaultTextStyle(
                            duration: const Duration(milliseconds: 180),
                            style: TextStyle(
                              color: mode == item
                                  ? scheme.primary
                                  : scheme.onSurfaceVariant,
                              fontSize: 13.5,
                              fontWeight: mode == item
                                  ? FontWeight.w800
                                  : FontWeight.w600,
                            ),
                            child: Text(labels[item]!),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          );
        },
      ),
    );
  }
}

class _AgreementRow extends StatelessWidget {
  const _AgreementRow({
    required this.checked,
    required this.onChanged,
    required this.onTerms,
    required this.onPrivacy,
  });

  final bool checked;
  final ValueChanged<bool> onChanged;
  final VoidCallback onTerms;
  final VoidCallback onPrivacy;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PressScale(
      scale: 0.99,
      onTap: () => onChanged(!checked),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              width: 21,
              height: 21,
              decoration: BoxDecoration(
                color: checked ? scheme.primary : Colors.transparent,
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: checked ? scheme.primary : scheme.outline,
                  width: 1.4,
                ),
              ),
              child: checked
                  ? const Icon(
                      Icons.check_rounded,
                      size: 15,
                      color: Colors.white,
                    )
                  : null,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text.rich(
              TextSpan(
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: scheme.onSurfaceVariant,
                  height: 1.55,
                ),
                children: [
                  const TextSpan(text: '我已阅读并同意'),
                  WidgetSpan(
                    alignment: PlaceholderAlignment.baseline,
                    baseline: TextBaseline.alphabetic,
                    child: GestureDetector(
                      onTap: onTerms,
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
                      onTap: onPrivacy,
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
    );
  }
}

class _NoticeBanner extends StatelessWidget {
  const _NoticeBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      decoration: BoxDecoration(
        color: scheme.primary.withValues(alpha: 0.09),
        borderRadius: BorderRadius.circular(13),
        border: Border.all(color: scheme.primary.withValues(alpha: 0.18)),
      ),
      child: Row(
        children: [
          Icon(
            Icons.check_circle_outline_rounded,
            size: 18,
            color: scheme.primary,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: scheme.onSurface,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _QqLoginButton extends StatelessWidget {
  const _QqLoginButton({
    required this.availability,
    required this.loading,
    required this.onPressed,
  });

  final QqAvailability? availability;
  final bool loading;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final enabled = availability?.enabled == true;
    final color = enabled ? const Color(0xFF12B7F5) : scheme.onSurfaceVariant;
    return SizedBox(
      width: double.infinity,
      child: OutlinedButton(
        onPressed: loading ? null : onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          foregroundColor: color,
          side: BorderSide(
            color: enabled
                ? color.withValues(alpha: 0.4)
                : scheme.outlineVariant,
          ),
          backgroundColor: enabled
              ? color.withValues(alpha: 0.06)
              : scheme.surface.withValues(alpha: 0.5),
        ),
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 180),
          child: loading
              ? SizedBox(
                  key: const ValueKey('loading'),
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: color,
                  ),
                )
              : Row(
                  key: ValueKey(enabled),
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.forum_rounded, size: 20, color: color),
                    const SizedBox(width: 9),
                    Text(
                      availability == null
                          ? '正在读取 QQ 登录配置…'
                          : enabled
                          ? 'QQ 登录'
                          : 'QQ 登录（暂未开启）',
                      style: TextStyle(
                        color: color,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
