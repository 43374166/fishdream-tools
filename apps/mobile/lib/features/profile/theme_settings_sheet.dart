import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/theme_store.dart';
import '../../core/widgets/motion.dart';

class ThemeSettingsSheet extends StatelessWidget {
  const ThemeSettingsSheet({super.key});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<ThemeStore>();
    final scheme = Theme.of(context).colorScheme;
    final brightness = Theme.of(context).brightness;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '主题与外观',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '即时预览并自动保存到本机',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Entrance(
            child: Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: store.palette.gradient,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: store.palette.seed.withValues(alpha: 0.25),
                    blurRadius: 24,
                    offset: const Offset(0, 10),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      Icons.auto_awesome_rounded,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(width: 13),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          store.palette.name,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          '${_modeLabel(store.mode)} · ${_radiusLabel(store.radiusStyle)}',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.84),
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.17),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      brightness == Brightness.dark ? '暗色生效中' : '亮色生效中',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          const _GroupLabel(title: '显示模式'),
          const SizedBox(height: 10),
          Row(
            children: [
              _ThemeModeCard(
                icon: Icons.brightness_auto_rounded,
                label: '跟随系统',
                selected: store.mode == ThemeMode.system,
                onTap: () => store.setMode(ThemeMode.system),
              ),
              const SizedBox(width: 9),
              _ThemeModeCard(
                icon: Icons.light_mode_rounded,
                label: '亮色',
                selected: store.mode == ThemeMode.light,
                onTap: () => store.setMode(ThemeMode.light),
              ),
              const SizedBox(width: 9),
              _ThemeModeCard(
                icon: Icons.dark_mode_rounded,
                label: '暗色',
                selected: store.mode == ThemeMode.dark,
                onTap: () => store.setMode(ThemeMode.dark),
              ),
            ],
          ),
          const SizedBox(height: 24),
          const _GroupLabel(title: '主题色板'),
          const SizedBox(height: 10),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: appPalettes.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 0.96,
            ),
            itemBuilder: (context, index) {
              final palette = appPalettes[index];
              final selected = palette.id == store.paletteId;
              return PressScale(
                onTap: () => store.setPalette(palette.id),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  curve: Curves.easeOutCubic,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: selected
                        ? palette.seed.withValues(alpha: 0.1)
                        : scheme.surfaceContainer.withValues(alpha: 0.65),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: selected
                          ? palette.seed.withValues(alpha: 0.7)
                          : scheme.outlineVariant,
                      width: selected ? 1.6 : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Container(
                              height: 30,
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: palette.gradient,
                                ),
                                borderRadius: BorderRadius.circular(9),
                              ),
                            ),
                          ),
                          if (selected) ...[
                            const SizedBox(width: 5),
                            Icon(
                              Icons.check_circle_rounded,
                              color: palette.seed,
                              size: 18,
                            ),
                          ],
                        ],
                      ),
                      const Spacer(),
                      Text(
                        palette.name,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        palette.description,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 10,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 24),
          const _GroupLabel(title: '圆角风格'),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: scheme.surfaceContainer,
              borderRadius: BorderRadius.circular(15),
            ),
            child: Row(
              children: [
                _RadiusOption(
                  label: '紧凑',
                  radius: 10,
                  selected: store.radiusStyle == AppRadiusStyle.compact,
                  onTap: () => store.setRadiusStyle(AppRadiusStyle.compact),
                ),
                _RadiusOption(
                  label: '柔和',
                  radius: 16,
                  selected: store.radiusStyle == AppRadiusStyle.soft,
                  onTap: () => store.setRadiusStyle(AppRadiusStyle.soft),
                ),
                _RadiusOption(
                  label: '圆润',
                  radius: 23,
                  selected: store.radiusStyle == AppRadiusStyle.round,
                  onTap: () => store.setRadiusStyle(AppRadiusStyle.round),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String _modeLabel(ThemeMode mode) => switch (mode) {
  ThemeMode.system => '跟随系统',
  ThemeMode.light => '亮色模式',
  ThemeMode.dark => '暗色模式',
};

String _radiusLabel(AppRadiusStyle style) => switch (style) {
  AppRadiusStyle.compact => '紧凑圆角',
  AppRadiusStyle.soft => '柔和圆角',
  AppRadiusStyle.round => '圆润风格',
};

class _GroupLabel extends StatelessWidget {
  const _GroupLabel({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Text(
      title,
      style: Theme.of(
        context,
      ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800),
    );
  }
}

class _ThemeModeCard extends StatelessWidget {
  const _ThemeModeCard({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Expanded(
      child: PressScale(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
          decoration: BoxDecoration(
            color: selected
                ? scheme.primary.withValues(alpha: 0.11)
                : scheme.surfaceContainer.withValues(alpha: 0.7),
            borderRadius: BorderRadius.circular(15),
            border: Border.all(
              color: selected
                  ? scheme.primary.withValues(alpha: 0.65)
                  : scheme.outlineVariant,
              width: selected ? 1.5 : 1,
            ),
          ),
          child: Column(
            children: [
              AnimatedScale(
                scale: selected ? 1.08 : 1,
                duration: const Duration(milliseconds: 200),
                child: Icon(
                  icon,
                  size: 22,
                  color: selected ? scheme.primary : scheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 7),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                  color: selected ? scheme.primary : scheme.onSurface,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RadiusOption extends StatelessWidget {
  const _RadiusOption({
    required this.label,
    required this.radius,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final double radius;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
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
              Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(
                  border: Border.all(
                    color: selected ? scheme.primary : scheme.onSurfaceVariant,
                    width: 1.5,
                  ),
                  borderRadius: BorderRadius.circular(radius * 0.32),
                ),
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                  color: selected ? scheme.primary : scheme.onSurface,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
