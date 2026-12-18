import 'package:flutter/material.dart';

import '../../../core/widgets/motion.dart';
import '../../../core/widgets/premium_widgets.dart';
import '../../plan/widgets/photo_views.dart';
import '../data/video_plan_models.dart';
import '../utils/video_constants.dart';
import 'video_blocking_stage.dart';

class VideoScriptView extends StatelessWidget {
  const VideoScriptView({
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

  final VideoProjectDoc project;
  final VoidCallback onEditSettings;
  final VoidCallback onAddRole;
  final ValueChanged<VideoRole> onEditRole;
  final ValueChanged<VideoRole> onDeleteRole;
  final VoidCallback onAddScene;
  final ValueChanged<VideoScene> onEditScene;
  final ValueChanged<VideoScene> onDeleteScene;
  final ValueChanged<String> onAddShot;
  final ValueChanged<VideoShot> onEditShot;
  final ValueChanged<VideoShot> onDeleteShot;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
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
                      '故事与视听设定',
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
                    height: 1.7,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
              if (project.mood.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 7,
                  runSpacing: 7,
                  children: [
                    for (final mood in project.mood)
                      AppPill(label: mood, color: scheme.primary),
                  ],
                ),
              ],
              if (project.lightingPlan.isNotEmpty ||
                  project.soundPlan.isNotEmpty) ...[
                const SizedBox(height: 14),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (project.lightingPlan.isNotEmpty)
                      Expanded(
                        child: _PlanNote(
                          icon: Icons.wb_sunny_outlined,
                          title: '灯光',
                          text: project.lightingPlan,
                        ),
                      ),
                    if (project.lightingPlan.isNotEmpty &&
                        project.soundPlan.isNotEmpty)
                      const SizedBox(width: 9),
                    if (project.soundPlan.isNotEmpty)
                      Expanded(
                        child: _PlanNote(
                          icon: Icons.graphic_eq_rounded,
                          title: '声音',
                          text: project.soundPlan,
                        ),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 22),
        SectionTitle(
          title: '角色档案',
          subtitle: '${project.roles.length} 位角色 · 外形、声音与情绪节拍',
          trailing: TextButton.icon(
            onPressed: project.roles.length >= 12 ? null : onAddRole,
            icon: const Icon(Icons.add_rounded, size: 18),
            label: const Text('添加'),
          ),
        ),
        const SizedBox(height: 11),
        SizedBox(
          height: 242,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: project.roles.length,
            separatorBuilder: (_, _) => const SizedBox(width: 11),
            itemBuilder: (context, index) {
              final role = project.roles[index];
              return SizedBox(
                width: 248,
                child: Entrance(
                  delay: Duration(milliseconds: index * 45),
                  child: _VideoRoleCard(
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
          title: '场景与分镜',
          subtitle:
              '${project.scenes.length} 个场景 · ${project.shots.length} 个镜头 · ${formatDuration(project.totalDurationSec)}',
          trailing: TextButton.icon(
            onPressed: project.scenes.length >= 12 ? null : onAddScene,
            icon: const Icon(Icons.add_rounded, size: 18),
            label: const Text('添加场景'),
          ),
        ),
        const SizedBox(height: 11),
        for (
          var sceneIndex = 0;
          sceneIndex < project.scenes.length;
          sceneIndex++
        ) ...[
          if (sceneIndex > 0) const SizedBox(height: 12),
          Entrance(
            delay: Duration(milliseconds: 45 + sceneIndex * 35),
            child: _VideoSceneCard(
              scene: project.scenes[sceneIndex],
              index: sceneIndex,
              shots: [
                for (final shot in project.shots)
                  if (shot.sceneId == project.scenes[sceneIndex].id) shot,
              ],
              roles: roleMap,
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

class _PlanNote extends StatelessWidget {
  const _PlanNote({
    required this.icon,
    required this.title,
    required this.text,
  });

  final IconData icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer.withValues(alpha: 0.68),
        borderRadius: BorderRadius.circular(13),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 15, color: scheme.primary),
              const SizedBox(width: 5),
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 11.5,
                ),
              ),
            ],
          ),
          const SizedBox(height: 5),
          Text(
            text,
            maxLines: 4,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 11,
              height: 1.48,
            ),
          ),
        ],
      ),
    );
  }
}

class _VideoRoleCard extends StatelessWidget {
  const _VideoRoleCard({
    required this.role,
    required this.index,
    required this.onEdit,
    this.onDelete,
  });

  final VideoRole role;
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
            height: 76,
            padding: const EdgeInsets.all(13),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  const Color(0xFF7458F5),
                  Color.lerp(const Color(0xFF7458F5), scheme.tertiary, 0.58)!,
                ],
              ),
            ),
            child: Row(
              children: [
                Container(
                  width: 43,
                  height: 43,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    role.name.isEmpty ? '?' : role.name.characters.first,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: 18,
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
                          color: Colors.white.withValues(alpha: 0.78),
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
                if (onDelete != null)
                  PopupMenuButton<String>(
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
                  if (role.appearance.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    _Line(
                      icon: Icons.face_retouching_natural_outlined,
                      text: role.appearance,
                    ),
                  ],
                  if (role.voiceTone.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    _Line(
                      icon: Icons.record_voice_over_outlined,
                      text: role.voiceTone,
                    ),
                  ],
                  const Spacer(),
                  if (role.wardrobe.isNotEmpty)
                    _Line(
                      icon: Icons.checkroom_outlined,
                      text: role.wardrobe.take(2).join(' / '),
                    ),
                  if (role.props.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    _Line(
                      icon: Icons.category_outlined,
                      text: role.props.take(2).join(' / '),
                    ),
                  ],
                  const SizedBox(height: 7),
                  Text(
                    role.emotionBeats.take(3).join(' → '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.primary,
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                    ),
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

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.text});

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
            style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 11.5),
          ),
        ),
      ],
    );
  }
}

class _VideoSceneCard extends StatelessWidget {
  const _VideoSceneCard({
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

  final VideoScene scene;
  final int index;
  final List<VideoShot> shots;
  final Map<String, VideoRole> roles;
  final List<String> palette;
  final VoidCallback onEditScene;
  final VoidCallback onDeleteScene;
  final VoidCallback onAddShot;
  final ValueChanged<VideoShot> onEditShot;
  final ValueChanged<VideoShot> onDeleteShot;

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
                width: 37,
                height: 37,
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
                    const SizedBox(height: 3),
                    Text(
                      '${scene.location} · ${scene.time}',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              PopupMenuButton<String>(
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
          const SizedBox(height: 11),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              if (scene.intExt.isNotEmpty)
                _SceneTag(icon: Icons.apartment_rounded, text: scene.intExt),
              if (scene.weather.isNotEmpty)
                _SceneTag(icon: Icons.cloud_outlined, text: scene.weather),
              _SceneTag(
                icon: Icons.timer_outlined,
                text: '${scene.durationSec} 秒',
              ),
              _SceneTag(
                icon: Icons.video_library_outlined,
                text: '${shots.length} 镜',
              ),
            ],
          ),
          if (scene.storyBeat.isNotEmpty) ...[
            const SizedBox(height: 11),
            Text(
              scene.storyBeat,
              style: TextStyle(
                color: scheme.onSurfaceVariant,
                fontSize: 12.5,
                height: 1.58,
              ),
            ),
          ],
          if (scene.actionSummary.isNotEmpty) ...[
            const SizedBox(height: 8),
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
                    Icons.directions_run_rounded,
                    size: 16,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      scene.actionSummary,
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                        height: 1.48,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (shots.isNotEmpty) ...[
            const SizedBox(height: 12),
            for (var i = 0; i < shots.length; i++) ...[
              if (i > 0) const SizedBox(height: 8),
              _VideoShotTile(
                shot: shots[i],
                roles: roles,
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

class _SceneTag extends StatelessWidget {
  const _SceneTag({required this.icon, required this.text});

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
              color: scheme.onSurfaceVariant,
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _VideoShotTile extends StatelessWidget {
  const _VideoShotTile({
    required this.shot,
    required this.roles,
    required this.palette,
    required this.onTap,
    required this.onDelete,
  });

  final VideoShot shot;
  final Map<String, VideoRole> roles;
  final List<String> palette;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final accent = photoPaletteColor(palette, 0, scheme.primary);
    final names = shot.roleIds.map((id) => roles[id]?.name ?? '角色').join(' / ');
    return PressScale(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: scheme.surfaceContainer.withValues(alpha: 0.54),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: scheme.outlineVariant.withValues(alpha: 0.62),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.13),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(
                    Icons.video_camera_back_rounded,
                    color: accent,
                    size: 17,
                  ),
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        shot.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${formatDuration(shot.durationSec)} · ${shot.shotSize} · ${shot.cameraAngle} · ${shot.cameraMovement} · ${shot.focalLength}mm',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: scheme.onSurfaceVariant,
                          fontSize: 10.8,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
                AppPill(
                  label: '${shot.completedTakes}/${shot.plannedTakes}',
                  color: shot.checked ? const Color(0xFF19A974) : accent,
                ),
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
            const SizedBox(height: 8),
            Text(
              '$names · ${shot.expression} · ${shot.action}',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: scheme.onSurfaceVariant,
                fontSize: 11.5,
                height: 1.45,
              ),
            ),
            if (shot.dialogue.isNotEmpty) ...[
              const SizedBox(height: 7),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.chat_bubble_outline_rounded,
                      size: 14,
                      color: accent,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        '${roles[shot.dialogue.first.roleId]?.name ?? '角色'}：${shot.dialogue.first.text}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: scheme.onSurface,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    if (shot.dialogue.length > 1)
                      Text(
                        '+${shot.dialogue.length - 1}',
                        style: TextStyle(
                          color: accent,
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class VideoBlockingView extends StatelessWidget {
  const VideoBlockingView({
    super.key,
    required this.project,
    required this.onEditShot,
    required this.onAddShot,
  });

  final VideoProjectDoc project;
  final ValueChanged<VideoShot> onEditShot;
  final ValueChanged<String> onAddShot;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final roleMap = {for (final role in project.roles) role.id: role};
    if (project.shots.isEmpty) {
      return PremiumCard(
        padding: const EdgeInsets.all(26),
        child: Column(
          children: [
            Icon(Icons.view_in_ar_rounded, size: 38, color: scheme.primary),
            const SizedBox(height: 11),
            const Text(
              '还没有可预览的机位',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
            ),
            const SizedBox(height: 6),
            Text(
              '添加镜头并设置机位与角色站位后，这里会生成俯视站位图。',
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PremiumCard(
          padding: const EdgeInsets.all(14),
          backgroundColor: scheme.primary.withValues(alpha: 0.07),
          borderColor: scheme.primary.withValues(alpha: 0.17),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.info_outline_rounded, size: 19, color: scheme.primary),
              const SizedBox(width: 9),
              const Expanded(
                child: Text(
                  '机位站位图按俯视视角展示摄像机位置、视野扇形、角色坐标与朝向。点击任一示意图可进入镜头编辑器调整。',
                  style: TextStyle(fontSize: 12.5, height: 1.55),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 13),
        for (var i = 0; i < project.shots.length; i++) ...[
          if (i > 0) const SizedBox(height: 12),
          Entrance(
            delay: Duration(milliseconds: 35 + i * 32),
            child: _BlockingCard(
              shot: project.shots[i],
              index: i + 1,
              roles: project.roles,
              roleMap: roleMap,
              palette: project.colorPalette,
              onTap: () => onEditShot(project.shots[i]),
            ),
          ),
        ],
      ],
    );
  }
}

class _BlockingCard extends StatelessWidget {
  const _BlockingCard({
    required this.shot,
    required this.index,
    required this.roles,
    required this.roleMap,
    required this.palette,
    required this.onTap,
  });

  final VideoShot shot;
  final int index;
  final List<VideoRole> roles;
  final Map<String, VideoRole> roleMap;
  final List<String> palette;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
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
                      '${index.toString().padLeft(2, '0')} · ${shot.title}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${shot.cameraAngle} · ${shot.cameraMovement} · ${shot.focalLength}mm · FOV ${shot.blocking.fov}°',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.edit_outlined,
                size: 18,
                color: scheme.onSurfaceVariant,
              ),
            ],
          ),
          const SizedBox(height: 11),
          VideoBlockingStage(
            blocking: shot.blocking,
            roles: roles,
            palette: palette,
            height: 200,
          ),
          const SizedBox(height: 11),
          Text(
            shot.cameraPosition,
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 12,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final subject in shot.blocking.subjects)
                AppPill(
                  label:
                      '${roleMap[subject.roleId]?.name ?? '角色'} (${subject.x},${subject.y}) ${subject.facing}',
                  color: scheme.primary,
                ),
            ],
          ),
        ],
      ),
    );
  }
}

enum _VideoFieldFilter { all, pending, done }

class VideoFieldView extends StatefulWidget {
  const VideoFieldView({
    super.key,
    required this.project,
    required this.onEditShot,
    required this.onProgressChanged,
    required this.onCheckedChanged,
  });

  final VideoProjectDoc project;
  final ValueChanged<VideoShot> onEditShot;
  final void Function(VideoShot shot, int completedTakes) onProgressChanged;
  final void Function(VideoShot shot, bool checked) onCheckedChanged;

  @override
  State<VideoFieldView> createState() => _VideoFieldViewState();
}

class _VideoFieldViewState extends State<VideoFieldView> {
  _VideoFieldFilter _filter = _VideoFieldFilter.all;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final project = widget.project;
    final planned = project.plannedShots;
    final completed = project.completedShots;
    final progress = planned == 0
        ? 0.0
        : (completed / planned).clamp(0, 1).toDouble();
    final filtered = project.shots.where((shot) {
      return switch (_filter) {
        _VideoFieldFilter.all => true,
        _VideoFieldFilter.pending =>
          !shot.checked || shot.completedTakes < shot.plannedTakes,
        _VideoFieldFilter.done =>
          shot.checked || shot.completedTakes >= shot.plannedTakes,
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
                    '$completed / $planned 条',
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
                    ? '全部计划镜头已完成，可以进入后期阶段'
                    : '已完成 ${(progress * 100).round()}%，剩余 ${planned - completed} 条计划拍摄',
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
              _FieldFilterButton(
                label: '全部 ${project.shots.length}',
                selected: _filter == _VideoFieldFilter.all,
                onTap: () => setState(() => _filter = _VideoFieldFilter.all),
              ),
              _FieldFilterButton(
                label: '待拍',
                selected: _filter == _VideoFieldFilter.pending,
                onTap: () =>
                    setState(() => _filter = _VideoFieldFilter.pending),
              ),
              _FieldFilterButton(
                label: '已完成',
                selected: _filter == _VideoFieldFilter.done,
                onTap: () => setState(() => _filter = _VideoFieldFilter.done),
              ),
            ],
          ),
        ),
        const SizedBox(height: 13),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 260),
          child: filtered.isEmpty
              ? EmptyState(
                  key: ValueKey('video-empty-${_filter.name}'),
                  icon: Icons.checklist_rounded,
                  title: _filter == _VideoFieldFilter.done
                      ? '还没有完成镜头'
                      : '没有符合条件的镜头',
                  message: '切换筛选条件，或点击镜头调整拍摄计数。',
                )
              : Column(
                  key: ValueKey(
                    'video-field-${_filter.name}-${filtered.length}',
                  ),
                  children: [
                    for (var i = 0; i < filtered.length; i++) ...[
                      if (i > 0) const SizedBox(height: 10),
                      Entrance(
                        delay: Duration(milliseconds: i * 28),
                        child: _VideoFieldCard(
                          shot: filtered[i],
                          scene: sceneMap[filtered[i].sceneId],
                          roles: roleMap,
                          palette: project.colorPalette,
                          onEdit: () => widget.onEditShot(filtered[i]),
                          onTakesChanged: (value) =>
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

class _FieldFilterButton extends StatelessWidget {
  const _FieldFilterButton({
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

class _VideoFieldCard extends StatelessWidget {
  const _VideoFieldCard({
    required this.shot,
    required this.scene,
    required this.roles,
    required this.palette,
    required this.onEdit,
    required this.onTakesChanged,
    required this.onCheckedChanged,
  });

  final VideoShot shot;
  final VideoScene? scene;
  final Map<String, VideoRole> roles;
  final List<String> palette;
  final VoidCallback onEdit;
  final ValueChanged<int> onTakesChanged;
  final ValueChanged<bool> onCheckedChanged;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final completed = shot.checked || shot.completedTakes >= shot.plannedTakes;
    final roleNames = shot.roleIds
        .map((id) => roles[id]?.name ?? '角色')
        .join(' / ');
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
                      shot.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${scene?.name ?? '场景'} · ${formatDuration(shot.durationSec)} · ${shot.shotSize} · ${shot.cameraAngle} · ${shot.cameraMovement}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 10.8,
                      ),
                    ),
                  ],
                ),
              ),
              AppPill(
                label: '${shot.completedTakes}/${shot.plannedTakes}',
                color: completed ? const Color(0xFF19A974) : scheme.primary,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            '$roleNames · ${shot.expression} · ${shot.action}',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            '机位：${shot.cameraPosition}',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 11.5,
              height: 1.45,
            ),
          ),
          if (shot.dialogue.isNotEmpty) ...[
            const SizedBox(height: 8),
            for (final line in shot.dialogue.take(3))
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text(
                  '${roles[line.roleId]?.name ?? '角色'}（${line.emotion}）：${line.text}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: scheme.primary,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    height: 1.4,
                  ),
                ),
              ),
          ],
          if (shot.note.isNotEmpty) ...[
            const SizedBox(height: 5),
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
                  fontSize: 11,
                  height: 1.45,
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              IconButton.outlined(
                tooltip: '减少已完成条数',
                onPressed: shot.completedTakes > 0
                    ? () => onTakesChanged(shot.completedTakes - 1)
                    : null,
                icon: const Icon(Icons.remove_rounded, size: 18),
              ),
              Expanded(
                child: Column(
                  children: [
                    Text(
                      '已完成 ${shot.completedTakes} 条',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: (shot.completedTakes / shot.plannedTakes).clamp(
                          0,
                          1,
                        ),
                        minHeight: 5,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton.filledTonal(
                tooltip: '增加已完成条数',
                onPressed: shot.completedTakes < shot.plannedTakes
                    ? () => onTakesChanged(shot.completedTakes + 1)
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
