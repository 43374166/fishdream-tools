import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';

import '../../core/widgets/premium_widgets.dart';
import 'utils/crypto_tool_utils.dart';
import 'widgets/tool_components.dart';

enum _CryptoTab { aes, base64, url, hash }

class CryptoToolScreen extends StatefulWidget {
  const CryptoToolScreen({super.key});

  @override
  State<CryptoToolScreen> createState() => _CryptoToolScreenState();
}

class _CryptoToolScreenState extends State<CryptoToolScreen> {
  final _input = TextEditingController();
  final _secret = TextEditingController();
  _CryptoTab _tab = _CryptoTab.aes;
  String _output = '';
  String? _error;

  @override
  void dispose() {
    _input.dispose();
    _secret.dispose();
    super.dispose();
  }

  void _run(String Function() action) {
    try {
      final result = action();
      setState(() {
        _output = result;
        _error = null;
      });
    } catch (error) {
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
        _output = '';
      });
    }
  }

  void _aesEncrypt() {
    _run(() {
      final plain = _input.text;
      return encryptAesText(plain, _secret.text);
    });
  }

  void _aesDecrypt() {
    _run(() {
      return decryptAesText(_input.text, _secret.text);
    });
  }

  void _generateKey() {
    _secret.text = generateAesKey();
    showToolMessage(context, '已生成新的 256 位随机密钥');
  }

  void _base64Encode() {
    _run(() {
      if (_input.text.isEmpty) throw Exception('请输入要编码的文本');
      return base64Encode(utf8.encode(_input.text));
    });
  }

  void _base64Decode() {
    _run(() {
      final value = _input.text.trim();
      if (value.isEmpty) throw Exception('请输入要解码的 Base64 文本');
      return utf8.decode(base64Decode(base64.normalize(value)));
    });
  }

  void _urlEncode() {
    _run(() {
      if (_input.text.isEmpty) throw Exception('请输入要编码的文本');
      return Uri.encodeComponent(_input.text);
    });
  }

  void _urlDecode() {
    _run(() {
      final value = _input.text.trim();
      if (value.isEmpty) throw Exception('请输入要解码的 URL 编码文本');
      return Uri.decodeComponent(value);
    });
  }

  void _hash() {
    _run(() {
      if (_input.text.isEmpty) throw Exception('请输入要计算哈希的文本');
      final bytes = utf8.encode(_input.text);
      return [
        'MD5    ${md5.convert(bytes)}',
        'SHA-1  ${sha1.convert(bytes)}',
        'SHA-256 ${sha256.convert(bytes)}',
        'SHA-512 ${sha512.convert(bytes)}',
      ].join('\n\n');
    });
  }

  @override
  Widget build(BuildContext context) {
    return ToolPageScaffold(
      title: '加密与编码',
      subtitle: 'AES 加解密、Base64、URL 编解码与常用哈希计算，全程在当前设备本地处理。',
      icon: Icons.enhanced_encryption_rounded,
      accent: const Color(0xFF7658F6),
      children: [
        ToolSegment<_CryptoTab>(
          value: _tab,
          options: const [
            (_CryptoTab.aes, 'AES'),
            (_CryptoTab.base64, 'Base64'),
            (_CryptoTab.url, 'URL'),
            (_CryptoTab.hash, '哈希'),
          ],
          onChanged: (value) => setState(() {
            _tab = value;
            _output = '';
            _error = null;
          }),
        ),
        ToolSectionCard(
          title: '输入内容',
          icon: Icons.edit_note_rounded,
          trailing: TextButton(
            onPressed: _output.isEmpty
                ? null
                : () => setState(() {
                    _input.text = _output;
                    _output = '';
                    _error = null;
                  }),
            child: const Text('结果作输入'),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_tab == _CryptoTab.aes) ...[
                TextField(
                  controller: _secret,
                  obscureText: false,
                  decoration: InputDecoration(
                    labelText: 'AES 密钥',
                    hintText: '输入任意口令，将派生出 256 位密钥',
                    prefixIcon: const Icon(Icons.key_rounded),
                    suffixIcon: IconButton(
                      tooltip: '生成随机密钥',
                      onPressed: _generateKey,
                      icon: const Icon(Icons.casino_outlined),
                    ),
                  ),
                ),
                const SizedBox(height: 11),
              ],
              TextField(
                controller: _input,
                minLines: 4,
                maxLines: 8,
                decoration: InputDecoration(
                  labelText: switch (_tab) {
                    _CryptoTab.aes => '明文或 FD-AES1 密文',
                    _CryptoTab.base64 => '文本或 Base64',
                    _CryptoTab.url => '文本或 URL 编码',
                    _CryptoTab.hash => '要计算哈希的文本',
                  },
                  alignLabelWithHint: true,
                  prefixIcon: const Padding(
                    padding: EdgeInsets.only(bottom: 62),
                    child: Icon(Icons.text_fields_rounded),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: switch (_tab) {
                        _CryptoTab.aes => _aesEncrypt,
                        _CryptoTab.base64 => _base64Encode,
                        _CryptoTab.url => _urlEncode,
                        _CryptoTab.hash => _hash,
                      },
                      icon: Icon(switch (_tab) {
                        _CryptoTab.aes => Icons.lock_rounded,
                        _CryptoTab.base64 => Icons.code_rounded,
                        _CryptoTab.url => Icons.link_rounded,
                        _CryptoTab.hash => Icons.tag_rounded,
                      }, size: 18),
                      label: Text(switch (_tab) {
                        _CryptoTab.aes => '加密',
                        _CryptoTab.base64 => 'Base64 编码',
                        _CryptoTab.url => 'URL 编码',
                        _CryptoTab.hash => '计算哈希',
                      }),
                    ),
                  ),
                  if (_tab != _CryptoTab.hash) ...[
                    const SizedBox(width: 9),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: switch (_tab) {
                          _CryptoTab.aes => _aesDecrypt,
                          _CryptoTab.base64 => _base64Decode,
                          _CryptoTab.url => _urlDecode,
                          _CryptoTab.hash => null,
                        },
                        icon: const Icon(Icons.lock_open_rounded, size: 18),
                        label: Text(switch (_tab) {
                          _CryptoTab.aes => '解密',
                          _CryptoTab.base64 => 'Base64 解码',
                          _CryptoTab.url => 'URL 解码',
                          _CryptoTab.hash => '解码',
                        }),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
        if (_error != null) AppErrorBanner(message: _error!),
        if (_error != null) const SizedBox(height: 12),
        ToolSectionCard(
          title: '输出结果',
          icon: Icons.output_rounded,
          child: CopyableResultBox(
            text: _output,
            label: switch (_tab) {
              _CryptoTab.aes => 'AES 加解密结果',
              _CryptoTab.base64 => 'Base64 结果',
              _CryptoTab.url => 'URL 编解码结果',
              _CryptoTab.hash => '哈希摘要',
            },
            maxHeight: 300,
          ),
        ),
        if (_tab == _CryptoTab.aes)
          PremiumCard(
            padding: const EdgeInsets.all(14),
            backgroundColor: Theme.of(
              context,
            ).colorScheme.primary.withValues(alpha: 0.07),
            borderColor: Theme.of(
              context,
            ).colorScheme.primary.withValues(alpha: 0.16),
            child: const Text(
              'AES 使用口令经 SHA-256 派生的密钥与随机 IV（AES-256-CBC / PKCS7）。加解密双方必须使用相同口令，请通过安全渠道保存密钥。',
              style: TextStyle(fontSize: 12, height: 1.55),
            ),
          ),
      ],
    );
  }
}
