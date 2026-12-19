import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';
import '../utils/photo_shot_copy.dart';
import 'photo_reference_image.dart';

class PhotoScriptView extends StatelessWidget {
  const PhotoScriptView({
    super.key,
    required this.project,
    required this.onEditSettings,
    required this.onAddRole,
    required this.onEditRole,
    required this.onDeleteRole,
    required this.onAddScene,
    required this.onEditScene,
    required this.onDeleteScene,
    required this.onAddShot,
    required this.onEditShot,
    required this.onDeleteShot,
  });

  final PhotoProjectDoc project;
  final VoidCallback onEditSettings;
  final VoidCallback onAddRole;
  final ValueChanged<PhotoRole> onEditRole;
  final ValueChanged<PhotoRole> onDeleteRole;
  final VoidCallback onAddScene;
  final ValueChanged<PhotoScene> onEditScene;
  final ValueChanged<PhotoScene> onDeleteScene;
  final ValueChanged<String> onAddShot;
  final ValueChanged<PhotoShot> onEditShot;
  final ValueChanged<PhotoShot> onDeleteShot;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '故事梗概',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  TextButton.icon(
                    onPressed: onEditSettings,
                    icon: const Icon(Icons.tune_rounded, size: 16),
                    label: const Text('项目设定'),
                  ),
                ],
              ),
              if (project.storyPremise.trim().isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  project.storyPremise,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    height: 1.72,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
              const SizedBox(height: 13),
              if (project.mood.isNotEmpty)
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final mood in project.mood)
                      AppPill(label: mood, color: scheme.primary),
                  ],
                ),
              if (project.lightPlan.trim().isNotEmpty) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(13),
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainer.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        Icons.wb_sunny_outlined,
                        size: 19,
                        color: scheme.primary,
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              '光线规划',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 12.5,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              project.lightPlan,
                              style: TextStyle(
                                color: scheme.onSurfaceVariant,
                                height: 1.55,
                                fontSize: 12.5,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 22),
        SectionTitle(
          title: '角色卡',
          subtitle: '${project.roles.length} 位角色 · 点击卡片查看和编辑',
          trailing: TextButton.icon(
            onPressed: project.roles.length >= 12 ? null : onAddRole,
            icon: const Icon(Icons.add_rounded, size: 18),
            label: const Text('添加'),
          ),
        ),
        const SizedBox(height: 11),
        SizedBox(
          height: 226,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: project.roles.length,
            separatorBuilder: (_, _) => const SizedBox(width: 11),
            itemBuilder: (context, index) {
              final role = project.roles[index];
              return SizedBox(
                width: 246,
                child: Entrance(
                  delay: Duration(milliseconds: index * 45),
                  child: _RoleCard(
                    role: role,
                    index: index,
                    onEdit: () => onEditRole(role),
                    onDelete: project.roles.length <= 1
                        ? null
                        : () => onDeleteRole(role),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 22),
        SectionTitle(
          title: '故事分镜',
          subtitle:
              '${project.scenes.length} 个场景 · ${project.shots.length} 个镜头 · 点击镜头编辑与添加例图',
          trailing: TextButton.icon(
            onPressed: project.scenes.length >= 12 ? null : onAddScene,
            icon: const Icon(Icons.add_rounded, size: 18),
            label: const Text('添加场景'),
          ),
        ),
        const SizedBox(height: 11),
        if (project.scenes.isEmpty)
          PremiumCard(
            padding: const EdgeInsets.all(24),
            child: Center(
              child: TextButton.icon(
                onPressed: onAddScene,
                icon: const Icon(Icons.add_rounded),
                label: const Text('添加第一个场景'),
              ),
            ),
          )
        else
          for (
            var sceneIndex = 0;
            sceneIndex < project.scenes.length;
            sceneIndex++
          ) ...[
            if (sceneIndex > 0) const SizedBox(height: 12),
            Entrance(
              delay: Duration(milliseconds: 40 + sceneIndex * 35),
              child: _SceneCard(
                scene: project.scenes[sceneIndex],
                index: sceneIndex,
                shots: [
                  for (final shot in project.shots)
                    if (shot.sceneId == project.scenes[sceneIndex].id) shot,
                ],
                roles: project.roles,
                assets: project.assets,
                palette: project.colorPalette,
                onEditScene: () => onEditScene(project.scenes[sceneIndex]),
                onDeleteScene: () => onDeleteScene(project.scenes[sceneIndex]),
                onAddShot: () => onAddShot(project.scenes[sceneIndex].id),
                onEditShot: onEditShot,
                onDeleteShot: onDeleteShot,
              ),
            ),
          ],
      ],
    );
  }
}

class _RoleCard extends StatelessWidget {
  const _RoleCard({
    required this.role,
    required this.index,
    required this.onEdit,
    this.onDelete,
  });

  final PhotoRole role;
  final int index;
  final VoidCallback onEdit;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      onTap: onEdit,
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            height: 72,
            padding: const EdgeInsets.all(13),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  scheme.primary.withValues(alpha: 0.92),
                  Color.lerp(scheme.primary, scheme.tertiary, 0.58)!,
                ],
              ),
            ),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    role.name.isEmpty ? '?' : role.name.characters.first,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        role.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${role.gender} · 角色 ${index + 1}',
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.76),
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
                if (onDelete != null)
                  PopupMenuButton<String>(
                    tooltip: '角色操作',
                    padding: EdgeInsets.zero,
                    iconColor: Colors.white,
                    iconSize: 19,
                    onSelected: (value) {
                      if (value == 'delete') onDelete?.call();
                    },
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: 'delete', child: Text('删除角色')),
                    ],
                  )
                else
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: Colors.white70,
                    size: 20,
                  ),
              ],
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(13, 11, 13, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    role.identity.isEmpty ? '尚未填写角色身份' : role.identity,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12.5,
                      height: 1.45,
                      color: role.identity.isEmpty
                          ? scheme.onSurfaceVariant
                          : scheme.onSurface,
                    ),
                  ),
                  const Spacer(),
                  if (role.wardrobe.isNotEmpty)
                    _InlineAttribute(
                      icon: Icons.checkroom_outlined,
                      text: role.wardrobe.take(2).join(' / '),
                    ),
                  if (role.props.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    _InlineAttribute(
                      icon: Icons.category_outlined,
                      text: role.props.take(2).join(' / '),
                    ),
                  ],
                  const SizedBox(height: 7),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          role.emotionBeats.take(2).join(' → '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: scheme.primary,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Icon(
                        Icons.edit_outlined,
                        size: 15,
                        color: scheme.onSurfaceVariant,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _InlineAttribute extends StatelessWidget {
  const _InlineAttribute({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Icon(icon, size: 14, color: scheme.onSurfaceVariant),
        const SizedBox(width: 5),
        Expanded(
          child: Text(
            text,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant),
          ),
        ),
      ],
    );
  }
}

class _SceneCard extends StatelessWidget {
  const _SceneCard({
    required this.scene,
    required this.index,
    required this.shots,
    required this.roles,
    required this.assets,
    required this.palette,
    required this.onEditScene,
    required this.onDeleteScene,
    required this.onAddShot,
    required this.onEditShot,
    required this.onDeleteShot,
  });

  final PhotoScene scene;
  final int index;
  final List<PhotoShot> shots;
  final List<PhotoRole> roles;
  final Map<String, PhotoAsset> assets;
  final List<String> palette;
  final VoidCallback onEditScene;
  final VoidCallback onDeleteScene;
  final VoidCallback onAddShot;
  final ValueChanged<PhotoShot> onEditShot;
  final ValueChanged<PhotoShot> onDeleteShot;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 36,
                height: 36,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: scheme.primary.withValues(alpha: 0.11),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  (index + 1).toString().padLeft(2, '0'),
                  style: TextStyle(
                    color: scheme.primary,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      scene.name,
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if (scene.location.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Row(
                        children: [
                          Icon(
                            Icons.location_on_outlined,
                            size: 13,
                            color: scheme.onSurfaceVariant,
                          ),
                          const SizedBox(width: 3),
                          Expanded(
                            child: Text(
                              scene.location,
                              style: TextStyle(
                                fontSize: 12,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              PopupMenuButton<String>(
                tooltip: '场景操作',
                onSelected: (value) {
                  if (value == 'edit') onEditScene();
                  if (value == 'delete') onDeleteScene();
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'edit', child: Text('编辑场景')),
                  PopupMenuItem(value: 'delete', child: Text('删除场景')),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              if (scene.time.isNotEmpty)
                _SceneMeta(icon: Icons.schedule_rounded, text: scene.time),
              if (scene.weather.isNotEmpty)
                _SceneMeta(icon: Icons.cloud_outlined, text: scene.weather),
              _SceneMeta(
                icon: Icons.video_camera_back_outlined,
                text: '${shots.length} 个镜头',
              ),
            ],
          ),
          if (scene.storyBeat.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(11),
              decoration: BoxDecoration(
                color: scheme.primary.withValues(alpha: 0.065),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: scheme.primary.withValues(alpha: 0.14),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.auto_stories_outlined,
                    size: 16,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '故事推进',
                          style: TextStyle(
                            color: scheme.primary,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          scene.storyBeat,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: scheme.onSurfaceVariant,
                            fontSize: 12,
                            height: 1.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (scene.light.isNotEmpty) ...[
            const SizedBox(height: 9),
            Row(
              children: [
                Icon(
                  Icons.wb_sunny_outlined,
                  size: 14,
                  color: scheme.onSurfaceVariant,
                ),
                const SizedBox(width: 5),
                Expanded(
                  child: Text(
                    '光线 · ${scene.light}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                    ),
                  ),
                ),
              ],
            ),
          ],
          if (shots.isNotEmpty) ...[
            const SizedBox(height: 13),
            for (var i = 0; i < shots.length; i++) ...[
              if (i > 0) const SizedBox(height: 9),
              _ScriptShotTile(
                shot: shots[i],
                index: i + 1,
                asset: shots[i].referenceAssetId == null
                    ? null
                    : assets[shots[i].referenceAssetId],
                role: roles
                    .where((item) => item.id == shots[i].roleId)
                    .firstOrNull,
                palette: palette,
                onTap: () => onEditShot(shots[i]),
                onDelete: () => onDeleteShot(shots[i]),
              ),
            ],
          ],
          const SizedBox(height: 11),
          OutlinedButton.icon(
            onPressed: onAddShot,
            icon: const Icon(Icons.add_a_photo_outlined, size: 18),
            label: const Text('添加镜头'),
          ),
        ],
      ),
    );
  }
}

class _SceneMeta extends StatelessWidget {
  const _SceneMeta({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(9),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: scheme.onSurfaceVariant),
          const SizedBox(width: 4),
          Text(
            text,
            style: TextStyle(
              fontSize: 10.5,
              color: scheme.onSurfaceVariant,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _ScriptShotTile extends StatelessWidget {
  const _ScriptShotTile({
    required this.shot,
    required this.index,
    required this.asset,
    required this.role,
    required this.palette,
    required this.onTap,
    required this.onDelete,
  });

  final PhotoShot shot;
  final int index;
  final PhotoAsset? asset;
  final PhotoRole? role;
  final List<String> palette;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final accent = photoPaletteColor(palette, 0, scheme.primary);
    return PressScale(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: scheme.surfaceContainer.withValues(alpha: 0.58),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: scheme.outlineVariant.withValues(alpha: 0.65),
          ),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 84,
              height: 112,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(11),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    PhotoReferenceVisual(
                      asset: asset,
                      pose: shot.pose,
                      shotSize: shot.shotSize,
                      angle: shot.angle,
                      palette: palette,
                      dense: true,
                      showAddHint: asset == null,
                    ),
                    Positioned(
                      top: 6,
                      left: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.48),
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Text(
                          index.toString().padLeft(2, '0'),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 9.5,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          photoActionName(shot.pose),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                      ),
                      if (isPhotoShotCompleted(shot))
                        Icon(
                          Icons.check_circle_rounded,
                          size: 18,
                          color: accent,
                        ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${role?.name ?? '角色'} · ${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 7),
                  _ScriptCueLine(
                    icon: Icons.accessibility_new_rounded,
                    label: '模特',
                    text: photoPoseCue(shot),
                    color: accent,
                  ),
                  const SizedBox(height: 5),
                  _ScriptCueLine(
                    icon: Icons.photo_camera_outlined,
                    label: '拍摄',
                    text: photoCameraCue(shot),
                    color: scheme.onSurfaceVariant,
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: AppPill(
                            label: photoActionTypeLabel(shot),
                            color: accent,
                          ),
                        ),
                      ),
                      SizedBox(
                        width: 30,
                        height: 30,
                        child: IconButton(
                          padding: EdgeInsets.zero,
                          tooltip: '编辑镜头',
                          onPressed: onTap,
                          icon: Icon(
                            Icons.edit_outlined,
                            size: 16,
                            color: scheme.primary,
                          ),
                        ),
                      ),
                      SizedBox(
                        width: 30,
                        height: 30,
                        child: IconButton(
                          padding: EdgeInsets.zero,
                          tooltip: '删除镜头',
                          onPressed: onDelete,
                          icon: Icon(
                            Icons.delete_outline_rounded,
                            size: 17,
                            color: scheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                    ],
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

class _ScriptCueLine extends StatelessWidget {
  const _ScriptCueLine({
    required this.icon,
    required this.label,
    required this.text,
    required this.color,
  });

  final IconData icon;
  final String label;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 1),
          child: Icon(icon, size: 14, color: color),
        ),
        const SizedBox(width: 5),
        Expanded(
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '$label  ',
                  style: TextStyle(color: color, fontWeight: FontWeight.w800),
                ),
                TextSpan(
                  text: text,
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11.3, height: 1.42),
          ),
        ),
      ],
    );
  }
}

class PhotoStoryboardView extends StatelessWidget {
  const PhotoStoryboardView({
    super.key,
    required this.project,
    required this.onEditShot,
    required this.onAddShot,
  });

  final PhotoProjectDoc project;
  final ValueChanged<PhotoShot> onEditShot;
  final ValueChanged<String> onAddShot;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    if (project.shots.isEmpty) {
      return PremiumCard(
        padding: const EdgeInsets.all(26),
        child: Column(
          children: [
            Icon(Icons.grid_view_rounded, size: 36, color: scheme.primary),
            const SizedBox(height: 11),
            const Text(
              '故事板还没有镜头',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
            ),
            const SizedBox(height: 6),
            Text(
              '添加镜头后，这里会以画面卡片的方式展示完整分镜。',
              textAlign: TextAlign.center,
              style: TextStyle(color: scheme.onSurfaceVariant, height: 1.5),
            ),
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: project.scenes.isEmpty
                  ? null
                  : () => onAddShot(project.scenes.first.id),
              icon: const Icon(Icons.add_rounded),
              label: const Text('添加镜头'),
            ),
          ],
        ),
      );
    }
    final sceneMap = {for (final scene in project.scenes) scene.id: scene};
    final roleMap = {for (final role in project.roles) role.id: role};
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (constraints.maxWidth - 11) / 2;
        return Wrap(
          spacing: 11,
          runSpacing: 11,
          children: [
            for (var i = 0; i < project.shots.length; i++)
              SizedBox(
                width: width,
                child: Entrance(
                  delay: Duration(milliseconds: 30 + i * 28),
                  child: _StoryboardCard(
                    shot: project.shots[i],
                    asset: project.shots[i].referenceAssetId == null
                        ? null
                        : project.assets[project.shots[i].referenceAssetId],
                    index: i + 1,
                    scene: sceneMap[project.shots[i].sceneId],
                    role: roleMap[project.shots[i].roleId],
                    palette: project.colorPalette,
                    onTap: () => onEditShot(project.shots[i]),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

class _StoryboardCard extends StatelessWidget {
  const _StoryboardCard({
    required this.shot,
    required this.asset,
    required this.index,
    required this.scene,
    required this.role,
    required this.palette,
    required this.onTap,
  });

  final PhotoShot shot;
  final PhotoAsset? asset;
  final int index;
  final PhotoScene? scene;
  final PhotoRole? role;
  final List<String> palette;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final base = photoPaletteColor(palette, index, scheme.primary);
    return PremiumCard(
      onTap: onTap,
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 138,
            child: Stack(
              fit: StackFit.expand,
              children: [
                PhotoReferenceVisual(
                  asset: asset,
                  pose: shot.pose,
                  shotSize: shot.shotSize,
                  angle: shot.angle,
                  palette: palette,
                  dense: true,
                ),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.black.withValues(alpha: 0.28),
                        Colors.transparent,
                        Colors.black.withValues(alpha: 0.68),
                      ],
                      stops: const [0, 0.45, 1],
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  left: 10,
                  child: Text(
                    'SHOT ${index.toString().padLeft(2, '0')}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 9.5,
                      fontWeight: FontWeight.w900,
                      letterSpacing: 1,
                    ),
                  ),
                ),
                Positioned(
                  top: 8,
                  right: 8,
                  child: isPhotoShotCompleted(shot)
                      ? const Icon(
                          Icons.check_circle_rounded,
                          color: Colors.white,
                          size: 18,
                        )
                      : asset == null
                      ? Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.42),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.24),
                            ),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.add_photo_alternate_outlined,
                                color: Colors.white,
                                size: 11,
                              ),
                              SizedBox(width: 3),
                              Text(
                                '例图',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
                Positioned(
                  left: 11,
                  right: 11,
                  bottom: 10,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${shot.shotSize} · ${shot.angle}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${shot.focalLength}mm · ${photoActionName(shot.pose)}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.84),
                          fontSize: 10.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(11, 10, 11, 11),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  scene?.name ?? '未分组场景',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${role?.name ?? '角色'} · ${shot.emotion}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 11.5,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 7,
                  runSpacing: 5,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    AppPill(label: photoActionTypeLabel(shot), color: base),
                    Text(
                      '完成 ${shot.doneCount}/${shot.count}',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class PhotoFieldView extends StatefulWidget {
  const PhotoFieldView({
    super.key,
    required this.project,
    required this.onEditShot,
    required this.onCheckedChanged,
  });

  final PhotoProjectDoc project;
  final ValueChanged<PhotoShot> onEditShot;
  final void Function(PhotoShot shot, bool checked) onCheckedChanged;

  @override
  State<PhotoFieldView> createState() => _PhotoFieldViewState();
}

class _PhotoFieldViewState extends State<PhotoFieldView> {
  Future<void> _openReference(
    BuildContext context,
    PhotoShot shot,
    PhotoAsset? asset,
  ) async {
    if (asset == null) {
      widget.onEditShot(shot);
      return;
    }
    final raw = asset.url.trim().isNotEmpty
        ? asset.url
        : (asset.thumbUrl ?? '');
    final url = resolvePhotoAssetUrl(raw);
    if (url.isEmpty) return;
    await showDialog<void>(
      context: context,
      barrierColor: Colors.black,
      builder: (dialogContext) => Dialog.fullscreen(
        backgroundColor: Colors.black,
        child: Stack(
          fit: StackFit.expand,
          children: [
            Center(
              child: InteractiveViewer(
                minScale: 1,
                maxScale: 4,
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  errorBuilder: (_, _, _) => Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.broken_image_outlined,
                        color: Colors.white54,
                        size: 42,
                      ),
                      const SizedBox(height: 9),
                      Text(
                        '例图暂时无法加载',
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.72),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            SafeArea(
              child: Align(
                alignment: Alignment.topLeft,
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: IconButton.filled(
                    style: IconButton.styleFrom(
                      backgroundColor: Colors.white.withValues(alpha: 0.16),
                      foregroundColor: Colors.white,
                    ),
                    onPressed: () => Navigator.of(dialogContext).pop(),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final project = widget.project;
    final shots = orderedStoryShots(project);
    if (shots.isEmpty) {
      return PremiumCard(
        padding: const EdgeInsets.all(26),
        child: Column(
          children: [
            Icon(
              Icons.photo_camera_back_outlined,
              size: 38,
              color: scheme.primary,
            ),
            const SizedBox(height: 11),
            const Text(
              '还没有可执行的镜头',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
            ),
            const SizedBox(height: 6),
            Text(
              '回到剧本添加镜头和例图，现场执行会自动按故事顺序逐镜展示。',
              textAlign: TextAlign.center,
              style: TextStyle(color: scheme.onSurfaceVariant, height: 1.5),
            ),
          ],
        ),
      );
    }
    final completedCount = shots.where(isPhotoShotCompleted).length;
    final progress = completedCount / shots.length;
    final roleMap = {for (final role in project.roles) role.id: role};
    final sceneGroups =
        <({PhotoScene scene, int sceneIndex, List<PhotoShot> shots})>[];
    for (var i = 0; i < project.scenes.length; i++) {
      final scene = project.scenes[i];
      final sceneShots = shots
          .where((shot) => shot.sceneId == scene.id)
          .toList();
      if (sceneShots.isEmpty) continue;
      sceneGroups.add((scene: scene, sceneIndex: i + 1, shots: sceneShots));
    }
    final unmatched = shots
        .where(
          (shot) => !sceneGroups.any(
            (group) => group.shots.any((item) => item.id == shot.id),
          ),
        )
        .toList();
    if (unmatched.isNotEmpty) {
      sceneGroups.add((
        scene: const PhotoScene(
          id: '',
          name: '其他动作',
          location: '',
          time: '',
          weather: '',
          light: '',
          storyBeat: '',
          shotIds: [],
        ),
        sceneIndex: project.scenes.length + 1,
        shots: unmatched,
      ));
    }
    final flatIndex = {for (var i = 0; i < shots.length; i++) shots[i].id: i};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(15),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: scheme.primary.withValues(alpha: 0.11),
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: Icon(
                      Icons.videocam_rounded,
                      size: 19,
                      color: scheme.primary,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '现场逐镜拍摄',
                          style: Theme.of(context).textTheme.titleMedium
                              ?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '按故事顺序 · 上下滑动查看下一个动作',
                          style: TextStyle(
                            color: scheme.onSurfaceVariant,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                  AppPill(
                    label: '$completedCount/${shots.length} 已完成',
                    color: completedCount == shots.length
                        ? const Color(0xFF19A974)
                        : scheme.primary,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(value: progress, minHeight: 6),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        for (
          var groupIndex = 0;
          groupIndex < sceneGroups.length;
          groupIndex++
        ) ...[
          if (groupIndex > 0) const SizedBox(height: 18),
          _FieldSceneStoryCard(
            scene: sceneGroups[groupIndex].scene,
            sceneIndex: sceneGroups[groupIndex].sceneIndex,
          ),
          const SizedBox(height: 10),
          for (
            var shotIndex = 0;
            shotIndex < sceneGroups[groupIndex].shots.length;
            shotIndex++
          ) ...[
            if (shotIndex > 0) const SizedBox(height: 12),
            Builder(
              builder: (context) {
                final shot = sceneGroups[groupIndex].shots[shotIndex];
                final position = flatIndex[shot.id] ?? 0;
                final nextShot = position + 1 < shots.length
                    ? shots[position + 1]
                    : null;
                final nextLabel = nextShot == null
                    ? '故事结束'
                    : nextShot.sceneId == shot.sceneId
                    ? '下一个动作 ↓'
                    : '进入下一场故事 ↓';
                final asset = shot.referenceAssetId == null
                    ? null
                    : project.assets[shot.referenceAssetId];
                return _FieldStoryPage(
                  key: ValueKey(shot.id),
                  shot: shot,
                  index: position,
                  total: shots.length,
                  sceneIndex: sceneGroups[groupIndex].sceneIndex,
                  scene: sceneGroups[groupIndex].scene,
                  role: roleMap[shot.roleId],
                  asset: asset,
                  palette: project.colorPalette,
                  nextLabel: nextLabel,
                  onEdit: () => widget.onEditShot(shot),
                  onToggleDone: () => widget.onCheckedChanged(
                    shot,
                    !isPhotoShotCompleted(shot),
                  ),
                  onOpenImage: () => _openReference(context, shot, asset),
                );
              },
            ),
          ],
        ],
        const SizedBox(height: 14),
        Text(
          '故事结束 · 共 ${shots.length} 个动作',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: scheme.onSurfaceVariant,
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _FieldSceneStoryCard extends StatelessWidget {
  const _FieldSceneStoryCard({required this.scene, required this.sceneIndex});

  final PhotoScene scene;
  final int sceneIndex;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final storyBeat = scene.storyBeat.trim();
    final meta = [
      scene.location.trim(),
      scene.time.trim(),
      scene.weather.trim(),
    ].where((item) => item.isNotEmpty).join(' · ');
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            scheme.primary.withValues(alpha: 0.2),
            scheme.surface.withValues(alpha: 0.96),
          ],
        ),
        border: Border.all(color: scheme.primary.withValues(alpha: 0.24)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _ImageChip(
                label: 'STORY ${sceneIndex.toString().padLeft(2, '0')}',
                icon: Icons.auto_stories_outlined,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  meta.isEmpty ? '第 $sceneIndex 场' : meta,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.right,
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 9),
          Text(
            '第 $sceneIndex 场 · ${scene.name}',
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.2,
            ),
          ),
          if (storyBeat.isNotEmpty) ...[
            const SizedBox(height: 10),
            _FieldStoryBeat(
              sceneName: scene.name,
              sceneIndex: sceneIndex,
              text: storyBeat,
            ),
          ],
        ],
      ),
    );
  }
}

class _FieldStoryPage extends StatelessWidget {
  const _FieldStoryPage({
    super.key,
    required this.shot,
    required this.index,
    required this.total,
    required this.sceneIndex,
    required this.scene,
    required this.role,
    required this.asset,
    required this.palette,
    required this.nextLabel,
    required this.onEdit,
    required this.onToggleDone,
    required this.onOpenImage,
  });

  final PhotoShot shot;
  final int index;
  final int total;
  final int sceneIndex;
  final PhotoScene? scene;
  final PhotoRole? role;
  final PhotoAsset? asset;
  final List<String> palette;
  final String nextLabel;
  final VoidCallback onEdit;
  final VoidCallback onToggleDone;
  final VoidCallback onOpenImage;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final completed = isPhotoShotCompleted(shot);
    final accent = photoPaletteColor(palette, index, scheme.primary);
    return Container(
      decoration: BoxDecoration(
        color: scheme.surface,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: completed
              ? const Color(0xFF19A974).withValues(alpha: 0.5)
              : scheme.outlineVariant,
        ),
        boxShadow: Theme.of(context).brightness == Brightness.light
            ? [
                BoxShadow(
                  color: const Color(0xFF17213A).withValues(alpha: 0.08),
                  blurRadius: 24,
                  offset: const Offset(0, 10),
                ),
              ]
            : null,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(13, 12, 8, 0),
            child: Row(
              children: [
                AppPill(
                  label:
                      '动作 ${(index + 1).toString().padLeft(2, '0')} / ${total.toString().padLeft(2, '0')}',
                  color: accent,
                ),
                const SizedBox(width: 7),
                Expanded(
                  child: Text(
                    '第 $sceneIndex 场 · ${scene?.name ?? '当前场景'}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                AppPill(
                  label: completed ? '已完成' : '待完成',
                  color: completed ? const Color(0xFF19A974) : scheme.primary,
                ),
                IconButton(
                  tooltip: '编辑镜头',
                  onPressed: onEdit,
                  constraints: const BoxConstraints.tightFor(
                    width: 36,
                    height: 36,
                  ),
                  padding: EdgeInsets.zero,
                  icon: Icon(
                    Icons.edit_outlined,
                    size: 18,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: AspectRatio(
              aspectRatio: 4 / 3,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: Semantics(
                  button: true,
                  label: asset == null ? '添加镜头例图' : '查看完整镜头例图',
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: asset == null ? onEdit : onOpenImage,
                    child: PhotoReferenceVisual(
                      asset: asset,
                      pose: shot.pose,
                      shotSize: shot.shotSize,
                      angle: shot.angle,
                      palette: palette,
                      showAddHint: asset == null,
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(15, 12, 15, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.person_outline_rounded,
                      size: 16,
                      color: scheme.onSurfaceVariant,
                    ),
                    const SizedBox(width: 5),
                    Expanded(
                      child: Text(
                        role == null
                            ? '出镜模特'
                            : '${role!.name}${role!.gender.trim().isEmpty ? '' : ' · ${role!.gender}'}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                    if (shot.emotion.trim().isNotEmpty)
                      AppPill(
                        label: shot.emotion.trim(),
                        color: accent,
                        icon: Icons.mood_outlined,
                      ),
                  ],
                ),
                const SizedBox(height: 9),
                _FieldInstructionCard(
                  icon: Icons.accessibility_new_rounded,
                  color: accent,
                  label: '模特摆姿',
                  title: photoActionName(shot.pose),
                  meta: '动作类型 · ${photoActionTypeLabel(shot)}',
                  body: photoPoseCue(shot),
                  emphasized: true,
                ),
                const SizedBox(height: 8),
                _FieldInstructionCard(
                  icon: Icons.photo_camera_outlined,
                  color: const Color(0xFFF0713A),
                  label: '摄影师怎么拍',
                  title:
                      '${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm',
                  meta: '建议连拍 ${shot.count} 张',
                  body: photoCameraCue(shot),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(13, 10, 13, 13),
            decoration: BoxDecoration(
              color: scheme.surface,
              border: Border(top: BorderSide(color: scheme.outlineVariant)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(0, 49),
                    backgroundColor: completed ? const Color(0xFF19A974) : null,
                    foregroundColor: completed ? Colors.white : null,
                  ),
                  onPressed: onToggleDone,
                  icon: Icon(
                    completed
                        ? Icons.check_circle_rounded
                        : Icons.check_circle_outline_rounded,
                    size: 20,
                  ),
                  label: Text(
                    completed ? '已完成 · 点击撤销' : '完成本镜',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Text(
                      completed ? '本镜已完成' : '本镜未完成',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const Spacer(),
                    Text(
                      nextLabel,
                      style: TextStyle(
                        color: scheme.primary,
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ImageChip extends StatelessWidget {
  const _ImageChip({required this.label, this.icon});

  final String label;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(maxWidth: 190),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: const Color(0x6B000000),
        borderRadius: BorderRadius.circular(99),
        border: Border.all(color: Colors.white.withValues(alpha: 0.24)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: Colors.white),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 9.8,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FieldInstructionCard extends StatelessWidget {
  const _FieldInstructionCard({
    required this.icon,
    required this.color,
    required this.label,
    required this.title,
    required this.meta,
    required this.body,
    this.emphasized = false,
  });

  final IconData icon;
  final Color color;
  final String label;
  final String title;
  final String meta;
  final String body;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: color.withValues(alpha: emphasized ? 0.1 : 0.065),
        borderRadius: BorderRadius.circular(13),
        border: Border.all(
          color: color.withValues(alpha: emphasized ? 0.26 : 0.18),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 25,
                height: 25,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(icon, size: 14, color: color),
              ),
              const SizedBox(width: 7),
              Text(
                label,
                style: TextStyle(
                  color: color,
                  fontSize: 10.5,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0.2,
                ),
              ),
              const Spacer(),
              Text(
                meta,
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontSize: 9.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            title,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              height: 1.25,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            body,
            style: TextStyle(
              color: emphasized ? scheme.onSurface : scheme.onSurfaceVariant,
              fontSize: 12.3,
              height: 1.48,
              fontWeight: emphasized ? FontWeight.w600 : FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

class _FieldStoryBeat extends StatelessWidget {
  const _FieldStoryBeat({
    required this.sceneName,
    required this.sceneIndex,
    required this.text,
  });

  final String sceneName;
  final int sceneIndex;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () => showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text('第 $sceneIndex 场 · $sceneName'),
          content: SingleChildScrollView(
            child: Text(text, style: const TextStyle(height: 1.6)),
          ),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: const Text('知道了'),
            ),
          ],
        ),
      ),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(
          color: scheme.surfaceContainer.withValues(alpha: 0.62),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 1),
              child: Icon(
                Icons.auto_stories_outlined,
                size: 14,
                color: scheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                '故事 · $text',
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontSize: 11,
                  height: 1.42,
                ),
              ),
            ),
            const SizedBox(width: 4),
            Icon(
              Icons.expand_more_rounded,
              size: 15,
              color: scheme.onSurfaceVariant,
            ),
          ],
        ),
      ),
    );
  }
}

Color photoPaletteColor(List<String> palette, int index, Color fallback) {
  if (palette.isEmpty) return fallback;
  final raw = palette[index % palette.length].replaceFirst('#', '');
  final value = int.tryParse(raw, radix: 16);
  if (value == null) return fallback;
  return Color(raw.length <= 6 ? 0xFF000000 | value : value);
}
