import 'package:flutter/foundation.dart';

import '../api/api_client.dart';

class AuthStore extends ChangeNotifier {
  bool initialized = false;
  bool loading = false;
  bool loggedIn = false;

  Future<void> initialize() async {
    await ApiClient.instance.initialize();
    loggedIn = ApiClient.instance.isLoggedIn;
    initialized = true;
    notifyListeners();
  }

  Future<void> login(String username, String password) async {
    loading = true;
    notifyListeners();
    try {
      await ApiClient.instance.login(username.trim(), password);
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
  }) async {
    loading = true;
    notifyListeners();
    try {
      await ApiClient.instance.register(
        username: username.trim(),
        password: password,
        email: email.trim(),
        emailCode: emailCode.trim(),
      );
      loggedIn = true;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    await ApiClient.instance.logout();
    loggedIn = false;
    notifyListeners();
  }
}

