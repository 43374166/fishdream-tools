import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:encrypt/encrypt.dart' as encrypt;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pointycastle/asymmetric/api.dart';

class ApiException implements Exception {
  const ApiException(this.message, {this.code, this.statusCode, this.data});

  final String message;
  final int? code;
  final int? statusCode;
  final dynamic data;

  bool get unauthorized => code == 401 || statusCode == 401;

  bool get isConflict => code == 409 || statusCode == 409;

  bool get isNetworkError =>
      statusCode == null &&
      code == null &&
      (message.contains('网络') ||
          message.contains('连接') ||
          message.contains('超时') ||
          message.contains('Socket') ||
          message.contains('Failed host'));

  @override
  String toString() => message;
}

class ApiAuthTokens {
  const ApiAuthTokens({
    required this.accessToken,
    this.refreshToken,
    this.userId,
    this.username,
    this.giftVipDays,
    this.giftVipExpiresAt,
  });

  final String accessToken;
  final String? refreshToken;
  final int? userId;
  final String? username;
  final int? giftVipDays;
  final String? giftVipExpiresAt;

  factory ApiAuthTokens.fromJson(Map<String, dynamic> json) {
    return ApiAuthTokens(
      accessToken: (json['accessToken'] ?? json['token'] ?? '').toString(),
      refreshToken: _nullableString(json['refreshToken']),
      userId: int.tryParse(json['userId']?.toString() ?? ''),
      username: _nullableString(json['username']),
      giftVipDays: int.tryParse(json['giftVipDays']?.toString() ?? ''),
      giftVipExpiresAt: _nullableString(json['giftVipExpiresAt']),
    );
  }

  static String? _nullableString(dynamic value) {
    final text = value?.toString().trim() ?? '';
    return text.isEmpty ? null : text;
  }
}

class UploadFilePart {
  const UploadFilePart({
    required this.bytes,
    required this.fileName,
    this.mimeType,
  });

  final Uint8List bytes;
  final String fileName;
  final String? mimeType;
}

typedef AuthTokens = ApiAuthTokens;

class _LoginKey {
  const _LoginKey({
    required this.keyId,
    required this.publicKey,
    required this.algorithm,
    required this.expiresAt,
  });

  final String keyId;
  final String publicKey;
  final String algorithm;
  final DateTime expiresAt;

  bool get isExpired =>
      DateTime.now().isAfter(expiresAt.subtract(const Duration(seconds: 15)));
}

class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://tools.fishdream.xyz:10443/prod-api',
  );
  static const int chunkSize = 5 * 1024 * 1024;
  static const Duration _refreshWindow = Duration(seconds: 35);

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  late final Dio _dio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(minutes: 6),
      sendTimeout: const Duration(minutes: 6),
      validateStatus: (status) => status != null && status < 600,
    ),
  );
  late final Dio _refreshDio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 30),
      validateStatus: (status) => status != null && status < 600,
    ),
  );

  String? accessToken;
  String? refreshToken;
  Future<bool>? _refreshFuture;
  _LoginKey? _loginKey;
  bool _initialized = false;

  /// Called after both tokens become invalid and the local session is cleared.
  void Function()? onSessionExpired;

  bool get isLoggedIn => accessToken != null && accessToken!.trim().isNotEmpty;

  Future<void> initialize() async {
    accessToken = await _storage.read(key: 'accessToken');
    refreshToken = await _storage.read(key: 'refreshToken');
    _initialized = true;
  }

  Future<AuthTokens> login(String username, String password) async {
    ApiException? lastKeyError;
    for (var attempt = 0; attempt < 2; attempt++) {
      final key = await _getLoginKey(forceRefresh: attempt > 0);
      var encryptedPassword = password;
      String? keyId;
      if (key.publicKey.isNotEmpty && key.algorithm != 'none') {
        final parser = encrypt.RSAKeyParser();
        final rsaKey = parser.parse(key.publicKey);
        if (rsaKey is! RSAPublicKey) {
          throw const ApiException('服务端登录公钥格式无效');
        }
        final encrypter = encrypt.Encrypter(
          encrypt.RSA(publicKey: rsaKey, encoding: encrypt.RSAEncoding.PKCS1),
        );
        final encrypted = encrypter.encryptBytes(utf8.encode(password));
        encryptedPassword = base64Encode(encrypted.bytes);
        keyId = key.keyId;
      }
      try {
        final data = _asMap(
          await request(
            method: 'POST',
            path: '/auth/login',
            skipAuth: true,
            data: {
              'username': username,
              'password': encryptedPassword,
              if (keyId != null) 'keyId': keyId,
              if (keyId != null) 'encrypted': true,
            },
          ),
        );
        return _saveTokens(ApiAuthTokens.fromJson(data));
      } on ApiException catch (error) {
        lastKeyError = error;
        final keyRotated =
            error.message.contains('密钥已刷新') || error.message.contains('密钥轮换');
        if (keyRotated && attempt == 0) {
          _loginKey = null;
          continue;
        }
        rethrow;
      }
    }
    throw lastKeyError ?? const ApiException('登录失败');
  }

  Future<AuthTokens> register({
    required String username,
    required String password,
    required String email,
    required String emailCode,
    String? phone,
  }) async {
    final data = _asMap(
      await request(
        method: 'POST',
        path: '/auth/register',
        skipAuth: true,
        data: {
          'username': username,
          'password': password,
          'email': email,
          'emailCode': emailCode,
          if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        },
      ),
    );
    return _saveTokens(ApiAuthTokens.fromJson(data));
  }

  Future<void> sendRegisterCode(String email) async {
    await request(
      method: 'POST',
      path: '/auth/email-code',
      skipAuth: true,
      data: {'email': email},
    );
  }

  Future<void> sendResetCode(String account) async {
    await request(
      method: 'POST',
      path: '/auth/password-reset-code',
      skipAuth: true,
      data: {'account': account},
    );
  }

  Future<void> resetPassword({
    required String account,
    required String emailCode,
    required String newPassword,
  }) async {
    await request(
      method: 'POST',
      path: '/auth/reset-password',
      skipAuth: true,
      data: {
        'account': account,
        'emailCode': emailCode,
        'newPassword': newPassword,
      },
    );
  }

  Future<void> logout() async {
    await clearSession();
  }

  Future<void> clearSession() async {
    accessToken = null;
    refreshToken = null;
    _refreshFuture = null;
    await _storage.delete(key: 'accessToken');
    await _storage.delete(key: 'refreshToken');
  }

  Future<AuthTokens> saveTokensFromResponse(Map<String, dynamic> data) {
    return _saveTokens(ApiAuthTokens.fromJson(data));
  }

  /// Unified JSON request. Auth headers, pre-refresh and one-shot retry are
  /// handled here so every feature API shares the same session behavior.
  Future<dynamic> request({
    required String method,
    required String path,
    Object? data,
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
    bool skipAuth = false,
    bool allowRefresh = true,
    ProgressCallback? onSendProgress,
  }) async {
    final body = await requestEnvelope(
      method: method,
      path: path,
      data: data,
      query: query,
      headers: headers,
      skipAuth: skipAuth,
      allowRefresh: allowRefresh,
      onSendProgress: onSendProgress,
    );
    return body['data'];
  }

  /// Same session semantics as [request], but returns the full envelope for
  /// legacy paginated endpoints whose rows live at the top level.
  Future<Map<String, dynamic>> requestEnvelope({
    required String method,
    required String path,
    Object? data,
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
    bool skipAuth = false,
    bool allowRefresh = true,
    ProgressCallback? onSendProgress,
  }) async {
    if (!_initialized) await initialize();
    final needsAuth = !skipAuth && isLoggedIn;
    if (needsAuth) {
      await _refreshIfExpiring();
    }

    try {
      return await _sendRaw(
        method: method,
        path: path,
        data: data,
        query: query,
        headers: {
          ...?headers,
          if (!skipAuth && isLoggedIn)
            'Authorization': _authorization(accessToken!),
        },
        onSendProgress: onSendProgress,
      );
    } on ApiException catch (error) {
      if (error.unauthorized &&
          needsAuth &&
          allowRefresh &&
          !path.contains('/auth/refresh-token')) {
        final refreshed = await _refreshSession();
        if (refreshed) {
          return requestEnvelope(
            method: method,
            path: path,
            data: data,
            query: query,
            headers: headers,
            skipAuth: skipAuth,
            allowRefresh: false,
            onSendProgress: onSendProgress,
          );
        }
        await clearSession();
        onSessionExpired?.call();
      }
      rethrow;
    }
  }

  Future<Map<String, dynamic>> uploadMultipart({
    required String path,
    required Map<String, Uint8List> files,
    Map<String, String> fields = const {},
    bool skipAuth = false,
    ProgressCallback? onSendProgress,
  }) async {
    final form = FormData();
    for (final entry in fields.entries) {
      form.fields.add(MapEntry(entry.key, entry.value));
    }
    for (final entry in files.entries) {
      form.files.add(
        MapEntry(
          entry.key,
          MultipartFile.fromBytes(
            entry.value,
            filename: entry.key == 'file' ? 'upload.bin' : entry.key,
            contentType: DioMediaType('application', 'octet-stream'),
          ),
        ),
      );
    }
    final value = await request(
      method: 'POST',
      path: path,
      data: form,
      skipAuth: skipAuth,
      onSendProgress: onSendProgress,
    );
    return _asMap(value);
  }

  Future<Map<String, dynamic>> uploadMultipartFiles({
    required String path,
    required Map<String, UploadFilePart> files,
    Map<String, String> fields = const {},
    bool skipAuth = false,
    ProgressCallback? onSendProgress,
  }) async {
    final form = FormData();
    for (final entry in fields.entries) {
      form.fields.add(MapEntry(entry.key, entry.value));
    }
    for (final entry in files.entries) {
      final part = entry.value;
      form.files.add(
        MapEntry(
          entry.key,
          MultipartFile.fromBytes(
            part.bytes,
            filename: part.fileName,
            contentType: _mediaType(part.mimeType),
          ),
        ),
      );
    }
    final value = await request(
      method: 'POST',
      path: path,
      data: form,
      skipAuth: skipAuth,
      onSendProgress: onSendProgress,
    );
    return _asMap(value);
  }

  Future<Map<String, dynamic>> uploadMultipartFile({
    required String path,
    required Uint8List bytes,
    required String fileName,
    String field = 'file',
    String? mimeType,
    Map<String, String> fields = const {},
    ProgressCallback? onSendProgress,
  }) async {
    final form = FormData.fromMap({
      ...fields,
      field: MultipartFile.fromBytes(
        bytes,
        filename: fileName,
        contentType: _mediaType(mimeType),
      ),
    });
    final value = await request(
      method: 'POST',
      path: path,
      data: form,
      onSendProgress: onSendProgress,
    );
    return _asMap(value);
  }

  // ── QQ OAuth (configuration always comes from the backend) ───────────────

  Future<Map<String, dynamic>> qqAvailability() async {
    return _asMap(
      await request(
        method: 'GET',
        path: '/auth/qq/availability',
        skipAuth: true,
      ),
    );
  }

  Future<Map<String, dynamic>> createQqQrLogin({String from = '/'}) async {
    return _asMap(
      await request(
        method: 'POST',
        path: '/auth/qq/qr/create',
        skipAuth: true,
        data: {'from': from},
      ),
    );
  }

  Future<Map<String, dynamic>> fetchQqQrStatus({
    required String sessionId,
    required String pollSecret,
  }) async {
    return _asMap(
      await request(
        method: 'POST',
        path: '/auth/qq/qr/status',
        skipAuth: true,
        data: {'sessionId': sessionId, 'pollSecret': pollSecret},
      ),
    );
  }

  Future<String> startQqBind() async {
    final data = _asMap(await request(method: 'POST', path: '/auth/qq/bind'));
    final url = data['authorizeUrl']?.toString() ?? '';
    if (url.isEmpty) {
      throw const ApiException('后端未返回 QQ 绑定授权地址');
    }
    return url;
  }

  Future<void> unbindQq() async {
    await request(method: 'POST', path: '/auth/qq/unbind');
  }

  // ── Legacy contract / OCR features kept compatible ──────────────────────

  Future<Map<String, dynamic>> overview() async {
    return _asMap(await request(method: 'GET', path: '/ai/overview'));
  }

  Future<List<dynamic>> tasks({
    int page = 1,
    int pageSize = 20,
    String? taskType,
  }) async {
    final body = await requestEnvelope(
      method: 'GET',
      path: '/ai/tasks',
      query: {
        'pageNum': page,
        'pageSize': pageSize,
        if (taskType != null && taskType.isNotEmpty) 'taskType': taskType,
      },
    );
    return (body['rows'] as List<dynamic>?) ?? const [];
  }

  Future<Map<String, dynamic>> analyzeContract(
    int fileId, {
    String contractType = '通用合同',
    List<String> focusAreas = const [],
  }) async {
    return _asMap(
      await request(
        method: 'POST',
        path: '/ai/contracts/analyze',
        data: {
          'fileId': fileId,
          'contractType': contractType,
          'focusAreas': focusAreas,
          'language': 'zh-CN',
        },
      ),
    );
  }

  Future<Map<String, dynamic>> analyzeContractText({
    required String text,
    int? fileId,
    String? title,
    String contractType = '通用合同',
    List<String> focusAreas = const [],
  }) async {
    return _asMap(
      await request(
        method: 'POST',
        path: '/ai/contracts/analyze-text',
        data: {
          if (fileId != null) 'fileId': fileId,
          if (title != null && title.trim().isNotEmpty) 'title': title,
          'text': text,
          'contractType': contractType,
          'focusAreas': focusAreas,
          'language': 'zh-CN',
        },
      ),
    );
  }

  Future<Map<String, dynamic>> processOcr({
    required String text,
    required String action,
    List<String> imageNames = const [],
  }) async {
    return _asMap(
      await request(
        method: 'POST',
        path: '/ai/ocr/process',
        data: {
          'text': text,
          'action': action,
          'title':
              '移动端 OCR - ${imageNames.isEmpty ? '识别结果' : imageNames.first}',
          'images': [
            for (final name in imageNames) {'fileName': name},
          ],
        },
      ),
    );
  }

  Future<String> scanQr(String sessionId) async {
    await request(
      method: 'POST',
      path: '/auth/qr/scan',
      data: {'sessionId': sessionId},
    );
    return sessionId;
  }

  Future<void> confirmQr(String sessionId, {bool cancel = false}) async {
    await request(
      method: 'POST',
      path: '/auth/qr/confirm',
      data: {'sessionId': sessionId, 'cancel': cancel},
    );
  }

  Future<Map<String, dynamic>> uploadFile({
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
    void Function(int uploaded, int total)? onProgress,
  }) async {
    final chunks = <Uint8List>[];
    for (var start = 0; start < bytes.length; start += chunkSize) {
      final end = (start + chunkSize < bytes.length)
          ? start + chunkSize
          : bytes.length;
      chunks.add(Uint8List.sublistView(bytes, start, end));
    }
    final hashes = [for (final chunk in chunks) md5.convert(chunk).toString()];
    final fullHash = md5.convert(utf8.encode(hashes.join())).toString();
    final fileKey = md5
        .convert(utf8.encode('$fileName-${bytes.length}'))
        .toString();

    final exists = _asMap(
      await request(
        method: 'POST',
        path: '/file/check',
        data: {'fileHash': fullHash},
      ),
    );
    final existingFile = exists['file'];
    if (exists['exists'] == true && existingFile is Map) {
      return existingFile.cast<String, dynamic>();
    }

    final uploadedResponse = _asMap(
      await request(
        method: 'GET',
        path: '/file/uploaded-chunks',
        query: {'fileKey': fileKey},
      ),
    );
    final uploaded = <int>{
      for (final value
          in (uploadedResponse['uploaded'] as List<dynamic>? ?? const []))
        int.tryParse(value.toString()) ?? -1,
    };
    var completedBytes = 0;
    for (var index = 0; index < chunks.length; index++) {
      if (uploaded.contains(index)) {
        completedBytes += chunks[index].length;
        onProgress?.call(completedBytes, bytes.length);
        continue;
      }
      final form = FormData.fromMap({
        'fileKey': fileKey,
        'index': index.toString(),
        'hash': hashes[index],
        'chunk': MultipartFile.fromBytes(
          chunks[index],
          filename: 'chunk',
          contentType: DioMediaType('application', 'octet-stream'),
        ),
      });
      await request(
        method: 'POST',
        path: '/file/upload-chunk',
        data: form,
        onSendProgress: (sent, total) {
          onProgress?.call(completedBytes + sent, bytes.length);
        },
      );
      completedBytes += chunks[index].length;
      onProgress?.call(completedBytes, bytes.length);
    }
    final merged = await request(
      method: 'POST',
      path: '/file/merge',
      data: {
        'fileKey': fileKey,
        'fileHash': fullHash,
        'fileName': fileName,
        'fileSize': bytes.length,
        'mimeType': mimeType,
      },
    );
    return _asMap(merged);
  }

  // ── Internal session & request helpers ───────────────────────────────────

  Future<_LoginKey> _getLoginKey({bool forceRefresh = false}) async {
    final cached = _loginKey;
    if (!forceRefresh && cached != null && !cached.isExpired) {
      return cached;
    }
    final data = _asMap(
      await request(method: 'POST', path: '/auth/login-key', skipAuth: true),
    );
    final expiresIn = int.tryParse(data['expiresIn']?.toString() ?? '') ?? 300;
    final key = _LoginKey(
      keyId: data['keyId']?.toString() ?? '',
      publicKey: data['publicKey']?.toString() ?? '',
      algorithm: data['algorithm']?.toString() ?? '',
      expiresAt: DateTime.now().add(Duration(seconds: expiresIn)),
    );
    _loginKey = key;
    return key;
  }

  Future<AuthTokens> _saveTokens(ApiAuthTokens tokens) async {
    if (tokens.accessToken.trim().isEmpty) {
      throw const ApiException('登录响应缺少 access token');
    }
    accessToken = tokens.accessToken;
    final nextRefresh = tokens.refreshToken ?? refreshToken;
    refreshToken = nextRefresh;
    await _storage.write(key: 'accessToken', value: accessToken);
    if (nextRefresh != null && nextRefresh.isNotEmpty) {
      await _storage.write(key: 'refreshToken', value: nextRefresh);
    }
    return ApiAuthTokens(
      accessToken: tokens.accessToken,
      refreshToken: nextRefresh,
      userId: tokens.userId,
      username: tokens.username,
      giftVipDays: tokens.giftVipDays,
      giftVipExpiresAt: tokens.giftVipExpiresAt,
    );
  }

  Future<void> _refreshIfExpiring() async {
    if (refreshToken == null || refreshToken!.isEmpty || accessToken == null) {
      return;
    }
    final expiry = _jwtExpiry(accessToken!);
    if (expiry != null &&
        DateTime.now().toUtc().isAfter(expiry.subtract(_refreshWindow))) {
      await _refreshSession();
    }
  }

  Future<bool> _refreshSession() {
    if (refreshToken == null || refreshToken!.isEmpty) {
      return Future.value(false);
    }
    return _refreshFuture ??= _doRefresh().whenComplete(
      () => _refreshFuture = null,
    );
  }

  Future<bool> _doRefresh() async {
    final token = refreshToken;
    if (token == null || token.isEmpty) return false;
    try {
      final response = await _refreshDio.post<dynamic>(
        '/auth/refresh-token',
        options: Options(headers: {'Authorization': _authorization(token)}),
      );
      final body = _asMap(response.data);
      _ensureSuccess(body, response.statusCode);
      final data = _asMap(body['data']);
      final next = ApiAuthTokens.fromJson(data);
      if (next.accessToken.isEmpty) return false;
      await _saveTokens(
        ApiAuthTokens(
          accessToken: next.accessToken,
          refreshToken: next.refreshToken ?? token,
        ),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, dynamic>> _sendRaw({
    required String method,
    required String path,
    Object? data,
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
    ProgressCallback? onSendProgress,
  }) async {
    try {
      final response = await _dio.request<dynamic>(
        path,
        data: data,
        queryParameters: query,
        options: Options(method: method, headers: headers),
        onSendProgress: onSendProgress,
      );
      final body = _asMap(response.data);
      _ensureSuccess(body, response.statusCode);
      return body;
    } on DioException catch (error) {
      final body = error.response?.data;
      if (body is Map) {
        final map = body.cast<String, dynamic>();
        throw ApiException(
          map['msg']?.toString() ??
              map['message']?.toString() ??
              _dioMessage(error),
          code: int.tryParse(map['code']?.toString() ?? ''),
          statusCode: error.response?.statusCode,
          data: map['data'],
        );
      }
      throw ApiException(
        _dioMessage(error),
        statusCode: error.response?.statusCode,
      );
    }
  }

  void _ensureSuccess(Map<String, dynamic> body, int? statusCode) {
    final code = int.tryParse(body['code']?.toString() ?? '');
    if (statusCode == 401 || code == 401) {
      throw ApiException(
        body['msg']?.toString() ?? '登录已过期，请重新登录',
        code: 401,
        statusCode: 401,
        data: body['data'],
      );
    }
    if ((statusCode != null && statusCode >= 400) || code != 200) {
      throw ApiException(
        body['msg']?.toString() ?? '请求失败',
        code: code ?? statusCode,
        statusCode: statusCode,
        data: body['data'],
      );
    }
  }

  Map<String, dynamic> _asMap(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    throw const ApiException('服务端返回了无法识别的数据格式');
  }

  String _authorization(String token) {
    final value = token.trim();
    if (value.toLowerCase().startsWith('bearer ')) return value;
    return 'Bearer $value';
  }

  DioMediaType? _mediaType(String? mimeType) {
    if (mimeType == null || mimeType.trim().isEmpty) return null;
    try {
      return DioMediaType.parse(mimeType);
    } catch (_) {
      return null;
    }
  }

  DateTime? _jwtExpiry(String token) {
    try {
      final raw = token.replaceFirst(
        RegExp(r'^Bearer\s+', caseSensitive: false),
        '',
      );
      final parts = raw.split('.');
      if (parts.length < 2) return null;
      final normalized = base64Url.normalize(parts[1]);
      final payload = jsonDecode(utf8.decode(base64Url.decode(normalized)));
      if (payload is! Map) return null;
      final exp = payload['exp'];
      if (exp is! num) return null;
      return DateTime.fromMillisecondsSinceEpoch(
        exp.toInt() * 1000,
        isUtc: true,
      );
    } catch (_) {
      return null;
    }
  }

  String _dioMessage(DioException error) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return '网络请求超时，请检查连接后重试';
      case DioExceptionType.connectionError:
        return '网络连接失败，请稍后重试';
      case DioExceptionType.badCertificate:
        return '安全证书校验失败，无法连接服务器';
      case DioExceptionType.cancel:
        return '请求已取消';
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        return error.message?.isNotEmpty == true
            ? '网络请求失败：${error.message}'
            : '网络请求失败，请稍后重试';
    }
  }
}

class Api {
  static const String name = '鱼梦工具';
}
