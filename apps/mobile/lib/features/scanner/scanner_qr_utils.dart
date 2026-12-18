String? extractQrSessionId(String value) {
  final raw = value.trim();
  if (raw.isEmpty) return null;
  final uri = Uri.tryParse(raw);
  if (uri != null) {
    for (final key in const ['session', 'sessionId', 'session_id']) {
      final queryValue = uri.queryParameters[key]?.trim();
      if (queryValue != null && queryValue.isNotEmpty) return queryValue;
    }
    final fragment = uri.fragment;
    final fragmentQueryIndex = fragment.indexOf('?');
    if (fragmentQueryIndex >= 0) {
      final fragmentUri = Uri.tryParse(
        '?${fragment.substring(fragmentQueryIndex + 1)}',
      );
      for (final key in const ['session', 'sessionId', 'session_id']) {
        final queryValue = fragmentUri?.queryParameters[key]?.trim();
        if (queryValue != null && queryValue.isNotEmpty) return queryValue;
      }
    }
  }
  if (RegExp(r'^[a-fA-F0-9]{32,64}$').hasMatch(raw)) return raw;
  return null;
}

String maskQrSessionId(String sessionId) {
  if (sessionId.length <= 10) return sessionId;
  return '${sessionId.substring(0, 6)}…${sessionId.substring(sessionId.length - 4)}';
}
