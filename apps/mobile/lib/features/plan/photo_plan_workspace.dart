import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import '../../core/widgets/segment_bar.dart';
import '../markdown/data/markdown_import_bridge.dart';
import '../markdown/markdown_document_screen.dart';
import '../markdown/markdown_image_screen.dart';
import '../shared/plan_share_sheet.dart';
import 'data/photo_plan_api.dart';
import 'data/photo_plan_models.dart';
import 'data/photo_plan_offline_store.dart';
import 'utils/plan_markdown.dart';
import 'widgets/photo_editor_sheets.dart';
import 'widgets/photo_views.dart';

enum PhotoSyncState { synced, saving, offline, dirty, conflict, error }

enum _PhotoWorkspaceView { script, storyboard, field }

class PhotoPlanWorkspace extends StatefulWidget {
  const PhotoPlanWorkspace({
    super.key,
    required this.initialDetail,
    this.initiallyDirty = false,
    this.pendingCreate = false,
    this.cachedBaseProject,
  });

  final PhotoProjectDetail initialDetail;
  final bool initiallyDirty;
  final bool pendingCreate;
  final PhotoProjectDoc? cachedBaseProject;

  @override
  State<PhotoPlanWorkspace> createState() => _PhotoPlanWorkspaceState();
}

class _PhotoPlanWorkspaceState extends State<PhotoPlanWorkspace>
    with WidgetsBindingObserver {
  final PhotoPlanApi _api = PhotoPlanApi.instance;
  final PhotoPlanOfflineStore _offline = PhotoPlanOfflineStore.instance;

  late PhotoProjectDoc _project = widget.initialDetail.project.normalized();
  late PhotoProjectDoc _baseProject =
      widget.cachedBaseProject ?? widget.initialDetail.project;
  late int _revision = widget.initialDetail.revision;
  late String _mode = widget.initialDetail.mode;
  late String _lastEditedBy = widget.initialDetail.lastEditedBy;
  late PhotoShareStatus _shareStatus = widget.initialDetail.share;
  late String _createdAt = widget.initialDetail.createdAt;
  late String _updatedAt = widget.initialDetail.updatedAt;
  late bool _pendingCreate = widget.pendingCreate;
  late PhotoSyncState _syncState = widget.initiallyDirty
      ? PhotoSyncState.dirty
      : PhotoSyncState.synced;
  _PhotoWorkspaceView _view = _PhotoWorkspaceView.script;
  Timer? _syncTimer;
  Future<bool>? _syncFuture;
  Future<void> _persistChain = Future<void>.value();
  int _localVersion = 0;
  bool _wasModifiedDuringSync = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _syncState != PhotoSyncState.synced) {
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
        _syncState != PhotoSyncState.synced) {
      _syncNow(silent: true);
    }
  }

  PhotoProjectDetail _detailFromState({
    PhotoProjectDoc? project,
    int? revision,
    PhotoShareStatus? share,
    String? updatedAt,
  }) {
    return PhotoProjectDetail(
      project: project ?? _project,
      revision: revision ?? _revision,
      mode: _mode,
      lastEditedBy: _lastEditedBy,
      share: share ?? _shareStatus,
      createdAt: _createdAt,
      updatedAt: updatedAt ?? _updatedAt,
    );
  }

  void _mutate(PhotoProjectDoc Function(PhotoProjectDoc current) updater) {
    final next = updater(_project).normalized();
    _localVersion++;
    _wasModifiedDuringSync = true;
    setState(() {
      _project = next;
      _syncState = PhotoSyncState.dirty;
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
        PhotoPendingRecord(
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
    if (mounted) {
      setState(() => _syncState = PhotoSyncState.saving);
    }
    try {
      final PhotoProjectDetail saved;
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
          _syncState = PhotoSyncState.synced;
        });
        _wasModifiedDuringSync = false;
      } else {
        final serverProject = saved.project.normalized();
        final localProject =
            (wasPendingCreate
                    ? _project.copyWith(id: serverProject.id)
                    : _project)
                .normalized();
        final revision = saved.revision;
        final baseProject = serverProject;
        setState(() {
          _project = localProject;
          _baseProject = baseProject;
          _revision = revision;
          _mode = saved.mode;
          _lastEditedBy = saved.lastEditedBy;
          _shareStatus = saved.share;
          _createdAt = saved.createdAt;
          _updatedAt = saved.updatedAt;
          _pendingCreate = false;
          _syncState = PhotoSyncState.dirty;
        });
        await _persistLocal();
        _scheduleSync();
      }
      if (!silent) _showMessage('拍摄策划已同步至云端');
      return true;
    } on ApiException catch (error) {
      if (!mounted) return false;
      if (error.isConflict) {
        setState(() => _syncState = PhotoSyncState.conflict);
        _showMessage('云端已有更新版本，请选择采用云端或覆盖');
      } else if (error.isNetworkError || error.statusCode == null) {
        setState(() => _syncState = PhotoSyncState.offline);
        if (!silent) {
          _showMessage('当前离线，修改已保存在本机，联网后会自动同步');
        }
      } else {
        setState(() => _syncState = PhotoSyncState.error);
        _showMessage(error.message);
      }
      return false;
    } catch (error) {
      if (!mounted) return false;
      setState(() => _syncState = PhotoSyncState.error);
      if (!silent) _showMessage(error.toString());
      return false;
    } finally {
      if (mounted &&
          _syncState == PhotoSyncState.saving &&
          _wasModifiedDuringSync &&
          versionAtStart != _localVersion) {
        _scheduleSync();
      }
    }
  }

  Future<void> _useCloudVersion() async {
    if (_pendingCreate) {
      _showMessage('本地新项目尚未同步到云端，无法采用云端版本');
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
        _syncState = PhotoSyncState.synced;
        _wasModifiedDuringSync = false;
      });
      _showMessage('已采用云端最新版本');
    } catch (error) {
      _showMessage(error.toString());
    }
  }

  Future<void> _openShare() async {
    if (_syncState != PhotoSyncState.synced) {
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
          final nextStatus = PhotoShareStatus(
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

  Future<PhotoProjectDoc?> _editProjectSettings() async {
    return AppBottomSheet.show<PhotoProjectDoc>(
      context: context,
      builder: (_) => PhotoProjectSettingsSheet(project: _project),
    );
  }

  void _importPlanMarkdown({required bool document}) {
    final markdown = buildPhotoPlanMarkdown(_project);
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
    final updated = await _editProjectSettings();
    if (updated != null) {
      _mutate((_) => updated);
    }
  }

  Future<void> _addRole() async {
    final role = await AppBottomSheet.show<PhotoRole>(
      context: context,
      builder: (_) => const PhotoRoleEditorSheet(),
    );
    if (role != null) {
      _mutate((current) => current.copyWith(roles: [...current.roles, role]));
    }
  }

  Future<void> _editRole(PhotoRole role) async {
    final updated = await AppBottomSheet.show<PhotoRole>(
      context: context,
      builder: (_) => PhotoRoleEditorSheet(initial: role),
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

  Future<void> _deleteRole(PhotoRole role) async {
    if (_project.roles.length <= 1) {
      _showMessage('至少保留一个角色');
      return;
    }
    if (_project.shots.any((shot) => shot.roleId == role.id)) {
      _showMessage('仍有镜头引用该角色，请先修改相关镜头');
      return;
    }
    if (await _confirm('删除角色「${role.name}」？', '删除后无法恢复，该项目仍保留在本地历史中。') !=
        true) {
      return;
    }
    _mutate(
      (current) => current.copyWith(
        roles: current.roles.where((item) => item.id != role.id).toList(),
      ),
    );
  }

  Future<void> _addScene() async {
    final scene = await AppBottomSheet.show<PhotoScene>(
      context: context,
      builder: (_) => const PhotoSceneEditorSheet(),
    );
    if (scene != null) {
      _mutate(
        (current) => current.copyWith(scenes: [...current.scenes, scene]),
      );
    }
  }

  Future<void> _editScene(PhotoScene scene) async {
    final updated = await AppBottomSheet.show<PhotoScene>(
      context: context,
      builder: (_) => PhotoSceneEditorSheet(initial: scene),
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

  Future<void> _deleteScene(PhotoScene scene) async {
    if (_project.scenes.length <= 1) {
      _showMessage('至少保留一个场景');
      return;
    }
    if (_project.shots.any((shot) => shot.sceneId == scene.id)) {
      _showMessage('该场景下仍有镜头，请先删除或移动镜头');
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
    if (_project.roles.isEmpty || _project.scenes.isEmpty) {
      _showMessage('请先添加角色和场景');
      return;
    }
    if (_project.shots.length >= 120) {
      _showMessage('单个项目最多支持 120 个镜头');
      return;
    }
    final shot = await AppBottomSheet.show<PhotoShot>(
      context: context,
      builder: (_) => PhotoShotEditorSheet(
        roles: _project.roles,
        scenes: _project.scenes,
        defaultSceneId: sceneId,
        assets: _project.assets,
        palette: _project.colorPalette,
        onUploadReference: _uploadReferenceImage,
      ),
    );
    if (shot != null) {
      _mutate((current) => current.copyWith(shots: [...current.shots, shot]));
    }
  }

  Future<void> _editShot(PhotoShot shot) async {
    final updated = await AppBottomSheet.show<PhotoShot>(
      context: context,
      builder: (_) => PhotoShotEditorSheet(
        initial: shot,
        roles: _project.roles,
        scenes: _project.scenes,
        assets: _project.assets,
        palette: _project.colorPalette,
        onUploadReference: _uploadReferenceImage,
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

  Future<void> _deleteShot(PhotoShot shot) async {
    if (await _confirm('删除这个镜头？', '删除后可在同步前继续编辑其他镜头，但该镜头本身无法恢复。') != true) {
      return;
    }
    _mutate(
      (current) => current.copyWith(
        shots: current.shots.where((item) => item.id != shot.id).toList(),
      ),
    );
  }

  void _updateShot(PhotoShot shot, PhotoShot Function(PhotoShot) updater) {
    _mutate(
      (current) => current.copyWith(
        shots: [
          for (final item in current.shots)
            if (item.id == shot.id) updater(item) else item,
        ],
      ),
    );
  }

  void _changeShotChecked(PhotoShot shot, bool checked) {
    _updateShot(
      shot,
      (item) =>
          item.copyWith(checked: checked, doneCount: checked ? item.count : 0),
    );
  }

  Future<PhotoAsset?> _uploadReferenceImage({
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
  }) async {
    if (_pendingCreate || _syncState != PhotoSyncState.synced) {
      if (_syncState == PhotoSyncState.conflict) {
        throw const ApiException('项目存在版本冲突，请先处理冲突再上传例图');
      }
      final synced = await _syncNow(silent: true);
      if (!synced) {
        throw const ApiException('请先联网同步当前策划，再上传例图');
      }
    }
    final result = await _api.uploadAsset(
      _project.id,
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
    );
    if (!mounted) return result.asset;
    final nextProject = _project.copyWith(
      assets: {..._project.assets, result.asset.id: result.asset},
    );
    final nextBase = _baseProject.copyWith(
      assets: {..._baseProject.assets, result.asset.id: result.asset},
    );
    await _persistChain.catchError((_) {});
    if (!mounted) return result.asset;
    setState(() {
      _project = nextProject;
      _baseProject = nextBase;
      _revision = result.revision;
      _updatedAt = result.updatedAt;
      _pendingCreate = false;
      _syncState = PhotoSyncState.synced;
    });
    try {
      await _offline.saveDetail(
        _detailFromState(
          project: nextProject,
          revision: result.revision,
          updatedAt: result.updatedAt,
        ),
        dirty: false,
        pendingCreate: false,
        baseProject: nextBase,
      );
    } catch (_) {
      // The upload is already safe on the server; a cache write failure should
      // not turn it into a visible upload failure.
    }
    return result.asset;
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
    final focusedField = _view == _PhotoWorkspaceView.field;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: '返回策划列表',
          onPressed: () => Navigator.of(context).pop(true),
          icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 19),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_project.title, maxLines: 1, overflow: TextOverflow.ellipsis),
            Text(
              '版本 $_revision · 自动保存',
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
            onTap: _syncState == PhotoSyncState.synced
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
            tooltip: '分享策划',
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
            if (!focusedField)
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 8, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: Entrance(
                    child: _WorkspaceHero(
                      project: _project,
                      shareStatus: _shareStatus,
                      updatedAt: _updatedAt,
                      onImportMarkdownImage: () =>
                          _importPlanMarkdown(document: false),
                      onImportMarkdownDocument: () =>
                          _importPlanMarkdown(document: true),
                    ),
                  ),
                ),
              ),
            if (_syncState == PhotoSyncState.conflict) ...[
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: _ConflictBanner(
                    onUseCloud: _useCloudVersion,
                    onOverwrite: () => _syncNow(overwrite: true),
                  ),
                ),
              ),
            ] else if (_syncState == PhotoSyncState.offline) ...[
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: _OfflineNotice(onRetry: () => _syncNow()),
                ),
              ),
            ],
            SliverPadding(
              padding: EdgeInsets.fromLTRB(
                18,
                focusedField ? 8 : 16,
                18,
                focusedField ? 10 : 14,
              ),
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
              padding: EdgeInsets.fromLTRB(18, 0, 18, focusedField ? 12 : 36),
              sliver: SliverToBoxAdapter(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 300),
                  switchInCurve: Curves.easeOutCubic,
                  switchOutCurve: Curves.easeInCubic,
                  transitionBuilder: (child, animation) {
                    return FadeTransition(
                      opacity: animation,
                      child: SlideTransition(
                        position: Tween<Offset>(
                          begin: const Offset(0.03, 0),
                          end: Offset.zero,
                        ).animate(animation),
                        child: child,
                      ),
                    );
                  },
                  child: KeyedSubtree(
                    key: ValueKey(_view),
                    child: switch (_view) {
                      _PhotoWorkspaceView.script => PhotoScriptView(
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
                      _PhotoWorkspaceView.storyboard => PhotoStoryboardView(
                        project: _project,
                        onEditShot: _editShot,
                        onAddShot: _addShot,
                      ),
                      _PhotoWorkspaceView.field => PhotoFieldView(
                        project: _project,
                        onEditShot: _editShot,
                        onCheckedChanged: _changeShotChecked,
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

class _WorkspaceHero extends StatelessWidget {
  const _WorkspaceHero({
    required this.project,
    required this.shareStatus,
    required this.updatedAt,
    required this.onImportMarkdownImage,
    required this.onImportMarkdownDocument,
  });

  final PhotoProjectDoc project;
  final PhotoShareStatus shareStatus;
  final String updatedAt;
  final VoidCallback onImportMarkdownImage;
  final VoidCallback onImportMarkdownDocument;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final progress = project.plannedCount == 0
        ? 0.0
        : (project.doneCount / project.plannedCount).clamp(0, 1).toDouble();
    return Container(
      padding: const EdgeInsets.all(19),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(23),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            scheme.primary.withValues(alpha: 0.94),
            Color.lerp(scheme.primary, scheme.tertiary, 0.62)!,
          ],
        ),
        boxShadow: [
          BoxShadow(
            color: scheme.primary.withValues(alpha: 0.22),
            blurRadius: 26,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  project.theme,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const Spacer(),
              if (shareStatus.enabled)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.link_rounded, color: Colors.white, size: 13),
                      SizedBox(width: 4),
                      Text(
                        '已开启分享',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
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
              _HeroMeta(icon: Icons.eco_outlined, text: project.season),
              _HeroMeta(icon: Icons.cloud_outlined, text: project.weather),
              _HeroMeta(icon: Icons.schedule_rounded, text: project.timePeriod),
              _HeroMeta(icon: Icons.timer_outlined, text: project.duration),
              _HeroMeta(
                icon: Icons.people_outline_rounded,
                text: '${project.roles.length} 人',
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
                '现场进度 ${project.doneCount}/${project.plannedCount}',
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
                child: _HeroImportButton(
                  icon: Icons.auto_awesome_mosaic_outlined,
                  label: '导入转图',
                  onTap: onImportMarkdownImage,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _HeroImportButton(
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

class _HeroImportButton extends StatelessWidget {
  const _HeroImportButton({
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

class _HeroMeta extends StatelessWidget {
  const _HeroMeta({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(9),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: Colors.white70),
          const SizedBox(width: 4),
          Text(
            text,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _ViewSwitcher extends StatelessWidget {
  const _ViewSwitcher({required this.view, required this.onChanged});

  final _PhotoWorkspaceView view;
  final ValueChanged<_PhotoWorkspaceView> onChanged;

  @override
  Widget build(BuildContext context) {
    return AnimatedSegmentBar<_PhotoWorkspaceView>(
      value: view,
      onChanged: onChanged,
      fontSize: 12.5,
      options: const [
        SegmentOption(
          value: _PhotoWorkspaceView.script,
          label: '剧本',
          icon: Icons.article_outlined,
        ),
        SegmentOption(
          value: _PhotoWorkspaceView.storyboard,
          label: '故事板',
          icon: Icons.grid_view_rounded,
        ),
        SegmentOption(
          value: _PhotoWorkspaceView.field,
          label: '现场执行',
          icon: Icons.checklist_rounded,
        ),
      ],
    );
  }
}

class _ConflictBanner extends StatelessWidget {
  const _ConflictBanner({required this.onUseCloud, required this.onOverwrite});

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
            '你的本地修改已安全保留。可以加载云端版本，或用本地版本覆盖云端。',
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

class _OfflineNotice extends StatelessWidget {
  const _OfflineNotice({required this.onRetry});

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

(String, Color, IconData) _syncMeta(PhotoSyncState state) {
  return switch (state) {
    PhotoSyncState.synced => (
      '已同步',
      const Color(0xFF19A974),
      Icons.cloud_done_rounded,
    ),
    PhotoSyncState.saving => (
      '同步中',
      const Color(0xFF3370FF),
      Icons.cloud_upload_rounded,
    ),
    PhotoSyncState.offline => (
      '离线',
      const Color(0xFF8A94A8),
      Icons.cloud_off_rounded,
    ),
    PhotoSyncState.dirty => (
      '待同步',
      const Color(0xFFF08C00),
      Icons.cloud_queue_rounded,
    ),
    PhotoSyncState.conflict => (
      '冲突',
      const Color(0xFFE05286),
      Icons.sync_problem_rounded,
    ),
    PhotoSyncState.error => (
      '同步失败',
      const Color(0xFFD14343),
      Icons.error_outline_rounded,
    ),
  };
}
