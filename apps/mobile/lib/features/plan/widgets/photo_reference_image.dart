import 'package:flutter/material.dart';

import '../../../core/api/api_client.dart';
import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';

String resolvePhotoAssetUrl(String raw) {
  final value = raw.trim();
  if (value.isEmpty) return '';
  final parsed = Uri.tryParse(value);
  if (parsed != null && parsed.hasScheme) return value;
  final base = Uri.tryParse(ApiClient.baseUrl);
  if (base == null || !base.hasScheme || base.host.isEmpty) return value;
  final port = base.hasPort ? ':${base.port}' : '';
  final origin = '${base.scheme}://${base.host}$port';
  if (value.startsWith('/')) return '$origin$value';
  return '$origin/$value';
}

class PhotoReferenceVisual extends StatelessWidget {
  const PhotoReferenceVisual({
    super.key,
    required this.asset,
    required this.pose,
    this.shotSize = '',
    this.angle = '',
    this.palette = const [],
    this.dense = false,
    this.showAddHint = false,
    this.cacheWidth,
    this.fit = BoxFit.cover,
  });

  final PhotoAsset? asset;
  final String pose;
  final String shotSize;
  final String angle;
  final List<String> palette;
  final bool dense;
  final bool showAddHint;
  final int? cacheWidth;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) {
    final raw = asset?.thumbUrl?.trim().isNotEmpty == true
        ? asset!.thumbUrl!.trim()
        : asset?.url.trim() ?? '';
    final url = resolvePhotoAssetUrl(raw);
    if (url.isEmpty) {
      return _PhotoReferencePlaceholder(
        pose: pose,
        shotSize: shotSize,
        angle: angle,
        palette: palette,
        dense: dense,
        showAddHint: showAddHint,
      );
    }
    final image = Image.network(
      url,
      fit: fit,
      alignment: Alignment.center,
      filterQuality: FilterQuality.medium,
      cacheWidth: cacheWidth ?? (dense ? 420 : 1200),
      loadingBuilder: (context, child, progress) {
        if (progress == null) return child;
        return _PhotoReferencePlaceholder(
          pose: pose,
          shotSize: shotSize,
          angle: angle,
          palette: palette,
          dense: dense,
          showAddHint: showAddHint,
          loading: true,
        );
      },
      errorBuilder: (_, _, _) => _PhotoReferencePlaceholder(
        pose: pose,
        shotSize: shotSize,
        angle: angle,
        palette: palette,
        dense: dense,
        showAddHint: showAddHint,
      ),
    );
    if (fit == BoxFit.contain) {
      return ColoredBox(color: const Color(0xFF0D1016), child: image);
    }
    return image;
  }
}

class _PhotoReferencePlaceholder extends StatelessWidget {
  const _PhotoReferencePlaceholder({
    required this.pose,
    required this.shotSize,
    required this.angle,
    required this.palette,
    required this.dense,
    required this.showAddHint,
    this.loading = false,
  });

  final String pose;
  final String shotSize;
  final String angle;
  final List<String> palette;
  final bool dense;
  final bool showAddHint;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final action = getPhotoAction(pose);
    final base = palette.isEmpty
        ? scheme.primary
        : _paletteColor(palette, 0, scheme.primary);
    final second = palette.length < 2
        ? Color.lerp(scheme.primary, scheme.tertiary, 0.72)!
        : _paletteColor(palette, 1, scheme.tertiary);
    final c0 = Color.lerp(base, Colors.black, 0.12)!;
    final c1 = Color.lerp(second, Colors.black, 0.36)!;
    final spec = [
      if (shotSize.trim().isNotEmpty) shotSize.trim(),
      if (angle.trim().isNotEmpty) angle.trim(),
    ].join(' · ');

    return LayoutBuilder(
      builder: (context, constraints) {
        final compact =
            dense || constraints.maxWidth < 150 || constraints.maxHeight < 110;
        return DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [c0, c1],
            ),
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              Positioned(
                top: -34,
                right: -28,
                child: Container(
                  width: 112,
                  height: 112,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.09),
                  ),
                ),
              ),
              Positioned(
                bottom: -42,
                left: -24,
                child: Container(
                  width: 102,
                  height: 102,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.06),
                  ),
                ),
              ),
              Center(
                child: compact
                    ? Icon(
                        _iconForAction(action),
                        color: Colors.white.withValues(alpha: 0.82),
                        size: 28,
                      )
                    : Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 18),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 46,
                              height: 46,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: Colors.white.withValues(alpha: 0.16),
                              ),
                              child: Icon(
                                _iconForAction(action),
                                color: Colors.white,
                                size: 24,
                              ),
                            ),
                            const SizedBox(height: 9),
                            Text(
                              photoActionName(pose),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            if (spec.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                spec,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.76),
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
              ),
              if (loading)
                Positioned(
                  top: 10,
                  right: 10,
                  child: SizedBox(
                    width: 15,
                    height: 15,
                    child: CircularProgressIndicator(
                      strokeWidth: 1.8,
                      color: Colors.white.withValues(alpha: 0.82),
                    ),
                  ),
                ),
              if (showAddHint)
                Positioned(
                  left: 8,
                  right: 8,
                  bottom: 8,
                  child: Center(
                    child: Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: compact ? 5 : 10,
                        vertical: compact ? 4 : 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.42),
                        borderRadius: BorderRadius.circular(99),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.26),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.add_photo_alternate_outlined,
                            size: compact ? 10 : 13,
                            color: Colors.white,
                          ),
                          SizedBox(width: compact ? 3 : 4),
                          Text(
                            compact ? '例图' : '添加例图',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: compact ? 9 : 10.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

IconData _iconForAction(PhotoActionDef? action) {
  return switch (action?.category) {
    '坐姿' => Icons.chair_alt_rounded,
    '躺' => Icons.airline_seat_flat_rounded,
    '跑' || '跳' || '跳跃' || '行走' => Icons.directions_run_rounded,
    '手部' => Icons.back_hand_outlined,
    '道具互动' => Icons.category_outlined,
    '背影' || '回头' => Icons.flip_camera_android_outlined,
    _ => Icons.accessibility_new_rounded,
  };
}

Color _paletteColor(List<String> palette, int index, Color fallback) {
  if (palette.isEmpty) return fallback;
  final raw = palette[index % palette.length].replaceFirst('#', '');
  final value = int.tryParse(raw, radix: 16);
  if (value == null) return fallback;
  return Color(raw.length <= 6 ? 0xFF000000 | value : value);
}
