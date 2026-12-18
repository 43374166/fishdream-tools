import 'dart:typed_data';

import '../models/user_models.dart';
import 'api_client.dart';

class UserApi {
  UserApi._();

  static final UserApi instance = UserApi._();

  ApiClient get _client => ApiClient.instance;

  Future<UserProfile> fetchProfile() async {
    final data = await _client.request(
      method: 'GET',
      path: '/api/user/profile',
    );
    return UserProfile.fromJson(_map(data));
  }

  Future<void> updateProfile(UpdateProfileRequest request) async {
    await _client.request(
      method: 'PUT',
      path: '/api/user/profile',
      data: request.toJson(),
    );
  }

  Future<void> changePassword({
    required String oldPassword,
    required String newPassword,
    required String confirmPassword,
  }) async {
    await _client.request(
      method: 'POST',
      path: '/api/user/change-password',
      data: {
        'oldPassword': oldPassword,
        'newPassword': newPassword,
        'confirmPassword': confirmPassword,
      },
    );
  }

  Future<String> uploadAvatar({
    required Uint8List bytes,
    required String fileName,
    String? mimeType,
  }) async {
    final data = await _client.uploadMultipartFile(
      path: '/api/user/avatar',
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
    );
    return data['avatarUrl']?.toString() ?? '';
  }

  Future<MembershipStatus> fetchMembershipStatus() async {
    final data = await _client.request(
      method: 'GET',
      path: '/membership/status',
    );
    return MembershipStatus.fromJson(_map(data));
  }

  Future<MembershipPublicInfo> fetchMembershipPublicInfo() async {
    final data = await _client.request(
      method: 'GET',
      path: '/membership/public-info',
      skipAuth: true,
    );
    return MembershipPublicInfo.fromJson(_map(data));
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    throw const ApiException('用户接口返回格式不正确');
  }
}
