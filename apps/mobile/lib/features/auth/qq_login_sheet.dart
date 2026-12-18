import 'dart:async';

import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/models/auth_models.dart';
import '../../core/widgets/motion.dart';

class QqLoginSheet extends StatefulWidget {
  const QqLoginSheet({
    super.key,
    required this.initialSession,
    required this.onAuthenticated,
  });

  final QqQrSession initialSession;
  final Future<void> Function(Map<String, dynamic> tokenData) onAuthenticated;

  @override
  State<QqLoginSheet> createState() => _QqLoginSheetState();
}

class _QqLoginSheetState extends State<QqLoginSheet> {
  late QqQrSession _session = widget.initialSession;
  Timer? _poller;
  bool _polling = false;
  bool _completed = false;
  bool _openingBrowser = false;
  bool _refreshing = false;
  String _status = 'pending';
  String? _message;

  @override
  void initState() {
    super.initState();
    _startPolling();
  }

  void _startPolling() {
    _poller?.cancel();
    _poller = Timer.periodic(const Duration(seconds: 2), (_) => _poll());
    Future<void>.delayed(const Duration(milliseconds: 900), _poll);
  }

  Future<void> _poll() async {
    if (_polling || _completed || !mounted) return;
    _polling = true;
    try {
      final raw = await ApiClient.instance.fetchQqQrStatus(
        sessionId: _session.sessionId,
        pollSecret: _session.pollSecret,
      );
      if (!mounted || _completed) return;
      final status = QqQrStatus.fromJson(raw);
      setState(() {
        _status = status.status;
        _message = status.message;
      });
      if (status.status == 'confirmed' && status.token != null) {
        _completed = true;
        _poller?.cancel();
        await widget.onAuthenticated(status.token!);
        if (mounted) Navigator.of(context).pop();
      } else if (status.status == 'expired' ||
          status.status == 'cancelled' ||
          status.status == 'failed' ||
          status.status == 'consumed') {
        _poller?.cancel();
      }
    } catch (error) {
      if (mounted && _message == null) {
        setState(() => _message = '状态查询暂时失败，正在自动重试');
      }
    } finally {
      _polling = false;
    }
  }

  Future<void> _openAuthorizePage() async {
    if (_openingBrowser) return;
    setState(() => _openingBrowser = true);
    try {
      final uri = Uri.tryParse(_session.authorizeUrl);
      final opened =
          uri != null &&
          await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened && mounted) {
        setState(() => _message = '无法打开浏览器，请点击刷新二维码后重试');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _message = '无法打开 QQ 授权页，请稍后重试');
      }
    } finally {
      if (mounted) setState(() => _openingBrowser = false);
    }
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() {
      _refreshing = true;
      _message = null;
    });
    try {
      final raw = await ApiClient.instance.createQqQrLogin(from: '/');
      if (!mounted) return;
      setState(() {
        _session = QqQrSession.fromJson(raw);
        _status = 'pending';
        _completed = false;
      });
      _startPolling();
    } catch (error) {
      if (mounted) setState(() => _message = error.toString());
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  @override
  void dispose() {
    _poller?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final inactive =
        _status == 'expired' ||
        _status == 'cancelled' ||
        _status == 'failed' ||
        _status == 'consumed';
    final hint = switch (_status) {
      'confirmed' => '授权成功，正在安全登录…',
      'expired' => '二维码已过期，请刷新后重试',
      'cancelled' => '已取消授权',
      'failed' => _message ?? 'QQ 授权失败，请稍后重试',
      'consumed' => '本次授权已完成',
      _ => _message ?? '请使用 QQ 扫码，或直接打开授权页面登录',
    };
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(22, 4, 22, 26),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: const Color(0xFF12B7F5).withValues(alpha: 0.13),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: const Icon(
                  Icons.forum_rounded,
                  color: Color(0xFF12B7F5),
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'QQ 安全登录',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text('授权配置与登录凭证由服务端安全管理', style: TextStyle(fontSize: 12)),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Entrance(
            child: AnimatedOpacity(
              duration: const Duration(milliseconds: 240),
              opacity: inactive ? 0.42 : 1,
              child: Container(
                width: 228,
                height: 228,
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(
                    color: scheme.outlineVariant.withValues(alpha: 0.7),
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.09),
                      blurRadius: 26,
                      offset: const Offset(0, 12),
                    ),
                  ],
                ),
                child: QrImageView(
                  data: _session.authorizeUrl,
                  version: QrVersions.auto,
                  backgroundColor: Colors.white,
                  eyeStyle: const QrEyeStyle(
                    eyeShape: QrEyeShape.square,
                    color: Color(0xFF151B28),
                  ),
                  dataModuleStyle: const QrDataModuleStyle(
                    dataModuleShape: QrDataModuleShape.square,
                    color: Color(0xFF151B28),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          AnimatedContainer(
            duration: const Duration(milliseconds: 260),
            padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
            decoration: BoxDecoration(
              color: inactive
                  ? scheme.errorContainer.withValues(alpha: 0.65)
                  : scheme.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(13),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (!inactive)
                  const Padding(
                    padding: EdgeInsets.only(right: 8),
                    child: SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  )
                else
                  Icon(Icons.refresh_rounded, size: 17, color: scheme.error),
                Flexible(
                  child: Text(
                    hint,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      height: 1.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _refreshing ? null : _refresh,
                  icon: _refreshing
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.refresh_rounded, size: 18),
                  label: const Text('刷新'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                flex: 2,
                child: FilledButton.icon(
                  onPressed: _openingBrowser || inactive
                      ? null
                      : _openAuthorizePage,
                  icon: _openingBrowser
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.open_in_browser_rounded, size: 18),
                  label: const Text('打开授权页面'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            '授权完成后会自动返回应用并继续登录，无需手动复制任何凭证。',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: scheme.onSurfaceVariant,
              height: 1.5,
            ),
          ),
        ],
      ),
    );
  }
}
