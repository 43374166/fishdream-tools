import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/motion.dart';
import 'scan_login_confirm_screen.dart';
import 'scanner_qr_utils.dart';

class ScanLoginScreen extends StatefulWidget {
  const ScanLoginScreen({super.key, this.accountName = '当前账号'});

  final String accountName;

  @override
  State<ScanLoginScreen> createState() => _ScanLoginScreenState();
}

class _ScanLoginScreenState extends State<ScanLoginScreen>
    with SingleTickerProviderStateMixin {
  final MobileScannerController _controller = MobileScannerController();
  late final AnimationController _scanLineController = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1900),
  )..repeat(reverse: true);
  bool _handling = false;
  bool _torchOn = false;
  String? _error;

  @override
  void dispose() {
    _scanLineController.dispose();
    _controller.dispose();
    super.dispose();
  }

  Future<void> _onDetect(BarcodeCapture capture) async {
    if (_handling) return;
    String? sessionId;
    for (final barcode in capture.barcodes) {
      final raw = barcode.rawValue;
      if (raw == null) continue;
      sessionId = extractQrSessionId(raw);
      if (sessionId != null) break;
    }
    if (sessionId == null) return;

    setState(() {
      _handling = true;
      _error = null;
    });
    try {
      await _controller.stop();
      await ApiClient.instance.scanQr(sessionId);
      if (!mounted) return;
      final confirmed = await pushPremium<bool>(
        context,
        ScanLoginConfirmScreen(
          sessionId: sessionId,
          accountName: widget.accountName,
        ),
      );
      if (!mounted) return;
      if (confirmed == true) {
        Navigator.of(context).pop(true);
        return;
      }
      await _resumeScanner();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _handling = false;
        _error = error.toString();
      });
    }
  }

  Future<void> _resumeScanner() async {
    try {
      await _controller.start();
      if (mounted) {
        setState(() {
          _handling = false;
          _error = null;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _handling = false;
          _error = error.toString();
        });
      }
    }
  }

  Future<void> _retry() async {
    setState(() {
      _error = null;
      _handling = false;
    });
    try {
      await _controller.start();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  Future<void> _toggleTorch() async {
    try {
      await _controller.toggleTorch();
      if (mounted) setState(() => _torchOn = !_torchOn);
    } catch (_) {
      _showMessage('当前设备无法切换手电筒');
    }
  }

  Future<void> _switchCamera() async {
    try {
      await _controller.switchCamera();
    } catch (_) {
      _showMessage('无法切换摄像头');
    }
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        titleTextStyle: const TextStyle(
          color: Colors.white,
          fontSize: 18,
          fontWeight: FontWeight.w800,
        ),
        title: const Text('扫码登录'),
        actions: [
          IconButton(
            tooltip: _torchOn ? '关闭手电筒' : '打开手电筒',
            onPressed: _handling ? null : _toggleTorch,
            icon: Icon(
              _torchOn
                  ? Icons.flashlight_on_rounded
                  : Icons.flashlight_off_rounded,
              color: Colors.white,
            ),
          ),
          IconButton(
            tooltip: '切换摄像头',
            onPressed: _handling ? null : _switchCamera,
            icon: const Icon(Icons.cameraswitch_rounded, color: Colors.white),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          MobileScanner(
            controller: _controller,
            onDetect: _onDetect,
            errorBuilder: (context, error) => _CameraError(
              message: _cameraErrorMessage(error),
              onRetry: _retry,
            ),
          ),
          IgnorePointer(
            child: CustomPaint(painter: const _ScannerMaskPainter()),
          ),
          IgnorePointer(
            child: LayoutBuilder(
              builder: (context, constraints) {
                final centerY = constraints.maxHeight * 0.46;
                final frameTop = centerY - 125;
                return AnimatedBuilder(
                  animation: _scanLineController,
                  builder: (context, _) => Positioned(
                    left: (constraints.maxWidth - 214) / 2,
                    top: frameTop + 18 + _scanLineController.value * 214,
                    child: Container(
                      width: 214,
                      height: 2,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [
                            Colors.transparent,
                            Color(0xFF6FA0FF),
                            Colors.transparent,
                          ],
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: const Color(
                              0xFF6FA0FF,
                            ).withValues(alpha: 0.7),
                            blurRadius: 10,
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(22, 66, 22, 0),
                child: Entrance(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 11,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.48),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.12),
                      ),
                    ),
                    child: const Column(
                      children: [
                        Text(
                          '扫描 Web 端登录二维码',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          '将电脑页面上的二维码完整放入取景框',
                          style: TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            left: 18,
            right: 18,
            bottom: 20,
            child: SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.all(15),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.62),
                  borderRadius: BorderRadius.circular(19),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.12),
                  ),
                ),
                child: const Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        _ScanStep(index: '1', label: '扫描二维码'),
                        Icon(
                          Icons.chevron_right_rounded,
                          color: Colors.white38,
                        ),
                        _ScanStep(index: '2', label: '新页面确认'),
                        Icon(
                          Icons.chevron_right_rounded,
                          color: Colors.white38,
                        ),
                        _ScanStep(index: '3', label: 'Web 自动登录'),
                      ],
                    ),
                    SizedBox(height: 11),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.shield_outlined,
                          size: 14,
                          color: Colors.white60,
                        ),
                        SizedBox(width: 5),
                        Flexible(
                          child: Text(
                            '扫码后不会直接登录，必须由你在新页面再次确认',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white70,
                              fontSize: 11.5,
                              height: 1.35,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (_handling)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.black.withValues(alpha: 0.42),
                child: Center(
                  child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 36),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 22,
                      vertical: 18,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF131A27).withValues(alpha: 0.96),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.12),
                      ),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.4,
                            color: Colors.white,
                          ),
                        ),
                        SizedBox(width: 13),
                        Flexible(
                          child: Text(
                            '正在校验二维码…',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            )
          else if (_error != null)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.black.withValues(alpha: 0.48),
                child: Center(
                  child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 26),
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: const Color(0xFF151C29),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: const Color(0xFFFF7A7A).withValues(alpha: 0.35),
                      ),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.error_outline_rounded,
                          color: Color(0xFFFF8A8A),
                          size: 38,
                        ),
                        const SizedBox(height: 10),
                        const Text(
                          '无法确认此二维码',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 7),
                        Text(
                          _error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Colors.white70,
                            fontSize: 12.5,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 15),
                        FilledButton.icon(
                          onPressed: _retry,
                          icon: const Icon(Icons.refresh_rounded, size: 18),
                          label: const Text('重新扫描'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ScanStep extends StatelessWidget {
  const _ScanStep({required this.index, required this.label});

  final String index;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 25,
          height: 25,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            color: Color(0xFF3370FF),
            shape: BoxShape.circle,
          ),
          child: Text(
            index,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          label,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _CameraError extends StatelessWidget {
  const _CameraError({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: const Color(0xFF080B11),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.no_photography_outlined,
                color: Colors.white60,
                size: 54,
              ),
              const SizedBox(height: 15),
              const Text(
                '无法使用相机',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white60,
                  fontSize: 12.5,
                  height: 1.55,
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: onRetry,
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.white,
                  side: const BorderSide(color: Colors.white30),
                ),
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('重新尝试'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ScannerMaskPainter extends CustomPainter {
  const _ScannerMaskPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final frame = Rect.fromCenter(
      center: Offset(size.width / 2, size.height * 0.46),
      width: 250,
      height: 250,
    );
    final rrect = RRect.fromRectAndRadius(frame, const Radius.circular(24));
    final full = Path()..addRect(Offset.zero & size);
    final cutout = Path()..addRRect(rrect);
    final mask = Path.combine(PathOperation.difference, full, cutout);
    canvas.drawPath(mask, Paint()..color = Colors.black.withValues(alpha: 0.5));

    final cornerPaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    const length = 28.0;
    final corners = [
      (frame.topLeft, 1.0, 1.0),
      (frame.topRight, -1.0, 1.0),
      (frame.bottomLeft, 1.0, -1.0),
      (frame.bottomRight, -1.0, -1.0),
    ];
    for (final corner in corners) {
      final point = corner.$1;
      final dx = corner.$2;
      final dy = corner.$3;
      final path = Path()
        ..moveTo(point.dx + dx * length, point.dy)
        ..lineTo(point.dx, point.dy)
        ..lineTo(point.dx, point.dy + dy * length);
      canvas.drawPath(path, cornerPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _ScannerMaskPainter oldDelegate) => false;
}

String _cameraErrorMessage(MobileScannerException error) {
  final code = error.errorCode;
  return switch (code) {
    MobileScannerErrorCode.permissionDenied => '请在系统设置中允许鱼梦工具访问相机，然后返回重试。',
    MobileScannerErrorCode.unsupported => '当前设备或模拟器不支持相机扫码，请在真机上使用。',
    _ => '相机启动失败，请检查权限或稍后重试。',
  };
}
