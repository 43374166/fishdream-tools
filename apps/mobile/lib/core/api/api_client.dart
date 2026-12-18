import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:encrypt/encrypt.dart' as encrypt;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pointycastle/asymmetric/api.dart';

class ApiException implements Exception {
  const ApiException(this.message, {this.code});

  final String message;
  final int? code;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://127.0.0.1:8899/v1',
  );
  static const int chunkSize = 5 * 1024 * 1024;

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  late final Dio _dio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(minutes: 6),
      sendTimeout: const Duration(minutes: 6),
      validateStatus: (status) => status != null && status >= 200 && status < 300,
    ),
  );
  late final Dio _refreshDio = Dio(
    BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 30),
    ),
  );

  String? accessToken;
  String? refreshToken;
  Future<bool>? _refreshFuture;

  Future<void> initialize() async {
    accessToken = await _storage.read(key: 'accessToken');
    refreshToken = await _storage.read(key: 'refreshToken');
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (accessToken != null && options.extra['skipAuth'] != true) {
            options.headers['Authorization'] = accessToken;
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          final status = error.response?.statusCode;
          final path = error.requestOptions.path;
          if (status == 401 &&
              error.requestOptions.extra['retried'] != true &&
              !path.contains('/auth/refresh-token')) {
            final refreshed = await _refreshSession();
            if (refreshed) {
              final options = error.requestOptions;
              options.extra['retried'] = true;
              options.headers['Authorization'] = accessToken;
              try {
                final response = await _dio.fetch<dynamic>(options);
                return handler.resolve(response);
              } catch (_) {
                // Fall through with the original authentication error.
              }
            }
          }
          handler.next(error);
        },
      ),
    );
  }

  bool get isLoggedIn => accessToken != null;

  Future<AuthTokens> login(String username, String password) async {
    final keyResult = await _requestRaw(
      method: 'POST',
      path: '/auth/login-key',
      skipAuth: true,
    );
    final keyData = _asMap(keyResult);
    var encryptedPassword = password;
    String? keyId;
    final publicKey = keyData['publicKey']?.toString() ?? '';
    if (publicKey.isNotEmpty && keyData['algorithm'] != 'none') {
      final parser = encrypt.RSAKeyParser();
      final rsaKey = parser.parse(publicKey);
      if (rsaKey is! RSAPublicKey) {
        throw const ApiException('服务端登录公钥格式无效');
      }
      final encoder = encrypt.Encrypter(
        encrypt.RSA(
          publicKey: rsaKey,
          encoding: encrypt.RSAEncoding.PKCS1,
        ),
      );
      final encrypted = encoder.encryptBytes(utf8.encode(password));
      encryptedPassword = base64Encode(encrypted.bytes);
      keyId = keyData['keyId']?.toString();
    }
    final result = await _requestRaw(
      method: 'POST',
      path: '/auth/login',
      skipAuth: true,
      data: {
        'username': username,
        'password': encryptedPassword,
        if (keyId != null) 'keyId': keyId,
      },
    );
    return _saveTokens(_asMap(result));
  }

  Future<AuthTokens> register({
    required String username,
    required String password,
    required String email,
    required String emailCode,
    String? phone,
  }) async {
    final result = await _requestRaw(
      method: 'POST',
      path: '/auth/register',
      skipAuth: true,
      data: {
        'username': username,
        'password': password,
        'email': email,
        'emailCode': emailCode,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
      },
    );
    return _saveTokens(_asMap(result));
  }

  Future<void> sendRegisterCode(String email) async {
    await _requestRaw(
      method: 'POST',
      path: '/auth/email-code',
      skipAuth: true,
      data: {'email': email},
    );
  }

  Future<void> sendResetCode(String account) async {
    await _requestRaw(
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
    await _requestRaw(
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
    accessToken = null;
    refreshToken = null;
    await _storage.delete(key: 'accessToken');
    await _storage.delete(key: 'refreshToken');
  }

  Future<Map<String, dynamic>> overview() async {
    return _asMap(await _requestRaw(method: 'GET', path: '/ai/overview'));
  }

  Future<List<dynamic>> tasks({
    int page = 1,
    int pageSize = 20,
    String? taskType,
  }) async {
    final response = await _dio.get<dynamic>(
      '/ai/tasks',
      queryParameters: {
        'pageNum': page,
        'pageSize': pageSize,
        if (taskType != null && taskType.isNotEmpty) 'taskType': taskType,
      },
    );
    final body = _asMap(response.data);
    _ensureSuccess(body);
    return (body['rows'] as List<dynamic>?) ?? const [];
  }

  Future<Map<String, dynamic>> analyzeContract(
    int fileId, {
    String contractType = '通用合同',
    List<String> focusAreas = const [],
  }) async {
    return _asMap(
      await _requestRaw(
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
      await _requestRaw(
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
      await _requestRaw(
        method: 'POST',
        path: '/ai/ocr/process',
        data: {
          'text': text,
          'action': action,
          'title': '移动端 OCR - ${imageNames.isEmpty ? '识别结果' : imageNames.first}',
          'images': [
            for (final name in imageNames) {'fileName': name},
          ],
        },
      ),
    );
  }

  Future<String> scanQr(String sessionId) async {
    await _requestRaw(
      method: 'POST',
      path: '/auth/qr/scan',
      data: {'sessionId': sessionId},
    );
    return sessionId;
  }

  Future<void> confirmQr(String sessionId, {bool cancel = false}) async {
    await _requestRaw(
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
      final end = (start + chunkSize < bytes.length) ? start + chunkSize : bytes.length;
      chunks.add(Uint8List.sublistView(bytes, start, end));
    }
    final hashes = [for (final chunk in chunks) md5.convert(chunk).toString()];
    final fullHash = md5.convert(utf8.encode(hashes.join())).toString();
    final fileKey = md5.convert(utf8.encode('$fileName-${bytes.length}')).toString();

    final exists = _asMap(
      await _requestRaw(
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
      await _requestRaw(
        method: 'GET',
        path: '/file/uploaded-chunks',
        query: {'fileKey': fileKey},
      ),
    );
    final uploaded = <int>{
      for (final value in (uploadedResponse['uploaded'] as List<dynamic>? ?? const []))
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
      await _requestRaw(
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
    final merged = await _requestRaw(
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

  Future<AuthTokens> _saveTokens(Map<String, dynamic> data) async {
    final token = data['token']?.toString() ?? data['accessToken']?.toString();
    final refresh = data['refreshToken']?.toString();
    if (token == null || token.isEmpty) {
      throw const ApiException('登录响应缺少 access token');
    }
    accessToken = token;
    refreshToken = refresh;
    await _storage.write(key: 'accessToken', value: token);
    if (refresh != null) {
      await _storage.write(key: 'refreshToken', value: refresh);
    }
    return AuthTokens(
      accessToken: token,
      refreshToken: refresh,
      userId: int.tryParse(data['userId']?.toString() ?? ''),
      username: data['username']?.toString(),
    );
  }

  Future<bool> _refreshSession() {
    if (refreshToken == null || refreshToken!.isEmpty) {
      return Future.value(false);
    }
    return _refreshFuture ??= _doRefresh().whenComplete(() => _refreshFuture = null);
  }

  Future<bool> _doRefresh() async {
    try {
      final response = await _refreshDio.post<dynamic>(
        '/auth/refresh-token',
        options: Options(headers: {'Authorization': refreshToken}),
      );
      final body = _asMap(response.data);
      _ensureSuccess(body);
      await _saveTokens(_asMap(body['data']));
      return true;
    } catch (_) {
      await logout();
      return false;
    }
  }

  Future<dynamic> _requestRaw({
    required String method,
    required String path,
    Object? data,
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
    bool skipAuth = false,
    ProgressCallback? onSendProgress,
  }) async {
    try {
      final response = await _dio.request<dynamic>(
        path,
        data: data,
        queryParameters: query,
        options: Options(
          method: method,
          headers: headers,
          extra: {'skipAuth': skipAuth},
        ),
        onSendProgress: onSendProgress,
      );
      final body = _asMap(response.data);
      _ensureSuccess(body);
      return body['data'];
    } on DioException catch (error) {
      final body = error.response?.data;
      if (body is Map && body['msg'] != null) {
        throw ApiException(
          body['msg'].toString(),
          code: int.tryParse(body['code']?.toString() ?? ''),
        );
      }
      throw ApiException(_dioMessage(error));
    }
  }

  Map<String, dynamic> _asMap(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return value.cast<String, dynamic>();
    return <String, dynamic>{};
  }

  void _ensureSuccess(Map<String, dynamic> body) {
    if (body['code']?.toString() != '200') {
      throw ApiException(
        body['msg']?.toString() ?? '请求失败',
        code: int.tryParse(body['code']?.toString() ?? ''),
      );
    }
  }

  String _dioMessage(DioException error) {
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout) {
      return '网络请求超时，请稍后重试';
    }
    if (error.response?.statusCode == 401) return '登录已过期，请重新登录';
    return error.message ?? '网络请求失败';
  }
}

class Api {
  static const String name = '鱼梦工具';
}

class ApiAuthTokens {
  const ApiAuthTokens({
    required this.accessToken,
    this.refreshToken,
    this.userId,
    this.username,
  });

  final String accessToken;
  final String? refreshToken;
  final int? userId;
  final String? username;
}

typedef AuthTokens = ApiAuthTokens;
