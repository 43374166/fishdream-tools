import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'legal_content.dart';

class AgreementStore extends ChangeNotifier {
  static const _acceptedVersionKey = 'legalAcceptedVersion';

  String? _acceptedVersion;
  bool initialized = false;

  String? get acceptedVersion => _acceptedVersion;

  bool get accepted => _acceptedVersion == currentLegalVersion;

  Future<void> initialize() async {
    final prefs = await SharedPreferences.getInstance();
    _acceptedVersion = prefs.getString(_acceptedVersionKey);
    initialized = true;
    notifyListeners();
  }

  Future<void> acceptCurrentVersion() async {
    _acceptedVersion = currentLegalVersion;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_acceptedVersionKey, currentLegalVersion);
  }

  Future<void> withdraw() async {
    _acceptedVersion = null;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_acceptedVersionKey);
  }
}
