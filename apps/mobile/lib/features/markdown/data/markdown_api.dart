import 'dart:typed_data';

import '../../../core/api/api_client.dart';
import 'markdown_image_models.dart';

String resolveMediaUrl(String raw) {
  final url = raw.trim();
  if (url.isEmpty) return '';
  final parsed = Uri.tryParse(url);
  if (parsed != null && parsed.hasScheme) return url;
  final base = Uri.tryParse(ApiClient.baseUrl);
  if (base == null || !base.hasScheme || base.host.isEmpty) return url;
  final authority = base.hasPort ? '${base.host}:${base.port}' : base.host;
  final origin = '${base.scheme}://$authority';
  if (url.startsWith('/')) return '$origin$url';
  return '$origin/$url';
}

class ImageLibraryApi {
  ImageLibraryApi._();

  static final ImageLibraryApi instance = ImageLibraryApi._();

  ApiClient get _client => ApiClient.instance;

  Future<List<MarkdownImageItem>> listImages() async {
    final value = await _client.request(
      method: 'GET',
      path: '/api/image-library/images',
    );
    final map = _map(value);
    final raw = map['images'];
    return [
      if (raw is List)
        for (final item in raw)
          if (item is Map)
            MarkdownImageItem.fromJson(item.cast<String, dynamic>()),
    ];
  }

  Future<MarkdownImageItem> uploadImage({
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
  }) async {
    final value = await _client.uploadMultipartFile(
      path: '/api/image-library/images/upload',
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
    );
    return MarkdownImageItem.fromJson(value);
  }

  Future<void> deleteImage(String imageId) async {
    await _client.request(
      method: 'DELETE',
      path: '/api/image-library/images/${Uri.encodeComponent(imageId)}',
    );
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    throw const ApiException('图片素材库接口返回格式不正确');
  }
}

class MarkdownAiResult {
  const MarkdownAiResult({
    required this.title,
    required this.markdown,
    required this.summary,
    required this.suggestions,
    this.cached = false,
  });

  final String title;
  final String markdown;
  final String summary;
  final List<String> suggestions;
  final bool cached;

  factory MarkdownAiResult.fromJson(Map<String, dynamic> json) {
    return MarkdownAiResult(
      title: json['title']?.toString() ?? '',
      markdown: json['markdown']?.toString() ?? '',
      summary: json['summary']?.toString() ?? '',
      suggestions: [
        if (json['suggestions'] is List)
          for (final item in json['suggestions'] as List)
            item?.toString() ?? '',
      ].where((item) => item.isNotEmpty).toList(),
      cached: json['cached'] == true,
    );
  }
}

class MarkdownAiApi {
  MarkdownAiApi._();

  static final MarkdownAiApi instance = MarkdownAiApi._();

  Future<MarkdownAiResult> assist({
    required String mode,
    required String prompt,
    required String content,
  }) async {
    final value = await ApiClient.instance.request(
      method: 'POST',
      path: '/ai/markdown/assist',
      data: {
        'mode': mode,
        'prompt': prompt.trim(),
        'content': content,
        'target': 'image',
      },
    );
    if (value is Map<String, dynamic>) {
      return MarkdownAiResult.fromJson(value);
    }
    if (value is Map) {
      return MarkdownAiResult.fromJson(value.cast<String, dynamic>());
    }
    throw const ApiException('AI 辅助接口返回格式不正确');
  }
}
