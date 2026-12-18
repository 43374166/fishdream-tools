import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../api/user_api.dart';

class AuthStore extends ChangeNotifier {
  AuthStore() {
    ApiClient.instance.onSessionExpired = _handleSessionExpired;
  }

  bool initialized = false;
  bool loading = false;
  bool loggedIn = false;
  int? userId;
  String? username;
  int? giftVipDays;
  String? giftVipExpiresAt;
  bool _initializing = false;

  Future<void> initialize() async {
    if (initialized || _initializing) return;
    _initializing = true;
    try {
      await ApiClient.instance.initialize();
      loggedIn = ApiClient.instance.isLoggedIn;
      if (loggedIn) {
        try {
          // Validate persisted tokens against a protected endpoint. Network
          // failures keep the local session usable while offline; only an
          // explicit 401 clears it.
          final profile = await UserApi.instance.fetchProfile();
          userId = profile.id;
          username = profile.username;
        } on ApiException catch (error) {
          if (error.unauthorized) {
            await ApiClient.instance.clearSession();
            loggedIn = false;
            userId = null;
            username = null;
          }
        } catch (_) {
          // Keep the persisted session when startup is offline.
        }
      }
    } catch (_) {
      loggedIn = false;
      userId = null;
      username = null;
    } finally {
      initialized = true;
      _initializing = false;
      notifyListeners();
    }
  }

  Future<void> login(String account, String password) async {
    loading = true;
    notifyListeners();
    try {
      final tokens = await ApiClient.instance.login(account.trim(), password);
      _applyTokens(tokens);
      loggedIn = true;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> register({
    required String username,
    required String password,
    required String email,
    required String emailCode,
    String? phone,
  }) async {
    loading = true;
    notifyListeners();
    try {
      final tokens = await ApiClient.instance.register(
        username: username.trim(),
        password: password,
        email: email.trim(),
        emailCode: emailCode.trim(),
        phone: phone,
      );
      _applyTokens(tokens);
      loggedIn = true;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> completeQqLogin(Map<String, dynamic> tokenData) async {
    loading = true;
    notifyListeners();
    try {
      final tokens = await ApiClient.instance.saveTokensFromResponse(tokenData);
      _applyTokens(tokens);
      loggedIn = true;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    await ApiClient.instance.logout();
    loggedIn = false;
    userId = null;
    username = null;
    giftVipDays = null;
    giftVipExpiresAt = null;
    notifyListeners();
  }

  void _applyTokens(ApiAuthTokens tokens) {
    userId = tokens.userId;
    username = tokens.username;
    giftVipDays = tokens.giftVipDays;
    giftVipExpiresAt = tokens.giftVipExpiresAt;
  }

  void _handleSessionExpired() {
    if (!loggedIn) return;
    loggedIn = false;
    userId = null;
    username = null;
    notifyListeners();
  }
}
