import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:gal/gal.dart';
import 'package:path_provider/path_provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/widgets/motion.dart';
import 'widgets/tool_components.dart';

enum _QrContentType { text, url, wifi }

class _QrColorScheme {
  const _QrColorScheme({
    required this.name,
    required this.dark,
    required this.light,
  });

  final String name;
  final Color dark;
  final Color light;
}

const _qrSchemes = [
  _QrColorScheme(name: '经典', dark: Color(0xFF111827), light: Color(0xFFFFFFFF)),
  _QrColorScheme(name: '海蓝', dark: Color(0xFF155EEF), light: Color(0xFFF5F9FF)),
  _QrColorScheme(name: '森绿', dark: Color(0xFF166534), light: Color(0xFFF2FBF5)),
  _QrColorScheme(
    name: '紫罗兰',
    dark: Color(0xFF5B21B6),
    light: Color(0xFFF8F5FF),
  ),
  _QrColorScheme(name: '暖橙', dark: Color(0xFF9A3412), light: Color(0xFFFFF8F0)),
  _QrColorScheme(name: '玫红', dark: Color(0xFF9D174D), light: Color(0xFFFFF5F8)),
  _QrColorScheme(name: '金色', dark: Color(0xFF854D0E), light: Color(0xFFFFFBEB)),
  _QrColorScheme(name: '暗夜', dark: Color(0xFFF8FAFC), light: Color(0xFF0F172A)),
];

class QrCodeToolScreen extends StatefulWidget {
  const QrCodeToolScreen({super.key});

  @override
  State<QrCodeToolScreen> createState() => _QrCodeToolScreenState();
}

class _QrCodeToolScreenState extends State<QrCodeToolScreen> {
  static const double _previewSize = 286;

  final _text = TextEditingController(text: '鱼梦工具 · 让创意与效率自然发生');
  final _url = TextEditingController(
    text: 'https://tools.fishdream.xyz:10443/',
  );
  final _wifiSsid = TextEditingController();
  final _wifiPassword = TextEditingController();
  final GlobalKey _qrKey = GlobalKey();

  _QrContentType _type = _QrContentType.url;
  String _wifiSecurity = 'WPA';
  bool _obscureWifiPassword = true;
  int _schemeIndex = 0;
  bool _circleStyle = false;
  int _errorCorrection = QrErrorCorrectLevel.M;
  int _exportSize = 1024;
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    _url.dispose();
    _wifiSsid.dispose();
    _wifiPassword.dispose();
    super.dispose();
  }

  String get _qrData {
    switch (_type) {
      case _QrContentType.text:
        return _text.text.trim();
      case _QrContentType.url:
        final raw = _url.text.trim();
        if (raw.isEmpty) return '';
        if (RegExp(r'^[a-zA-Z][a-zA-Z0-9+.-]*:').hasMatch(raw)) return raw;
        return 'https://$raw';
      case _QrContentType.wifi:
        final ssid = _wifiSsid.text.trim();
        if (ssid.isEmpty) return '';
        final security = _wifiSecurity;
        final password = security == '无密码' ? '' : _wifiPassword.text;
        final type = security == '无密码' ? 'nopass' : security;
        return 'WIFI:T:$type;S:${_escapeWifi(ssid)};P:${_escapeWifi(password)};H:false;;';
    }
  }

  String _escapeWifi(String value) {
    return value
        .replaceAll(r'\', r'\\')
        .replaceAll(';', r'\;')
        .replaceAll(',', r'\,')
        .replaceAll(':', r'\:')
        .replaceAll('"', r'\"');
  }

  Future<Uint8List> _captureQr() async {
    await WidgetsBinding.instance.endOfFrame;
    final boundary = _qrKey.currentContext?.findRenderObject();
    if (boundary is! RenderRepaintBoundary) {
      throw Exception('二维码预览尚未准备好');
    }
    final ratio = _exportSize / boundary.size.width;
    final image = await boundary.toImage(pixelRatio: ratio);
    final data = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (data == null) throw Exception('无法生成二维码图片');
    return data.buffer.asUint8List();
  }

  Future<void> _runExport(Future<void> Function(Uint8List bytes) action) async {
    if (_busy) return;
    if (_qrData.isEmpty) {
      showToolMessage(context, '请先输入二维码内容');
      return;
    }
    setState(() => _busy = true);
    try {
      final bytes = await _captureQr();
      await action(bytes);
    } catch (error) {
      if (mounted) {
        showToolMessage(
          context,
          error.toString().replaceFirst('Exception: ', ''),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveQr() {
    return _runExport((bytes) async {
      var granted = await Gal.hasAccess();
      if (!granted) granted = await Gal.requestAccess();
      if (!granted) throw Exception('未获得相册写入权限');
      await Gal.putImageBytes(
        bytes,
        name: 'fishdream_qr_${DateTime.now().millisecondsSinceEpoch}',
      );
      if (mounted) showToolMessage(context, '二维码已保存到相册');
    });
  }

  Future<void> _shareQr() {
    final renderBox = context.findRenderObject();
    final origin = renderBox is RenderBox && renderBox.hasSize
        ? renderBox.localToGlobal(Offset.zero) & renderBox.size
        : null;
    return _runExport((bytes) async {
      final tempDir = await getTemporaryDirectory();
      final file = File(
        '${tempDir.path}/fishdream_qr_${DateTime.now().millisecondsSinceEpoch}.png',
      );
      await file.writeAsBytes(bytes, flush: true);
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: 'image/png')],
          subject: '二维码',
          text: '由鱼梦工具生成的二维码',
          sharePositionOrigin: origin,
        ),
      );
    });
  }

  Future<void> _copyContent() async {
    if (_qrData.isEmpty) return;
    await Clipboard.setData(ClipboardData(text: _qrData));
    if (mounted) showToolMessage(context, '二维码内容已复制');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = _qrSchemes[_schemeIndex];
    final data = _qrData;
    return ToolPageScaffold(
      title: '二维码生成',
      subtitle: '支持文本、网址与 Wi-Fi 二维码，自由切换配色、码点和尺寸，本地生成并导出高清图片。',
      icon: Icons.qr_code_2_rounded,
      accent: const Color(0xFF3370FF),
      children: [
        ToolSegment<_QrContentType>(
          value: _type,
          options: const [
            (_QrContentType.text, '文本'),
            (_QrContentType.url, '网址'),
            (_QrContentType.wifi, 'Wi-Fi'),
          ],
          onChanged: (value) => setState(() => _type = value),
        ),
        ToolSectionCard(
          title: _type == _QrContentType.wifi ? 'Wi-Fi 信息' : '二维码内容',
          icon: _type == _QrContentType.wifi
              ? Icons.wifi_rounded
              : Icons.edit_note_rounded,
          trailing: TextButton.icon(
            onPressed: data.isEmpty ? null : _copyContent,
            icon: const Icon(Icons.copy_rounded, size: 16),
            label: const Text('复制内容'),
          ),
          child: _buildContentFields(),
        ),
        ToolSectionCard(
          title: '预览与导出',
          subtitle: '${scheme.name}配色 · $_exportSize×$_exportSize PNG',
          icon: Icons.qr_code_scanner_rounded,
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainer,
                  borderRadius: BorderRadius.circular(22),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: RepaintBoundary(
                    key: _qrKey,
                    child: Container(
                      width: _previewSize,
                      height: _previewSize,
                      color: scheme.light,
                      alignment: Alignment.center,
                      child: data.isEmpty
                          ? Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.qr_code_2_rounded,
                                  size: 64,
                                  color: scheme.dark.withValues(alpha: 0.35),
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  _type == _QrContentType.wifi
                                      ? '输入 Wi-Fi 名称后生成二维码'
                                      : '输入内容后生成二维码',
                                  style: TextStyle(
                                    color: scheme.dark.withValues(alpha: 0.68),
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            )
                          : QrImageView(
                              data: data,
                              version: QrVersions.auto,
                              size: _previewSize,
                              padding: const EdgeInsets.all(14),
                              backgroundColor: scheme.light,
                              errorCorrectionLevel: _errorCorrection,
                              gapless: true,
                              semanticsLabel: '二维码实时预览',
                              eyeStyle: QrEyeStyle(
                                eyeShape: _circleStyle
                                    ? QrEyeShape.circle
                                    : QrEyeShape.square,
                                color: scheme.dark,
                              ),
                              dataModuleStyle: QrDataModuleStyle(
                                dataModuleShape: _circleStyle
                                    ? QrDataModuleShape.circle
                                    : QrDataModuleShape.square,
                                color: scheme.dark,
                              ),
                              errorStateBuilder: (context, error) => Padding(
                                padding: const EdgeInsets.all(22),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(
                                      Icons.error_outline_rounded,
                                      color: scheme.dark,
                                      size: 34,
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      '内容过长，无法生成二维码，请精简内容',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        color: scheme.dark,
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 15),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _busy ? null : _saveQr,
                      icon: _busy
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.photo_library_outlined, size: 18),
                      label: const Text('保存到相册'),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _busy ? null : _shareQr,
                      icon: const Icon(Icons.ios_share_rounded, size: 18),
                      label: const Text('分享二维码'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        ToolSectionCard(
          title: '配色与码点',
          icon: Icons.palette_outlined,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                spacing: 9,
                runSpacing: 9,
                children: [
                  for (var i = 0; i < _qrSchemes.length; i++)
                    _SchemeDot(
                      scheme: _qrSchemes[i],
                      selected: _schemeIndex == i,
                      onTap: () => setState(() => _schemeIndex = i),
                    ),
                ],
              ),
              const SizedBox(height: 15),
              ToolSegment<bool>(
                value: _circleStyle,
                options: const [(false, '方形码点'), (true, '圆点风格')],
                onChanged: (value) => setState(() => _circleStyle = value),
              ),
              const SizedBox(height: 15),
              const Text(
                '纠错等级',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
              ),
              const SizedBox(height: 7),
              ToolSegment<int>(
                value: _errorCorrection,
                options: const [
                  (QrErrorCorrectLevel.L, 'L 7%'),
                  (QrErrorCorrectLevel.M, 'M 15%'),
                  (QrErrorCorrectLevel.Q, 'Q 25%'),
                  (QrErrorCorrectLevel.H, 'H 30%'),
                ],
                onChanged: (value) => setState(() => _errorCorrection = value),
              ),
              const SizedBox(height: 15),
              const Text(
                '导出尺寸',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
              ),
              const SizedBox(height: 7),
              ToolSegment<int>(
                value: _exportSize,
                options: const [
                  (512, '512px'),
                  (768, '768px'),
                  (1024, '1024px'),
                  (1536, '1536px'),
                ],
                onChanged: (value) => setState(() => _exportSize = value),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildContentFields() {
    switch (_type) {
      case _QrContentType.text:
        return TextField(
          controller: _text,
          minLines: 3,
          maxLines: 6,
          maxLength: 1000,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            hintText: '输入文字、联系方式或任意内容',
            alignLabelWithHint: true,
          ),
        );
      case _QrContentType.url:
        return TextField(
          controller: _url,
          keyboardType: TextInputType.url,
          maxLength: 1000,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            labelText: '网址',
            hintText: 'example.com 或 https://example.com',
            prefixIcon: Icon(Icons.link_rounded),
          ),
        );
      case _QrContentType.wifi:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _wifiSsid,
              maxLength: 128,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                labelText: 'Wi-Fi 名称（SSID）',
                prefixIcon: Icon(Icons.wifi_rounded),
              ),
            ),
            const SizedBox(height: 4),
            DropdownButtonFormField<String>(
              initialValue: _wifiSecurity,
              decoration: const InputDecoration(labelText: '加密方式'),
              items: const [
                DropdownMenuItem(
                  value: 'WPA',
                  child: Text('WPA / WPA2 / WPA3'),
                ),
                DropdownMenuItem(value: 'WEP', child: Text('WEP')),
                DropdownMenuItem(value: '无密码', child: Text('无密码')),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _wifiSecurity = value);
              },
            ),
            if (_wifiSecurity != '无密码') ...[
              const SizedBox(height: 12),
              TextField(
                controller: _wifiPassword,
                obscureText: _obscureWifiPassword,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'Wi-Fi 密码',
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    onPressed: () => setState(
                      () => _obscureWifiPassword = !_obscureWifiPassword,
                    ),
                    icon: Icon(
                      _obscureWifiPassword
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  ),
                ),
              ),
            ],
          ],
        );
    }
  }
}

class _SchemeDot extends StatelessWidget {
  const _SchemeDot({
    required this.scheme,
    required this.selected,
    required this.onTap,
  });

  final _QrColorScheme scheme;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final border = Theme.of(context).colorScheme.onSurface;
    return PressScale(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            width: 38,
            height: 38,
            padding: const EdgeInsets.all(5),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(
                color: selected ? border : Colors.transparent,
                width: 2,
              ),
            ),
            child: ClipOval(
              child: Row(
                children: [
                  Expanded(child: ColoredBox(color: scheme.dark)),
                  Expanded(child: ColoredBox(color: scheme.light)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 3),
          Text(
            scheme.name,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              color: selected
                  ? Theme.of(context).colorScheme.primary
                  : Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}
