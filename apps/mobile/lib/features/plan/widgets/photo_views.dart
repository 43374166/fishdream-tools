import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';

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
    final sceneMap = {for (final scene in project.scenes) scene.id: scene};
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
          title: '场景与镜头',
          subtitle:
              '${project.scenes.length} 个场景 · ${project.shots.length} 个镜头',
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
                palette: project.colorPalette,
                onEditScene: () => onEditScene(project.scenes[sceneIndex]),
                onDeleteScene: () => onDeleteScene(project.scenes[sceneIndex]),
                onAddShot: () => onAddShot(project.scenes[sceneIndex].id),
                onEditShot: onEditShot,
                onDeleteShot: onDeleteShot,
              ),
            ),
          ],
        if (sceneMap.isEmpty) const SizedBox.shrink(),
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
            Text(
              scene.storyBeat,
              style: TextStyle(
                color: scheme.onSurfaceVariant,
                fontSize: 12.5,
                height: 1.6,
              ),
            ),
          ],
          if (scene.light.isNotEmpty) ...[
            const SizedBox(height: 9),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: scheme.surfaceContainer.withValues(alpha: 0.65),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.wb_sunny_outlined,
                    size: 16,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      scene.light,
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                        height: 1.5,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (shots.isNotEmpty) ...[
            const SizedBox(height: 13),
            for (var i = 0; i < shots.length; i++) ...[
              if (i > 0) const SizedBox(height: 8),
              _ScriptShotTile(
                shot: shots[i],
                sequence: shots[i].id,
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
    required this.sequence,
    required this.role,
    required this.palette,
    required this.onTap,
    required this.onDelete,
  });

  final PhotoShot shot;
  final String sequence;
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
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: scheme.surfaceContainer.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: scheme.outlineVariant.withValues(alpha: 0.65),
          ),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 38,
              height: 46,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: accent.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(Icons.photo_camera_rounded, size: 18, color: accent),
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
                          '${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm',
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      if (shot.checked)
                        Icon(
                          Icons.check_circle_rounded,
                          size: 17,
                          color: accent,
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${role?.name ?? '角色'} · ${photoActionName(shot.pose)} · ${shot.movement}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    shot.emotion,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: accent,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (shot.note.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      shot.note,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11,
                        height: 1.45,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 6),
            Column(
              children: [
                AppPill(
                  label: '${shot.doneCount}/${shot.count}',
                  color: accent,
                ),
                const SizedBox(height: 4),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  tooltip: '删除镜头',
                  onPressed: onDelete,
                  icon: Icon(
                    Icons.delete_outline_rounded,
                    size: 17,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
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
    required this.index,
    required this.scene,
    required this.role,
    required this.palette,
    required this.onTap,
  });

  final PhotoShot shot;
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
          Container(
            height: 122,
            padding: const EdgeInsets.all(13),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  base.withValues(alpha: 0.95),
                  Color.lerp(base, scheme.tertiary, 0.42)!,
                ],
              ),
            ),
            child: Stack(
              children: [
                Positioned(
                  right: -20,
                  top: -28,
                  child: Container(
                    width: 88,
                    height: 88,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withValues(alpha: 0.1),
                    ),
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          'SHOT ${index.toString().padLeft(2, '0')}',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.76),
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1,
                          ),
                        ),
                        const Spacer(),
                        if (shot.checked)
                          const Icon(
                            Icons.check_circle_rounded,
                            color: Colors.white,
                            size: 18,
                          ),
                      ],
                    ),
                    const Spacer(),
                    Text(
                      '${shot.shotSize} · ${shot.angle}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${shot.focalLength}mm · ${photoActionName(shot.pose)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.82),
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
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
                Row(
                  children: [
                    Expanded(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(99),
                        child: LinearProgressIndicator(
                          value: shot.count == 0
                              ? 0
                              : (shot.doneCount / shot.count).clamp(0, 1),
                          minHeight: 5,
                          color: base,
                        ),
                      ),
                    ),
                    const SizedBox(width: 7),
                    Text(
                      '${shot.doneCount}/${shot.count}',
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

enum _FieldFilter { all, pending, done }

class PhotoFieldView extends StatefulWidget {
  const PhotoFieldView({
    super.key,
    required this.project,
    required this.onEditShot,
    required this.onProgressChanged,
    required this.onCheckedChanged,
  });

  final PhotoProjectDoc project;
  final ValueChanged<PhotoShot> onEditShot;
  final void Function(PhotoShot shot, int doneCount) onProgressChanged;
  final void Function(PhotoShot shot, bool checked) onCheckedChanged;

  @override
  State<PhotoFieldView> createState() => _PhotoFieldViewState();
}

class _PhotoFieldViewState extends State<PhotoFieldView> {
  _FieldFilter _filter = _FieldFilter.all;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final project = widget.project;
    final progress = project.plannedCount == 0
        ? 0.0
        : (project.doneCount / project.plannedCount).clamp(0, 1).toDouble();
    final filtered = project.shots.where((shot) {
      return switch (_filter) {
        _FieldFilter.all => true,
        _FieldFilter.pending => !shot.checked || shot.doneCount < shot.count,
        _FieldFilter.done => shot.checked || shot.doneCount >= shot.count,
      };
    }).toList();
    final sceneMap = {for (final scene in project.scenes) scene.id: scene};
    final roleMap = {for (final role in project.roles) role.id: role};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(17),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '现场拍摄进度',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  Text(
                    '${project.doneCount} / ${project.plannedCount} 张',
                    style: TextStyle(
                      color: scheme.primary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(value: progress, minHeight: 8),
              ),
              const SizedBox(height: 8),
              Text(
                progress >= 1
                    ? '全部计划镜头已完成，可以收工啦'
                    : '已完成 ${(progress * 100).round()}%，还有 ${project.plannedCount - project.doneCount} 张待拍',
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: scheme.surfaceContainer,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              _FilterButton(
                label: '全部 ${project.shots.length}',
                selected: _filter == _FieldFilter.all,
                onTap: () => setState(() => _filter = _FieldFilter.all),
              ),
              _FilterButton(
                label: '待拍',
                selected: _filter == _FieldFilter.pending,
                onTap: () => setState(() => _filter = _FieldFilter.pending),
              ),
              _FilterButton(
                label: '已完成',
                selected: _filter == _FieldFilter.done,
                onTap: () => setState(() => _filter = _FieldFilter.done),
              ),
            ],
          ),
        ),
        const SizedBox(height: 13),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 260),
          child: filtered.isEmpty
              ? EmptyState(
                  key: ValueKey('empty-${_filter.name}'),
                  icon: Icons.checklist_rounded,
                  title: _filter == _FieldFilter.done ? '还没有完成镜头' : '没有符合条件的镜头',
                  message: '切换筛选条件，或点击镜头调整拍摄进度。',
                )
              : Column(
                  key: ValueKey('list-${_filter.name}-${filtered.length}'),
                  children: [
                    for (var i = 0; i < filtered.length; i++) ...[
                      if (i > 0) const SizedBox(height: 9),
                      Entrance(
                        delay: Duration(milliseconds: i * 28),
                        child: _FieldShotCard(
                          shot: filtered[i],
                          scene: sceneMap[filtered[i].sceneId],
                          role: roleMap[filtered[i].roleId],
                          onEdit: () => widget.onEditShot(filtered[i]),
                          onDoneChanged: (value) =>
                              widget.onProgressChanged(filtered[i], value),
                          onCheckedChanged: (value) =>
                              widget.onCheckedChanged(filtered[i], value),
                        ),
                      ),
                    ],
                  ],
                ),
        ),
      ],
    );
  }
}

class _FilterButton extends StatelessWidget {
  const _FilterButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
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
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: selected ? scheme.surface : Colors.transparent,
            borderRadius: BorderRadius.circular(11),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: selected ? scheme.primary : scheme.onSurfaceVariant,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              fontSize: 12.5,
            ),
          ),
        ),
      ),
    );
  }
}

class _FieldShotCard extends StatelessWidget {
  const _FieldShotCard({
    required this.shot,
    required this.scene,
    required this.role,
    required this.onEdit,
    required this.onDoneChanged,
    required this.onCheckedChanged,
  });

  final PhotoShot shot;
  final PhotoScene? scene;
  final PhotoRole? role;
  final VoidCallback onEdit;
  final ValueChanged<int> onDoneChanged;
  final ValueChanged<bool> onCheckedChanged;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final completed = shot.checked || shot.doneCount >= shot.count;
    return PremiumCard(
      onTap: onEdit,
      padding: const EdgeInsets.all(14),
      borderColor: completed
          ? const Color(0xFF19A974).withValues(alpha: 0.42)
          : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                width: 24,
                height: 24,
                decoration: BoxDecoration(
                  color: completed
                      ? const Color(0xFF19A974)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: completed ? const Color(0xFF19A974) : scheme.outline,
                    width: 1.5,
                  ),
                ),
                child: completed
                    ? const Icon(
                        Icons.check_rounded,
                        size: 16,
                        color: Colors.white,
                      )
                    : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${shot.shotSize} · ${shot.angle} · ${shot.focalLength}mm',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${scene?.name ?? '场景'} · ${role?.name ?? '角色'}',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              AppPill(
                label: '${shot.doneCount}/${shot.count}',
                color: completed ? const Color(0xFF19A974) : scheme.primary,
              ),
            ],
          ),
          const SizedBox(height: 11),
          Text(
            '${photoActionName(shot.pose)} · ${shot.emotion}',
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            shot.action,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 12,
              height: 1.5,
            ),
          ),
          if (shot.note.isNotEmpty) ...[
            const SizedBox(height: 7),
            Container(
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                color: scheme.surfaceContainer.withValues(alpha: 0.65),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                shot.note,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontSize: 11.5,
                  height: 1.45,
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              IconButton.outlined(
                tooltip: '减少已拍张数',
                onPressed: shot.doneCount > 0
                    ? () => onDoneChanged(shot.doneCount - 1)
                    : null,
                icon: const Icon(Icons.remove_rounded, size: 18),
              ),
              Expanded(
                child: Column(
                  children: [
                    Text(
                      '已拍 ${shot.doneCount} 张',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 12.5,
                      ),
                    ),
                    const SizedBox(height: 4),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: (shot.doneCount / shot.count).clamp(0, 1),
                        minHeight: 5,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton.filledTonal(
                tooltip: '增加已拍张数',
                onPressed: shot.doneCount < shot.count
                    ? () => onDoneChanged(shot.doneCount + 1)
                    : null,
                icon: const Icon(Icons.add_rounded, size: 18),
              ),
              const SizedBox(width: 6),
              IconButton(
                tooltip: completed ? '取消完成标记' : '标记完成',
                onPressed: () => onCheckedChanged(!completed),
                icon: Icon(
                  completed
                      ? Icons.check_circle_rounded
                      : Icons.check_circle_outline_rounded,
                  color: completed
                      ? const Color(0xFF19A974)
                      : scheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ],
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
