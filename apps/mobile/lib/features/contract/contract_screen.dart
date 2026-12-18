import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api/api_client.dart';

class ContractScreen extends StatefulWidget {
  const ContractScreen({super.key});

  @override
  State<ContractScreen> createState() => _ContractScreenState();
}

class _ContractScreenState extends State<ContractScreen> {
  Uint8List? _bytes;
  String? _fileName;
  String? _mimeType;
  final ImagePicker _picker = ImagePicker();
  final List<XFile> _images = [];
  String _contractType = '通用合同';
  final Set<String> _focus = {'付款与结算', '违约责任', '争议解决'};
  double _progress = 0;
  String _stage = '';
  bool _busy = false;
  Map<String, dynamic>? _result;

  Future<void> _pickFile() async {
    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'docx', 'doc', 'txt', 'md'],
      withData: true,
    );
    if (result == null || result.files.isEmpty) return;
    final file = result.files.single;
    if (file.bytes == null) {
      _show('无法读取文件内容');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      _show('文件不能超过 100MB');
      return;
    }
    setState(() {
      _bytes = file.bytes;
      _fileName = file.name;
      _mimeType = _mime(file.name);
      _images.clear();
      _result = null;
    });
  }

  Future<void> _pickImages() async {
    final files = await _picker.pickMultiImage(imageQuality: 92);
    if (files.isEmpty) return;
    setState(() {
      _images
        ..clear()
        ..addAll(files);
      _bytes = null;
      _fileName = null;
      _mimeType = null;
      _result = null;
    });
  }

  Future<void> _takePhoto() async {
    final file = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 92,
    );
    if (file == null) return;
    setState(() {
      _images.add(file);
      _bytes = null;
      _fileName = null;
      _mimeType = null;
      _result = null;
    });
  }

  Future<void> _analyze() async {
    if (_bytes == null && _images.isEmpty) {
      _show('请先选择合同文件');
      return;
    }
    setState(() {
      _busy = true;
      _progress = 0;
      _stage = '正在上传合同';
      _result = null;
    });
    try {
      final Map<String, dynamic> result;
      if (_images.isNotEmpty) {
        result = await _analyzeImages();
      } else {
        final fileInfo = await ApiClient.instance.uploadFile(
          bytes: _bytes!,
          fileName: _fileName!,
          mimeType: _mimeType ?? 'application/octet-stream',
          onProgress: (uploaded, total) {
            if (!mounted) return;
            setState(() {
              _progress = total == 0 ? 0 : uploaded / total * 0.35;
              _stage = '正在上传 ${(_progress * 100).toStringAsFixed(0)}%';
            });
          },
        );
        if (!mounted) return;
        setState(() {
          _progress = 0.45;
          _stage = '正在解析合同并请求 DeepSeek';
        });
        result = await ApiClient.instance.analyzeContract(
          int.parse(fileInfo['id'].toString()),
          contractType: _contractType,
          focusAreas: _focus.toList(),
        );
      }
      if (!mounted) return;
      final cached = result['cached'] == true;
      setState(() {
        _result = result;
        _progress = 1;
        _stage = cached ? '相同合同，已恢复历史审计结果' : '审计完成';
      });
      if (cached) _show('检测到相同合同，已直接恢复历史审计结果');
    } catch (error) {
      _show(error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<Map<String, dynamic>> _analyzeImages() async {
    final recognizer = TextRecognizer(script: TextRecognitionScript.chinese);
    try {
      int? firstFileId;
      final text = StringBuffer();
      for (var index = 0; index < _images.length; index++) {
        final image = _images[index];
        final bytes = await image.readAsBytes();
        setState(() {
          _stage = '正在上传图片 ${index + 1}/${_images.length}';
          _progress = ((index + 0.25) / _images.length) * 0.3;
        });
        final fileInfo = await ApiClient.instance.uploadFile(
          bytes: bytes,
          fileName: image.name,
          mimeType: image.mimeType ?? 'image/jpeg',
        );
        firstFileId ??= int.tryParse(fileInfo['id'].toString());

        setState(() {
          _stage = '正在本地提取文字 ${index + 1}/${_images.length}';
          _progress = 0.3 + (index / _images.length) * 0.35;
        });
        final recognized = await recognizer.processImage(
          InputImage.fromFilePath(image.path),
        );
        if (recognized.text.trim().isNotEmpty) {
          text
            ..writeln('## ${image.name}')
            ..writeln()
            ..writeln(recognized.text.trim())
            ..writeln();
        }
      }
      if (text.toString().trim().length < 20) {
        throw Exception('未能从图片提取足够文字，请上传更清晰的合同图片');
      }
      setState(() {
        _stage = '正在请求 DeepSeek 审计合同';
        _progress = 0.72;
      });
      return ApiClient.instance.analyzeContractText(
        text: text.toString(),
        fileId: firstFileId,
        title: '合同审计 - ${_images.first.name}',
        contractType: _contractType,
        focusAreas: _focus.toList(),
      );
    } finally {
      recognizer.close();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_result != null) return _resultView();
    final colorScheme = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
      children: [
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _takePhoto,
                icon: const Icon(Icons.photo_camera_outlined),
                label: const Text('拍摄合同'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _pickImages,
                icon: const Icon(Icons.photo_library_outlined),
                label: const Text('上传合同图片'),
              ),
            ),
          ],
        ),
        if (_images.isNotEmpty) ...[
          const SizedBox(height: 12),
          SizedBox(
            height: 112,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _images.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final image = _images[index];
                return Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.file(
                        File(image.path),
                        width: 102,
                        height: 102,
                        fit: BoxFit.cover,
                      ),
                    ),
                    Positioned(
                      top: 4,
                      right: 4,
                      child: IconButton.filled(
                        visualDensity: VisualDensity.compact,
                        onPressed: _busy
                            ? null
                            : () => setState(() => _images.removeAt(index)),
                        icon: const Icon(Icons.close, size: 16),
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ],
        const SizedBox(height: 12),
        Card(
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: _busy ? null : _pickFile,
            child: Container(
              constraints: const BoxConstraints(minHeight: 168),
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: colorScheme.primary.withValues(alpha: 0.05),
                border: Border.all(
                  color: colorScheme.primary.withValues(alpha: 0.25),
                  style: BorderStyle.solid,
                ),
                borderRadius: BorderRadius.circular(18),
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.upload_file, size: 42, color: colorScheme.primary),
                  const SizedBox(height: 12),
                  Text(
                    _images.isNotEmpty
                        ? '已选择 ${_images.length} 张合同图片'
                        : _fileName ?? '选择文档合同文件',
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _images.isNotEmpty
                        ? '图片会在本地提取文字后进入合同审计'
                        : _bytes == null
                        ? 'PDF / DOCX / DOC / TXT / MD · 最大 100MB'
                        : _sizeText(_bytes!.length),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  '合同类型',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _contractType,
                  items: const [
                    DropdownMenuItem(value: '通用合同', child: Text('通用合同')),
                    DropdownMenuItem(value: '劳动合同', child: Text('劳动合同')),
                    DropdownMenuItem(value: '采购合同', child: Text('采购合同')),
                    DropdownMenuItem(value: '服务合同', child: Text('服务合同')),
                    DropdownMenuItem(value: '租赁合同', child: Text('租赁合同')),
                    DropdownMenuItem(value: '保密协议', child: Text('保密协议')),
                  ],
                  onChanged: _busy
                      ? null
                      : (value) =>
                            setState(() => _contractType = value ?? '通用合同'),
                ),
                const SizedBox(height: 18),
                const Text(
                  '重点关注',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final item in [
                      '付款与结算',
                      '违约责任',
                      '解除与终止',
                      '争议解决',
                      '责任限制',
                      '权利义务平衡',
                      '模糊表述',
                      '前后矛盾',
                    ])
                      FilterChip(
                        label: Text(item),
                        selected: _focus.contains(item),
                        onSelected: _busy
                            ? null
                            : (selected) => setState(() {
                                if (selected) {
                                  _focus.add(item);
                                } else {
                                  _focus.remove(item);
                                }
                              }),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
        if (_busy) ...[
          const SizedBox(height: 18),
          LinearProgressIndicator(value: _progress == 0 ? null : _progress),
          const SizedBox(height: 8),
          Text(_stage, textAlign: TextAlign.center),
        ],
        const SizedBox(height: 18),
        FilledButton.icon(
          onPressed: _busy ? null : _analyze,
          icon: const Icon(Icons.auto_awesome),
          label: Text(_busy ? '正在审计…' : '开始智能审计'),
        ),
      ],
    );
  }

  Widget _resultView() {
    final analysis = (_result!['analysis'] as Map).cast<String, dynamic>();
    final issues = (analysis['issues'] as List<dynamic>? ?? const [])
        .map((item) => (item as Map).cast<String, dynamic>())
        .toList();
    final report = _result!['task']?['reportMarkdown']?.toString() ?? '';
    return DefaultTabController(
      length: 2,
      child: Column(
        children: [
          Container(
            margin: const EdgeInsets.fromLTRB(18, 12, 18, 0),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Theme.of(
                context,
              ).colorScheme.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 30,
                  child: Text(
                    '${analysis['score'] ?? 0}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '综合风险 ${_riskLabel(analysis['overallRisk']?.toString())}',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        analysis['summary']?.toString() ?? '',
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const TabBar(
            tabs: [
              Tab(text: '风险条款'),
              Tab(text: '完整报告'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: issues.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (context, index) {
                    final issue = issues[index];
                    return Card(
                      child: ExpansionTile(
                        leading: _RiskDot(level: issue['severity']?.toString()),
                        title: Text(
                          '${issue['id'] ?? index + 1}. ${issue['clauseTitle'] ?? issue['category'] ?? '风险条款'}',
                        ),
                        subtitle: Text(issue['location']?.toString() ?? ''),
                        childrenPadding: const EdgeInsets.fromLTRB(
                          18,
                          0,
                          18,
                          18,
                        ),
                        expandedCrossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _DetailBlock(
                            label: '原文',
                            text: issue['original']?.toString(),
                          ),
                          _DetailBlock(
                            label: '问题',
                            text: issue['problem']?.toString(),
                          ),
                          _DetailBlock(
                            label: '风险',
                            text: issue['risk']?.toString(),
                          ),
                          _DetailBlock(
                            label: '建议',
                            text: issue['suggestion']?.toString(),
                          ),
                          _DetailBlock(
                            label: '参考条款',
                            text: issue['suggestedClause']?.toString(),
                          ),
                        ],
                      ),
                    );
                  },
                ),
                Markdown(data: report, padding: const EdgeInsets.all(18)),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 10),
            child: OutlinedButton(
              onPressed: () => setState(() => _result = null),
              child: const Text('审计另一份合同'),
            ),
          ),
        ],
      ),
    );
  }

  void _show(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }
}

class _RiskDot extends StatelessWidget {
  const _RiskDot({this.level});

  final String? level;

  @override
  Widget build(BuildContext context) {
    final color = switch (level) {
      'high' => Colors.red,
      'low' => Colors.green,
      _ => Colors.orange,
    };
    return Icon(Icons.circle, color: color, size: 14);
  }
}

class _DetailBlock extends StatelessWidget {
  const _DetailBlock({required this.label, this.text});

  final String label;
  final String? text;

  @override
  Widget build(BuildContext context) {
    if (text == null || text!.trim().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
          ),
          const SizedBox(height: 4),
          Text(text!, style: const TextStyle(height: 1.6)),
        ],
      ),
    );
  }
}

String _mime(String name) {
  final ext = name.split('.').last.toLowerCase();
  return switch (ext) {
    'pdf' => 'application/pdf',
    'docx' =>
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'doc' => 'application/msword',
    'txt' => 'text/plain',
    'md' => 'text/markdown',
    _ => 'application/octet-stream',
  };
}

String _sizeText(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
  return '${(bytes / 1024 / 1024).toStringAsFixed(1)} MB';
}

String _riskLabel(String? level) => switch (level) {
  'high' => '高',
  'low' => '低',
  _ => '中',
};
