import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';

class PlanShareLinks {
  const PlanShareLinks({
    required this.readUrl,
    required this.collabUrl,
    required this.readQrContent,
    required this.collabQrContent,
    required this.allowReadOriginal,
    this.expiresAt,
  });

  final String readUrl;
  final String collabUrl;
  final String readQrContent;
  final String collabQrContent;
  final bool allowReadOriginal;
  final int? expiresAt;
}

class PlanShareSheet extends StatefulWidget {
  const PlanShareSheet({
    super.key,
    required this.title,
    required this.onGenerate,
  });

  final String title;
  final Future<PlanShareLinks> Function(
    int expiresInSeconds,
    bool allowReadOriginal,
  )
  onGenerate;

  @override
  State<PlanShareSheet> createState() => _PlanShareSheetState();
}

class _PlanShareSheetState extends State<PlanShareSheet> {
  static const _expiryOptions = [
    (1 * 24 * 3600, '1 天'),
    (7 * 24 * 3600, '7 天'),
    (30 * 24 * 3600, '30 天'),
    (0, '长期有效'),
  ];

  int _expiresInSeconds = 7 * 24 * 3600;
  bool _allowReadOriginal = false;
  bool _generating = false;
  String? _error;
  PlanShareLinks? _result;
  bool _collabSelected = false;

  Future<void> _generate() async {
    setState(() {
      _generating = true;
      _error = null;
    });
    try {
      final result = await widget.onGenerate(
        _expiresInSeconds,
        _allowReadOriginal,
      );
      if (!mounted) return;
      setState(() {
        _result = result;
        _collabSelected = false;
      });
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _copy(String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('分享链接已复制')));
  }

  Future<void> _share(String value) async {
    final renderBox = context.findRenderObject();
    final origin = renderBox is RenderBox && renderBox.hasSize
        ? renderBox.localToGlobal(Offset.zero) & renderBox.size
        : null;
    await SharePlus.instance.share(
      ShareParams(
        text: '${widget.title}\n$value',
        subject: widget.title,
        sharePositionOrigin: origin,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final result = _result;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: FadeSlideSwitcher(
        child: result == null
            ? _buildConfig(context, scheme)
            : _buildResult(context, scheme, result),
      ),
    );
  }

  Widget _buildConfig(BuildContext context, ColorScheme scheme) {
    return Column(
      key: const ValueKey('share-config'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Header(
          title: '分享拍摄策划',
          subtitle: '生成二维码或链接，旧链接会在重新生成后失效',
          onClose: () => Navigator.of(context).pop(),
        ),
        const SizedBox(height: 18),
        PremiumCard(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                '链接有效期',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
              ),
              const SizedBox(height: 11),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final option in _expiryOptions)
                    ChoiceChip(
                      label: Text(option.$2),
                      selected: _expiresInSeconds == option.$1,
                      onSelected: _generating
                          ? null
                          : (_) => setState(() {
                              _expiresInSeconds = option.$1;
                            }),
                    ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        PremiumCard(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          child: SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _allowReadOriginal,
            onChanged: _generating
                ? null
                : (value) => setState(() => _allowReadOriginal = value),
            title: const Text(
              '只读链接可查看高清参考图',
              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
            ),
            subtitle: const Text('关闭时只读访客仅能查看缩略图'),
          ),
        ),
        const SizedBox(height: 12),
        PremiumCard(
          padding: const EdgeInsets.all(14),
          backgroundColor: scheme.primary.withValues(alpha: 0.07),
          borderColor: scheme.primary.withValues(alpha: 0.16),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.info_outline_rounded, size: 19, color: scheme.primary),
              const SizedBox(width: 9),
              const Expanded(
                child: Text(
                  '只读链接用于查看和现场执行；共创链接允许受邀者修改角色、场景与镜头。',
                  style: TextStyle(fontSize: 12.5, height: 1.55),
                ),
              ),
            ],
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          AppErrorBanner(message: _error!),
        ],
        const SizedBox(height: 18),
        LoadingButton(
          label: '生成分享二维码和链接',
          icon: Icons.qr_code_2_rounded,
          loading: _generating,
          onPressed: _generate,
        ),
      ],
    );
  }

  Widget _buildResult(
    BuildContext context,
    ColorScheme scheme,
    PlanShareLinks result,
  ) {
    final value = _collabSelected ? result.collabUrl : result.readUrl;
    final qrContent = _collabSelected
        ? result.collabQrContent
        : result.readQrContent;
    return Column(
      key: const ValueKey('share-result'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Header(
          title: '分享链接已生成',
          subtitle: result.expiresAt == null
              ? '长期有效'
              : '有效期至 ${_formatUnix(result.expiresAt!)}',
          onClose: () => Navigator.of(context).pop(),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: scheme.surfaceContainer,
            borderRadius: BorderRadius.circular(15),
          ),
          child: Row(
            children: [
              Expanded(
                child: _PermissionTab(
                  label: '只读查看',
                  icon: Icons.visibility_outlined,
                  selected: !_collabSelected,
                  onTap: () => setState(() => _collabSelected = false),
                ),
              ),
              Expanded(
                child: _PermissionTab(
                  label: '共创编辑',
                  icon: Icons.group_outlined,
                  selected: _collabSelected,
                  onTap: () => setState(() => _collabSelected = true),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Entrance(
          key: ValueKey(_collabSelected),
          child: Column(
            children: [
              Container(
                width: 218,
                height: 218,
                padding: const EdgeInsets.all(13),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.1),
                      blurRadius: 24,
                      offset: const Offset(0, 10),
                    ),
                  ],
                ),
                child: QrImageView(
                  data: qrContent.isEmpty ? value : qrContent,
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
              const SizedBox(height: 16),
              PremiumCard(
                padding: const EdgeInsets.all(14),
                child: SelectableText(
                  value,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    height: 1.45,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => _copy(value),
                icon: const Icon(Icons.copy_rounded, size: 18),
                label: const Text('复制链接'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: FilledButton.icon(
                onPressed: () => _share(value),
                icon: const Icon(Icons.ios_share_rounded, size: 18),
                label: const Text('系统分享'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextButton.icon(
          onPressed: () => setState(() {
            _result = null;
            _error = null;
          }),
          icon: const Icon(Icons.tune_rounded, size: 18),
          label: const Text('调整有效期或重新生成'),
        ),
      ],
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.title,
    required this.subtitle,
    required this.onClose,
  });

  final String title;
  final String subtitle;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 3),
              Text(
                subtitle,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
        IconButton(onPressed: onClose, icon: const Icon(Icons.close_rounded)),
      ],
    );
  }
}

class _PermissionTab extends StatelessWidget {
  const _PermissionTab({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 210),
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: selected ? scheme.surface : Colors.transparent,
          borderRadius: BorderRadius.circular(11),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.07),
                    blurRadius: 9,
                    offset: const Offset(0, 3),
                  ),
                ]
              : null,
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 17,
              color: selected ? scheme.primary : scheme.onSurfaceVariant,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                color: selected ? scheme.primary : scheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _formatUnix(int seconds) {
  final date = DateTime.fromMillisecondsSinceEpoch(seconds * 1000).toLocal();
  return '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')} ${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';
}
