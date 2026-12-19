import 'dart:typed_data';

import '../../../core/api/api_client.dart';
import 'photo_plan_models.dart';

class PhotoPlanApi {
  PhotoPlanApi._();

  static final PhotoPlanApi instance = PhotoPlanApi._();

  ApiClient get _client => ApiClient.instance;

  Future<PhotoGenerateResult> generate(PhotoGenerateInput input) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/plan/generate',
      data: input.toJson(),
    );
    return PhotoGenerateResult.fromJson(_map(value));
  }

  Future<PhotoProjectListResult> listProjects() async {
    final value = await _client.request(
      method: 'GET',
      path: '/api/plan/projects',
    );
    return PhotoProjectListResult.fromJson(_map(value));
  }

  Future<PhotoProjectDetail> getProject(String id) async {
    final value = await _client.request(
      method: 'GET',
      path: '/api/plan/projects/${Uri.encodeComponent(id)}',
    );
    return PhotoProjectDetail.fromJson(_map(value));
  }

  Future<PhotoProjectDetail> createProject(PhotoProjectDoc project) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/plan/projects',
      data: {'project': project.toJson()},
    );
    return PhotoProjectDetail.fromJson(_map(value));
  }

  Future<PhotoProjectDetail> updateProject(
    String id,
    PhotoProjectDoc project, {
    required int baseRevision,
  }) async {
    final value = await _client.request(
      method: 'PUT',
      path: '/api/plan/projects/${Uri.encodeComponent(id)}',
      data: {'project': project.toJson(), 'baseRevision': baseRevision},
    );
    return PhotoProjectDetail.fromJson(_map(value));
  }

  Future<void> deleteProject(String id) async {
    await _client.request(
      method: 'DELETE',
      path: '/api/plan/projects/${Uri.encodeComponent(id)}',
    );
  }

  Future<PhotoShareResult> shareProject(
    String id, {
    required int expiresInSeconds,
    required bool allowReadOriginal,
  }) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/plan/${Uri.encodeComponent(id)}/share',
      data: {
        'expiresInSeconds': expiresInSeconds,
        'allowReadOriginal': allowReadOriginal,
      },
    );
    return PhotoShareResult.fromJson(_map(value));
  }

  Future<PhotoAssetUploadResult> uploadAsset(
    String projectId, {
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
  }) async {
    final value = await _client.uploadMultipartFiles(
      path: '/api/plan/projects/${Uri.encodeComponent(projectId)}/assets',
      files: {
        'file': UploadFilePart(
          bytes: bytes,
          fileName: fileName,
          mimeType: mimeType,
        ),
      },
    );
    return PhotoAssetUploadResult.fromJson(_map(value));
  }

  Future<void> deleteAsset(String projectId, String assetId) async {
    await _client.request(
      method: 'DELETE',
      path:
          '/api/plan/projects/${Uri.encodeComponent(projectId)}/assets/${Uri.encodeComponent(assetId)}',
    );
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    throw const ApiException('拍照策划接口返回格式不正确');
  }
}
