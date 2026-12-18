import 'dart:convert';

import 'package:crypto/crypto.dart';

class DecodedJwt {
  const DecodedJwt({
    required this.header,
    required this.payload,
    required this.signature,
    required this.algorithm,
    required this.expiresAt,
    required this.issuedAt,
    required this.notBefore,
  });

  final Map<String, dynamic> header;
  final Map<String, dynamic> payload;
  final String signature;
  final String algorithm;
  final DateTime? expiresAt;
  final DateTime? issuedAt;
  final DateTime? notBefore;

  bool get isExpired {
    final exp = expiresAt;
    return exp != null && DateTime.now().toUtc().isAfter(exp.toUtc());
  }
}

String stripBearerPrefix(String token) {
  return token.trim().replaceFirst(
    RegExp(r'^bearer\s+', caseSensitive: false),
    '',
  );
}

DecodedJwt decodeJwt(String rawToken) {
  final token = stripBearerPrefix(rawToken);
  final parts = token.split('.');
  if (parts.length != 3) {
    throw const FormatException('JWT 必须由 Header、Payload、Signature 三段组成');
  }
  final header = _decodeJsonPart(parts[0], 'Header');
  final payload = _decodeJsonPart(parts[1], 'Payload');
  final algorithm = header['alg']?.toString() ?? '';
  return DecodedJwt(
    header: header,
    payload: payload,
    signature: parts[2],
    algorithm: algorithm,
    expiresAt: _dateFromClaim(payload['exp']),
    issuedAt: _dateFromClaim(payload['iat']),
    notBefore: _dateFromClaim(payload['nbf']),
  );
}

bool verifyJwtHmac(String rawToken, String secret) {
  final token = stripBearerPrefix(rawToken);
  final parts = token.split('.');
  if (parts.length != 3) {
    throw const FormatException('JWT 格式不正确');
  }
  final decoded = decodeJwt(token);
  final hash = switch (decoded.algorithm.toUpperCase()) {
    'HS256' => sha256,
    'HS384' => sha384,
    'HS512' => sha512,
    'NONE' => throw const FormatException('未签名的 none JWT 不可验证为可信令牌'),
    _ => throw FormatException(
      '当前仅支持 HS256 / HS384 / HS512 本地验签，当前算法为 ${decoded.algorithm.isEmpty ? '未知' : decoded.algorithm}',
    ),
  };
  if (secret.isEmpty) {
    throw const FormatException('请输入 HMAC 密钥后再验证签名');
  }
  final expected = Hmac(
    hash,
    utf8.encode(secret),
  ).convert(utf8.encode('${parts[0]}.${parts[1]}')).bytes;
  final expectedText = base64UrlEncode(expected).replaceAll('=', '');
  final actualText = parts[2].replaceAll('=', '');
  return _constantTimeEquals(
    utf8.encode(expectedText),
    utf8.encode(actualText),
  );
}

Map<String, dynamic> _decodeJsonPart(String part, String name) {
  if (part.isEmpty) throw FormatException('JWT $name 为空');
  try {
    final bytes = base64Url.decode(base64Url.normalize(part));
    final value = jsonDecode(utf8.decode(bytes));
    if (value is! Map) {
      throw FormatException('JWT $name 不是 JSON 对象');
    }
    return value.cast<String, dynamic>();
  } catch (error) {
    if (error is FormatException && error.message.startsWith('JWT ')) {
      rethrow;
    }
    throw FormatException('JWT $name 不是有效的 Base64URL JSON');
  }
}

DateTime? _dateFromClaim(dynamic value) {
  if (value is! num) return null;
  return DateTime.fromMillisecondsSinceEpoch(value.toInt() * 1000, isUtc: true);
}

bool _constantTimeEquals(List<int> a, List<int> b) {
  if (a.length != b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff == 0;
}

String prettyJson(Map<String, dynamic> map) {
  return const JsonEncoder.withIndent('  ').convert(map);
}
