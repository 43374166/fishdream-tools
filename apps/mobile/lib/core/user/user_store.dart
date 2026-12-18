import 'dart:async';

import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../api/user_api.dart';
import '../auth/auth_store.dart';
import '../models/user_models.dart';

class UserStore extends ChangeNotifier {
  AuthStore? _auth;
  bool _lastLoggedIn = false;
  bool _disposed = false;
  bool loading = false;
  bool loaded = false;
  String? error;
  UserProfile? profile;
  MembershipStatus? membership;

  UserProfile? get user => profile;

  void bindAuth(AuthStore auth) {
    _auth = auth;
    final loggedIn = auth.loggedIn;
    if (loggedIn && !_lastLoggedIn) {
      _lastLoggedIn = true;
      unawaited(Future<void>.microtask(() => ensureLoaded(force: true)));
    } else if (!loggedIn) {
      _lastLoggedIn = false;
      if (profile != null || membership != null || loaded || error != null) {
        profile = null;
        membership = null;
        loaded = false;
        loading = false;
        error = null;
        unawaited(Future<void>.microtask(_notifySafely));
      }
    }
  }

  Future<void> ensureLoaded({bool force = false}) async {
    if (_auth?.loggedIn != true) return;
    if (loaded && !force) return;
    await refresh();
  }

  Future<void> refresh() async {
    if (_auth?.loggedIn != true) return;
    loading = true;
    error = null;
    _notifySafely();
    Object? profileError;
    Object? membershipError;
    try {
      final results = await Future.wait<dynamic>([
        UserApi.instance
            .fetchProfile()
            .then<dynamic>((value) {
              profile = value;
              return value;
            })
            .catchError((Object value) {
              profileError = value;
              return profile;
            }),
        UserApi.instance
            .fetchMembershipStatus()
            .then<dynamic>((value) {
              membership = value;
              return value;
            })
            .catchError((Object value) {
              membershipError = value;
              return membership;
            }),
      ]);
      if (results.isEmpty ||
          (profileError != null && membershipError != null)) {
        error = (profileError ?? membershipError)?.toString();
      } else if (profileError != null && profile == null) {
        error = profileError.toString();
      }
      loaded = profile != null || membership != null;
    } catch (failure) {
      error = failure.toString();
    } finally {
      loading = false;
      _notifySafely();
    }
  }

  Future<void> updateProfile(UpdateProfileRequest request) async {
    await UserApi.instance.updateProfile(request);
    await refresh();
  }

  Future<String> uploadAvatar({
    required Uint8List bytes,
    required String fileName,
    String? mimeType,
  }) async {
    final url = await UserApi.instance.uploadAvatar(
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
    );
    await refresh();
    return url;
  }

  Future<void> changePassword({
    required String oldPassword,
    required String newPassword,
    required String confirmPassword,
  }) async {
    await UserApi.instance.changePassword(
      oldPassword: oldPassword,
      newPassword: newPassword,
      confirmPassword: confirmPassword,
    );
  }

  Future<String> startQqBind() => ApiClient.instance.startQqBind();

  Future<void> unbindQq() async {
    await ApiClient.instance.unbindQq();
    await refresh();
  }

  void _notifySafely() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
