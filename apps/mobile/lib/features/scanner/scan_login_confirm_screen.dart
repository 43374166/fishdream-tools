import 'package:flutter/material.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'scanner_qr_utils.dart';

class ScanLoginConfirmScreen extends StatefulWidget {
  const ScanLoginConfirmScreen({
    super.key,
    required this.sessionId,
    required this.accountName,
  });

  final String sessionId;
  final String accountName;

  @override
  State<ScanLoginConfirmScreen> createState() => _ScanLoginConfirmScreenState();
}

class _ScanLoginConfirmScreenState extends State<ScanLoginConfirmScreen> {
  bool _submitting = false;
  bool _success = false;
  bool _allowPop = false;
  String? _error;
  bool? _submittingCancel;

  Future<void> _submit({required bool cancel}) async {
    if (_submitting || _success || _allowPop) return;
    setState(() {
      _submitting = true;
      _submittingCancel = cancel;
      _error = null;
    });
    try {
      await ApiClient.instance.confirmQr(widget.sessionId, cancel: cancel);
      if (!mounted) return;
      if (cancel) {
        setState(() => _allowPop = true);
        await WidgetsBinding.instance.endOfFrame;
        if (mounted) Navigator.of(context).pop(false);
        return;
      }
      setState(() => _success = true);
      await Future<void>.delayed(const Duration(milliseconds: 650));
      if (!mounted) return;
      setState(() => _allowPop = true);
      await WidgetsBinding.instance.endOfFrame;
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString();
          _submitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final account = widget.accountName.trim().isEmpty
        ? '当前账号'
        : widget.accountName.trim();
    return PopScope(
      canPop: _allowPop,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop || _submitting || _success) return;
        _submit(cancel: true);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('确认登录'),
          automaticallyImplyLeading: !_submitting && !_success,
        ),
        body: PageBackdrop(
          child: SafeArea(
            top: false,
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 30),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 480),
                  child: Entrance(
                    child: PremiumCard(
                      padding: const EdgeInsets.fromLTRB(22, 26, 22, 22),
                      child: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 320),
                        child: _success
                            ? _SuccessContent(
                                key: const ValueKey('success'),
                                account: account,
                              )
                            : _DecisionContent(
                                key: const ValueKey('decision'),
                                account: account,
                                sessionId: widget.sessionId,
                                submitting: _submitting,
                                cancelAction: _submittingCancel == true,
                                error: _error,
                                onConfirm: () => _submit(cancel: false),
                                onCancel: () => _submit(cancel: true),
                              ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DecisionContent extends StatelessWidget {
  const _DecisionContent({
    super.key,
    required this.account,
    required this.sessionId,
    required this.submitting,
    required this.cancelAction,
    required this.error,
    required this.onConfirm,
    required this.onCancel,
  });

  final String account;
  final String sessionId;
  final bool submitting;
  final bool cancelAction;
  final String? error;
  final VoidCallback onConfirm;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Center(
          child: Container(
            width: 82,
            height: 82,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.11),
              shape: BoxShape.circle,
              border: Border.all(
                color: scheme.primary.withValues(alpha: 0.18),
                width: 2,
              ),
            ),
            child: Icon(
              Icons.phonelink_lock_rounded,
              size: 38,
              color: scheme.primary,
            ),
          ),
        ),
        const SizedBox(height: 20),
        Text(
          '确认登录 Web 端？',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w800,
            letterSpacing: -0.4,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          '确认后，电脑端会立即登录当前鱼梦工具账号，二维码随即失效且不能重复使用。',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: scheme.onSurfaceVariant,
            height: 1.6,
          ),
        ),
        const SizedBox(height: 18),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: scheme.surfaceContainer.withValues(alpha: 0.72),
            borderRadius: BorderRadius.circular(15),
            border: Border.all(color: scheme.outlineVariant),
          ),
          child: Row(
            children: [
              AppAvatar(url: '', label: account, size: 44),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      account,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14.5,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '当前移动端登录账号',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              AppPill(
                label: '会话 ${maskQrSessionId(sessionId)}',
                color: scheme.primary,
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            color: const Color(0xFFF08C00).withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: const Color(0xFFF08C00).withValues(alpha: 0.2),
            ),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _SafetyLine(text: '请确认电脑页面确实是你本人正在操作'),
              SizedBox(height: 7),
              _SafetyLine(text: '如果不是你本人操作，请立即点击“取消本次登录”'),
              SizedBox(height: 7),
              _SafetyLine(text: '确认或取消后，本次扫码会话都会立即结束'),
            ],
          ),
        ),
        if (error != null) ...[
          const SizedBox(height: 12),
          AppErrorBanner(message: error!),
        ],
        const SizedBox(height: 20),
        LoadingButton(
          label: '确认登录',
          icon: Icons.verified_rounded,
          loading: submitting && !cancelAction,
          onPressed: submitting ? null : onConfirm,
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: submitting ? null : onCancel,
          style: OutlinedButton.styleFrom(
            minimumSize: const Size.fromHeight(50),
            foregroundColor: scheme.error,
            side: BorderSide(color: scheme.error.withValues(alpha: 0.35)),
          ),
          icon: submitting && cancelAction
              ? SizedBox(
                  width: 17,
                  height: 17,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: scheme.error,
                  ),
                )
              : const Icon(Icons.close_rounded, size: 19),
          label: const Text('取消本次登录'),
        ),
        const SizedBox(height: 12),
        Text(
          '请勿向他人发送登录二维码或代为确认登录',
          textAlign: TextAlign.center,
          style: Theme.of(
            context,
          ).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

class _SafetyLine extends StatelessWidget {
  const _SafetyLine({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 2),
          child: Icon(
            Icons.shield_outlined,
            size: 16,
            color: Color(0xFFF08C00),
          ),
        ),
        const SizedBox(width: 7),
        Expanded(
          child: Text(text, style: const TextStyle(fontSize: 12, height: 1.45)),
        ),
      ],
    );
  }
}

class _SuccessContent extends StatelessWidget {
  const _SuccessContent({super.key, required this.account});

  final String account;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 20),
      child: Column(
        children: [
          TweenAnimationBuilder<double>(
            tween: Tween(begin: 0.7, end: 1),
            duration: const Duration(milliseconds: 360),
            curve: Curves.easeOutBack,
            builder: (context, value, child) =>
                Transform.scale(scale: value, child: child),
            child: Container(
              width: 88,
              height: 88,
              decoration: BoxDecoration(
                color: const Color(0xFF19A974).withValues(alpha: 0.14),
                shape: BoxShape.circle,
                border: Border.all(
                  color: const Color(0xFF19A974).withValues(alpha: 0.28),
                  width: 2,
                ),
              ),
              child: const Icon(
                Icons.check_circle_rounded,
                size: 48,
                color: Color(0xFF19A974),
              ),
            ),
          ),
          const SizedBox(height: 20),
          const Text(
            '登录已确认',
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Text(
            '$account 已成功登录 Web 端，正在返回…',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 13.5,
              height: 1.55,
            ),
          ),
        ],
      ),
    );
  }
}
