class QqAvailability {
  const QqAvailability({required this.enabled, required this.configured});

  final bool enabled;
  final bool configured;

  factory QqAvailability.fromJson(Map<String, dynamic> json) {
    return QqAvailability(
      enabled: json['enabled'] == true,
      configured: json['configured'] == true,
    );
  }
}

class QqQrSession {
  const QqQrSession({
    required this.sessionId,
    required this.pollSecret,
    required this.authorizeUrl,
    required this.expiresAt,
  });

  final String sessionId;
  final String pollSecret;
  final String authorizeUrl;
  final DateTime? expiresAt;

  factory QqQrSession.fromJson(Map<String, dynamic> json) {
    return QqQrSession(
      sessionId: json['sessionId']?.toString() ?? '',
      pollSecret: json['pollSecret']?.toString() ?? '',
      authorizeUrl: json['authorizeUrl']?.toString() ?? '',
      expiresAt: DateTime.tryParse(json['expiresAt']?.toString() ?? ''),
    );
  }
}

class QqQrStatus {
  const QqQrStatus({
    required this.status,
    this.expiresAt,
    this.token,
    this.redirectPath,
    this.errorCode,
    this.message,
  });

  final String status;
  final DateTime? expiresAt;
  final Map<String, dynamic>? token;
  final String? redirectPath;
  final String? errorCode;
  final String? message;

  factory QqQrStatus.fromJson(Map<String, dynamic> json) {
    final rawToken = json['token'];
    return QqQrStatus(
      status: json['status']?.toString() ?? 'pending',
      expiresAt: DateTime.tryParse(json['expiresAt']?.toString() ?? ''),
      token: rawToken is Map ? rawToken.cast<String, dynamic>() : null,
      redirectPath: json['redirectPath']?.toString(),
      errorCode: json['errorCode']?.toString(),
      message: json['message']?.toString(),
    );
  }
}
