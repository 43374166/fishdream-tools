import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../../core/widgets/segment_bar.dart';
import '../markdown/data/markdown_import_bridge.dart';
import '../markdown/markdown_document_screen.dart';
import '../markdown/markdown_image_screen.dart';
import '../plan/utils/plan_markdown.dart';
import '../plan/widgets/photo_views.dart';
import '../shared/plan_share_sheet.dart';
import 'data/video_plan_api.dart';
import 'data/video_plan_models.dart';
import 'data/video_plan_offline_store.dart';
import 'utils/video_constants.dart';
import 'widgets/video_role_scene_sheets.dart';
import 'widgets/video_shot_editor_sheet.dart';
import 'widgets/video_views.dart';

enum VideoSyncState { synced, saving, offline, dirty, conflict, error }

enum _VideoWorkspaceView { script, blocking, field }

class VideoPlanWorkspace extends StatefulWidget {
  const VideoPlanWorkspace({
    super.key,
    required this.initialDetail,
    this.initiallyDirty = false,
    this.pendingCreate = false,
    this.cachedBaseProject,
  });

  final VideoProjectDetail initialDetail;
  final bool initiallyDirty;
  final bool pendingCreate;
  final VideoProjectDoc? cachedBaseProject;

  @override
  State<VideoPlanWorkspace> createState() => _VideoPlanWorkspaceState();
}

class _VideoPlanWorkspaceState extends State<VideoPlanWorkspace>
    with WidgetsBindingObserver {
  final VideoPlanApi _api = VideoPlanApi.instance;
  final VideoPlanOfflineStore _offline = VideoPlanOfflineStore.instance;

  late VideoProjectDoc _project = widget.initialDetail.project.normalized();
  late VideoProjectDoc _baseProject =
      widget.cachedBaseProject ?? widget.initialDetail.project;
  late int _revision = widget.initialDetail.revision;
  late String _mode = widget.initialDetail.mode;
  late String _lastEditedBy = widget.initialDetail.lastEditedBy;
  late VideoShareStatus _shareStatus = widget.initialDetail.share;
  late String _createdAt = widget.initialDetail.createdAt;
  late String _updatedAt = widget.initialDetail.updatedAt;
  late bool _pendingCreate = widget.pendingCreate;
  late VideoSyncState _syncState = widget.initiallyDirty
      ? VideoSyncState.dirty
      : VideoSyncState.synced;
  _VideoWorkspaceView _view = _VideoWorkspaceView.script;
  Timer? _syncTimer;
  Future<bool>? _syncFuture;
  Future<void> _persistChain = Future<void>.value();
  int _localVersion = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _syncState != VideoSyncState.synced) {
        _syncNow(silent: true);
      }
    });
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        mounted &&
        _syncState != VideoSyncState.synced) {
      _syncNow(silent: true);
    }
  }

  VideoProjectDetail _detailFromState({
    VideoProjectDoc? project,
    int? revision,
    VideoShareStatus? share,
    String? updatedAt,
  }) {
    return VideoProjectDetail(
      project: project ?? _project,
      revision: revision ?? _revision,
      mode: _mode,
      lastEditedBy: _lastEditedBy,
      share: share ?? _shareStatus,
      createdAt: _createdAt,
      updatedAt: updatedAt ?? _updatedAt,
    );
  }

  void _mutate(VideoProjectDoc Function(VideoProjectDoc current) updater) {
    final next = updater(_project).normalized();
    _localVersion++;
    setState(() {
      _project = next;
      _syncState = VideoSyncState.dirty;
    });
    unawaited(_persistLocal());
    _scheduleSync();
  }

  Future<void> _persistLocal() async {
    _persistChain = _persistChain.catchError((_) {}).then((_) async {
      final project = _project;
      final detail = _detailFromState(
        project: project,
        updatedAt: DateTime.now().toString(),
      );
      await _offline.saveDetail(
        detail,
        dirty: true,
        pendingCreate: _pendingCreate,
        baseProject: _baseProject,
      );
      await _offline.putPending(
        VideoPendingRecord(
          project: project,
          baseRevision: _revision,
          baseProject: _baseProject,
          updatedAt: detail.updatedAt,
          pendingCreate: _pendingCreate,
        ),
      );
    });
    await _persistChain;
  }

  void _scheduleSync() {
    _syncTimer?.cancel();
    _syncTimer = Timer(const Duration(milliseconds: 900), () {
      if (mounted) _syncNow(silent: true);
    });
  }

  Future<bool> _syncNow({bool silent = false, bool overwrite = false}) {
    final active = _syncFuture;
    if (active != null) return active;
    final future = _doSync(
      silent: silent,
      overwrite: overwrite,
    ).whenComplete(() => _syncFuture = null);
    _syncFuture = future;
    return future;
  }

  Future<bool> _doSync({required bool silent, required bool overwrite}) async {
    if (!overwrite) _syncTimer?.cancel();
    final projectToSave = _project;
    final versionAtStart = _localVersion;
    final wasPendingCreate = _pendingCreate;
    if (mounted) setState(() => _syncState = VideoSyncState.saving);
    try {
      final VideoProjectDetail saved;
      if (wasPendingCreate) {
        saved = await _api.createProject(projectToSave);
        await _offline.removeDetail(projectToSave.id);
        await _offline.removePending(projectToSave.id);
        await _offline.removePendingDelete(projectToSave.id);
      } else {
        saved = await _api.updateProject(
          projectToSave.id,
          projectToSave,
          baseRevision: overwrite ? 0 : _revision,
        );
      }
      if (!mounted) return true;
      final changedDuringSync = versionAtStart != _localVersion;
      if (!changedDuringSync) {
        final cleanProject = saved.project.normalized();
        await _persistChain.catchError((_) {});
        await _offline.saveDetail(
          saved,
          dirty: false,
          pendingCreate: false,
          baseProject: cleanProject,
        );
        await _offline.removePending(cleanProject.id);
        if (!mounted) return true;
        setState(() {
          _project = cleanProject;
          _baseProject = cleanProject;
          _revision = saved.revision;
          _mode = saved.mode;
          _lastEditedBy = saved.lastEditedBy;
          _shareStatus = saved.share;
          _createdAt = saved.createdAt;
          _updatedAt = saved.updatedAt;
          _pendingCreate = false;
          _syncState = VideoSyncState.synced;
        });
      } else {
        final serverProject = saved.project.normalized();
        final localProject =
            (wasPendingCreate
                    ? _project.copyWith(id: serverProject.id)
                    : _project)
                .normalized();
        setState(() {
          _project = localProject;
          _baseProject = serverProject;
          _revision = saved.revision;
          _mode = saved.mode;
          _lastEditedBy = saved.lastEditedBy;
          _shareStatus = saved.share;
          _createdAt = saved.createdAt;
          _updatedAt = saved.updatedAt;
          _pendingCreate = false;
          _syncState = VideoSyncState.dirty;
        });
        await _persistLocal();
        _scheduleSync();
      }
      if (!silent) _showMessage('视频策划已同步至云端');
      return true;
    } on ApiException catch (error) {
      if (!mounted) return false;
      if (error.isConflict) {
        setState(() => _syncState = VideoSyncState.conflict);
        _showMessage('云端已有更新版本，请选择采用云端或覆盖');
      } else if (error.isNetworkError || error.statusCode == null) {
        setState(() => _syncState = VideoSyncState.offline);
        if (!silent) _showMessage('当前离线，修改已保存在本机，联网后会自动同步');
      } else {
        setState(() => _syncState = VideoSyncState.error);
        _showMessage(error.message);
      }
      return false;
    } catch (error) {
      if (!mounted) return false;
      setState(() => _syncState = VideoSyncState.error);
      if (!silent) _showMessage(error.toString());
      return false;
    }
  }

  Future<void> _useCloudVersion() async {
    if (_pendingCreate) {
      _showMessage('本地新项目尚未同步到云端');
      return;
    }
    try {
      await _persistChain.catchError((_) {});
      final detail = await _api.getProject(_project.id);
      await _offline.removePending(_project.id);
      await _offline.saveDetail(
        detail,
        dirty: false,
        pendingCreate: false,
        baseProject: detail.project,
      );
      if (!mounted) return;
      setState(() {
        _project = detail.project.normalized();
        _baseProject = _project;
        _revision = detail.revision;
        _mode = detail.mode;
        _lastEditedBy = detail.lastEditedBy;
        _shareStatus = detail.share;
        _createdAt = detail.createdAt;
        _updatedAt = detail.updatedAt;
        _syncState = VideoSyncState.synced;
      });
      _showMessage('已采用云端最新版本');
    } catch (error) {
      _showMessage(error.toString());
    }
  }

  Future<void> _openShare() async {
    if (_syncState != VideoSyncState.synced) {
      final synced = await _syncNow(silent: true);
      if (!synced) {
        _showMessage('请先同步本地修改或解决版本冲突后再分享');
        return;
      }
    }
    if (!mounted) return;
    final projectId = _project.id;
    await AppBottomSheet.show<void>(
      context: context,
      builder: (_) => PlanShareSheet(
        title: _project.title,
        onGenerate: (expiresInSeconds, allowReadOriginal) async {
          final result = await _api.shareProject(
            projectId,
            expiresInSeconds: expiresInSeconds,
            allowReadOriginal: allowReadOriginal,
          );
          final nextStatus = VideoShareStatus(
            enabled: true,
            expiresAt: result.expiresAt,
            allowReadOriginal: allowReadOriginal,
          );
          if (mounted) {
            setState(() => _shareStatus = nextStatus);
            await _offline.saveDetail(
              _detailFromState(share: nextStatus),
              dirty: false,
              pendingCreate: false,
              baseProject: _baseProject,
            );
          }
          return PlanShareLinks(
            readUrl: result.readUrl,
            collabUrl: result.collabUrl,
            readQrContent: result.readQrContent,
            collabQrContent: result.collabQrContent,
            allowReadOriginal: result.allowReadOriginal,
            expiresAt: result.expiresAt,
          );
        },
      ),
    );
  }

  void _importPlanMarkdown({required bool document}) {
    final markdown = buildVideoPlanMarkdown(_project);
    if (document) {
      pushPremium(
        context,
        MarkdownDocumentScreen(
          initialMarkdown: markdown,
          importedFrom: _project.title,
          showBackButton: true,
        ),
      );
      return;
    }
    requestMarkdownImageImport(markdown: markdown, source: _project.title);
    pushPremium(
      context,
      MarkdownImageScreen(
        initialMarkdown: markdown,
        importedFrom: _project.title,
        showBackButton: true,
      ),
    );
  }

  Future<void> _openProjectSettings() async {
    final updated = await AppBottomSheet.show<VideoProjectDoc>(
      context: context,
      builder: (_) => VideoProjectSettingsSheet(project: _project),
    );
    if (updated != null) _mutate((_) => updated);
  }

  Future<void> _addRole() async {
    final role = await AppBottomSheet.show<VideoRole>(
      context: context,
      builder: (_) => const VideoRoleEditorSheet(),
    );
    if (role != null) {
      _mutate((current) => current.copyWith(roles: [...current.roles, role]));
    }
  }

  Future<void> _editRole(VideoRole role) async {
    final updated = await AppBottomSheet.show<VideoRole>(
      context: context,
      builder: (_) => VideoRoleEditorSheet(initial: role),
    );
    if (updated != null) {
      _mutate(
        (current) => current.copyWith(
          roles: [
            for (final item in current.roles)
              if (item.id == role.id) updated else item,
          ],
        ),
      );
    }
  }

  Future<void> _deleteRole(VideoRole role) async {
    if (_project.roles.length <= 1) {
      _showMessage('至少保留一个角色');
      return;
    }
    if (_project.shots.any((shot) => shot.roleIds.contains(role.id))) {
      _showMessage('仍有镜头引用该角色，请先修改相关镜头');
      return;
    }
    if (await _confirm('删除角色「${role.name}」？', '删除后无法恢复。') != true) {
      return;
    }
    _mutate(
      (current) => current.copyWith(
        roles: current.roles.where((item) => item.id != role.id).toList(),
      ),
    );
  }

  Future<void> _addScene() async {
    final scene = await AppBottomSheet.show<VideoScene>(
      context: context,
      builder: (_) => const VideoSceneEditorSheet(),
    );
    if (scene != null) {
      _mutate(
        (current) => current.copyWith(scenes: [...current.scenes, scene]),
      );
    }
  }

  Future<void> _editScene(VideoScene scene) async {
    final updated = await AppBottomSheet.show<VideoScene>(
      context: context,
      builder: (_) => VideoSceneEditorSheet(initial: scene),
    );
    if (updated != null) {
      _mutate(
        (current) => current.copyWith(
          scenes: [
            for (final item in current.scenes)
              if (item.id == scene.id) updated else item,
          ],
        ),
      );
    }
  }

  Future<void> _deleteScene(VideoScene scene) async {
    if (_project.scenes.length <= 1) {
      _showMessage('至少保留一个场景');
      return;
    }
    if (_project.shots.any((shot) => shot.sceneId == scene.id)) {
      _showMessage('该场景下仍有镜头，请先删除或修改镜头');
      return;
    }
    if (await _confirm('删除场景「${scene.name}」？', '删除后无法恢复。') != true) {
      return;
    }
    _mutate(
      (current) => current.copyWith(
        scenes: current.scenes.where((item) => item.id != scene.id).toList(),
      ),
    );
  }

  Future<void> _addShot([String? sceneId]) async {
    if (_project.shots.length >= 60) {
      _showMessage('单个视频项目最多支持 60 个镜头');
      return;
    }
    final shot = await AppBottomSheet.show<VideoShot>(
      context: context,
      builder: (_) => VideoShotEditorSheet(
        roles: _project.roles,
        scenes: _project.scenes,
        defaultSceneId: sceneId,
      ),
    );
    if (shot != null) {
      _mutate((current) => current.copyWith(shots: [...current.shots, shot]));
    }
  }

  Future<void> _editShot(VideoShot shot) async {
    final updated = await AppBottomSheet.show<VideoShot>(
      context: context,
      builder: (_) => VideoShotEditorSheet(
        initial: shot,
        roles: _project.roles,
        scenes: _project.scenes,
      ),
    );
    if (updated != null) {
      _mutate(
        (current) => current.copyWith(
          shots: [
            for (final item in current.shots)
              if (item.id == shot.id) updated else item,
          ],
        ),
      );
    }
  }

  Future<void> _deleteShot(VideoShot shot) async {
    if (await _confirm('删除这个视频镜头？', '删除后无法恢复。') != true) return;
    _mutate(
      (current) => current.copyWith(
        shots: current.shots.where((item) => item.id != shot.id).toList(),
      ),
    );
  }

  void _updateShot(VideoShot shot, VideoShot Function(VideoShot) updater) {
    _mutate(
      (current) => current.copyWith(
        shots: [
          for (final item in current.shots)
            if (item.id == shot.id) updater(item) else item,
        ],
      ),
    );
  }

  void _changeCompletedTakes(VideoShot shot, int completed) {
    _updateShot(
      shot,
      (item) => item.copyWith(
        completedTakes: completed.clamp(0, item.plannedTakes),
        checked: completed >= item.plannedTakes ? true : item.checked,
      ),
    );
  }

  void _changeChecked(VideoShot shot, bool checked) {
    _updateShot(
      shot,
      (item) => item.copyWith(
        checked: checked,
        completedTakes: checked ? item.plannedTakes : item.completedTakes,
      ),
    );
  }

  Future<bool?> _confirm(String title, String content) {
    return showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(title),
        content: Text(content),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('确认'),
          ),
        ],
      ),
    );
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final syncMeta = _syncMeta(_syncState);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: () => Navigator.of(context).pop(true),
          icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 19),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_project.title, maxLines: 1, overflow: TextOverflow.ellipsis),
            Text(
              '版本 $_revision · ${formatDuration(_project.totalDurationSec)} · 自动保存',
              style: TextStyle(
                fontSize: 10.5,
                color: scheme.onSurfaceVariant,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
        actions: [
          PressScale(
            onTap: _syncState == VideoSyncState.synced
                ? null
                : () => _syncNow(),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: AppPill(
                label: syncMeta.$1,
                color: syncMeta.$2,
                icon: syncMeta.$3,
              ),
            ),
          ),
          IconButton(
            tooltip: '分享视频策划',
            onPressed: _openShare,
            icon: const Icon(Icons.ios_share_rounded, size: 21),
          ),
          PopupMenuButton<String>(
            onSelected: (value) {
              if (value == 'mdImage') {
                _importPlanMarkdown(document: false);
              }
              if (value == 'mdDocument') {
                _importPlanMarkdown(document: true);
              }
              if (value == 'settings') _openProjectSettings();
              if (value == 'sync') _syncNow();
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'mdImage', child: Text('导入 MD 转图')),
              PopupMenuItem(value: 'mdDocument', child: Text('导入 MD 转文档')),
              PopupMenuDivider(),
              PopupMenuItem(value: 'settings', child: Text('项目设定')),
              PopupMenuItem(value: 'sync', child: Text('立即同步')),
            ],
          ),
        ],
      ),
      body: PageBackdrop(
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 0),
              sliver: SliverToBoxAdapter(
                child: Entrance(
                  child: _VideoHero(
                    project: _project,
                    shareEnabled: _shareStatus.enabled,
                    onImportMarkdownImage: () =>
                        _importPlanMarkdown(document: false),
                    onImportMarkdownDocument: () =>
                        _importPlanMarkdown(document: true),
                  ),
                ),
              ),
            ),
            if (_syncState == VideoSyncState.conflict)
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: _VideoConflictBanner(
                    onUseCloud: _useCloudVersion,
                    onOverwrite: () => _syncNow(overwrite: true),
                  ),
                ),
              )
            else if (_syncState == VideoSyncState.offline)
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: _VideoOfflineNotice(onRetry: () => _syncNow()),
                ),
              ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
              sliver: SliverToBoxAdapter(
                child: Entrance(
                  delay: const Duration(milliseconds: 60),
                  child: _ViewSwitcher(
                    view: _view,
                    onChanged: (value) => setState(() => _view = value),
                  ),
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 36),
              sliver: SliverToBoxAdapter(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 300),
                  switchInCurve: Curves.easeOutCubic,
                  switchOutCurve: Curves.easeInCubic,
                  transitionBuilder: (child, animation) => FadeTransition(
                    opacity: animation,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0.03, 0),
                        end: Offset.zero,
                      ).animate(animation),
                      child: child,
                    ),
                  ),
                  child: KeyedSubtree(
                    key: ValueKey(_view),
                    child: switch (_view) {
                      _VideoWorkspaceView.script => VideoScriptView(
                        project: _project,
                        onEditSettings: _openProjectSettings,
                        onAddRole: _addRole,
                        onEditRole: _editRole,
                        onDeleteRole: _deleteRole,
                        onAddScene: _addScene,
                        onEditScene: _editScene,
                        onDeleteScene: _deleteScene,
                        onAddShot: _addShot,
                        onEditShot: _editShot,
                        onDeleteShot: _deleteShot,
                      ),
                      _VideoWorkspaceView.blocking => VideoBlockingView(
                        project: _project,
                        onEditShot: _editShot,
                        onAddShot: _addShot,
                      ),
                      _VideoWorkspaceView.field => VideoFieldView(
                        project: _project,
                        onEditShot: _editShot,
                        onProgressChanged: _changeCompletedTakes,
                        onCheckedChanged: _changeChecked,
                      ),
                    },
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _VideoHero extends StatelessWidget {
  const _VideoHero({
    required this.project,
    required this.shareEnabled,
    required this.onImportMarkdownImage,
    required this.onImportMarkdownDocument,
  });

  final VideoProjectDoc project;
  final bool shareEnabled;
  final VoidCallback onImportMarkdownImage;
  final VoidCallback onImportMarkdownDocument;

  @override
  Widget build(BuildContext context) {
    final planned = project.plannedShots;
    final completed = project.completedShots;
    final progress = planned == 0
        ? 0.0
        : (completed / planned).clamp(0, 1).toDouble();
    return Container(
      padding: const EdgeInsets.all(19),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(23),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF42308F), Color(0xFF855DF6)],
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF6F54F5).withValues(alpha: 0.26),
            blurRadius: 28,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _HeroChip(label: project.videoType),
              const SizedBox(width: 7),
              _HeroChip(label: aspectRatioLabel(project.aspectRatio)),
              const Spacer(),
              if (shareEnabled)
                const _HeroChip(icon: Icons.link_rounded, label: '分享中'),
            ],
          ),
          const SizedBox(height: 13),
          Text(
            project.title,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 21,
              fontWeight: FontWeight.w800,
              height: 1.25,
              letterSpacing: -0.4,
            ),
          ),
          if (project.storyPremise.trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              project.storyPremise,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.8),
                fontSize: 12.5,
                height: 1.55,
              ),
            ),
          ],
          const SizedBox(height: 14),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              _HeroChip(icon: Icons.eco_outlined, label: project.season),
              _HeroChip(icon: Icons.cloud_outlined, label: project.weather),
              _HeroChip(
                icon: Icons.schedule_rounded,
                label: project.timePeriod,
              ),
              _HeroChip(
                icon: Icons.timer_outlined,
                label: formatDuration(project.totalDurationSec),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              for (var i = 0; i < project.colorPalette.length && i < 5; i++)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Container(
                    width: 18,
                    height: 18,
                    decoration: BoxDecoration(
                      color: photoPaletteColor(
                        project.colorPalette,
                        i,
                        Colors.white,
                      ),
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.65),
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
              const Spacer(),
              Text(
                '现场进度 $completed/$planned 条',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.82),
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 6,
              color: Colors.white,
              backgroundColor: Colors.white.withValues(alpha: 0.18),
            ),
          ),
          const SizedBox(height: 13),
          Row(
            children: [
              Expanded(
                child: _VideoHeroImportButton(
                  icon: Icons.auto_awesome_mosaic_outlined,
                  label: '导入转图',
                  onTap: onImportMarkdownImage,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _VideoHeroImportButton(
                  icon: Icons.description_outlined,
                  label: '导入文档',
                  onTap: onImportMarkdownDocument,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _VideoHeroImportButton extends StatelessWidget {
  const _VideoHeroImportButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return PressScale(
      onTap: onTap,
      child: Container(
        height: 40,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: Colors.white),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HeroChip extends StatelessWidget {
  const _HeroChip({this.icon, required this.label});

  final IconData? icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(9),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: Colors.white70),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _ViewSwitcher extends StatelessWidget {
  const _ViewSwitcher({required this.view, required this.onChanged});

  final _VideoWorkspaceView view;
  final ValueChanged<_VideoWorkspaceView> onChanged;

  @override
  Widget build(BuildContext context) {
    return AnimatedSegmentBar<_VideoWorkspaceView>(
      value: view,
      onChanged: onChanged,
      fontSize: 12.5,
      options: const [
        SegmentOption(
          value: _VideoWorkspaceView.script,
          label: '剧本',
          icon: Icons.article_outlined,
        ),
        SegmentOption(
          value: _VideoWorkspaceView.blocking,
          label: '机位站位',
          icon: Icons.view_in_ar_rounded,
        ),
        SegmentOption(
          value: _VideoWorkspaceView.field,
          label: '现场执行',
          icon: Icons.checklist_rounded,
        ),
      ],
    );
  }
}

class _VideoConflictBanner extends StatelessWidget {
  const _VideoConflictBanner({
    required this.onUseCloud,
    required this.onOverwrite,
  });

  final VoidCallback onUseCloud;
  final VoidCallback onOverwrite;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFA928).withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: const Color(0xFFFFA928).withValues(alpha: 0.34),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(
                Icons.sync_problem_rounded,
                color: Color(0xFFF08C00),
                size: 19,
              ),
              SizedBox(width: 8),
              Expanded(
                child: Text(
                  '云端版本与本地修改冲突',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                ),
              ),
            ],
          ),
          const SizedBox(height: 5),
          Text(
            '本地修改已保留。可以加载云端版本，或用本地版本覆盖云端。',
            style: TextStyle(
              color: scheme.onSurfaceVariant,
              fontSize: 12,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: onUseCloud,
                  child: const Text('采用云端'),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: FilledButton(
                  onPressed: onOverwrite,
                  child: const Text('覆盖云端'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _VideoOfflineNotice extends StatelessWidget {
  const _VideoOfflineNotice({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      decoration: BoxDecoration(
        color: scheme.primary.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: scheme.primary.withValues(alpha: 0.16)),
      ),
      child: Row(
        children: [
          Icon(Icons.cloud_off_rounded, size: 19, color: scheme.primary),
          const SizedBox(width: 9),
          const Expanded(
            child: Text(
              '当前离线，修改已保存在本机，联网后会自动同步',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
          TextButton(onPressed: onRetry, child: const Text('重试')),
        ],
      ),
    );
  }
}

(String, Color, IconData) _syncMeta(VideoSyncState state) {
  return switch (state) {
    VideoSyncState.synced => (
      '已同步',
      const Color(0xFF19A974),
      Icons.cloud_done_rounded,
    ),
    VideoSyncState.saving => (
      '同步中',
      const Color(0xFF7458F5),
      Icons.cloud_upload_rounded,
    ),
    VideoSyncState.offline => (
      '离线',
      const Color(0xFF8A94A8),
      Icons.cloud_off_rounded,
    ),
    VideoSyncState.dirty => (
      '待同步',
      const Color(0xFFF08C00),
      Icons.cloud_queue_rounded,
    ),
    VideoSyncState.conflict => (
      '冲突',
      const Color(0xFFE05286),
      Icons.sync_problem_rounded,
    ),
    VideoSyncState.error => (
      '同步失败',
      const Color(0xFFD14343),
      Icons.error_outline_rounded,
    ),
  };
}
