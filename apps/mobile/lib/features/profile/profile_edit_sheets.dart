import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/models/user_models.dart';
import '../../core/user/user_store.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';

class EditProfileSheet extends StatefulWidget {
  const EditProfileSheet({super.key, required this.profile});

  final UserProfile profile;

  @override
  State<EditProfileSheet> createState() => _EditProfileSheetState();
}

class _EditProfileSheetState extends State<EditProfileSheet> {
  late final TextEditingController _nickname = TextEditingController(
    text: widget.profile.userInfo?.nickname ?? '',
  );
  late final TextEditingController _email = TextEditingController(
    text: widget.profile.email,
  );
  late final TextEditingController _phone = TextEditingController(
    text: widget.profile.phone,
  );
  late final TextEditingController _signature = TextEditingController(
    text: widget.profile.signature,
  );
  late int _gender = widget.profile.gender.clamp(0, 2);
  late String _birthday = widget.profile.birthday;
  late final TextEditingController _birthdayController = TextEditingController(
    text: _birthday,
  );
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _nickname.dispose();
    _email.dispose();
    _phone.dispose();
    _signature.dispose();
    _birthdayController.dispose();
    super.dispose();
  }

  Future<void> _pickBirthday() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final parsed = DateTime.tryParse(_birthday);
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: parsed ?? DateTime(2000, 1, 1),
      firstDate: DateTime(1900),
      lastDate: DateTime(now.year, now.month, now.day),
      helpText: '选择生日',
      cancelText: '取消',
      confirmText: '确定',
    );
    if (picked != null && mounted) {
      setState(() {
        _birthday =
            '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
        _birthdayController.text = _birthday;
      });
    }
  }

  Future<void> _save() async {
    final nickname = _nickname.text.trim();
    final email = _email.text.trim();
    final phone = _phone.text.trim();
    final signature = _signature.text.trim();
    if (nickname.length > 50) {
      setState(() => _error = '昵称不能超过 50 个字符');
      return;
    }
    if (email.length > 100 ||
        (email.isNotEmpty &&
            !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email))) {
      setState(() => _error = '请输入正确的邮箱地址');
      return;
    }
    if (phone.length > 20) {
      setState(() => _error = '手机号不能超过 20 个字符');
      return;
    }
    if (signature.length > 255) {
      setState(() => _error = '个性签名不能超过 255 个字符');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<UserStore>().updateProfile(
        UpdateProfileRequest(
          email: email,
          phone: phone,
          nickname: nickname,
          gender: _gender,
          birthday: _birthday,
          signature: signature,
        ),
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    const genders = [(0, '未指定'), (1, '男'), (2, '女')];
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  '编辑个人资料',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                onPressed: _saving ? null : () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _nickname,
            textInputAction: TextInputAction.next,
            maxLength: 50,
            decoration: const InputDecoration(
              labelText: '昵称',
              prefixIcon: Icon(Icons.badge_outlined),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            '性别',
            style: Theme.of(
              context,
            ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 9),
          Row(
            children: [
              for (final item in genders)
                Expanded(
                  child: Padding(
                    padding: EdgeInsets.only(right: item.$1 == 2 ? 0 : 8),
                    child: PressScale(
                      onTap: () => setState(() => _gender = item.$1),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 190),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(
                          color: _gender == item.$1
                              ? scheme.primary.withValues(alpha: 0.12)
                              : scheme.surfaceContainer,
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(
                            color: _gender == item.$1
                                ? scheme.primary.withValues(alpha: 0.65)
                                : scheme.outlineVariant,
                          ),
                        ),
                        child: Text(
                          item.$2,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: _gender == item.$1
                                ? scheme.primary
                                : scheme.onSurface,
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _birthdayController,
            readOnly: true,
            onTap: _pickBirthday,
            decoration: InputDecoration(
              labelText: '生日',
              hintText: '选择你的生日',
              prefixIcon: const Icon(Icons.cake_outlined),
              suffixIcon: _birthday.isEmpty
                  ? const Icon(Icons.chevron_right_rounded)
                  : IconButton(
                      tooltip: '清除生日',
                      onPressed: () => setState(() {
                        _birthday = '';
                        _birthdayController.clear();
                      }),
                      icon: const Icon(Icons.close_rounded),
                    ),
            ),
          ),
          const SizedBox(height: 13),
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            maxLength: 100,
            decoration: const InputDecoration(
              labelText: '邮箱',
              prefixIcon: Icon(Icons.mail_outline_rounded),
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textInputAction: TextInputAction.next,
            maxLength: 20,
            decoration: const InputDecoration(
              labelText: '手机号',
              prefixIcon: Icon(Icons.phone_iphone_rounded),
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            controller: _signature,
            maxLines: 3,
            minLines: 2,
            maxLength: 255,
            decoration: const InputDecoration(
              labelText: '个性签名',
              alignLabelWithHint: true,
              hintText: '写下此刻想表达的一句话',
              prefixIcon: Icon(Icons.edit_note_rounded),
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 16),
          LoadingButton(
            label: '保存修改',
            icon: Icons.check_rounded,
            loading: _saving,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}

class ChangePasswordSheet extends StatefulWidget {
  const ChangePasswordSheet({super.key});

  @override
  State<ChangePasswordSheet> createState() => _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends State<ChangePasswordSheet> {
  final _oldPassword = TextEditingController();
  final _newPassword = TextEditingController();
  final _confirmPassword = TextEditingController();
  bool _obscure = true;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _oldPassword.dispose();
    _newPassword.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final oldPassword = _oldPassword.text;
    final newPassword = _newPassword.text;
    final confirm = _confirmPassword.text;
    if (oldPassword.trim().isEmpty) {
      setState(() => _error = '请输入原密码');
      return;
    }
    if (newPassword.length < 8) {
      setState(() => _error = '新密码至少需要 8 位');
      return;
    }
    if (utf8.encode(newPassword).length > 72) {
      setState(() => _error = '新密码过长，请控制在 72 个字节以内');
      return;
    }
    if (newPassword != confirm) {
      setState(() => _error = '两次输入的新密码不一致');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<UserStore>().changePassword(
        oldPassword: oldPassword,
        newPassword: newPassword,
        confirmPassword: confirm,
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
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
                      '修改登录密码',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '修改后请使用新密码登录',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: _saving ? null : () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _oldPassword,
            obscureText: _obscure,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(
              labelText: '原密码',
              prefixIcon: Icon(Icons.lock_outline_rounded),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _newPassword,
            obscureText: _obscure,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(
              labelText: '新密码（至少 8 位）',
              prefixIcon: Icon(Icons.key_rounded),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _confirmPassword,
            obscureText: _obscure,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              labelText: '确认新密码',
              prefixIcon: const Icon(Icons.lock_reset_rounded),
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
          if (_error != null) ...[
            const SizedBox(height: 14),
            AppErrorBanner(message: _error!),
          ],
          const SizedBox(height: 18),
          LoadingButton(
            label: '确认修改',
            icon: Icons.shield_outlined,
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
