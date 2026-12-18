import 'package:flutter/material.dart';

import '../../core/widgets/premium_widgets.dart';
import 'utils/jwt_utils.dart';
import 'widgets/tool_components.dart';

class JwtToolScreen extends StatefulWidget {
  const JwtToolScreen({super.key});

  @override
  State<JwtToolScreen> createState() => _JwtToolScreenState();
}

class _JwtToolScreenState extends State<JwtToolScreen> {
  final _token = TextEditingController();
  final _secret = TextEditingController();
  DecodedJwt? _decoded;
  bool? _verified;
  String? _error;
  bool _obscureSecret = true;

  @override
  void dispose() {
    _token.dispose();
    _secret.dispose();
    super.dispose();
  }

  void _decode() {
    try {
      final decoded = decodeJwt(_token.text);
      setState(() {
        _decoded = decoded;
        _verified = null;
        _error = null;
      });
    } catch (error) {
      setState(() {
        _decoded = null;
        _verified = null;
        _error = error.toString().replaceFirst('FormatException: ', '');
      });
    }
  }

  void _verify() {
    try {
      final decoded = decodeJwt(_token.text);
      final valid = verifyJwtHmac(_token.text, _secret.text);
      setState(() {
        _decoded = decoded;
        _verified = valid;
        _error = valid ? null : '签名校验失败：Token 或密钥不匹配';
      });
      if (valid) showToolMessage(context, 'JWT 签名验证通过');
    } catch (error) {
      setState(() {
        _verified = null;
        _error = error.toString().replaceFirst('FormatException: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final decoded = _decoded;
    return ToolPageScaffold(
      title: 'JWT 解析',
      subtitle: '离线解析 JWT Header 与 Payload，检查有效期，并支持 HS256/384/512 密钥验签。',
      icon: Icons.code_rounded,
      accent: const Color(0xFF0E9F8A),
      children: [
        ToolSectionCard(
          title: 'Token 与密钥',
          icon: Icons.key_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _token,
                minLines: 4,
                maxLines: 7,
                onChanged: (_) {
                  if (_decoded != null || _error != null) {
                    setState(() {
                      _decoded = null;
                      _verified = null;
                      _error = null;
                    });
                  }
                },
                decoration: const InputDecoration(
                  labelText: 'JWT Token',
                  hintText: '粘贴 JWT，可带 Bearer 前缀',
                  alignLabelWithHint: true,
                  prefixIcon: Padding(
                    padding: EdgeInsets.only(bottom: 62),
                    child: Icon(Icons.token_outlined),
                  ),
                ),
              ),
              const SizedBox(height: 11),
              TextField(
                controller: _secret,
                obscureText: _obscureSecret,
                decoration: InputDecoration(
                  labelText: 'HMAC 密钥（验证签名时必填）',
                  prefixIcon: const Icon(Icons.password_rounded),
                  suffixIcon: IconButton(
                    onPressed: () =>
                        setState(() => _obscureSecret = !_obscureSecret),
                    icon: Icon(
                      _obscureSecret
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _decode,
                      icon: const Icon(Icons.search_rounded, size: 18),
                      label: const Text('解析 JWT'),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _verify,
                      icon: const Icon(Icons.verified_user_outlined, size: 18),
                      label: const Text('验证签名'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (_error != null) AppErrorBanner(message: _error!),
        if (decoded != null) ...[
          if (_error != null) const SizedBox(height: 12),
          PremiumCard(
            padding: const EdgeInsets.all(14),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                AppPill(
                  label: decoded.algorithm.isEmpty ? '未知算法' : decoded.algorithm,
                  color: Theme.of(context).colorScheme.primary,
                  icon: Icons.lock_outline_rounded,
                ),
                AppPill(
                  label: _verified == true
                      ? '签名已验证'
                      : _verified == false
                      ? '签名不匹配'
                      : '未验证签名',
                  color: _verified == true
                      ? const Color(0xFF19A974)
                      : _verified == false
                      ? Theme.of(context).colorScheme.error
                      : Theme.of(context).colorScheme.onSurfaceVariant,
                  icon: _verified == true
                      ? Icons.verified_rounded
                      : Icons.help_outline_rounded,
                ),
                AppPill(
                  label: decoded.expiresAt == null
                      ? '未设置过期时间'
                      : decoded.isExpired
                      ? '已过期'
                      : '有效期内',
                  color: decoded.expiresAt == null
                      ? Theme.of(context).colorScheme.onSurfaceVariant
                      : decoded.isExpired
                      ? Theme.of(context).colorScheme.error
                      : const Color(0xFF19A974),
                  icon: decoded.isExpired
                      ? Icons.warning_amber_rounded
                      : Icons.schedule_rounded,
                ),
              ],
            ),
          ),
          ToolSectionCard(
            title: '标准时间字段',
            icon: Icons.schedule_rounded,
            child: Column(
              children: [
                _TimeRow(label: '签发时间 iat', date: decoded.issuedAt),
                _TimeRow(label: '生效时间 nbf', date: decoded.notBefore),
                _TimeRow(
                  label: '过期时间 exp',
                  date: decoded.expiresAt,
                  isLast: true,
                ),
              ],
            ),
          ),
          ToolSectionCard(
            title: 'Header',
            icon: Icons.segment_rounded,
            child: CopyableResultBox(
              text: prettyJson(decoded.header),
              label: '解码后的 Header',
              maxHeight: 210,
            ),
          ),
          ToolSectionCard(
            title: 'Payload',
            icon: Icons.data_object_rounded,
            child: CopyableResultBox(
              text: prettyJson(decoded.payload),
              label: '解码后的 Payload',
              maxHeight: 300,
            ),
          ),
          ToolSectionCard(
            title: '声明字段速览',
            icon: Icons.list_alt_rounded,
            child: Column(
              children: [
                for (final entry in _standardClaims(decoded.payload).entries)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 9),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 58,
                          child: Text(
                            entry.key,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 12,
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text(
                            entry.value,
                            style: TextStyle(
                              color: Theme.of(
                                context,
                              ).colorScheme.onSurfaceVariant,
                              fontSize: 12.5,
                              height: 1.45,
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
      ],
    );
  }

  Map<String, String> _standardClaims(Map<String, dynamic> payload) {
    const labels = {
      'iss': '签发者',
      'sub': '主题',
      'aud': '受众',
      'jti': '唯一标识',
      'name': '名称',
      'username': '用户名',
      'role': '角色',
    };
    return {
      for (final entry in labels.entries)
        if (payload[entry.key] != null)
          entry.key: '${payload[entry.key]} · ${entry.value}',
    };
  }
}

class _TimeRow extends StatelessWidget {
  const _TimeRow({
    required this.label,
    required this.date,
    this.isLast = false,
  });

  final String label;
  final DateTime? date;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.only(bottom: isLast ? 0 : 1),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 12.5,
                    ),
                  ),
                ),
                Text(
                  date == null ? '未设置' : _formatDateTime(date!.toLocal()),
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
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

String _formatDateTime(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${date.year}-${two(date.month)}-${two(date.day)} ${two(date.hour)}:${two(date.minute)}:${two(date.second)}';
}
