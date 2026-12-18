import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_store.dart';
import '../../core/theme/theme_store.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 3, vsync: this);
  final _username = TextEditingController();
  final _password = TextEditingController();
  final _email = TextEditingController();
  final _code = TextEditingController();
  final _account = TextEditingController();
  final _newPassword = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _tabs.dispose();
    _username.dispose();
    _password.dispose();
    _email.dispose();
    _code.dispose();
    _account.dispose();
    _newPassword.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final brightness = Theme.of(context).brightness;
    final auth = context.watch<AuthStore>();
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(22),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(
                          color: colorScheme.primary,
                          borderRadius: BorderRadius.circular(15),
                        ),
                        child: const Icon(Icons.auto_awesome, color: Colors.white),
                      ),
                      const SizedBox(width: 13),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '鱼梦工具',
                              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
                            ),
              Text('AI 合同审计 · 风险报告', style: TextStyle(fontSize: 12)),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: '切换主题',
                        onPressed: () => context.read<ThemeStore>().toggle(brightness),
                        icon: Icon(brightness == Brightness.dark ? Icons.light_mode : Icons.dark_mode),
                      ),
                    ],
                  ),
                  const SizedBox(height: 36),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(22),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Text(
                            '欢迎回来',
                            style: TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 6),
              const Text('登录鱼梦工具'),
                          const SizedBox(height: 20),
                          TabBar(
                            controller: _tabs,
                            tabs: const [
                              Tab(text: '登录'),
                              Tab(text: '注册'),
                              Tab(text: '找回密码'),
                            ],
                          ),
                          const SizedBox(height: 18),
                          SizedBox(
                            height: 375,
                            child: TabBarView(
                              controller: _tabs,
                              children: [
                                _loginForm(auth.loading || _busy),
                                _registerForm(),
                                _resetForm(),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'AI 结果仅用于辅助审阅，不构成正式法律意见。',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _loginForm(bool loading) {
    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _username,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(
              labelText: '账号',
              prefixIcon: Icon(Icons.person_outline),
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _password,
            obscureText: true,
            onSubmitted: (_) => _login(),
            decoration: const InputDecoration(
              labelText: '密码',
              prefixIcon: Icon(Icons.lock_outline),
            ),
          ),
          const SizedBox(height: 22),
          FilledButton(
            onPressed: loading ? null : _login,
            child: loading
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('登录'),
          ),
          const SizedBox(height: 12),
          const Text(
            '登录状态会安全保存在设备中，Access Token 过期后自动续签。',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _registerForm() {
    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _username,
            decoration: const InputDecoration(
              labelText: '用户名',
              prefixIcon: Icon(Icons.person_outline),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: '邮箱',
              prefixIcon: Icon(Icons.email_outlined),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _code,
                  decoration: const InputDecoration(labelText: '邮箱验证码'),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton(
                onPressed: _busy ? null : _sendRegisterCode,
                child: const Text('发送'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: '密码（至少 8 位）',
              prefixIcon: Icon(Icons.lock_outline),
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: _busy ? null : _register,
            child: const Text('注册并登录'),
          ),
        ],
      ),
    );
  }

  Widget _resetForm() {
    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _account,
            decoration: const InputDecoration(
              labelText: '用户名或邮箱',
              prefixIcon: Icon(Icons.account_circle_outlined),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _code,
                  decoration: const InputDecoration(labelText: '邮箱验证码'),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton(
                onPressed: _busy ? null : _sendResetCode,
                child: const Text('发送'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _newPassword,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: '新密码',
              prefixIcon: Icon(Icons.key_outlined),
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: _busy ? null : _resetPassword,
            child: const Text('重置密码'),
          ),
        ],
      ),
    );
  }

  Future<void> _login() => _run(() async {
        if (_username.text.trim().isEmpty || _password.text.isEmpty) {
          throw const ApiException('请输入账号和密码');
        }
        await context.read<AuthStore>().login(_username.text, _password.text);
      });

  Future<void> _sendRegisterCode() => _run(() async {
        if (_email.text.trim().isEmpty) throw const ApiException('请输入邮箱');
        await ApiClient.instance.sendRegisterCode(_email.text.trim());
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('验证码已发送')),
          );
        }
      });

  Future<void> _register() => _run(() async {
        if (_username.text.trim().isEmpty ||
            _email.text.trim().isEmpty ||
            _code.text.trim().isEmpty ||
            _password.text.length < 8) {
          throw const ApiException('请完整填写注册信息，密码至少 8 位');
        }
        await context.read<AuthStore>().register(
              username: _username.text,
              password: _password.text,
              email: _email.text,
              emailCode: _code.text,
            );
      });

  Future<void> _sendResetCode() => _run(() async {
        if (_account.text.trim().isEmpty) throw const ApiException('请输入用户名或邮箱');
        await ApiClient.instance.sendResetCode(_account.text.trim());
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('重置验证码已发送')),
          );
        }
      });

  Future<void> _resetPassword() => _run(() async {
        if (_account.text.trim().isEmpty ||
            _code.text.trim().isEmpty ||
            _newPassword.text.length < 8) {
          throw const ApiException('请完整填写重置信息');
        }
        await ApiClient.instance.resetPassword(
          account: _account.text.trim(),
          emailCode: _code.text.trim(),
          newPassword: _newPassword.text,
        );
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('密码已重置，请登录')),
          );
          _tabs.animateTo(0);
          _username.text = _account.text;
        }
      });
}
