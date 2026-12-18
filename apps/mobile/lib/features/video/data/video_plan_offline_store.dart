import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'video_plan_models.dart';

class CachedVideoProject {
  const CachedVideoProject({
    required this.detail,
    required this.dirty,
    required this.pendingCreate,
    required this.cachedAt,
    this.baseProject,
  });

  final VideoProjectDetail detail;
  final bool dirty;
  final bool pendingCreate;
  final int cachedAt;
  final VideoProjectDoc? baseProject;

  factory CachedVideoProject.fromJson(Map<String, dynamic> json) =>
      CachedVideoProject(
        detail: VideoProjectDetail.fromJson(
          (json['detail'] as Map).cast<String, dynamic>(),
        ),
        dirty: json['dirty'] == true,
        pendingCreate: json['pendingCreate'] == true,
        cachedAt: int.tryParse(json['cachedAt']?.toString() ?? '') ?? 0,
        baseProject: json['baseProject'] is Map
            ? VideoProjectDoc.fromJson(
                (json['baseProject'] as Map).cast<String, dynamic>(),
              ).normalized()
            : null,
      );

  Map<String, dynamic> toJson() => {
    'detail': detail.toJson(),
    'dirty': dirty,
    'pendingCreate': pendingCreate,
    'cachedAt': cachedAt,
    if (baseProject != null) 'baseProject': baseProject!.toJson(),
  };
}

class VideoPlanOfflineStore {
  VideoPlanOfflineStore._();

  static final VideoPlanOfflineStore instance = VideoPlanOfflineStore._();

  static const _listKey = 'video_plan_list_cache_v1';
  static const _pendingKey = 'video_plan_pending_v1';
  static const _deletesKey = 'video_plan_deletes_v1';
  static const _detailPrefix = 'video_plan_detail_v1_';

  Future<void> saveServerList(VideoProjectListResult result) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _listKey,
      jsonEncode({
        'projects': result.projects.map((item) => item.toJson()).toList(),
        'quota': {
          'member': result.quota.member,
          'superAdmin': result.quota.superAdmin,
          'freeMonthlyAiLimit': result.quota.freeMonthlyAiLimit,
          'memberMonthlyAiLimit': result.quota.memberMonthlyAiLimit,
          'monthlyAiLimit': result.quota.monthlyAiLimit,
          'monthlyAiUsed': result.quota.monthlyAiUsed,
          'remainingAi': result.quota.remainingAi,
          'projectLimit': result.quota.projectLimit,
          'freeProjectLimit': result.quota.freeProjectLimit,
          'memberProjectLimit': result.quota.memberProjectLimit,
          'projectsUsed': result.quota.projectsUsed,
        },
        'cachedAt': DateTime.now().millisecondsSinceEpoch,
      }),
    );
  }

  Future<VideoProjectListResult?> loadServerList() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_listKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
      final rawProjects = map['projects'];
      return VideoProjectListResult(
        projects: [
          if (rawProjects is List)
            for (final item in rawProjects)
              if (item is Map)
                VideoProjectSummary.fromJson(item.cast<String, dynamic>()),
        ],
        quota: VideoQuota.fromJson(
          map['quota'] is Map
              ? (map['quota'] as Map).cast<String, dynamic>()
              : const {},
        ),
      );
    } catch (_) {
      return null;
    }
  }

  Future<VideoProjectListResult?> loadMergedList() async {
    final base = await loadServerList();
    final allDetails = await loadAllDetails();
    final deletes = await loadPendingDeletes();
    if (base == null && allDetails.isEmpty) return null;
    final byId = <String, VideoProjectSummary>{
      if (base != null)
        for (final item in base.projects) item.id: item,
    };
    for (final cached in allDetails) {
      final summary = VideoProjectSummary.fromDetail(
        cached.detail,
        dirty: cached.dirty,
        pendingCreate: cached.pendingCreate,
      );
      final existing = byId[summary.id];
      final cacheIsNewer =
          existing == null ||
          _timestamp(cached.detail.updatedAt) > _timestamp(existing.updatedAt);
      if (cached.dirty || cached.pendingCreate || cacheIsNewer) {
        byId[summary.id] = summary;
      }
    }
    for (final id in deletes) {
      byId.remove(id);
    }
    final projects = byId.values.toList()
      ..sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return VideoProjectListResult(
      projects: projects,
      quota:
          base?.quota ??
          VideoQuota.fromJson(const {
            'monthlyAiLimit': -1,
            'remainingAi': -1,
            'projectLimit': -1,
          }),
    );
  }

  Future<void> saveDetail(
    VideoProjectDetail detail, {
    required bool dirty,
    required bool pendingCreate,
    VideoProjectDoc? baseProject,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      '$_detailPrefix${detail.project.id}',
      jsonEncode(
        CachedVideoProject(
          detail: detail,
          dirty: dirty,
          pendingCreate: pendingCreate,
          baseProject: baseProject,
          cachedAt: DateTime.now().millisecondsSinceEpoch,
        ).toJson(),
      ),
    );
  }

  Future<CachedVideoProject?> loadDetail(String id) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_detailPrefix$id');
    if (raw == null || raw.isEmpty) return null;
    try {
      return CachedVideoProject.fromJson(
        (jsonDecode(raw) as Map).cast<String, dynamic>(),
      );
    } catch (_) {
      return null;
    }
  }

  Future<List<CachedVideoProject>> loadAllDetails() async {
    final prefs = await SharedPreferences.getInstance();
    final result = <CachedVideoProject>[];
    for (final key in prefs.getKeys()) {
      if (!key.startsWith(_detailPrefix)) continue;
      final raw = prefs.getString(key);
      if (raw == null) continue;
      try {
        result.add(
          CachedVideoProject.fromJson(
            (jsonDecode(raw) as Map).cast<String, dynamic>(),
          ),
        );
      } catch (_) {
        // Ignore one corrupted cache record.
      }
    }
    return result;
  }

  Future<void> removeDetail(String id) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('$_detailPrefix$id');
  }

  Future<void> renameDetail(
    String oldId,
    VideoProjectDetail detail, {
    VideoProjectDoc? baseProject,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('$_detailPrefix$oldId');
    await saveDetail(
      detail,
      dirty: false,
      pendingCreate: false,
      baseProject: baseProject ?? detail.project,
    );
    await removePending(oldId);
    await removePendingDelete(oldId);
  }

  Future<void> putPending(VideoPendingRecord record) async {
    final pending = await loadPending();
    pending[record.project.id] = record;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _pendingKey,
      jsonEncode({
        for (final entry in pending.entries) entry.key: entry.value.toJson(),
      }),
    );
  }

  Future<Map<String, VideoPendingRecord>> loadPending() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_pendingKey);
    if (raw == null || raw.isEmpty) return {};
    try {
      final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
      return {
        for (final entry in map.entries)
          if (entry.value is Map)
            entry.key: VideoPendingRecord.fromJson(
              (entry.value as Map).cast<String, dynamic>(),
            ),
      };
    } catch (_) {
      return {};
    }
  }

  Future<void> removePending(String id) async {
    final pending = await loadPending();
    if (pending.remove(id) == null) return;
    final prefs = await SharedPreferences.getInstance();
    if (pending.isEmpty) {
      await prefs.remove(_pendingKey);
    } else {
      await prefs.setString(
        _pendingKey,
        jsonEncode({
          for (final entry in pending.entries) entry.key: entry.value.toJson(),
        }),
      );
    }
  }

  Future<void> queueDelete(String id) async {
    final deletes = await loadPendingDeletes();
    if (!deletes.contains(id)) deletes.add(id);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_deletesKey, jsonEncode(deletes));
    await removeDetail(id);
    await removePending(id);
  }

  Future<List<String>> loadPendingDeletes() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_deletesKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      return (jsonDecode(raw) as List).map((item) => item.toString()).toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> removePendingDelete(String id) async {
    final deletes = await loadPendingDeletes();
    if (!deletes.remove(id)) return;
    final prefs = await SharedPreferences.getInstance();
    if (deletes.isEmpty) {
      await prefs.remove(_deletesKey);
    } else {
      await prefs.setString(_deletesKey, jsonEncode(deletes));
    }
  }
}

int _timestamp(String raw) {
  final parsed = DateTime.tryParse(raw.trim().replaceFirst(' ', 'T'));
  return parsed?.millisecondsSinceEpoch ?? 0;
}
