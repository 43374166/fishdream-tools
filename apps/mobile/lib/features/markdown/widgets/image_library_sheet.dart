import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/markdown_api.dart';
import '../data/markdown_image_models.dart';

class MarkdownLibrarySelection {
  const MarkdownLibrarySelection({required this.image, required this.alt});

  final MarkdownImageItem image;
  final String alt;
}

class ImageLibrarySheet extends StatefulWidget {
  const ImageLibrarySheet({super.key});

  @override
  State<ImageLibrarySheet> createState() => _ImageLibrarySheetState();
}

class _ImageLibrarySheetState extends State<ImageLibrarySheet> {
  final _search = TextEditingController();
  final _alt = TextEditingController();
  List<MarkdownImageItem> _images = [];
  bool _loading = true;
  bool _uploading = false;
  String _uploadStatus = '';
  String? _selectedId;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    _alt.dispose();
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final images = await ImageLibraryApi.instance.listImages();
      if (!mounted) return;
      setState(() {
        _images = images;
        _loading = false;
        _selectedId ??= images.isEmpty ? null : images.first.imageId;
        if (_selectedId != null &&
            !images.any((item) => item.imageId == _selectedId)) {
          _selectedId = images.isEmpty ? null : images.first.imageId;
        }
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = error.toString();
      });
    }
  }

  Future<void> _pickAndUpload() async {
    if (_uploading) return;
    final picked = await ImagePicker().pickMultiImage(imageQuality: 95);
    if (picked.isEmpty) return;
    setState(() {
      _uploading = true;
      _error = null;
    });
    final uploaded = <MarkdownImageItem>[];
    try {
      for (var i = 0; i < picked.length; i++) {
        final file = picked[i];
        final bytes = await file.readAsBytes();
        if (bytes.length > 8 * 1024 * 1024) {
          throw Exception('${file.name} 超过 8MB，请压缩后上传');
        }
        final lower = file.name.toLowerCase();
        final allowed =
            lower.endsWith('.jpg') ||
            lower.endsWith('.jpeg') ||
            lower.endsWith('.png') ||
            lower.endsWith('.gif') ||
            lower.endsWith('.webp') ||
            lower.endsWith('.bmp');
        if (!allowed) {
          throw Exception('${file.name} 格式不支持，仅支持 JPG/PNG/GIF/WebP/BMP');
        }
        if (mounted) {
          setState(() => _uploadStatus = '正在上传 ${i + 1}/${picked.length}');
        }
        uploaded.add(
          await ImageLibraryApi.instance.uploadImage(
            bytes: bytes,
            fileName: file.name,
            mimeType: _mimeFor(file),
          ),
        );
      }
      if (!mounted) return;
      setState(() {
        _images = [...uploaded.reversed, ..._images];
        _selectedId = uploaded.last.imageId;
        _uploading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _error = error.toString();
      });
    }
  }

  String _mimeFor(XFile file) {
    if (file.mimeType != null && file.mimeType!.startsWith('image/')) {
      return file.mimeType!;
    }
    final lower = file.name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.bmp')) return 'image/bmp';
    return 'image/jpeg';
  }

  Future<void> _delete(MarkdownImageItem item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('删除素材图片？'),
        content: Text('将删除「${item.fileName}」，已插入到 Markdown 中的链接不会自动移除。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('删除'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ImageLibraryApi.instance.deleteImage(item.imageId);
      if (!mounted) return;
      setState(() {
        _images = _images
            .where((image) => image.imageId != item.imageId)
            .toList();
        if (_selectedId == item.imageId) {
          _selectedId = _images.isEmpty ? null : _images.first.imageId;
        }
      });
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  void _insert() {
    final selected = _images
        .where((item) => item.imageId == _selectedId)
        .firstOrNull;
    if (selected == null) return;
    Navigator.of(
      context,
    ).pop(MarkdownLibrarySelection(image: selected, alt: _alt.text.trim()));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final height = MediaQuery.sizeOf(context).height * 0.78;
    final query = _search.text.trim().toLowerCase();
    final filtered = query.isEmpty
        ? _images
        : _images
              .where((item) => item.fileName.toLowerCase().contains(query))
              .toList();
    final selected = _images
        .where((item) => item.imageId == _selectedId)
        .firstOrNull;
    return SizedBox(
      height: height,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 12, 10),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '图片素材库',
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '已上传 ${_images.length} 张 · 单张最大 8MB',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: '刷新素材库',
                  onPressed: _loading ? null : () => _load(silent: true),
                  icon: const Icon(Icons.refresh_rounded),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _search,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      hintText: '搜索图片名称',
                      prefixIcon: Icon(Icons.search_rounded),
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 9),
                FilledButton.icon(
                  onPressed: _uploading ? null : _pickAndUpload,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(0, 48),
                    padding: const EdgeInsets.symmetric(horizontal: 13),
                  ),
                  icon: _uploading
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.upload_rounded, size: 18),
                  label: Text(_uploading ? _uploadStatus : '上传'),
                ),
              ],
            ),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
              child: AppErrorBanner(message: _error!),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : filtered.isEmpty
                ? EmptyState(
                    icon: Icons.photo_library_outlined,
                    title: _images.isEmpty ? '素材库还是空的' : '没有匹配的图片',
                    message: _images.isEmpty
                        ? '上传图片后即可在 Markdown 中复用，无需重复上传。'
                        : '试试其他关键词，或上传新图片。',
                    action: _images.isEmpty
                        ? FilledButton.icon(
                            onPressed: _pickAndUpload,
                            icon: const Icon(
                              Icons.add_photo_alternate_outlined,
                            ),
                            label: const Text('上传图片'),
                          )
                        : null,
                  )
                : GridView.builder(
                    padding: const EdgeInsets.fromLTRB(20, 2, 20, 16),
                    physics: const BouncingScrollPhysics(),
                    itemCount: filtered.length,
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          mainAxisSpacing: 10,
                          crossAxisSpacing: 10,
                          childAspectRatio: 0.86,
                        ),
                    itemBuilder: (context, index) {
                      final item = filtered[index];
                      return Entrance(
                        delay: Duration(milliseconds: index * 24),
                        child: _LibraryImageCard(
                          item: item,
                          selected: item.imageId == _selectedId,
                          onTap: () =>
                              setState(() => _selectedId = item.imageId),
                          onDelete: () => _delete(item),
                        ),
                      );
                    },
                  ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 16),
            decoration: BoxDecoration(
              color: scheme.surface,
              border: Border(top: BorderSide(color: scheme.outlineVariant)),
            ),
            child: Column(
              children: [
                TextField(
                  controller: _alt,
                  maxLength: 80,
                  decoration: const InputDecoration(
                    labelText: '图片说明（选填）',
                    hintText: '用于 Markdown 图片 alt 文本',
                    prefixIcon: Icon(Icons.text_fields_rounded),
                    counterText: '',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 10),
                LoadingButton(
                  label: selected == null ? '请先选择一张图片' : '插入到 Markdown',
                  icon: Icons.add_photo_alternate_rounded,
                  onPressed: selected == null ? null : _insert,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LibraryImageCard extends StatelessWidget {
  const _LibraryImageCard({
    required this.item,
    required this.selected,
    required this.onTap,
    required this.onDelete,
  });

  final MarkdownImageItem item;
  final bool selected;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PressScale(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 190),
        decoration: BoxDecoration(
          color: scheme.surface,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(
            color: selected ? scheme.primary : scheme.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Image.network(
                    resolveMediaUrl(item.url),
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => ColoredBox(
                      color: scheme.surfaceContainer,
                      child: Icon(
                        Icons.broken_image_outlined,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  Positioned(
                    right: 5,
                    top: 5,
                    child: IconButton.filledTonal(
                      visualDensity: VisualDensity.compact,
                      tooltip: '删除图片',
                      onPressed: onDelete,
                      icon: const Icon(Icons.delete_outline_rounded, size: 16),
                    ),
                  ),
                  if (selected)
                    Positioned(
                      left: 7,
                      top: 7,
                      child: Container(
                        width: 24,
                        height: 24,
                        decoration: BoxDecoration(
                          color: scheme.primary,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.check_rounded,
                          color: Colors.white,
                          size: 16,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(9, 7, 9, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.fileName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    [
                      if (item.width > 0 && item.height > 0)
                        '${item.width}×${item.height}',
                      _formatBytes(item.fileSize),
                    ].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 10,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _formatBytes(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
  return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
}
