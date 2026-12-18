import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'data/photo_plan_api.dart';
import 'data/photo_plan_models.dart';
import 'data/photo_plan_offline_store.dart';
import 'data/photo_plan_template.dart';
import 'photo_plan_workspace.dart';
import 'widgets/photo_generate_sheet.dart';

class PhotoPlanScreen extends StatefulWidget {
  const PhotoPlanScreen({super.key});

  @override
  State<PhotoPlanScreen> createState() => _PhotoPlanScreenState();
}

class _PhotoPlanScreenState extends State<PhotoPlanScreen> {
  final PhotoPlanApi _api = PhotoPlanApi.instance;
  final PhotoPlanOfflineStore _store = PhotoPlanOfflineStore.instance;

  List<PhotoProjectSummary> _projects = [];
  PhotoQuota? _quota;
  bool _loading = true;
  bool _refreshing = false;
  bool _offline = false;
  String? _error;
  int _pendingCount = 0;
  bool _generating = false;
  String _generatingTopic = '';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<_FlushSummary> _flushPending() async {
    var synced = 0;
    var conflicts = 0;
    var offline = false;
    final deletes = await _store.loadPendingDeletes();
    for (final id in List<String>.from(deletes)) {
      if (id.startsWith('pp_local')) {
        await _store.removePendingDelete(id);
        continue;
      }
      try {
        await _api.deleteProject(id);
        await _store.removePendingDelete(id);
        synced++;
      } on ApiException catch (error) {
        if (error.code == 404 || error.statusCode == 404) {
          await _store.removePendingDelete(id);
        } else if (error.isNetworkError || error.statusCode == null) {
          offline = true;
          break;
        }
      }
    }
    final pending = await _store.loadPending();
    if (offline) {
      return _FlushSummary(
        synced: synced,
        conflicts: conflicts,
        offline: true,
        pending: pending.length + deletes.length,
      );
    }
    for (final record in pending.values) {
      try {
        if (record.pendingCreate) {
          final saved = await _api.createProject(record.project);
          await _store.renameDetail(
            record.project.id,
            saved,
            baseProject: saved.project,
          );
        } else {
          final saved = await _api.updateProject(
            record.project.id,
            record.project,
            baseRevision: record.baseRevision,
          );
          await _store.saveDetail(
            saved,
            dirty: false,
            pendingCreate: false,
            baseProject: saved.project,
          );
          await _store.removePending(record.project.id);
        }
        synced++;
      } on ApiException catch (error) {
        if (error.isConflict) {
          conflicts++;
        } else if (error.isNetworkError || error.statusCode == null) {
          offline = true;
          break;
        } else if (error.unauthorized) {
          rethrow;
        }
      }
    }
    final remaining = await _store.loadPending();
    final remainingDeletes = await _store.loadPendingDeletes();
    return _FlushSummary(
      synced: synced,
      conflicts: conflicts,
      offline: offline,
      pending: remaining.length + remainingDeletes.length,
    );
  }

  Future<void> _load({bool silent = false}) async {
    if (_refreshing) return;
    setState(() {
      _refreshing = true;
      if (!silent && _projects.isEmpty) _loading = true;
      if (!silent) _error = null;
    });
    var hasCached = false;
    try {
      final cached = await _store.loadMergedList();
      if (cached != null && mounted) {
        hasCached = true;
        setState(() {
          _projects = cached.projects;
          _quota = cached.quota;
          _loading = false;
        });
      }
      _FlushSummary flush;
      try {
        flush = await _flushPending();
      } on ApiException catch (error) {
        if (error.unauthorized) rethrow;
        flush = _FlushSummary(
          synced: 0,
          conflicts: 0,
          offline: error.isNetworkError || error.statusCode == null,
          pending: await _loadPendingCount(),
        );
      }
      final server = await _api.listProjects();
      await _store.saveServerList(server);
      final merged = await _store.loadMergedList() ?? server;
      final remainingCount = await _loadPendingCount();
      if (!mounted) return;
      setState(() {
        _projects = merged.projects;
        _quota = merged.quota;
        _offline = false;
        _pendingCount = remainingCount;
        _error = null;
      });
      if (flush.conflicts > 0 && mounted) {
        _showMessage('${flush.conflicts} 个项目存在云端版本冲突，打开后可选择覆盖或采用云端');
      } else if (!silent && flush.synced > 0 && mounted) {
        _showMessage('已同步 ${flush.synced} 项本地修改');
      }
    } catch (error) {
      if (!mounted) return;
      final isOffline =
          error is ApiException &&
          (error.isNetworkError || error.statusCode == null);
      setState(() {
        _offline = isOffline;
        if (!hasCached) _error = error.toString();
      });
    } finally {
      if (mounted) {
        setState(() {
          _refreshing = false;
          _loading = false;
        });
      }
    }
  }

  Future<int> _loadPendingCount() async {
    final pending = await _store.loadPending();
    final deletes = await _store.loadPendingDeletes();
    return pending.length + deletes.length;
  }

  Future<void> _startGenerate() async {
    if (_generating) return;
    final input = await AppBottomSheet.show<PhotoGenerateInput>(
      context: context,
      builder: (_) => const PhotoGenerateSheet(),
    );
    if (input == null || !mounted) return;
    await _generate(input);
  }

  Future<void> _generate(PhotoGenerateInput input) async {
    setState(() {
      _generating = true;
      _generatingTopic = input.topic;
    });
    PhotoProjectDetail detail;
    PhotoQuota? quota;
    var offlineLocal = false;
    String? warning;
    try {
      try {
        final result = await _api.generate(input);
        detail = PhotoProjectDetail(
          project: result.project.normalized(),
          revision: result.revision,
          mode: result.mode,
          lastEditedBy: 'owner',
          share: const PhotoShareStatus(
            enabled: false,
            allowReadOriginal: false,
          ),
          createdAt: result.updatedAt,
          updatedAt: result.updatedAt,
        );
        quota = result.quota;
        warning = result.warning;
      } on ApiException catch (error) {
        final networkFailure =
            error.isNetworkError ||
            error.statusCode == null && error.code == null;
        if (!networkFailure) rethrow;
        final project = createLocalPhotoTemplate(input);
        final now = DateTime.now().toString();
        detail = PhotoProjectDetail(
          project: project,
          revision: 1,
          mode: 'template',
          lastEditedBy: 'offline',
          share: const PhotoShareStatus(
            enabled: false,
            allowReadOriginal: false,
          ),
          createdAt: now,
          updatedAt: now,
        );
        offlineLocal = true;
        warning = '网络不可用，已使用本地模板生成，联网后会自动同步';
      }
      await _store.saveDetail(
        detail,
        dirty: offlineLocal,
        pendingCreate: offlineLocal,
        baseProject: offlineLocal ? null : detail.project,
      );
      if (offlineLocal) {
        await _store.putPending(
          PhotoPendingRecord(
            project: detail.project,
            baseRevision: 1,
            baseProject: detail.project,
            updatedAt: detail.updatedAt,
            pendingCreate: true,
          ),
        );
      }
      if (!mounted) return;
      final summary = PhotoProjectSummary.fromDetail(
        detail,
        dirty: offlineLocal,
        pendingCreate: offlineLocal,
      );
      setState(() {
        _projects = [
          summary,
          ..._projects.where((item) => item.id != summary.id),
        ];
        if (quota != null) _quota = quota;
        _offline = offlineLocal;
        _pendingCount = offlineLocal ? _pendingCount + 1 : _pendingCount;
        _generating = false;
      });
      if (warning != null && warning.trim().isNotEmpty) {
        _showMessage(warning);
      }
      await _openWorkspace(
        detail,
        initiallyDirty: offlineLocal,
        pendingCreate: offlineLocal,
        cachedBaseProject: offlineLocal ? null : detail.project,
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _generating = false);
      _showMessage(error.toString());
    }
  }

  Future<void> _openProject(PhotoProjectSummary summary) async {
    final cached = await _store.loadDetail(summary.id);
    if (cached != null && (cached.dirty || cached.pendingCreate)) {
      await _openWorkspace(
        cached.detail,
        initiallyDirty: cached.dirty,
        pendingCreate: cached.pendingCreate,
        cachedBaseProject: cached.baseProject,
      );
      return;
    }
    try {
      final detail = await _api.getProject(summary.id);
      await _store.saveDetail(
        detail,
        dirty: false,
        pendingCreate: false,
        baseProject: detail.project,
      );
      if (!mounted) return;
      await _openWorkspace(detail, cachedBaseProject: detail.project);
    } catch (error) {
      if (!mounted) return;
      if (cached != null) {
        setState(() => _offline = true);
        await _openWorkspace(
          cached.detail,
          initiallyDirty: cached.dirty,
          pendingCreate: cached.pendingCreate,
          cachedBaseProject: cached.baseProject,
        );
      } else {
        _showMessage(error.toString());
      }
    }
  }

  Future<void> _openWorkspace(
    PhotoProjectDetail detail, {
    bool initiallyDirty = false,
    bool pendingCreate = false,
    PhotoProjectDoc? cachedBaseProject,
  }) async {
    await pushPremium<void>(
      context,
      PhotoPlanWorkspace(
        initialDetail: detail,
        initiallyDirty: initiallyDirty,
        pendingCreate: pendingCreate,
        cachedBaseProject: cachedBaseProject,
      ),
    );
    if (mounted) await _load(silent: true);
  }

  Future<void> _deleteProject(PhotoProjectSummary summary) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('删除拍摄策划？'),
        content: Text('「${summary.title}」及其角色、场景和镜头将被删除，此操作无法恢复。'),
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
      if (summary.pendingCreate || summary.id.startsWith('pp_local')) {
        await _store.removeDetail(summary.id);
        await _store.removePending(summary.id);
        await _store.removePendingDelete(summary.id);
      } else {
        try {
          await _api.deleteProject(summary.id);
          await _store.removeDetail(summary.id);
        } on ApiException catch (error) {
          if (error.isNetworkError || error.statusCode == null) {
            await _store.queueDelete(summary.id);
            if (mounted) setState(() => _offline = true);
          } else {
            rethrow;
          }
        }
      }
      if (!mounted) return;
      setState(() {
        _projects = _projects.where((item) => item.id != summary.id).toList();
        _pendingCount = _pendingCount > 0 ? _pendingCount - 1 : 0;
      });
      _showMessage('策划已删除');
    } catch (error) {
      _showMessage(error.toString());
    }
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
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Stack(
        children: [
          IgnorePointer(
            ignoring: _generating,
            child: PageBackdrop(
              child: SafeArea(
                bottom: false,
                child: RefreshIndicator(
                  onRefresh: () => _load(),
                  child: CustomScrollView(
                    physics: const BouncingScrollPhysics(
                      parent: AlwaysScrollableScrollPhysics(),
                    ),
                    slivers: [
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
                        sliver: SliverToBoxAdapter(
                          child: Entrance(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        '故事感拍照策划',
                                        style: Theme.of(context)
                                            .textTheme
                                            .headlineSmall
                                            ?.copyWith(
                                              fontWeight: FontWeight.w800,
                                              letterSpacing: -0.5,
                                            ),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        '让故事先发生，再按下快门',
                                        style: Theme.of(context)
                                            .textTheme
                                            .bodySmall
                                            ?.copyWith(
                                              color: scheme.onSurfaceVariant,
                                            ),
                                      ),
                                    ],
                                  ),
                                ),
                                FilledButton.icon(
                                  onPressed: _startGenerate,
                                  style: FilledButton.styleFrom(
                                    minimumSize: const Size(0, 44),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 14,
                                    ),
                                  ),
                                  icon: const Icon(
                                    Icons.auto_awesome_rounded,
                                    size: 18,
                                  ),
                                  label: const Text('新建策划'),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      if (_quota != null) ...[
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(18, 16, 18, 0),
                          sliver: SliverToBoxAdapter(
                            child: Entrance(
                              delay: const Duration(milliseconds: 50),
                              child: _QuotaBanner(
                                quota: _quota!,
                                offline: _offline,
                                pendingCount: _pendingCount,
                              ),
                            ),
                          ),
                        ),
                      ],
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(18, 22, 18, 11),
                        sliver: SliverToBoxAdapter(
                          child: Entrance(
                            delay: const Duration(milliseconds: 90),
                            child: SectionTitle(
                              title: '我的拍摄策划',
                              subtitle: _projects.isEmpty
                                  ? '创建第一份故事感拍摄方案'
                                  : '${_projects.length} 个项目 · 修改自动保存并同步',
                              trailing: IconButton(
                                tooltip: '刷新',
                                onPressed: _refreshing ? null : () => _load(),
                                icon: _refreshing
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Icon(Icons.refresh_rounded),
                              ),
                            ),
                          ),
                        ),
                      ),
                      if (_loading && _projects.isEmpty)
                        const SliverPadding(
                          padding: EdgeInsets.symmetric(horizontal: 18),
                          sliver: SliverToBoxAdapter(child: _LoadingList()),
                        )
                      else if (_error != null && _projects.isEmpty)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: EmptyState(
                            icon: Icons.cloud_off_rounded,
                            title: '暂时无法加载拍摄策划',
                            message: _error!,
                            action: FilledButton.icon(
                              onPressed: _load,
                              icon: const Icon(Icons.refresh_rounded),
                              label: const Text('重新加载'),
                            ),
                          ),
                        )
                      else if (_projects.isEmpty)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: EmptyState(
                            icon: Icons.camera_alt_outlined,
                            title: '还没有拍摄策划',
                            message: '输入一个主题，生成包含角色、场景、动作和光线的完整拍摄方案。',
                            action: FilledButton.icon(
                              onPressed: _startGenerate,
                              icon: const Icon(Icons.auto_awesome_rounded),
                              label: const Text('生成第一份策划'),
                            ),
                          ),
                        )
                      else
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(18, 0, 18, 34),
                          sliver: SliverList.separated(
                            itemCount: _projects.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: 11),
                            itemBuilder: (context, index) {
                              final project = _projects[index];
                              return Entrance(
                                delay: Duration(milliseconds: 120 + index * 40),
                                child: _ProjectCard(
                                  project: project,
                                  onOpen: () => _openProject(project),
                                  onDelete: () => _deleteProject(project),
                                ),
                              );
                            },
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          if (_generating)
            Positioned.fill(child: _GenerationOverlay(topic: _generatingTopic)),
        ],
      ),
    );
  }
}

class _FlushSummary {
  const _FlushSummary({
    required this.synced,
    required this.conflicts,
    required this.offline,
    required this.pending,
  });

  final int synced;
  final int conflicts;
  final bool offline;
  final int pending;
}

class _QuotaBanner extends StatelessWidget {
  const _QuotaBanner({
    required this.quota,
    required this.offline,
    required this.pendingCount,
  });

  final PhotoQuota quota;
  final bool offline;
  final int pendingCount;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      padding: const EdgeInsets.all(15),
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [
          scheme.primary.withValues(alpha: 0.14),
          scheme.surface.withValues(alpha: 0.92),
        ],
      ),
      borderColor: scheme.primary.withValues(alpha: 0.17),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: _QuotaStat(
                  icon: Icons.auto_awesome_rounded,
                  label: '本月 AI 剩余',
                  value: quota.remainingAi < 0
                      ? '不限'
                      : '${quota.remainingAi} 次',
                ),
              ),
              Container(width: 1, height: 34, color: scheme.outlineVariant),
              Expanded(
                child: _QuotaStat(
                  icon: Icons.folder_copy_outlined,
                  label: '项目数量',
                  value: quota.projectLimit < 0
                      ? '${quota.projectsUsed} / 不限'
                      : '${quota.projectsUsed} / ${quota.projectLimit}',
                ),
              ),
              Container(width: 1, height: 34, color: scheme.outlineVariant),
              Expanded(
                child: _QuotaStat(
                  icon: Icons.workspace_premium_outlined,
                  label: '当前版本',
                  value: quota.member ? '会员' : '免费版',
                ),
              ),
            ],
          ),
          if (offline || pendingCount > 0) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color:
                    (offline
                            ? const Color(0xFF8A94A8)
                            : const Color(0xFFF08C00))
                        .withValues(alpha: 0.11),
                borderRadius: BorderRadius.circular(11),
              ),
              child: Row(
                children: [
                  Icon(
                    offline
                        ? Icons.cloud_off_rounded
                        : Icons.cloud_upload_outlined,
                    size: 16,
                    color: offline
                        ? const Color(0xFF8A94A8)
                        : const Color(0xFFF08C00),
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      offline
                          ? '离线可用 · 修改保存在本机，联网后自动同步'
                          : '$pendingCount 项本地修改待同步，下拉即可重试',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _QuotaStat extends StatelessWidget {
  const _QuotaStat({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      children: [
        Icon(icon, size: 18, color: scheme.primary),
        const SizedBox(height: 5),
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          maxLines: 1,
          style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 9.5),
        ),
      ],
    );
  }
}

class _ProjectCard extends StatelessWidget {
  const _ProjectCard({
    required this.project,
    required this.onOpen,
    required this.onDelete,
  });

  final PhotoProjectSummary project;
  final VoidCallback onOpen;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final progress = project.plannedCount == 0
        ? 0.0
        : (project.doneCount / project.plannedCount).clamp(0, 1).toDouble();
    return PremiumCard(
      onTap: onOpen,
      padding: const EdgeInsets.all(13),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 86,
            height: 118,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  scheme.primary.withValues(alpha: 0.94),
                  Color.lerp(scheme.primary, scheme.tertiary, 0.62)!,
                ],
              ),
            ),
            child: Stack(
              children: [
                Positioned(
                  right: -18,
                  top: -18,
                  child: Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withValues(alpha: 0.1),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(11),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.camera_alt_rounded,
                        color: Colors.white,
                        size: 23,
                      ),
                      const Spacer(),
                      Text(
                        '${project.shotCount}',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          height: 1,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '个镜头',
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.78),
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 13),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        project.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          height: 1.3,
                        ),
                      ),
                    ),
                    PopupMenuButton<String>(
                      padding: EdgeInsets.zero,
                      tooltip: '项目操作',
                      onSelected: (value) {
                        if (value == 'delete') onDelete();
                      },
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'delete', child: Text('删除项目')),
                      ],
                    ),
                  ],
                ),
                if (project.storyPremise.trim().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    project.storyPremise,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 12,
                      height: 1.45,
                    ),
                  ),
                ],
                const SizedBox(height: 9),
                Wrap(
                  spacing: 5,
                  runSpacing: 5,
                  children: [
                    AppPill(
                      label: project.theme.isEmpty ? '拍摄策划' : project.theme,
                      color: scheme.primary,
                    ),
                    if (project.pendingCreate)
                      const AppPill(
                        label: '仅本地',
                        color: Color(0xFF8A94A8),
                        icon: Icons.phone_iphone_rounded,
                      )
                    else if (project.dirty)
                      const AppPill(
                        label: '待同步',
                        color: Color(0xFFF08C00),
                        icon: Icons.cloud_upload_outlined,
                      ),
                    if (project.share.enabled)
                      const AppPill(
                        label: '已分享',
                        color: Color(0xFF19A974),
                        icon: Icons.link_rounded,
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Text(
                      '${project.roleCount} 角色 · ${project.sceneCount} 场景',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const Spacer(),
                    Text(
                      '${project.doneCount}/${project.plannedCount} 张',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 5),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(value: progress, minHeight: 5),
                ),
                const SizedBox(height: 5),
                Text(
                  _relativeTime(project.updatedAt),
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
    );
  }
}

class _LoadingList extends StatelessWidget {
  const _LoadingList();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (var i = 0; i < 3; i++) ...[
          if (i > 0) const SizedBox(height: 11),
          const ShimmerBox(height: 144, radius: 20),
        ],
      ],
    );
  }
}

class _GenerationOverlay extends StatefulWidget {
  const _GenerationOverlay({required this.topic});

  final String topic;

  @override
  State<_GenerationOverlay> createState() => _GenerationOverlayState();
}

class _GenerationOverlayState extends State<_GenerationOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1800),
  )..repeat();
  Timer? _stepTimer;
  int _step = 0;

  static const _steps = ['理解故事主题与情绪', '编排角色、场景与光线', '校准镜头、动作与构图', '整理现场执行清单'];

  @override
  void initState() {
    super.initState();
    _stepTimer = Timer.periodic(const Duration(milliseconds: 1450), (_) {
      if (mounted) setState(() => _step = (_step + 1) % _steps.length);
    });
  }

  @override
  void dispose() {
    _stepTimer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ColoredBox(
      color: Colors.black.withValues(alpha: 0.45),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 0.94, end: 1),
            duration: const Duration(milliseconds: 320),
            curve: Curves.easeOutBack,
            builder: (context, value, child) =>
                Transform.scale(scale: value, child: child),
            child: PremiumCard(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  AnimatedBuilder(
                    animation: _controller,
                    builder: (context, child) {
                      return Transform.rotate(
                        angle: _controller.value * 0.18,
                        child: Transform.scale(
                          scale:
                              1 +
                              (0.5 - (_controller.value - 0.5).abs()) * 0.08,
                          child: child,
                        ),
                      );
                    },
                    child: Container(
                      width: 68,
                      height: 68,
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [scheme.primary, scheme.tertiary],
                        ),
                        borderRadius: BorderRadius.circular(22),
                        boxShadow: [
                          BoxShadow(
                            color: scheme.primary.withValues(alpha: 0.3),
                            blurRadius: 24,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.auto_awesome_rounded,
                        color: Colors.white,
                        size: 32,
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    '正在生成「${widget.topic}」',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 13),
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 280),
                    child: Text(
                      _steps[_step],
                      key: ValueKey(_step),
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: const LinearProgressIndicator(minHeight: 6),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    '通常需要十几秒，请保持应用在前台',
                    style: TextStyle(
                      color: scheme.onSurfaceVariant,
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String _relativeTime(String raw) {
  final date = DateTime.tryParse(raw.trim().replaceFirst(' ', 'T'));
  if (date == null) return raw;
  final diff = DateTime.now().difference(date.toLocal());
  if (diff.isNegative || diff.inMinutes < 1) return '刚刚更新';
  if (diff.inMinutes < 60) return '${diff.inMinutes} 分钟前更新';
  if (diff.inHours < 24) return '${diff.inHours} 小时前更新';
  if (diff.inDays < 7) return '${diff.inDays} 天前更新';
  return '${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')} 更新';
}
