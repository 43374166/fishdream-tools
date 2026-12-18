import '../../../core/api/api_client.dart';
import 'video_plan_models.dart';

class VideoPlanApi {
  VideoPlanApi._();

  static final VideoPlanApi instance = VideoPlanApi._();

  ApiClient get _client => ApiClient.instance;

  Future<VideoGenerateResult> generate(VideoGenerateInput input) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/video-plan/generate',
      data: input.toJson(),
    );
    return VideoGenerateResult.fromJson(_map(value));
  }

  Future<VideoProjectListResult> listProjects() async {
    final value = await _client.request(
      method: 'GET',
      path: '/api/video-plan/projects',
    );
    return VideoProjectListResult.fromJson(_map(value));
  }

  Future<VideoProjectDetail> getProject(String id) async {
    final value = await _client.request(
      method: 'GET',
      path: '/api/video-plan/projects/${Uri.encodeComponent(id)}',
    );
    return VideoProjectDetail.fromJson(_map(value));
  }

  Future<VideoProjectDetail> createProject(VideoProjectDoc project) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/video-plan/projects',
      data: {'project': project.toJson()},
    );
    return VideoProjectDetail.fromJson(_map(value));
  }

  Future<VideoProjectDetail> updateProject(
    String id,
    VideoProjectDoc project, {
    required int baseRevision,
  }) async {
    final value = await _client.request(
      method: 'PUT',
      path: '/api/video-plan/projects/${Uri.encodeComponent(id)}',
      data: {'project': project.toJson(), 'baseRevision': baseRevision},
    );
    return VideoProjectDetail.fromJson(_map(value));
  }

  Future<void> deleteProject(String id) async {
    await _client.request(
      method: 'DELETE',
      path: '/api/video-plan/projects/${Uri.encodeComponent(id)}',
    );
  }

  Future<VideoShareResult> shareProject(
    String id, {
    required int expiresInSeconds,
    required bool allowReadOriginal,
  }) async {
    final value = await _client.request(
      method: 'POST',
      path: '/api/video-plan/${Uri.encodeComponent(id)}/share',
      data: {
        'expiresInSeconds': expiresInSeconds,
        'allowReadOriginal': allowReadOriginal,
      },
    );
    return VideoShareResult.fromJson(_map(value));
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    throw const ApiException('视频策划接口返回格式不正确');
  }
}
