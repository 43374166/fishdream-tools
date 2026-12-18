import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'photo_plan_models.dart';

class CachedPhotoProject {
  const CachedPhotoProject({
    required this.detail,
    required this.dirty,
    required this.pendingCreate,
    required this.cachedAt,
    this.baseProject,
  });

  final PhotoProjectDetail detail;
  final bool dirty;
  final bool pendingCreate;
  final int cachedAt;
  final PhotoProjectDoc? baseProject;

  factory CachedPhotoProject.fromJson(Map<String, dynamic> json) {
    return CachedPhotoProject(
      detail: PhotoProjectDetail.fromJson(
        (json['detail'] as Map).cast<String, dynamic>(),
      ),
      dirty: json['dirty'] == true,
      pendingCreate: json['pendingCreate'] == true,
      cachedAt: int.tryParse(json['cachedAt']?.toString() ?? '') ?? 0,
      baseProject: json['baseProject'] is Map
          ? PhotoProjectDoc.fromJson(
              (json['baseProject'] as Map).cast<String, dynamic>(),
            ).normalized()
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
    'detail': detail.toJson(),
    'dirty': dirty,
    'pendingCreate': pendingCreate,
    'cachedAt': cachedAt,
    if (baseProject != null) 'baseProject': baseProject!.toJson(),
  };
}

class PhotoPlanOfflineStore {
  PhotoPlanOfflineStore._();

  static final PhotoPlanOfflineStore instance = PhotoPlanOfflineStore._();

  static const _listKey = 'photo_plan_list_cache_v1';
  static const _pendingKey = 'photo_plan_pending_v1';
  static const _deletesKey = 'photo_plan_deletes_v1';
  static const _detailPrefix = 'photo_plan_detail_v1_';

  Future<void> saveServerList(PhotoProjectListResult result) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _listKey,
      jsonEncode({
        'projects': result.projects.map((item) => item.toJson()).toList(),
        'quota': result.quota.toJson(),
        'cachedAt': DateTime.now().millisecondsSinceEpoch,
      }),
    );
  }

  Future<PhotoProjectListResult?> loadServerList() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_listKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
      final rawProjects = map['projects'];
      return PhotoProjectListResult(
        projects: [
          if (rawProjects is List)
            for (final item in rawProjects)
              if (item is Map)
                PhotoProjectSummary.fromJson(item.cast<String, dynamic>()),
        ],
        quota: PhotoQuota.fromJson(
          map['quota'] is Map
              ? (map['quota'] as Map).cast<String, dynamic>()
              : const {},
        ),
      );
    } catch (_) {
      return null;
    }
  }

  Future<PhotoProjectListResult?> loadMergedList() async {
    final base = await loadServerList();
    final allDetails = await loadAllDetails();
    final deletes = await loadPendingDeletes();
    if (base == null && allDetails.isEmpty) return null;
    final byId = <String, PhotoProjectSummary>{
      if (base != null)
        for (final item in base.projects) item.id: item,
    };
    for (final cached in allDetails) {
      final summary = PhotoProjectSummary.fromDetail(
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
    return PhotoProjectListResult(
      projects: projects,
      quota:
          base?.quota ??
          PhotoQuota.fromJson(const {
            'monthlyAiLimit': -1,
            'remainingAi': -1,
            'projectLimit': -1,
          }),
    );
  }

  Future<void> saveDetail(
    PhotoProjectDetail detail, {
    required bool dirty,
    required bool pendingCreate,
    PhotoProjectDoc? baseProject,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      '$_detailPrefix${detail.project.id}',
      jsonEncode(
        CachedPhotoProject(
          detail: detail,
          dirty: dirty,
          pendingCreate: pendingCreate,
          baseProject: baseProject,
          cachedAt: DateTime.now().millisecondsSinceEpoch,
        ).toJson(),
      ),
    );
  }

  Future<CachedPhotoProject?> loadDetail(String id) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_detailPrefix$id');
    if (raw == null || raw.isEmpty) return null;
    try {
      return CachedPhotoProject.fromJson(
        (jsonDecode(raw) as Map).cast<String, dynamic>(),
      );
    } catch (_) {
      return null;
    }
  }

  Future<List<CachedPhotoProject>> loadAllDetails() async {
    final prefs = await SharedPreferences.getInstance();
    final result = <CachedPhotoProject>[];
    for (final key in prefs.getKeys()) {
      if (!key.startsWith(_detailPrefix)) continue;
      final raw = prefs.getString(key);
      if (raw == null) continue;
      try {
        result.add(
          CachedPhotoProject.fromJson(
            (jsonDecode(raw) as Map).cast<String, dynamic>(),
          ),
        );
      } catch (_) {
        // Ignore an isolated corrupted cache record.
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
    PhotoProjectDetail detail, {
    PhotoProjectDoc? baseProject,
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

  Future<void> putPending(PhotoPendingRecord record) async {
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

  Future<Map<String, PhotoPendingRecord>> loadPending() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_pendingKey);
    if (raw == null || raw.isEmpty) return {};
    try {
      final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
      return {
        for (final entry in map.entries)
          if (entry.value is Map)
            entry.key: PhotoPendingRecord.fromJson(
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
